import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import type { AppConfig } from "../config.js";
import type { AngleVariant, CompositionStrategy, SceneId, VisualizationMode, VisualizationSubtype } from "../domain.js";
import { BackgroundRemovalService, SEGMENTATION_VERSION } from "./background-removal-service.js";
import { ROUTE_TABLE_VERSION, estimateRouteCostUsd, resolveRoute, routeForVisualization } from "./image-router.js";
import { HybridCompositionService } from "./hybrid-composition-service.js";
import { ImageQualityService } from "./image-quality-service.js";
import { PerspectiveCorrectionService, type PerspectivePoint } from "./perspective-correction-service.js";
import { SceneGenerationService, type OpenAiQuality } from "./scene-generation-service.js";
import { GPT_IMAGE_2_ESTIMATED_USD, GPT_IMAGE_2_LOW_BACKGROUND_ESTIMATED_USD } from "./pricing.js";
import { ShapeAnalysisService } from "./shape-analysis-service.js";
import { InputGateService, InputGateError } from "./input-gate-service.js";
import { distinctReferenceCount } from "./reference-set-service.js";
import type { PlacementTarget } from "../domain.js";
import { ProductIdentityService, type ProductIdentityAnalyzer, type ProductIdentityRoute } from "./product-identity-service.js";
import { createObjectStorage, type ObjectStorage } from "./object-storage.js";

export const exportPresets = {
  square_1080: { width: 1080, height: 1080, label: "Square 1:1" },
  portrait_4_5: { width: 1080, height: 1350, label: "Portrait 4:5" },
  story_9_16: { width: 1080, height: 1920, label: "Story 9:16" },
  marketplace_2000: { width: 2000, height: 2000, label: "Marketplace 2000" }
} as const;

export type ExportPreset = keyof typeof exportPresets;
export type WatermarkPosition = "northwest" | "northeast" | "center" | "southwest" | "southeast";

export class IdentityValidationError extends Error {}
/** V05: günlük USD kapağı dolduğunda fırlatılır — job-worker bunu IdentityValidationError gibi ele alır (retry yok, direkt iade). */
export class BudgetExceededError extends Error {}

/** V05: ImageService'in Store'a doğrudan bağımlılığı olmasın diye ince arayüz. app.ts gerçek Store'u buna sarar. */
export interface BudgetGuard {
  reserve(provider: string, operation: string, estimatedUsd: number): Promise<{ reserved: boolean; reservationId?: string }>;
  settle(reservationId: string, actualUsd: number): Promise<void>;
  release(reservationId: string): Promise<void>;
}

/** Bütçe kapağı yapılandırılmadığında (ör. mevcut testler) davranış değişmesin diye varsayılan: her zaman izin verir. */
export const NO_OP_BUDGET_GUARD: BudgetGuard = {
  async reserve() { return { reserved: true, reservationId: undefined }; },
  async settle() {},
  async release() {}
};

/**
 * En fazla 2 ücretli üretim + karşılaştırma denemesi (attempts) bu fonksiyonun çağrıldığı
 * noktalarda zaten sabit; burada sadece o kararı ve maliyetini gözlemlenebilir kılıyoruz.
 * Görsel/base64, kullanıcı e-postası veya API anahtarı ASLA loglanmaz — yalnız anonim jobId,
 * rota, deneme sayısı ve kimlik puanı.
 */
function logIdentityCheck(entry: {
  jobId?: string;
  route: ProductIdentityRoute;
  attempts: 0 | 1 | 2;
  identityScore?: number;
  contextScore?: number;
  placementScore?: number;
  reasons?: string[];
  evaluationAvailable?: boolean;
  outcome: "identity_preserved_route" | "identity_preserved_fallback" | "generated" | "rejected";
}) {
  console.log(JSON.stringify({
    event: "product_identity_check",
    job_id: entry.jobId ?? null,
    route: entry.route,
    generation_attempts: entry.attempts,
    identity_score: entry.identityScore !== undefined ? Math.round(entry.identityScore) : null,
    context_score: entry.contextScore ?? null,
    placement_score: entry.placementScore ?? null,
    evaluation_available: entry.evaluationAvailable ?? true,
    reasons: entry.reasons?.slice(0, 6).map(reason => reason.slice(0, 240)) ?? [],
    outcome: entry.outcome,
    timestamp: new Date().toISOString()
  }));
}

const sceneBackgrounds: Record<SceneId, string> = {
  white_studio: `<svg width="1200" height="1200"><rect width="1200" height="1200" fill="#fff"/></svg>`,
  wood_table: `<svg width="1200" height="1200"><defs><linearGradient id="g" y2="1"><stop stop-color="#efe3d2"/><stop offset=".62" stop-color="#e5d2b7"/><stop offset=".63" stop-color="#a9794f"/><stop offset="1" stop-color="#7a5032"/></linearGradient></defs><rect width="1200" height="1200" fill="url(#g)"/></svg>`,
  lifestyle_indoor: `<svg width="1200" height="1200"><defs><linearGradient id="g"><stop stop-color="#f3eadf"/><stop offset="1" stop-color="#d8e2d4"/></linearGradient><filter id="b"><feGaussianBlur stdDeviation="30"/></filter></defs><rect width="1200" height="1200" fill="url(#g)"/><circle cx="950" cy="250" r="150" fill="#8da786" opacity=".55" filter="url(#b)"/><rect x="100" y="760" width="1000" height="300" rx="60" fill="#d0bda6" opacity=".75"/></svg>`,
  outdoor: `<svg width="1200" height="1200"><defs><linearGradient id="g" y2="1"><stop stop-color="#bfe3ff"/><stop offset=".55" stop-color="#eaf7ff"/><stop offset=".56" stop-color="#a8cc83"/><stop offset="1" stop-color="#648d52"/></linearGradient><filter id="b"><feGaussianBlur stdDeviation="20"/></filter></defs><rect width="1200" height="1200" fill="url(#g)"/><circle cx="180" cy="180" r="90" fill="#fff4b3" opacity=".85" filter="url(#b)"/></svg>`
};

