import sharp from "sharp";
import type { AppConfig } from "../config.js";
import type { SceneId } from "../domain.js";

export type CompositionMode = "openai" | "local";

export class SceneGenerationError extends Error {
  constructor(
    message: string,
    readonly statusCode = 502,
    readonly code = "SCENE_GENERATION_FAILED"
  ) {
    super(message);
  }
}

const scenePrompts: Record<SceneId, string> = {
  white_studio: "Place the product in a seamless warm-white professional photo studio with a subtle light-gray floor sweep, large softbox lighting, clean high-key exposure, and a soft realistic contact shadow.",
  wood_table: "Place the product on a premium warm oak tabletop in a refined artisan studio. Use soft directional window light, a neutral blurred wall, restrained natural styling, and a realistic contact shadow.",
  lifestyle_indoor: "Place the product as the hero object in an elegant minimal contemporary interior with warm neutral materials, soft daylight, shallow depth of field, and believable premium lifestyle context.",
  outdoor: "Place the product in a refined outdoor editorial setting on a pale stone surface, with natural daylight, subtle greenery in soft bokeh, fresh colors, and a realistic grounded shadow."
};

export class SceneGenerationService {
  constructor(
    private readonly config: AppConfig,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  activeMode(): CompositionMode {
    if (this.config.IMAGE_COMPOSITION_MODE === "local") return "local";
    if (this.config.IMAGE_COMPOSITION_MODE === "openai") return "openai";
    return this.config.OPENAI_API_KEY ? "openai" : "local";
  }

  async generate(product: Buffer, sceneId: SceneId) {
    if (!this.config.OPENAI_API_KEY) {
      throw new SceneGenerationError(
        "Yapay zekâ sahne üretimi seçili ancak OpenAI API anahtarı yapılandırılmamış.",
        503,
        "IMAGE_PROVIDER_NOT_CONFIGURED"
      );
    }

    const normalizedProduct = await sharp(product)
      .rotate()
      .resize(1024, 1024, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } })
      .png()
      .toBuffer();
    const prompt = [
      "Create one photorealistic, premium ecommerce product photograph using the isolated product in the reference image.",
      "Preserve the exact product identity: colors, material, texture, proportions, logo, label, pattern, hardware, and every visible design detail.",
      "If the source was photographed from an awkward tilted angle, correct it to a natural professional three-quarter front product angle while keeping the product recognizable. Do not redesign the product or invent extra parts. Do not alter readable brand text.",
      scenePrompts[sceneId],
      "Keep the full product visible, centered, uncropped, correctly scaled, sharply focused, and naturally integrated into the scene with coherent perspective, lighting, reflections, and shadow.",
      "No people, hands, duplicate products, floating objects, added text, borders, collage, watermark, or UI. Square composition."
    ].join(" ");

    const form = new FormData();
    form.append("model", this.config.OPENAI_IMAGE_MODEL);
    form.append("image[]", new Blob([new Uint8Array(normalizedProduct)], { type: "image/png" }), "product.png");
    form.append("prompt", prompt);
    form.append("quality", this.config.OPENAI_IMAGE_QUALITY);
    form.append("size", "1024x1024");
    form.append("output_format", "png");

    let response: Response;
    try {
      response = await this.fetchImpl("https://api.openai.com/v1/images/edits", {
        method: "POST",
        headers: { Authorization: `Bearer ${this.config.OPENAI_API_KEY}` },
        body: form,
        signal: AbortSignal.timeout(180_000)
      });
    } catch (error) {
      throw new SceneGenerationError(
        error instanceof Error && error.name === "TimeoutError"
          ? "Yapay zekâ sahne üretimi zaman aşımına uğradı. Tekrar deneyin."
          : "Yapay zekâ görsel servisine ulaşılamadı. Tekrar deneyin.",
        502,
        "IMAGE_PROVIDER_UNAVAILABLE"
      );
    }

    if (!response.ok) {
      const providerMessage = await extractProviderMessage(response);
      const authFailure = response.status === 401 || response.status === 403;
      const billingFailure = response.status === 429 && /quota|billing|credit/i.test(providerMessage);
      throw new SceneGenerationError(
        authFailure
          ? "OpenAI görsel modeli için anahtar yetkisi veya organizasyon doğrulaması eksik."
          : billingFailure
            ? "OpenAI görsel üretim bakiyesi veya kullanım limiti yetersiz."
            : `Yapay zekâ sahnesi üretilemedi (${response.status}). ${providerMessage}`.trim(),
        authFailure || billingFailure ? 503 : 502,
        authFailure ? "IMAGE_PROVIDER_AUTH_FAILED" : billingFailure ? "IMAGE_PROVIDER_QUOTA_EXCEEDED" : "IMAGE_PROVIDER_FAILED"
      );
    }

    const payload = await response.json() as { data?: Array<{ b64_json?: string }> };
    const encoded = payload.data?.[0]?.b64_json;
    if (!encoded) throw new SceneGenerationError("OpenAI geçerli bir görsel döndürmedi.", 502, "INVALID_IMAGE_PROVIDER_OUTPUT");
    const output = Buffer.from(encoded, "base64");
    const metadata = await sharp(output).metadata().catch(() => undefined);
    if (!metadata?.width || !metadata.height) throw new SceneGenerationError("Üretilen görsel okunamadı.", 502, "INVALID_IMAGE_PROVIDER_OUTPUT");
    return output;
  }
}

async function extractProviderMessage(response: Response) {
  const payload = await response.json().catch(() => undefined) as { error?: { message?: string } } | undefined;
  return payload?.error?.message?.slice(0, 240) ?? "";
}
