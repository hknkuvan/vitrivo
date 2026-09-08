import { randomUUID } from "node:crypto";
import { parseVisualizationProcessingMode, type CompositionStrategy, type ImageJob } from "./domain.js";
import { BudgetExceededError, IdentityValidationError, type ImageService } from "./services/image-service.js";
import { BackgroundRemovalError } from "./services/background-removal-service.js";
import { SceneGenerationError } from "./services/scene-generation-service.js";
import { ROUTE_TABLE_VERSION } from "./services/image-router.js";

/**
 * V28: yeniden denemenin çözemeyeceği arka plan hataları — yanlış/eksik anahtar,
 * kota/ödeme, doğrulamayı geçemeyen kesim. Bunlarda worker retry döngüsüne girmez,
 * sessizce düşük kaliteli yerel kesime düşmez; işi başarısız işaretleyip krediyi iade eder.
 */
const PERMANENT_BACKGROUND_CODES = new Set([
  "BACKGROUND_PROVIDER_NOT_CONFIGURED",
  "BACKGROUND_PROVIDER_AUTH_FAILED",
  "BACKGROUND_PROVIDER_QUOTA_EXCEEDED",
  "BACKGROUND_PROVIDER_LOW_RESOLUTION",
  "CUTOUT_SUBJECT_NOT_FOUND",
  "CUTOUT_BACKGROUND_NOT_REMOVED",
  "CUTOUT_MASK_FRAGMENTED"
]);

/** V26/V27: mod bazlı rotanın sağlayıcısı yoksa retry döngüsüne girmeden iade et. */
const PERMANENT_SCENE_CODES = new Set([
  "INVALID_CONTEXT_ASPECT_RATIO",
  "CLOTHING_TRYON_PROVIDER_NOT_CONFIGURED",
  "PLACEMENT_PROVIDER_NOT_CONFIGURED",
  "IDENTITY_LOCK_PROVIDER_NOT_CONFIGURED",
  "PROFESSIONAL_RESHOOT_PROVIDER_NOT_CONFIGURED",
  "IMAGE_PROVIDER_AUTH_FAILED",
  "IMAGE_PROVIDER_QUOTA_EXCEEDED",
  "IMAGE_PROVIDER_NOT_CONFIGURED"
]);
import type { OpenAiQuality } from "./services/scene-generation-service.js";
import type { PushNotificationService } from "./services/push-notification-service.js";
import type { Store } from "./store.js";

const PURGE_INTERVAL_MS = 6 * 60 * 60 * 1_000; // 6 saat — retention süresi günler mertebesinde, sık çalışmasına gerek yok.
const HEARTBEAT_INTERVAL_MS = 2 * 60 * 1_000; // V06 — store.ts'teki STALE_PROCESSING_MS'in (8dk) belirgin altında olmalı.