export class ImageService {
  private readonly backgroundRemoval: BackgroundRemovalService;
  private readonly sceneGeneration: SceneGenerationService;
  private readonly hybridComposition = new HybridCompositionService();
  private readonly imageQuality = new ImageQualityService();
  private readonly perspectiveCorrection = new PerspectiveCorrectionService();
  private readonly shapeAnalysis = new ShapeAnalysisService();
  private readonly inputGate = new InputGateService();
  private readonly productIdentity: ProductIdentityAnalyzer;
  private readonly storage: ObjectStorage;
  private readonly backgroundRequests = new Map<SceneId, Promise<Buffer>>();

  constructor(
    private readonly config: AppConfig,
    backgroundRemoval?: BackgroundRemovalService,
    sceneGeneration?: SceneGenerationService,
    storage?: ObjectStorage,
    productIdentity?: ProductIdentityAnalyzer,
    private readonly budget: BudgetGuard = NO_OP_BUDGET_GUARD
  ) {
    this.backgroundRemoval = backgroundRemoval ?? new BackgroundRemovalService(config);
    this.sceneGeneration = sceneGeneration ?? new SceneGenerationService(config);
    this.storage = storage ?? createObjectStorage(config);
    this.productIdentity = productIdentity ?? new ProductIdentityService(config);
  }

  backgroundRemovalMode() {
    return this.backgroundRemoval.activeMode();
  }

  /** V28: /health için sağlayıcı adı + segmentasyon sürümü (anahtar sızdırmadan). */
  backgroundRemovalProviderLabel() {
    return this.backgroundRemoval.providerLabel();
  }

  /** Q01: gerçek şeffaf arka plan (alfa kesimi) için doğrulanmış bir sağlayıcı var mı. */
  supportsAlphaCutout() {
    return this.backgroundRemoval.supportsAlphaCutout();
  }

  /**
   * Q01: kullanıcıya sunulan "gerçek şeffaf PNG" işlemi. GPT çıktısı DEĞİL — yalnızca
   * doğrulanmış segmentasyon sağlayıcısı (remove.bg / PhotoRoom); gerçek alfa kanalı.
   * `createAiWhiteBackground` (saf beyaz, opak PNG) ile ayrı sözleşmedir.
   */
  async createTransparentCutout(objectKey: string, userId = "anonymous") {
    const input = await this.storage.get(objectKey);
    const outputKey = this.objectKey(userId, `${randomUUID()}-transparent.png`);
    const cacheKey = `system/cutouts/${SEGMENTATION_VERSION}-${createHash("sha256").update(input).digest("hex")}.png`;
    try {
      const cached = await this.storage.get(cacheKey);
      await this.storage.put(outputKey, cached, "image/png");
      return { objectKey: outputKey, mode: this.backgroundRemoval.activeMode(), provider: this.backgroundRemoval.providerLabel(), qualityNotice: undefined as string | undefined };
    } catch {
      // cache miss — sağlayıcıyı çağır.
    }
    const result = await this.backgroundRemoval.removeToTransparent(input, objectKey);
    await this.storage.put(cacheKey, result.buffer, "image/png").catch(() => undefined);
    await this.storage.put(outputKey, result.buffer, "image/png");
    return { objectKey: outputKey, mode: result.mode, provider: this.backgroundRemoval.providerLabel(), qualityNotice: result.qualityNotice };
  }

  compositionMode() {
    return this.sceneGeneration.activeMode();
  }

  /** V05: rezervasyon öncesi tahmini maliyet — job-worker bunu store.reserveBudget'e geçirir. */
  estimateGenerationCostUsd(referenceCount: number) {
    return this.sceneGeneration.estimateGenerationCostUsd(referenceCount);
  }

  storageMode() {
    return this.storage.mode();
  }

  async saveUpload(buffer: Buffer, extension = "jpg", userId = "anonymous") {
    const metadata = await sharp(buffer).metadata().catch(() => undefined);
    const supportedFormats = new Set(["jpeg", "png", "webp", "heif"]);
    if (!metadata?.format || !supportedFormats.has(metadata.format)) {
      throw new Error("Desteklenen görsel biçimleri JPEG, PNG, WebP ve HEIC'tir.");
    }
    if (!metadata.width || !metadata.height || metadata.width * metadata.height > 25_000_000) {
      throw new Error("Görsel çözünürlüğü en fazla 25 megapiksel olabilir.");
    }
    const quality = await this.imageQuality.analyze(buffer);
    const prepared = await this.imageQuality.enhance(buffer, quality);
    quality.enhanced = prepared.enhanced;
    const requestedExtension = extension.replace(/[^a-z0-9]/gi, "").toLowerCase();
    const finalExtension = prepared.extension || requestedExtension || "jpg";
    const objectKey = this.objectKey(userId, `${randomUUID()}.${finalExtension}`);
    await this.storage.put(objectKey, prepared.buffer, prepared.contentType);
    return { objectKey, quality };
  }

  async createDirectUploadTicket(userId: string, extension: string, contentType: string) {
    if (this.storage.mode() !== "r2") throw new Error("Doğrudan yükleme şu anda kullanılamıyor.");
    const safeExtension = extension.replace(/[^a-z0-9]/gi, "").toLowerCase() || "jpg";
    const stagingKey = this.objectKey(userId, `staging-${randomUUID()}.${safeExtension}`);
    return {
      objectKey: stagingKey,
      uploadUrl: await this.storage.signedPutUrl(stagingKey, contentType, 300),
      expiresIn: 300
    };
  }

