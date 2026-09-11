import { randomUUID } from "node:crypto";
import {
  parseVisualizationProcessingMode, packStageKeys, PACK_DELIVERABLE_STAGES, PACK_STAGE_MAX_ATTEMPTS,
  type ImageJob, type PackStage, type PackStageKey
} from "./domain.js";
import { BudgetExceededError, IdentityValidationError, type ImageService } from "./services/image-service.js";
import { BackgroundRemovalError } from "./services/background-removal-service.js";
import { PROMPT_VERSION, SceneGenerationError } from "./services/scene-generation-service.js";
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
  "PROFESSIONAL_RESHOOT_PROVIDER_NOT_CONFIGURED",
  "IMAGE_PROVIDER_AUTH_FAILED",
  "IMAGE_PROVIDER_QUOTA_EXCEEDED",
  "IMAGE_PROVIDER_NOT_CONFIGURED"
]);
import type { OpenAiQuality } from "./services/scene-generation-service.js";
import type { PushNotificationService } from "./services/push-notification-service.js";
import type { Store } from "./store.js";

const PURGE_INTERVAL_MS = 6 * 60 * 60 * 1_000; // 6 saat — retention süresi günler mertebesinde, sık çalışmasına gerek yok.
const DELETION_SWEEP_INTERVAL_MS = 5 * 60 * 1_000; // V11 — hesap silme sonrası yetim nesneler hızlıca temizlensin.
const DELETION_SWEEP_BATCH = 50;
const HEARTBEAT_INTERVAL_MS = 2 * 60 * 1_000; // V06 — store.ts'teki STALE_PROCESSING_MS'in (8dk) belirgin altında olmalı.

