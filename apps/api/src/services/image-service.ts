import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { AppConfig } from "../config.js";
import type { SceneId } from "../domain.js";
import { BackgroundRemovalService } from "./background-removal-service.js";
import { SceneGenerationService } from "./scene-generation-service.js";
import { createObjectStorage, type ObjectStorage } from "./object-storage.js";

const sceneBackgrounds: Record<SceneId, string> = {
  white_studio: `<svg width="1200" height="1200"><defs><linearGradient id="g" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#eceff3"/></linearGradient></defs><rect width="1200" height="1200" fill="url(#g)"/></svg>`,
  wood_table: `<svg width="1200" height="1200"><defs><linearGradient id="g" y2="1"><stop stop-color="#efe3d2"/><stop offset=".62" stop-color="#e5d2b7"/><stop offset=".63" stop-color="#a9794f"/><stop offset="1" stop-color="#7a5032"/></linearGradient></defs><rect width="1200" height="1200" fill="url(#g)"/></svg>`,
  lifestyle_indoor: `<svg width="1200" height="1200"><defs><linearGradient id="g"><stop stop-color="#f3eadf"/><stop offset="1" stop-color="#d8e2d4"/></linearGradient><filter id="b"><feGaussianBlur stdDeviation="30"/></filter></defs><rect width="1200" height="1200" fill="url(#g)"/><circle cx="950" cy="250" r="150" fill="#8da786" opacity=".55" filter="url(#b)"/><rect x="100" y="760" width="1000" height="300" rx="60" fill="#d0bda6" opacity=".75"/></svg>`,
  outdoor: `<svg width="1200" height="1200"><defs><linearGradient id="g" y2="1"><stop stop-color="#bfe3ff"/><stop offset=".55" stop-color="#eaf7ff"/><stop offset=".56" stop-color="#a8cc83"/><stop offset="1" stop-color="#648d52"/></linearGradient><filter id="b"><feGaussianBlur stdDeviation="20"/></filter></defs><rect width="1200" height="1200" fill="url(#g)"/><circle cx="180" cy="180" r="90" fill="#fff4b3" opacity=".85" filter="url(#b)"/></svg>`
};

export class ImageService {
  private readonly backgroundRemoval: BackgroundRemovalService;
  private readonly sceneGeneration: SceneGenerationService;
  private readonly storage: ObjectStorage;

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
    const normalizedExtension = metadata.format === "jpeg" ? "jpg" : metadata.format === "heif" ? "heic" : metadata.format;
    const requestedExtension = extension.replace(/[^a-z0-9]/gi, "").toLowerCase();
    const finalExtension = normalizedExtension || requestedExtension || "jpg";
    const objectKey = this.objectKey(userId, `${randomUUID()}.${finalExtension}`);
    await this.storage.put(objectKey, buffer, finalExtension === "png" ? "image/png" : finalExtension === "webp" ? "image/webp" : finalExtension === "heic" ? "image/heic" : "image/jpeg");
    return objectKey;
  }

  async removeBackground(objectKey: string, userId = "anonymous") {
    const input = await this.storage.get(objectKey);
    const outputKey = this.objectKey(userId, `${randomUUID()}-cutout.png`);
    const result = await this.backgroundRemoval.remove(input, objectKey);
    await this.storage.put(outputKey, result.buffer, "image/png");
    return { objectKey: outputKey, mode: result.mode, qualityNotice: result.qualityNotice };
  }

  async compose(objectKey: string, sceneId: SceneId, userId = "anonymous") {
    const input = await this.storage.get(objectKey);
    if (this.sceneGeneration.activeMode() === "openai") {
      const generated = await this.sceneGeneration.generate(input, sceneId);
      const outputKey = this.objectKey(userId, `${randomUUID()}-${sceneId}-ai.png`);
      await this.storage.put(outputKey, generated, "image/png");
      return { objectKey: outputKey, mode: "openai" as const };
    }

    const outputKey = this.objectKey(userId, `${randomUUID()}-${sceneId}.jpg`);
    const output = await this.composeLocally(input, sceneId);
    await this.storage.put(outputKey, output, "image/jpeg");
    return { objectKey: outputKey, mode: "local" as const };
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