  async finalizeDirectUpload(stagingKey: string, originalName: string, userId: string) {
    const safeUserId = userId.replace(/[^a-zA-Z0-9-]/g, "");
    if (!stagingKey.startsWith(`users/${safeUserId}/staging-`)) throw new Error("Geçersiz yükleme anahtarı.");
    const extension = originalName.split(".").pop() ?? stagingKey.split(".").pop() ?? "jpg";
    const buffer = await this.storage.get(stagingKey);
    if (buffer.length > 12 * 1024 * 1024) {
      await this.storage.delete(stagingKey).catch(() => undefined);
      throw new Error("Görsel dosyası en fazla 12 MB olabilir.");
    }
    try {
      return await this.saveUpload(buffer, extension, userId);
    } finally {
      await this.storage.delete(stagingKey).catch(() => undefined);
    }
  }

  async removeBackground(objectKey: string, userId = "anonymous", preferredMode?: "local-basic") {
    const input = await this.storage.get(objectKey);
    const outputKey = this.objectKey(userId, `${randomUUID()}-cutout.png`);

    // V28: aynı kaynak + segmentasyon sürümü için doğrulanmış kesimi tekrar üretme;
    // ücretli/kotalı sağlayıcı çağrısını tekrarlama. Yerel modlar (preferredMode)
    // zaten deterministik ve ücretsiz olduğundan cache'lenmez.
    const localCutoutRequested = preferredMode && this.config.NODE_ENV !== "production" && this.config.BACKGROUND_REMOVAL_MODE !== "auto";
    const cacheKey = localCutoutRequested
      ? undefined
      : `system/cutouts/${SEGMENTATION_VERSION}-${createHash("sha256").update(input).digest("hex")}.png`;
    if (cacheKey) {
      try {
        const cached = await this.storage.get(cacheKey);
        await this.storage.put(outputKey, cached, "image/png");
        const shape = await this.shapeAnalysis.analyze(cached);
        return { objectKey: outputKey, mode: "removebg" as const, qualityNotice: undefined, freeCorrectionSuggested: shape.isPlanar };
      } catch {
        // cache miss — sağlayıcıyı çağır.
      }
    }

    const result = await this.backgroundRemoval.remove(input, objectKey, preferredMode);
    if (cacheKey && result.mode === "removebg") {
      await this.storage.put(cacheKey, result.buffer, "image/png").catch(() => undefined);
    }
    await this.storage.put(outputKey, result.buffer, "image/png");
    const shape = await this.shapeAnalysis.analyze(result.buffer);
    return { objectKey: outputKey, mode: result.mode, qualityNotice: result.qualityNotice, freeCorrectionSuggested: shape.isPlanar };
  }

  /** Kullanıcıya gösterilen nihai saf-beyaz sonuç; dahili şeffaf kesim hattından ayrıdır. */
  async createAiWhiteBackground(objectKey: string, userId = "anonymous") {
    const input = await this.storage.get(objectKey);
    const reservation = await this.budget.reserve("openai", "background_white_low", GPT_IMAGE_2_LOW_BACKGROUND_ESTIMATED_USD);
    if (!reservation.reserved) {
      throw new BudgetExceededError(`Günlük yapay zekâ bütçesi doldu (openai/gpt-image-2 low için ~$${GPT_IMAGE_2_LOW_BACKGROUND_ESTIMATED_USD} rezerve edilemedi).`);
    }
    let providerCharged = false;
    try {
      const output = await this.sceneGeneration.whiteBackgroundEdit(input);
      providerCharged = true;
      if (reservation.reservationId) await this.budget.settle(reservation.reservationId, GPT_IMAGE_2_LOW_BACKGROUND_ESTIMATED_USD);
      const outputKey = this.objectKey(userId, `${randomUUID()}-white-background.png`);
      await this.putGeneratedOutput(outputKey, output, "image/png");
      return {
        objectKey: outputKey,
        mode: "openai:white-background" as const,
        provider: "openai" as const,
        model: "gpt-image-2" as const,
        quality: "low" as const,
        qualityNotice: "GPT Image 2 · Düşük maliyetli saf beyaz fon"
      };
    } catch (error) {
      // Sağlayıcı çıktı ürettiyse gerçek maliyet oluşmuştur; sonraki R2 hatasında
      // rezervasyonu geri salıp günlük harcamayı olduğundan az göstermeyiz.
      if (!providerCharged && reservation.reservationId) await this.budget.release(reservation.reservationId);
      throw error;
    }
  }

  async fixPerspective(objectKey: string, corners: PerspectivePoint[], userId = "anonymous") {
    const input = await this.storage.get(objectKey);
    const corrected = await this.perspectiveCorrection.correct(input, corners);
    const outputKey = this.objectKey(userId, `${randomUUID()}-perspective.png`);
    await this.storage.put(outputKey, corrected.buffer, "image/png");
    const quality = await this.imageQuality.analyze(corrected.buffer);
    return { objectKey: outputKey, width: corrected.width, height: corrected.height, quality };
  }

  async analyzeStoredObject(objectKey: string) {
    return this.imageQuality.analyze(await this.storage.get(objectKey));
  }

  /**
   * Q02: "Gerçek hayatta gör" modlarında ücretli çağrıdan ÖNCE giriş kalite kapısı ve
   * hedef-bölge sözleşmesini uygular. Reddedilirse `InputGateError` fırlatır (route
   * bunu kredi düşmeden döndürür); geçerse doğrulanmış hedef döner.
   */
  async assertVisualizationInputReady(
    itemObjectKey: string,
    mode: VisualizationMode,
    subtype: VisualizationSubtype,
    target: PlacementTarget | undefined,
    language: "tr" | "en" = "tr"
  ) {
    const itemPhoto = await this.storage.get(itemObjectKey);
    return this.inputGate.assertVisualizationReady(itemPhoto, mode, subtype, target, language);
  }