export class ImageJobWorker {
  private readonly workerId = randomUUID();
  private timer?: NodeJS.Timeout;
  private purgeTimer?: NodeJS.Timeout;
  private deletionTimer?: NodeJS.Timeout;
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
    this.deletionTimer = setInterval(() => void this.sweepDeletions(), DELETION_SWEEP_INTERVAL_MS);
    this.deletionTimer.unref();
    void this.sweepDeletions();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    if (this.purgeTimer) clearInterval(this.purgeTimer);
    this.purgeTimer = undefined;
    if (this.deletionTimer) clearInterval(this.deletionTimer);
    this.deletionTimer = undefined;
  }

  /** V11: dayanıklı silme kuyruğunu işler — başarısız R2/yerel nesne silmelerini geri-çekilmeli yeniden dener. */
  async sweepDeletions() {
    try {
      const due = await this.store.claimDueDeletions(DELETION_SWEEP_BATCH);
      for (const { objectKey } of due) {
        try {
          await this.images.delete(objectKey);
          await this.store.resolveDeletion(objectKey);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          await this.store.failDeletion(objectKey, message);
          console.warn(JSON.stringify({ event: "pending_deletion_failed", object_key: objectKey, error: message.slice(0, 200) }));
        }
      }
    } catch (error) {
      console.error("Silme kuyruğu hatası:", error);
    }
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
    const startedAt = Date.now();
    try {
      await this.processJob(job);
    } finally {
      // Madde 7: iş kaydı kesinleştikten SONRA, best-effort push bildirimi. Hata
      // fırlatmaz — iş completed olmaktan veya kredi iadesinden asla alıkoymaz.
      await this.notify(job.id).catch((error) => console.error("Push bildirimi hatası:", error));
      // Q08: iş başına yapılandırılmış telemetri (route/model/quality/prompt version,
      // attempt, kontrol nedenleri, süre, iade, sonuç). Görsel/e-posta/anahtar ASLA loglanmaz.
      await this.emitJobTelemetry(job.id, startedAt).catch((error) => console.error("Telemetri hatası:", error));
    }
  }

  /** Q08: terminal iş için tek `job_telemetry` satırı. `scripts/qa-report.ts` bunu toplar. */
  private async emitJobTelemetry(jobId: string, startedAt: number) {
    const job = await this.store.getJob(jobId);
    if (!job || !["completed", "failed", "cancelled"].includes(job.status)) return;
    const created = new Date(job.createdAt).getTime();
    const updated = new Date(job.updatedAt).getTime();
    console.log(JSON.stringify({
      event: "job_telemetry",
      job_id: job.id,
      kind: job.kind,
      status: job.status,
      route: job.route ?? job.processingMode ?? null,
      route_version: job.routeVersion ?? null,
      prompt_version: PROMPT_VERSION,
      attempts: job.attempts,
      stage_attempts: job.stages?.map((stage) => ({ key: stage.key, status: stage.status, attempts: stage.attempts })) ?? null,
      credit_cost: job.creditCost,
      credit_refunded: job.creditRefunded,
      quality_notice: Boolean(job.qualityNotice),
      error_code: job.errorCode ?? (job.error ? "IMAGE_JOB_FAILED" : null),
      total_ms: Number.isFinite(updated - created) ? updated - created : null,
      worker_ms: Date.now() - startedAt,
      timestamp: new Date().toISOString()
    }));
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

      if (job.kind === "sales_pack") {
        await this.processSalesPack(job);
        return;
      }

      if (job.kind === "remove_background") {
        if (job.processingMode === "ai-white") {
          const result = await this.images.createAiWhiteBackground(job.objectKey, job.userId);
          if ((await this.store.getJob(job.id))?.cancellationRequested) {
            await this.images.delete(result.objectKey);
            return void await this.cancel(job);
          }
          await this.store.registerObject(result.objectKey, job.userId);
          const thumbnailObjectKey = await this.createThumbnail(result.objectKey, job.userId);
          await this.store.saveJob({
            ...job,
            bgRemovedObjectKey: result.objectKey,
            resultObjectKey: result.objectKey,
            thumbnailObjectKey,
            processingMode: result.mode,
            route: "background_remove",
            routeVersion: ROUTE_TABLE_VERSION,
            qualityNotice: result.qualityNotice,
            status: "completed",
            error: undefined,
            errorCode: undefined,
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
          const thumbnailObjectKey = await this.createThumbnail(result.objectKey, job.userId);
          await this.store.saveJob({
            ...job,
            bgRemovedObjectKey: result.objectKey,
            resultObjectKey: result.objectKey,
            thumbnailObjectKey,
            processingMode: result.mode,
            route: "background_cutout",
            routeVersion: ROUTE_TABLE_VERSION,
            qualityNotice: result.qualityNotice,
            status: "completed",
            error: undefined,
            errorCode: undefined,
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
        const thumbnailObjectKey = await this.createThumbnail(result.objectKey, job.userId);
        await this.store.saveJob({
          ...job,
          bgRemovedObjectKey: result.objectKey,
          thumbnailObjectKey,
          processingMode: result.mode,
          qualityNotice: result.qualityNotice,
          freeCorrectionSuggested: result.freeCorrectionSuggested,
          status: "completed",
          error: undefined,
          errorCode: undefined,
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
        const thumbnailObjectKey = await this.createThumbnail(result.objectKey, job.userId);
        await this.store.saveJob({
          ...job,
          resultObjectKey: result.objectKey,
          thumbnailObjectKey,
          route: result.route,
          routeVersion: result.routeVersion,
          qualityNotice: result.qualityNotice,
          status: "completed",
          error: undefined,
          errorCode: undefined,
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
        const thumbnailObjectKey = await this.createThumbnail(variantResult.objectKey, job.userId);
        await this.store.saveJob({
          ...job,
          resultObjectKey: variantResult.objectKey,
          thumbnailObjectKey,
          processingMode: variantResult.mode,
          qualityNotice: variantResult.qualityNotice,
          status: "completed",
          error: undefined,
          errorCode: undefined,
          updatedAt: new Date().toISOString()
        });
        return;
      }

      const professional = job.processingMode?.startsWith("perspective") ?? false;
      if (!professional) {
        throw new IdentityValidationError("Eski hibrit ürün yerleştirme modu kaldırıldı. Kredi otomatik iade edildi.");
      }
      const modeParts = job.processingMode?.split(":") ?? [];
      const category = modeParts[1] ?? "auto";
      // V31: kalite tek değer. Eski `perspective:<cat>:high` iş kayıtları da medium işlenir.
      const quality: OpenAiQuality = "medium";
      const result = await this.images.composeProfessional(job.objectKey, job.sceneId, job.userId, job.referenceObjectKeys ?? [], category, job.id, quality);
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
      const thumbnailObjectKey = await this.createThumbnail(result.objectKey, job.userId);
      await this.store.saveJob({
        ...job,
        bgRemovedObjectKey: intermediateObjectKey ?? job.bgRemovedObjectKey,
        resultObjectKey: result.objectKey,
        thumbnailObjectKey,
        processingMode: result.mode,
        route: resultRoute,
        routeVersion: resultRouteVersion,
        qualityNotice,
        status: "completed",
        error: undefined,
        errorCode: undefined,
        updatedAt: new Date().toISOString()
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "İşlem başarısız";
      const errorCode = jobErrorCode(error);
      if (
        (error instanceof BackgroundRemovalError && PERMANENT_BACKGROUND_CODES.has(error.code)) ||
        (error instanceof SceneGenerationError && PERMANENT_SCENE_CODES.has(error.code)) ||
        error instanceof IdentityValidationError ||
        error instanceof BudgetExceededError
      ) {
        // V05: bütçe kapağı da kimlik reddi gibi ele alınır — worker genel hata-yeniden-deneme
        // döngüsüne girip ikinci bir ücretli üretim denemez, direkt iade eder.
        await this.store.saveJob({ ...job, status: "failed", error: message, errorCode, updatedAt: new Date().toISOString() });
        await this.store.refundJobCredit(job.id);
        return;
      }
      if (job.attempts < job.maxAttempts) {
        const delaySeconds = Math.min(30, 2 ** job.attempts);
        await this.store.saveJob({
          ...job,
          status: "pending",
          error: message,
          errorCode,
          nextAttemptAt: new Date(Date.now() + delaySeconds * 1_000).toISOString(),
          updatedAt: new Date().toISOString()
        });
      } else {
        await this.store.saveJob({ ...job, status: "failed", error: message, errorCode, updatedAt: new Date().toISOString() });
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

  /**
   * Q07: sunucu-yönetimli üçlü satış paketi. Her alt aşama `stages`'te kalıcı; tamamlanan
   * aşama restart/timeout sonrası YENİDEN üretilmez (çift provider çağrısı / çift kredi yok).
   * Kredi işin oluşturulmasında bir kez düşer; kısmi teslimde tek ledger olayıyla eksik
   * görsel başına 2 kredi iade edilir.
   */
  private async processSalesPack(job: ImageJob) {
    const category = job.processingMode?.split(":")[1] ?? "auto";
    const refs = job.referenceObjectKeys ?? [];
    const stages = normalizePackStages(job.stages);

    const persist = async (patch: Partial<ImageJob> = {}) => {
      await this.store.saveJob({ ...job, stages, ...patch, updatedAt: new Date().toISOString() });
    };
    const cancelled = async () => (await this.store.getJob(job.id))?.cancellationRequested === true;

    const runStage = async (key: PackStageKey, fn: () => Promise<{ objectKey: string }>): Promise<string | undefined> => {
      const stage = stages.find((entry) => entry.key === key)!;
      if (stage.status === "completed" && stage.resultObjectKey) return stage.resultObjectKey;
      // Deneme kapağı içinde tekrar dener. in_progress işareti + attempt artışı çağrıdan
      // ÖNCE kalıcı olur: bir crash bu aşamayı "denendi" sayar (nadir çift-çağrı riski PLAN'da kabul).
      while (stage.attempts < PACK_STAGE_MAX_ATTEMPTS) {
        stage.status = "in_progress";
        stage.attempts += 1;
        await persist();
        try {
          const result = await fn();
          stage.status = "completed";
          stage.resultObjectKey = result.objectKey;
          stage.error = undefined;
          await this.store.registerObject(result.objectKey, job.userId);
          await persist();
          return result.objectKey;
        } catch (error) {
          stage.error = error instanceof Error ? error.message.slice(0, 240) : "aşama başarısız";
          stage.status = stage.attempts >= PACK_STAGE_MAX_ATTEMPTS ? "failed" : "pending";
          await persist();
        }
      }
      return undefined;
    };

    try {
      if (await cancelled()) return void await this.cancelPack(job, stages);

      const hero = await runStage("hero", () => this.images.composeProfessional(job.objectKey, "white_studio", job.userId, refs, category, job.id));
      if (!hero) {
        // Hiç görsel teslim edilemedi → tam iade, tek ledger olayı.
        await persist({ status: "failed", error: "Profesyonel ana görsel üretilemedi; kredi tam iade edildi.", errorCode: "SALES_PACK_HERO_FAILED" });
        await this.store.refundJobCredit(job.id);
        return;
      }
      if (await cancelled()) return void await this.cancelPack(job, stages);

      let lifestyle: string | undefined;
      let warm: string | undefined;
      if (!(await cancelled())) {
        lifestyle = await runStage("scene_lifestyle", async () => ({ objectKey: (await this.images.composeProfessional(hero, "lifestyle_indoor", job.userId, [], category, job.id)).objectKey }));
      }
      if (!(await cancelled())) {
        warm = await runStage("scene_warm", async () => ({ objectKey: (await this.images.composeProfessional(hero, "wood_table", job.userId, [], category, job.id)).objectKey }));
      }

      const delivered = [hero, lifestyle, warm].filter((value): value is string => Boolean(value));
      const missing = PACK_DELIVERABLE_STAGES.length - delivered.length;

      const thumbnailObjectKey = await this.createThumbnail(hero, job.userId);
      await persist({
        status: "completed",
        resultObjectKey: hero,
        thumbnailObjectKey,
        qualityNotice: missing > 0
          ? `Satış paketinin ${delivered.length}/3 görseli hazır. Eksik ${missing} görsel için ${missing * 2} kredi iade edildi.`
          : undefined,
        error: undefined,
        errorCode: undefined
      });
      if (missing > 0) await this.store.refundJobCreditAmount(job.id, missing * 2);
    } catch (error) {
      await persist({ status: "failed", error: error instanceof Error ? error.message : "Satış paketi başarısız oldu.", errorCode: jobErrorCode(error) });
      await this.store.refundJobCredit(job.id);
    }
  }

  private async cancelPack(job: ImageJob, stages: PackStage[]) {
    await this.store.saveJob({ ...job, stages, status: "cancelled", cancellationRequested: true, updatedAt: new Date().toISOString() });
    await this.store.refundJobCredit(job.id);
  }

  private async createThumbnail(objectKey: string, userId: string) {
    const thumbnailFactory = (this.images as ImageService & {
      createGalleryThumbnail?: (sourceObjectKey: string, ownerId: string) => Promise<string>;
    }).createGalleryThumbnail;
    if (!thumbnailFactory) return undefined;
    try {
      const thumbnailObjectKey = await thumbnailFactory.call(this.images, objectKey, userId);
      await this.store.registerObject(thumbnailObjectKey, userId);
      return thumbnailObjectKey;
    } catch (error) {
      console.warn(JSON.stringify({ event: "gallery_thumbnail_failed", job_id: objectKey.split("/").pop(), reason: error instanceof Error ? error.name : "unknown" }));
      return undefined;
    }
  }
}

function jobErrorCode(error: unknown) {
  if (error instanceof BackgroundRemovalError || error instanceof SceneGenerationError) return error.code;
  if (error instanceof BudgetExceededError) return "AI_BUDGET_EXCEEDED";
  if (error instanceof IdentityValidationError) return "IDENTITY_VALIDATION_FAILED";
  return "IMAGE_JOB_FAILED";
}

/** Q07: eksik aşamaları tamamlar; `in_progress` (crash'te kalmış) aşamayı `pending`'e çevirir. */
function normalizePackStages(stages?: PackStage[]): PackStage[] {
  return packStageKeys.map((key) => {
    const existing = stages?.find((entry) => entry.key === key);
    if (!existing) return { key, status: "pending", attempts: 0 };
    return { ...existing, status: existing.status === "in_progress" ? "pending" : existing.status };
  });
}
