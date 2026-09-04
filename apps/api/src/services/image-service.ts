import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { AppConfig } from "../config.js";
import type { AngleVariant, CompositionStrategy, SceneId, VisualizationMode, VisualizationSubtype } from "../domain.js";
import { BackgroundRemovalService } from "./background-removal-service.js";
import { HybridCompositionService } from "./hybrid-composition-service.js";
import { ImageQualityService } from "./image-quality-service.js";
import { PerspectiveCorrectionService, type PerspectivePoint } from "./perspective-correction-service.js";
import { SceneGenerationService } from "./scene-generation-service.js";
import { ShapeAnalysisService } from "./shape-analysis-service.js";
import { createObjectStorage, type ObjectStorage } from "./object-storage.js";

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
  private readonly storage: ObjectStorage;
  private readonly backgroundRequests = new Map<SceneId, Promise<Buffer>>();

  constructor(
    private readonly config: AppConfig,
    backgroundRemoval?: BackgroundRemovalService,
    sceneGeneration?: SceneGenerationService,
    storage?: ObjectStorage
  ) {
    this.backgroundRemoval = backgroundRemoval ?? new BackgroundRemovalService(config);
    this.sceneGeneration = sceneGeneration ?? new SceneGenerationService(config);
    this.storage = storage ?? createObjectStorage(config);
  }

  backgroundRemovalMode() {
    return this.backgroundRemoval.activeMode();
  }

  compositionMode() {
    return this.sceneGeneration.activeMode();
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

  async removeBackground(objectKey: string, userId = "anonymous", preferredMode?: "local-basic") {
    const input = await this.storage.get(objectKey);
    const outputKey = this.objectKey(userId, `${randomUUID()}-cutout.png`);
    const result = await this.backgroundRemoval.remove(input, objectKey, preferredMode);
    await this.storage.put(outputKey, result.buffer, "image/png");
    const shape = await this.shapeAnalysis.analyze(result.buffer);
    return { objectKey: outputKey, mode: result.mode, qualityNotice: result.qualityNotice, freeCorrectionSuggested: shape.isPlanar };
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

  async compose(objectKey: string, sceneId: SceneId, userId = "anonymous", strategy: CompositionStrategy = "hybrid", referenceObjectKeys: string[] = []) {
    const input = await this.storage.get(objectKey);
    const activeMode = this.sceneGeneration.activeMode();
    if (activeMode !== "local" && (strategy === "perspective" || activeMode === "openai")) {
      // Professional mode uses the original multi-angle photos. The cutout is only
      // a fallback for older clients and must not replace richer identity references.
      const references: Buffer[] = [];
      if (referenceObjectKeys.length > 0) {
        // R2 downloads are intentionally sequential. Three large response buffers
        // arriving together can exceed the native-memory headroom on Render Free.
        for (const key of referenceObjectKeys.slice(0, 3)) references.push(await this.storage.get(key));
      } else {
        references.push(input);
      }
      const generated = await this.sceneGeneration.generate(references, sceneId);
      const outputKey = this.objectKey(userId, `${randomUUID()}-${sceneId}-ai.png`);
      await this.storage.put(outputKey, generated, "image/png");
      return { objectKey: outputKey, mode: "openai" as const };
    }

    if (activeMode === "hybrid") {
      const background = await this.hybridBackground(sceneId);
      const output = await this.hybridComposition.compose(input, background, sceneId);
      const outputKey = this.objectKey(userId, `${randomUUID()}-${sceneId}-hybrid.png`);
      await this.storage.put(outputKey, output, "image/png");
      return { objectKey: outputKey, mode: "hybrid" as const };
    }

    const outputKey = this.objectKey(userId, `${randomUUID()}-${sceneId}.jpg`);
    const output = await this.composeLocally(input, sceneId);
    await this.storage.put(outputKey, output, "image/jpeg");
    return { objectKey: outputKey, mode: "local" as const };
  }

  /** Generates an alternate camera angle from an existing AI hero image (see compose(strategy: "perspective")). */
  async composeAngleVariant(heroObjectKey: string, sceneId: SceneId, angleVariant: AngleVariant, userId = "anonymous") {
    const hero = await this.storage.get(heroObjectKey);
    const generated = await this.sceneGeneration.generateAngleVariant(hero, sceneId, angleVariant);
    const outputKey = this.objectKey(userId, `${randomUUID()}-${sceneId}-${angleVariant}.png`);
    await this.storage.put(outputKey, generated, "image/png");
    return { objectKey: outputKey, mode: "openai" as const };
  }

  async visualize(itemObjectKey: string, contextObjectKey: string, mode: VisualizationMode, subtype: VisualizationSubtype, userId = "anonymous") {
    // Fetch sequentially so two full-size R2 responses never peak in memory together.
    const item = await this.storage.get(itemObjectKey);
    const context = await this.storage.get(contextObjectKey);
    const generated = await this.sceneGeneration.visualize(item, context, mode, subtype);
    const outputKey = this.objectKey(userId, `${randomUUID()}-visualize-${mode}-${subtype}.png`);
    await this.storage.put(outputKey, generated, "image/png");
    return { objectKey: outputKey, mode: "openai" as const };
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

  private async hybridBackground(sceneId: SceneId) {
    if (sceneId === "white_studio") {
      return sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#ffffff" } }).png().toBuffer();
    }
    const providerModel = this.config.IMAGE_AI_PROVIDER === "azure-mai" || (
      this.config.IMAGE_AI_PROVIDER === "auto" &&
      this.config.AZURE_MAI_ENDPOINT &&
      this.config.AZURE_MAI_API_KEY &&
      this.config.AZURE_MAI_DEPLOYMENT
    )
      ? `azure-${this.config.AZURE_MAI_DEPLOYMENT}`
      : `openai-${this.config.OPENAI_IMAGE_MODEL}-${this.config.OPENAI_BACKGROUND_QUALITY}`;
    const cacheKey = `system/scenes/hybrid-v2-${providerModel}-${sceneId}.png`;
    try {
      return await this.storage.get(cacheKey);
    } catch {
      const pending = this.backgroundRequests.get(sceneId);
      if (pending) return pending;
      const request = this.sceneGeneration.generateBackground(sceneId).then(async (background) => {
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