  clothingTryOnMode() {
    return this.config.CLOTHING_TRYON_MODE;
  }

  /**
   * Q05: Kıyafet Deneme ücretli çağrısından ÖNCE — çoklu kişi / kişi yok / yanlış giysi
   * tipi / eksik beden ücretli çağrıdan önce reddedilir. Vision yoksa kapı uygulanmaz
   * (geçişe izin) ama sonuç yine Beta.
   */
  async assertClothingTryOnReady(personObjectKey: string, garmentObjectKey: string, subtype: VisualizationSubtype, language: "tr" | "en" = "tr") {
    if (!this.productIdentity.assessTryOnInput) return;
    const [person, garment] = await Promise.all([this.storage.get(personObjectKey), this.storage.get(garmentObjectKey)]);
    const result = await this.productIdentity.assessTryOnInput(person, garment, subtype);
    if (!result.available) return;
    const pick = (tr: string, en: string) => (language === "tr" ? tr : en);
    if (result.personCount === 0) {
      throw new InputGateError(pick("Fotoğrafta bir kişi görünmüyor.", "No person is visible in the photo."), 422, "TRYON_NO_PERSON");
    }
    if (result.personCount > 1) {
      throw new InputGateError(pick("Fotoğrafta birden fazla kişi var; tek kişilik bir fotoğraf kullanın.", "The photo has more than one person; use a photo with a single person."), 422, "TRYON_MULTIPLE_PEOPLE");
    }
    if (!result.garmentMatchesSubtype) {
      throw new InputGateError(pick("İkinci fotoğraf seçilen kıyafet tipiyle eşleşmiyor.", "The second photo does not match the selected garment type."), 422, "TRYON_WRONG_GARMENT_TYPE");
    }
    if ((subtype === "dress" || subtype === "outerwear") && !result.fullBodyVisible) {
      throw new InputGateError(pick("Elbise/dış giyim önizlemesi için kişinin tamamı kadraja girmeli.", "The full person must be in frame for a dress or outerwear preview."), 422, "TRYON_BODY_NOT_FULLY_VISIBLE");
    }
    if (!result.targetAreaVisible) {
      throw new InputGateError(pick("Kıyafetin giyileceği bölge fotoğrafta net görünmüyor.", "The area where the garment would be worn is not clearly visible."), 422, "TRYON_TARGET_AREA_HIDDEN");
    }
  }

  async adjust(objectKey: string, userId: string, options: { brightness: number; saturation: number; warmth: number; sharpness: number }) {
    const input = await this.storage.get(objectKey);
    const outputKey = this.objectKey(userId, `${randomUUID()}-edited.jpg`);
    const warmthShift = options.warmth * 0.08;
    let pipeline = sharp(input).rotate().modulate({
      brightness: options.brightness,
      saturation: options.saturation
    }).recomb([
      [1 + warmthShift, 0, 0],
      [0, 1, 0],
      [0, 0, 1 - warmthShift]
    ]);
    if (options.sharpness > 0) pipeline = pipeline.sharpen({ sigma: Math.max(0.3, options.sharpness) });
    const output = await pipeline.jpeg({ quality: 92, chromaSubsampling: "4:4:4" }).toBuffer();
    await this.storage.put(outputKey, output, "image/jpeg");
    return { objectKey: outputKey };
  }

  async exportSizes(objectKey: string, userId: string, presets: ExportPreset[]) {
    const input = await this.storage.get(objectKey);
    const outputs: { preset: ExportPreset; objectKey: string; width: number; height: number }[] = [];
    // Render Free'de aynı anda birkaç büyük Sharp decode işlemi OOM'a yol açabildiği için sıralı çalışır.
    for (const preset of presets) {
      const dimensions = exportPresets[preset];
      const outputKey = this.objectKey(userId, `${randomUUID()}-${preset}.jpg`);
      const output = await sharp(input).rotate().resize(dimensions.width, dimensions.height, {
        fit: "contain",
        background: "#ffffff",
        withoutEnlargement: false
      }).jpeg({ quality: 91, chromaSubsampling: "4:4:4" }).toBuffer();
      await this.storage.put(outputKey, output, "image/jpeg");
      outputs.push({ preset, objectKey: outputKey, width: dimensions.width, height: dimensions.height });
    }
    return outputs;
  }

  async addTextWatermark(objectKey: string, userId: string, options: { text: string; opacity: number; position: WatermarkPosition }) {
    const input = await this.storage.get(objectKey);
    const metadata = await sharp(input).metadata();
    const width = metadata.width ?? 1200;
    const fontSize = Math.max(28, Math.round(width * 0.045));
    const safeText = escapeXml(options.text);
    const overlay = Buffer.from(`<svg width="${Math.max(320, Math.round(width * 0.65))}" height="${fontSize * 2}"><style>.w{fill:white;font:bold ${fontSize}px sans-serif;paint-order:stroke;stroke:#000;stroke-width:${Math.max(2, Math.round(fontSize * 0.06))}px;stroke-opacity:.35}</style><text x="50%" y="62%" text-anchor="middle" class="w" opacity="${options.opacity}">${safeText}</text></svg>`);
    const outputKey = this.objectKey(userId, `${randomUUID()}-watermarked.png`);
    const output = await sharp(input).rotate().composite([{ input: overlay, gravity: options.position }]).png().toBuffer();
    await this.storage.put(outputKey, output, "image/png");
    return { objectKey: outputKey };
  }

