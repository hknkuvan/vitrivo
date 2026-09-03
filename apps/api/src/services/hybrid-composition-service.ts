import sharp from "sharp";
import type { SceneId } from "../domain.js";

const CANVAS_SIZE = 1024;

const placementByScene: Record<SceneId, { maxWidth: number; maxHeight: number; floorY: number; shadowOpacity: number }> = {
  white_studio: { maxWidth: 650, maxHeight: 650, floorY: 850, shadowOpacity: 0.24 },
  wood_table: { maxWidth: 620, maxHeight: 600, floorY: 825, shadowOpacity: 0.28 },
  lifestyle_indoor: { maxWidth: 630, maxHeight: 620, floorY: 850, shadowOpacity: 0.25 },
  outdoor: { maxWidth: 620, maxHeight: 600, floorY: 835, shadowOpacity: 0.22 }
};

/**
 * Keeps the original cut-out pixels intact and only places them on the generated
 * scene. This avoids the logo, label and texture mutations caused by a full AI edit.
 */
export class HybridCompositionService {
  async compose(productInput: Buffer, backgroundInput: Buffer, sceneId: SceneId) {
    const placement = placementByScene[sceneId];
    const product = await sharp(productInput)
      .rotate()
      .ensureAlpha()
      .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 6 })
      .resize(placement.maxWidth, placement.maxHeight, { fit: "inside", withoutEnlargement: false })
      .png()
      .toBuffer();

    const metadata = await sharp(product).metadata();
    const width = metadata.width ?? placement.maxWidth;
    const height = metadata.height ?? placement.maxHeight;
    const left = Math.max(0, Math.round((CANVAS_SIZE - width) / 2));
    const top = Math.max(50, Math.round(placement.floorY - height));
    const contactWidth = Math.max(120, Math.round(width * 0.76));
    const contactShadow = Buffer.from(
      `<svg width="${contactWidth}" height="86"><defs><filter id="wide"><feGaussianBlur stdDeviation="18"/></filter><filter id="contact"><feGaussianBlur stdDeviation="7"/></filter></defs><ellipse cx="${contactWidth / 2}" cy="42" rx="${contactWidth * 0.43}" ry="21" fill="#000" opacity="${placement.shadowOpacity * 0.48}" filter="url(#wide)"/><ellipse cx="${contactWidth / 2}" cy="38" rx="${contactWidth * 0.31}" ry="8" fill="#000" opacity="${placement.shadowOpacity * 0.72}" filter="url(#contact)"/></svg>`
    );

    // Marketplace-ready white means actual #FFFFFF, not a warm gradient or an
    // AI-generated studio. Keep the transparent cut-out internally so the same
    // product can still be placed into the other scenes.
    const background = sceneId === "white_studio"
      ? await sharp({ create: { width: CANVAS_SIZE, height: CANVAS_SIZE, channels: 3, background: "#ffffff" } }).png().toBuffer()
      : await sharp(backgroundInput)
        .rotate()
        .resize(CANVAS_SIZE, CANVAS_SIZE, { fit: "cover", position: "centre" })
        .removeAlpha()
        .png()
        .toBuffer();

    return sharp(background)
      .composite([
        { input: contactShadow, left: Math.round((CANVAS_SIZE - contactWidth) / 2), top: Math.min(938, placement.floorY - 42), blend: "over" },
        { input: product, left, top, blend: "over" }
      ])
      .removeAlpha()
      .png({ compressionLevel: 9, adaptiveFiltering: true })
      .toBuffer();
  }
}