export class ImageJobWorker {
  private readonly workerId = randomUUID();
  private timer?: NodeJS.Timeout;
  private purgeTimer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly store: Store,
    private readonly images: ImageService,
    private readonly push?: PushNotificationService
  ) {}

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), 1_000);
    this.timer.unref();
    void this.tick();
    this.purgeTimer = setInterval(() => void this.purge(), PURGE_INTERVAL_MS);
    this.purgeTimer.unref();
    void this.purge();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    if (this.purgeTimer) clearInterval(this.purgeTimer);
    this.purgeTimer = undefined;
  }

  private async purge() {
    try {
      const { objectsDeleted, jobsDeleted } = await this.store.purgeExpired();
      if (objectsDeleted > 0 || jobsDeleted > 0) {
        console.log(`Saklama temizliği: ${objectsDeleted} nesne, ${jobsDeleted} iş kaydı silindi.`);
      }
    } catch (error) {
      console.error("Saklama temizliği hatası:", error);
    }
  }

  wake() {
    void this.tick();
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      for (;;) {
        const job = await this.store.claimNextJob(this.workerId);
        if (!job) break;
        await this.process(job);
      }
    } catch (error) {
      console.error("Görsel iş kuyruğu hatası:", error);
    } finally {
      this.running = false;
    }
  }

  private async process(job: ImageJob) {
    try {
      await this.processJob(job);
    } finally {
      // Madde 7: iş kaydı kesinleştikten SONRA, best-effort push bildirimi. Hata
      // fırlatmaz — iş completed olmaktan veya kredi iadesinden asla alıkoymaz.
      await this.notify(job.id).catch((error) => console.error("Push bildirimi hatası:", error));
    }
  }

  /** Madde 7: iş completed/failed olduysa (iptal DEĞİL) kullanıcının cihazlarına tek bir bildirim gönderir. */
  private async notify(jobId: string) {
    if (!this.push) return;
    const job = await this.store.getJob(jobId);
    if (!job || (job.status !== "completed" && job.status !== "failed")) return;
    const tokens = await this.store.listPushTokensForUser(job.userId);
    if (tokens.length === 0) return; // kayıtlı cihaz yok — idempotency kaydını harcama
    if (!(await this.store.markJobNotified(jobId, job.status))) return; // zaten gönderilmiş
    await this.push.send(tokens, job);
  }

  private async processJob(job: ImageJob) {
    // V06: STALE_PROCESSING_MS (store.ts, 8dk) yanlışlıkla bu işi başka bir worker'a devretmesin
    // diye, gerçekten uzun süren üretimler boyunca updated_at'i periyodik tazeler.
    const heartbeat = setInterval(() => void this.store.touchJob(job.id), HEARTBEAT_INTERVAL_MS);
    heartbeat.unref();
    try {
      const fresh = await this.store.getJob(job.id);
      if (!fresh || fresh.cancellationRequested) return void await this.cancel(job);

      if (job.kind === "remove_background") {
        if (job.processingMode === "ai-white") {
          const result = await this.images.createAiWhiteBackground(job.objectKey, job.userId);
          if ((await this.store.getJob(job.id))?.cancellationRequested) {
            await this.images.delete(result.objectKey);
            return void await this.cancel(job);
          }
          await this.store.registerObject(result.objectKey, job.userId);
          await this.store.saveJob({
            ...job,
            bgRemovedObjectKey: result.objectKey,
            resultObjectKey: result.objectKey,
            processingMode: result.mode,
            route: "background_remove",
            routeVersion: ROUTE_TABLE_VERSION,
            qualityNotice: result.qualityNotice,
            status: "completed",
            error: undefined,
            updatedAt: new Date().toISOString()
          });
          return;
        }
        if (job.processingMode === "transparent") {
          // Q01: gerçek şeffaf arka plan — yalnız remove.bg / PhotoRoom, GPT değil.
          const result = await this.images.createTransparentCutout(job.objectKey, job.userId);
          if ((await this.store.getJob(job.id))?.cancellationRequested) {
            await this.images.delete(result.objectKey);
            return void await this.cancel(job);
          }
          await this.store.registerObject(result.objectKey, job.userId);
          await this.store.saveJob({
            ...job,
            bgRemovedObjectKey: result.objectKey,
            resultObjectKey: result.objectKey,
            processingMode: result.mode,
            route: "background_cutout",
            routeVersion: ROUTE_TABLE_VERSION,
            qualityNotice: result.qualityNotice,
            status: "completed",
            error: undefined,
            updatedAt: new Date().toISOString()
          });
          return;
        }
        const preferredMode = job.processingMode === "known-white" ? "local-basic" : undefined;
        const result = await this.images.removeBackground(job.objectKey, job.userId, preferredMode);
        if ((await this.store.getJob(job.id))?.cancellationRequested) {
          await this.images.delete(result.objectKey);
          return void await this.cancel(job);
        }
        await this.store.registerObject(result.objectKey, job.userId);
        await this.store.saveJob({
          ...job,
          bgRemovedObjectKey: result.objectKey,
          processingMode: result.mode,
          qualityNotice: result.qualityNotice,
          freeCorrectionSuggested: result.freeCorrectionSuggested,
          status: "completed",
          error: undefined,
          updatedAt: new Date().toISOString()
        });
        return;
      }

      const visualization = parseVisualizationProcessingMode(job.processingMode);
      if (visualization) {
        const contextObjectKey = job.referenceObjectKeys?.[0];
        if (!contextObjectKey) throw new Error("Yerleştirme fotoğrafı bulunamadı.");
        const result = await this.images.visualize(job.objectKey, contextObjectKey, visualization.mode, visualization.subtype, job.userId, job.id, job.placementTarget);
        if ((await this.store.getJob(job.id))?.cancellationRequested) {
          await this.images.delete(result.objectKey);
          return void await this.cancel(job);
        }
        await this.store.registerObject(result.objectKey, job.userId);
        await this.store.saveJob({
          ...job,
          resultObjectKey: result.objectKey,
          route: result.route,
          routeVersion: result.routeVersion,
          qualityNotice: result.qualityNotice,
          status: "completed",
          error: undefined,
          updatedAt: new Date().toISOString()
        });
        return;
      }

      if (!job.sceneId) throw new Error("Sahne seçimi bulunamadı.");

      if (job.kind === "angle_variant") {
        if (!job.angleVariant) throw new Error("Açı seçimi bulunamadı.");
        const variantResult = await this.images.composeAngleVariant(job.objectKey, job.sceneId, job.angleVariant, job.userId, job.referenceObjectKeys ?? [], job.id);
        if ((await this.store.getJob(job.id))?.cancellationRequested) {
          await this.images.delete(variantResult.objectKey);
          return void await this.cancel(job);
        }
        await this.store.registerObject(variantResult.objectKey, job.userId);
        await this.store.saveJob({
          ...job,
          resultObjectKey: variantResult.objectKey,
          processingMode: variantResult.mode,
          qualityNotice: variantResult.qualityNotice,
          status: "completed",
          error: undefined,
          updatedAt: new Date().toISOString()
        });
        return;
      }

      let compositionObjectKey = job.objectKey;
      if (job.processingMode === "hybrid:batch") {
        const cutout = await this.images.removeBackground(job.objectKey, job.userId);
        compositionObjectKey = cutout.objectKey;
        await this.store.registerObject(cutout.objectKey, job.userId);
        await this.store.saveJob({ ...job, bgRemovedObjectKey: cutout.objectKey, updatedAt: new Date().toISOString() });
      }
      const professional = job.processingMode?.startsWith("perspective") ?? false;
      const strategy: CompositionStrategy = professional ? "perspective" : "hybrid";
      const modeParts = job.processingMode?.split(":") ?? [];
      const category = professional ? modeParts[1] ?? "auto" : "auto";
      // V31: kalite tek değer. Eski `perspective:<cat>:high` iş kayıtları da medium işlenir.
      const quality: OpenAiQuality = "medium";
      const result = professional
        ? await this.images.composeProfessional(compositionObjectKey, job.sceneId, job.userId, job.referenceObjectKeys ?? [], category, job.id, quality)
        : await this.images.compose(compositionObjectKey, job.sceneId, job.userId, strategy, job.referenceObjectKeys ?? [], job.id);
      if ((await this.store.getJob(job.id))?.cancellationRequested) {
        await this.images.delete(result.objectKey);
        return void await this.cancel(job);
      }
      const intermediateObjectKey = "intermediateObjectKey" in result && typeof result.intermediateObjectKey === "string"
        ? result.intermediateObjectKey
        : undefined;
      const qualityNotice = "qualityNotice" in result && typeof result.qualityNotice === "string"
        ? result.qualityNotice
        : undefined;
      // Q04: iş metadata'sında route + tablo sürümü (attempt/reason yapılandırılmış logda).
      const resultRoute = "route" in result && typeof result.route === "string" ? result.route : job.route;
      const resultRouteVersion = "routeVersion" in result && typeof result.routeVersion === "string" ? result.routeVersion : job.routeVersion;
      if (intermediateObjectKey) await this.store.registerObject(intermediateObjectKey, job.userId);
      await this.store.registerObject(result.objectKey, job.userId);
      await this.store.saveJob({
        ...job,
        bgRemovedObjectKey: intermediateObjectKey ?? (compositionObjectKey === job.objectKey ? job.bgRemovedObjectKey : compositionObjectKey),
        resultObjectKey: result.objectKey,
        processingMode: result.mode,
        route: resultRoute,
        routeVersion: resultRouteVersion,
        qualityNotice,
        status: "completed",
        error: undefined,
        updatedAt: new Date().toISOString()
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "İşlem başarısız";
      if (
        (error instanceof BackgroundRemovalError && PERMANENT_BACKGROUND_CODES.has(error.code)) ||
        (error instanceof SceneGenerationError && PERMANENT_SCENE_CODES.has(error.code)) ||
        error instanceof IdentityValidationError ||
        error instanceof BudgetExceededError
      ) {
        // V05: bütçe kapağı da kimlik reddi gibi ele alınır — worker genel hata-yeniden-deneme
        // döngüsüne girip ikinci bir ücretli üretim denemez, direkt iade eder.
        await this.store.saveJob({ ...job, status: "failed", error: message, updatedAt: new Date().toISOString() });
        await this.store.refundJobCredit(job.id);
        return;
      }
      if (job.attempts < job.maxAttempts) {
        const delaySeconds = Math.min(30, 2 ** job.attempts);
        await this.store.saveJob({
          ...job,
          status: "pending",
          error: message,
          nextAttemptAt: new Date(Date.now() + delaySeconds * 1_000).toISOString(),
          updatedAt: new Date().toISOString()
        });
      } else {
        await this.store.saveJob({ ...job, status: "failed", error: message, updatedAt: new Date().toISOString() });
        await this.store.refundJobCredit(job.id);
      }
    } finally {
      clearInterval(heartbeat);
    }
  }

  private async cancel(job: ImageJob) {
    await this.store.saveJob({ ...job, status: "cancelled", cancellationRequested: true, updatedAt: new Date().toISOString() });
    await this.store.refundJobCredit(job.id);
  }
}