  async compose(objectKey: string, sceneId: SceneId, userId = "anonymous", strategy: CompositionStrategy = "hybrid", referenceObjectKeys: string[] = [], jobId?: string) {
    const input = await this.storage.get(objectKey);
    const activeMode = this.sceneGeneration.activeMode();
    if (activeMode !== "local" && (strategy === "perspective" || activeMode === "openai")) {
      // Professional mode uses the original multi-angle photos. The cutout is only
      // a fallback for older clients and must not replace richer identity references.
      // V01: bu dal her koşulda (IMAGE_COMPOSITION_MODE=openai dahil) composeProfessional
      // ile aynı kimlik koruma hattından geçer — sağlayıcı ayarı güvenlik rotasını atlayamaz.
      const sourceKeys = referenceObjectKeys.length > 0 ? referenceObjectKeys.slice(0, 3) : [objectKey];
      const guarded = await this.generateWithIdentityGuard(sourceKeys, sceneId, "auto", jobId);
      if (guarded.kind === "identity_preserved") {
        return this.composeIdentityPreserved(guarded.sourceKey, sceneId, userId, guarded.reasons);
      }
      const outputKey = this.objectKey(userId, `${randomUUID()}-${sceneId}-ai.png`);
      await this.putGeneratedOutput(outputKey, guarded.buffer, "image/png");
      return {
        objectKey: outputKey, mode: "openai" as const, provider: "openai" as const, model: "gpt-image-2", quality: "medium" as const,
        qualityNotice: `Kimlik kontrolü geçti: %${Math.round(guarded.identityScore)}.`, identityScore: guarded.identityScore
      };
    }

    if (activeMode === "hybrid") {
      return this.composeIdentityPreserved(objectKey, sceneId, userId, []);
    }

    const outputKey = this.objectKey(userId, `${randomUUID()}-${sceneId}.jpg`);
    const output = await this.composeLocally(input, sceneId);
    await this.storage.put(outputKey, output, "image/jpeg");
    return { objectKey: outputKey, mode: "local" as const };
  }

  async composeProfessional(objectKey: string, sceneId: SceneId, userId = "anonymous", referenceObjectKeys: string[] = [], category = "auto", jobId?: string, quality: OpenAiQuality = "medium") {
    const sourceKeys = referenceObjectKeys.length > 0 ? referenceObjectKeys.slice(0, 3) : [objectKey];
    // Professional Reshoot must remain a real GPT image edit. Risk assessment still
    // strengthens post-generation identity validation, but must not silently turn
    // this paid mode into the pixel-composite "Kimliği Koru" route.
    const guarded = await this.generateWithIdentityGuard(sourceKeys, sceneId, category, jobId, quality, true);
    if (guarded.kind === "identity_preserved") {
      // Q04: cam/yazı/logo kritik ürün Kimliği Koru'ya yönlendirildi.
      const preserved = await this.composeIdentityPreserved(guarded.sourceKey, sceneId, userId, guarded.reasons, quality);
      return { ...preserved, route: "identity_preserved", routeVersion: ROUTE_TABLE_VERSION, attempts: 0 as const };
    }
    const outputKey = this.objectKey(userId, `${randomUUID()}-${sceneId}-identity-checked.png`);
    await this.putGeneratedOutput(outputKey, guarded.buffer, "image/png");
    return {
      objectKey: outputKey,
      mode: "openai" as const,
      provider: "openai" as const,
      model: "gpt-image-2",
      quality,
      route: "professional_reshoot",
      routeVersion: ROUTE_TABLE_VERSION,
      attempts: guarded.generationAttempts,
      qualityNotice: `GPT Image 2 · Orta kalite · Kimlik eşleşmesi %${Math.round(guarded.identityScore)}`,
      identityScore: guarded.identityScore
    };
  }

  /**
   * V01/V03 ortak kimlik-koruma hattı: `compose()`'un üretken dalı ve `composeProfessional`
   * BUNU çağırır — sağlayıcı ayarı (`IMAGE_COMPOSITION_MODE=openai` dahil) bu kontrolü atlayamaz.
   * En fazla 2 ücretli üretim + karşılaştırma denemesi yapar (bkz. logIdentityCheck).
   */
  private async generateWithIdentityGuard(sourceKeys: string[], sceneId: SceneId, category: string, jobId?: string, quality: OpenAiQuality = "medium", forceGenerative = false): Promise<
    | { kind: "identity_preserved"; sourceKey: string; reasons: string[]; generationAttempts: number }
    | { kind: "generated"; buffer: Buffer; identityScore: number; generationAttempts: number }
  > {
    const references: Buffer[] = [];
    for (const key of sourceKeys) references.push(await this.storage.get(key));

    const assessment = await this.productIdentity.assess(references, category);
    // Q04: Profesyonel Yeniden Çekim'de bile cam/şeffaf ambalaj/kritik yazı-logo ürünü
    // Q03 (Kimliği Koru) rotasına gider — ama yalnız risk analizi GERÇEKTEN çalıştıysa
    // (confident). Vision flaky ise professional degrade olmasın.
    const criticalForcesPreserve = assessment.confident !== false && (assessment.transparentOrGlass || assessment.criticalTextOrLogo);
    if ((!forceGenerative && assessment.route === "identity_preserved") || (forceGenerative && criticalForcesPreserve) || !this.productIdentity.available()) {
      logIdentityCheck({ jobId, route: "identity_preserved", attempts: 0, reasons: assessment.reasons, outcome: "identity_preserved_route" });
      return { kind: "identity_preserved", sourceKey: sourceKeys[0]!, reasons: assessment.reasons, generationAttempts: 0 };
    }

    // Q04: yakın-kopya referanslar açı kilidini AÇMAZ — gerçek açı değişimi ancak
    // birbirinden yeterince farklı 2+ referansla desteklenir.
    const distinctReferences = await distinctReferenceCount(references);
    const anglePolicy = distinctReferences >= 2 ? "reference_supported" as const : "locked" as const;
    let attempts: 1 | 2 = 1;
    let generated = await this.generateProfessionalWithBudget(references, sceneId, { anglePolicy, quality });
    let comparison = await this.productIdentity.compare(references, generated, assessment.criticalTextOrLogo);
    this.assertIdentityEvaluation(comparison);
    if (!comparison.passed) {
      attempts = 2;
      generated = await this.generateProfessionalWithBudget(references, sceneId, {
        anglePolicy,
        quality,
        strictRetry: true,
        identityFeedback: comparison.reasons
      });
      comparison = await this.productIdentity.compare(references, generated, assessment.criticalTextOrLogo);
      this.assertIdentityEvaluation(comparison);
    }

    if (!comparison.passed) {
      // Hakan kararı: otomatik kimlik karşılaştırması ikinci denemede de başarısız olursa
      // sonucu göstermek yerine krediyi iade et — eski "Kimliği Koru'ya sessiz düş" davranışı kaldırıldı.
      logIdentityCheck({ jobId, route: assessment.route, attempts, identityScore: comparison.overallScore, reasons: comparison.reasons, outcome: "rejected" });
      throw new IdentityValidationError("Ürün kimliği yeterince korunamadı; sonuç gösterilmedi ve kredi iade edildi.");
    }

    logIdentityCheck({ jobId, route: assessment.route, attempts, identityScore: comparison.overallScore, outcome: "generated" });
    return { kind: "generated", buffer: generated, identityScore: comparison.overallScore, generationAttempts: attempts };
  }

  /**
   * V05: `sceneGeneration.generate()` her çağrısından ÖNCE atomik bütçe rezervasyonu yapar;
   * kapak dolmuşsa üretim hiç başlamadan `BudgetExceededError` fırlatır (para hiç harcanmaz).
   * Çağrı başarılı olunca rezervasyonu tahmini tutarla uzlaştırır (sağlayıcıdan gerçek kullanım
   * geri gelmiyor — bu yüzden "gerçek kullanım" şimdilik tahminin kendisi; ölçüm netleşince
   * sağlayıcı yanıtındaki gerçek maliyetle uzlaştırma bir sonraki iyileştirme).
   */
  private async generateWithBudget(references: Buffer[], sceneId: SceneId, options: Parameters<SceneGenerationService["generate"]>[2], operation: string) {
    const estimate = this.sceneGeneration.estimateGenerationCostUsd(references.length);
    const reservation = await this.budget.reserve(estimate.provider, operation, estimate.usd);
    if (!reservation.reserved) {
      throw new BudgetExceededError(`Günlük yapay zekâ bütçesi doldu (${estimate.provider}/${estimate.model} için ~$${estimate.usd} rezerve edilemedi).`);
    }
    try {
      const result = await this.sceneGeneration.generate(references, sceneId, options);
      if (reservation.reservationId) await this.budget.settle(reservation.reservationId, estimate.usd);
      return result;
    } catch (error) {
      if (reservation.reservationId) await this.budget.release(reservation.reservationId);
      throw error;
    }
  }

  /** "Profesyonel Yeniden Çekim" için generateWithBudget'ın gpt-image-2'ye sabitlenmiş karşılığı. */
  private async generateProfessionalWithBudget(references: Buffer[], sceneId: SceneId, options: Parameters<SceneGenerationService["professionalReshootGenerate"]>[2]) {
    const reservation = await this.budget.reserve("openai", "professional_reshoot", GPT_IMAGE_2_ESTIMATED_USD);
    if (!reservation.reserved) {
      throw new BudgetExceededError(`Günlük yapay zekâ bütçesi doldu (openai/gpt-image-2 için ~$${GPT_IMAGE_2_ESTIMATED_USD} rezerve edilemedi).`);
    }
    try {
      const result = await this.sceneGeneration.professionalReshootGenerate(references, sceneId, options);
      if (reservation.reservationId) await this.budget.settle(reservation.reservationId, GPT_IMAGE_2_ESTIMATED_USD);
      return result;
    } catch (error) {
      if (reservation.reservationId) await this.budget.release(reservation.reservationId);
      throw error;
    }
  }

  /**
   * V03: bir sağlayıcı üretimi (ücretli) başarıyla tamamlandıktan SONRA depolama yazımı geçici
   * olarak başarısız olursa (ör. R2 500), üretilmiş görseli kaybedip worker'ın tüm işi — ve
   * dolayısıyla ücretli üretimi — baştan tekrarlamasına gerek kalmasın diye kısa, sınırlı retry.
   * Sadece sağlayıcı çıktısı için kullanılır; ücretsiz ara adımlar (kesim, hibrit kompozit) etkilenmez.
   */
  private async putGeneratedOutput(key: string, body: Buffer, contentType: string, attempts = 3) {
    let lastError: unknown;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        await this.storage.put(key, body, contentType);
        return;
      } catch (error) {
        lastError = error;
        if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
      }
    }
    throw lastError;
  }

  /** V05: composeAngleVariant için generateWithBudget'ın generateAngleVariant karşılığı. */
  private async generateAngleVariantWithBudget(hero: Buffer, sceneId: SceneId, angleVariant: AngleVariant, feedback: string[], references: Buffer[]) {
    const estimate = this.sceneGeneration.estimateGenerationCostUsd(references.length);
    const reservation = await this.budget.reserve(estimate.provider, "angle_variant", estimate.usd);
    if (!reservation.reserved) {
      throw new BudgetExceededError(`Günlük yapay zekâ bütçesi doldu (${estimate.provider}/${estimate.model} için ~$${estimate.usd} rezerve edilemedi).`);
    }
    try {
      const result = await this.sceneGeneration.generateAngleVariant(hero, sceneId, angleVariant, feedback, references);
      if (reservation.reservationId) await this.budget.settle(reservation.reservationId, estimate.usd);
      return result;
    } catch (error) {
      if (reservation.reservationId) await this.budget.release(reservation.reservationId);
      throw error;
    }
  }

  /** Generates an alternate camera angle from an existing AI hero image (see compose(strategy: "perspective")). */
  async composeAngleVariant(heroObjectKey: string, sceneId: SceneId, angleVariant: AngleVariant, userId = "anonymous", referenceObjectKeys: string[] = [], jobId?: string) {
    if (angleVariant !== "close_up" && referenceObjectKeys.length < 2) {
      throw new Error("Gerçek açı değişimi için aynı ürünün en az 2 referans fotoğrafı gerekir.");
    }
    const hero = await this.storage.get(heroObjectKey);
    const references: Buffer[] = [];
    for (const key of referenceObjectKeys.slice(0, 3)) references.push(await this.storage.get(key));
    // Q04: aynı/yakın kopya iki foto gerçek açı değişimini kanıtlamaz.
    if (angleVariant !== "close_up" && (await distinctReferenceCount(references)) < 2) {
      throw new Error("Gönderilen referanslar birbirinin yakın kopyası; gerçek açı değişimi için ürünün farklı açılardan 2–3 fotoğrafını yükleyin.");
    }
    const identityReferences = references.length > 0 ? references : [hero];
    const assessment = await this.productIdentity.assess(identityReferences);
    let attempts: 1 | 2 = 1;
    let generated = await this.generateAngleVariantWithBudget(hero, sceneId, angleVariant, [], references);
    let comparison = await this.productIdentity.compare(identityReferences, generated, assessment.criticalTextOrLogo);
    this.assertIdentityEvaluation(comparison);
    if (!comparison.passed) {
      attempts = 2;
      generated = await this.generateAngleVariantWithBudget(hero, sceneId, angleVariant, comparison.reasons, references);
      comparison = await this.productIdentity.compare(identityReferences, generated, assessment.criticalTextOrLogo);
      this.assertIdentityEvaluation(comparison);
    }
    if (!comparison.passed) {
      logIdentityCheck({ jobId, route: "generative", attempts, identityScore: comparison.overallScore, outcome: "rejected" });
      throw new IdentityValidationError("Ek açı ürün kimliğini yeterince koruyamadı; sonuç gösterilmedi ve kredi iade edildi.");
    }
    logIdentityCheck({ jobId, route: "generative", attempts, identityScore: comparison.overallScore, outcome: "generated" });
    const outputKey = this.objectKey(userId, `${randomUUID()}-${sceneId}-${angleVariant}.png`);
    await this.putGeneratedOutput(outputKey, generated, "image/png");
    return { objectKey: outputKey, mode: "openai" as const, qualityNotice: `Kimlik kontrolü geçti: %${Math.round(comparison.overallScore)}.` };
  }

  /**
   * V26/V31: "Gerçek hayatta gör". Bütün modlar gpt-image-2 Images Edit (kıyafet → beta hattı,
   * takı/ev/araç → yerleştirme önizlemesi). Sonuç yayımlanmadan önce ürün kimliği referansla
   * karşılaştırılır; kritik sapmada en fazla bir kontrollü retry, sonra IdentityValidationError → job-worker krediyi iade eder.
   */
  async visualize(itemObjectKey: string, contextObjectKey: string, mode: VisualizationMode, subtype: VisualizationSubtype, userId = "anonymous", jobId?: string, target?: PlacementTarget) {
    // Fetch sequentially so two full-size R2 responses never peak in memory together.
    const item = await this.storage.get(itemObjectKey);
    const context = await this.storage.get(contextObjectKey);
    const route = resolveRoute(routeForVisualization(mode));

    const runOnce = async (identityFeedback: string[] = []) => {
      const reservation = await this.budget.reserve(route.provider, `visualize:${mode}`, estimateRouteCostUsd(route, 2));
      if (!reservation.reserved) {
        throw new BudgetExceededError(`Günlük yapay zekâ bütçesi doldu (${route.provider}/${route.model} rezerve edilemedi).`);
      }
      try {
        const buffer = await this.sceneGeneration.visualize(item, context, mode, subtype, identityFeedback, target);
        if (reservation.reservationId) await this.budget.settle(reservation.reservationId, estimateRouteCostUsd(route, 2));
        return buffer;
      } catch (error) {
        if (reservation.reservationId) await this.budget.release(reservation.reservationId);
        throw error;
      }
    };

    let attempts: 1 | 2 = 1;
    let generated = await runOnce();
    if (this.productIdentity.available()) {
      const comparisonContext = { mode, subtype, contextImage: context };
      let comparison = await this.productIdentity.compare([item], generated, true, comparisonContext);
      this.assertIdentityEvaluation(comparison);
      if (!comparison.passed) {
        attempts = 2;
        generated = await runOnce(comparison.reasons);
        comparison = await this.productIdentity.compare([item], generated, true, comparisonContext);
        this.assertIdentityEvaluation(comparison);
      }
      if (!comparison.passed) {
        logIdentityCheck({ jobId, route: "generative", attempts, identityScore: comparison.overallScore, contextScore: comparison.contextScore, placementScore: comparison.placementScore, reasons: comparison.reasons, outcome: "rejected" });
        throw new IdentityValidationError(`${mode} önizlemesinde ürün yeterince korunamadı; sonuç gösterilmedi ve kredi iade edildi.`);
      }
      logIdentityCheck({ jobId, route: "generative", attempts, identityScore: comparison.overallScore, contextScore: comparison.contextScore, placementScore: comparison.placementScore, outcome: "generated" });
    }

    const outputKey = this.objectKey(userId, `${randomUUID()}-visualize-${mode}-${subtype}.png`);
    await this.putGeneratedOutput(outputKey, generated, "image/png");
    return {
      objectKey: outputKey,
      mode: route.provider,
      provider: route.provider,
      model: route.model,
      route: route.key,
      routeVersion: ROUTE_TABLE_VERSION,
      qualityNotice: route.beta ? "Kıyafet deneme beta: gerçek beden/ölçü garantisi değil, görsel önizleme." : undefined
    };
  }

  private async composeLocally(input: Buffer, sceneId: SceneId) {
    const product = await sharp(input)
      .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 8 })
      .resize(680, 680, { fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
    const meta = await sharp(product).metadata();
    const left = Math.round((1200 - (meta.width ?? 680)) / 2);
    const top = Math.round(650 - (meta.height ?? 680) / 2);
    const shadow = Buffer.from(`<svg width="700" height="160"><defs><filter id="b"><feGaussianBlur stdDeviation="28"/></filter></defs><ellipse cx="350" cy="80" rx="260" ry="45" fill="#000" opacity=".22" filter="url(#b)"/></svg>`);
    return sharp(Buffer.from(sceneBackgrounds[sceneId]))
      .composite([
        { input: shadow, left: 250, top: 850 },
        { input: product, left, top: Math.max(120, top) }
      ])
      .jpeg({ quality: 90 })
      .toBuffer();
  }

  private assertIdentityEvaluation(comparison: { evaluationAvailable?: boolean }) {
    if (comparison.evaluationAvailable === false) {
      throw new IdentityValidationError("Sonucun kimlik kontrolü tamamlanamadı; yeniden üretim yapılmadı ve kredi iade edildi.");
    }
  }

  /**
   * "Kimliği Koru": ürün pikselleri hiçbir AI çağrısına girmez, yalnız arka plan gpt-image-2 ile
   * üretilip (`hybridBackground`) yerelde (Sharp) kompoze edilir — açı/geometri/logo yapı gereği
   * asla değişmez. Bu yüzden LLM kimlik karşılaştırması gerekmez (karşılaştırılacak bir "sürüklenme"
   * fiziksel olarak mümkün değil); metadata yine de provider/model/kalite kaydeder.
   */
  private async composeIdentityPreserved(sourceObjectKey: string, sceneId: SceneId, userId: string, reasons: string[], quality: OpenAiQuality = "medium") {
    const source = await this.storage.get(sourceObjectKey);
    const metadata = await sharp(source).metadata();
    let cutout = source;
    let cutoutObjectKey: string | undefined;
    // An RGBA screenshot can be completely opaque; merely having an alpha channel
    // does not prove the background has been removed.
    const hasTransparency = metadata.hasAlpha && (await sharp(source).stats()).channels.at(-1)!.min < 250;
    if (!hasTransparency) {
      // Q03: doğrulanmış alfa kesimi. Segmentasyon sağlayıcısı varsa yalnız onun
      // (assertCutoutQuality'den geçen) çıktısını kullan; kesim başarısızsa hata
      // yukarı fırlar (worker kredi iade eder) — ASLA üretken fallback yok.
      const removed = this.backgroundRemoval.supportsAlphaCutout()
        ? await this.createTransparentCutout(sourceObjectKey, userId)
        : await this.removeBackground(sourceObjectKey, userId);
      cutoutObjectKey = removed.objectKey;
      cutout = await this.storage.get(removed.objectKey);
    }
    const background = await this.hybridBackground(sceneId, quality);
    const output = await this.hybridComposition.compose(cutout, background, sceneId);
    const outputKey = this.objectKey(userId, `${randomUUID()}-${sceneId}-identity-preserved.png`);
    await this.storage.put(outputKey, output, "image/png");
    return {
      objectKey: outputKey,
      mode: "hybrid" as const,
      provider: sceneId === "white_studio" ? "local" as const : "openai" as const,
      model: sceneId === "white_studio" ? undefined : "gpt-image-2",
      quality: sceneId === "white_studio" ? undefined : quality,
      intermediateObjectKey: cutoutObjectKey,
      qualityNotice: reasons.filter(Boolean).slice(0, 3).join(" ") || "Ürün pikselleri Kimliği Koru yöntemiyle korundu."
    };
  }

  /**
   * "Kimliği Koru" sahnesi. Ürün pikselleri bu çağrıya hiç girmez — yalnızca boş ortam üretilir,
   * çağıran onu lokal olarak (Sharp ile) ürünün üzerine kompoze eder. HER ZAMAN gpt-image-2
   * `quality=medium` kullanır (`identityLockScene`); başka modele düşmez.
   */
  private async hybridBackground(sceneId: SceneId, quality: OpenAiQuality = "medium") {
    if (sceneId === "white_studio") {
      return sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#ffffff" } }).png().toBuffer();
    }
    const cacheKey = `system/scenes/identity-lock-v2-gpt-image-2-${quality}-${sceneId}.png`;
    try {
      return await this.storage.get(cacheKey);
    } catch {
      const pending = this.backgroundRequests.get(sceneId);
      if (pending) return pending;
      const request = this.sceneGeneration.identityLockScene(sceneId, quality).then(async (background) => {
        await this.storage.put(cacheKey, background, "image/png");
        return background;
      }).finally(() => this.backgroundRequests.delete(sceneId));
      this.backgroundRequests.set(sceneId, request);
      return request;
    }
  }

  publicUrl(objectKey: string) {
    return this.storage.signedGetUrl(objectKey);
  }

  async delete(objectKey: string) {
    await this.storage.delete(objectKey);
  }

  private objectKey(userId: string, fileName: string) {
    const safeUserId = userId.replace(/[^a-zA-Z0-9-]/g, "");
    return `users/${safeUserId}/${fileName}`;
  }
}

function escapeXml(value: string) {
  return value.replace(/[<>&"']/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[character] ?? character);
}
