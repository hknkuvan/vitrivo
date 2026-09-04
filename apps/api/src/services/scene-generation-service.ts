import sharp from "sharp";
import type { AppConfig } from "../config.js";
import type { AngleVariant, SceneId } from "../domain.js";

export type CompositionMode = "hybrid" | "openai" | "local";
type ImageAiProvider = "openai" | "azure-mai";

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
  white_studio: "Create a premium ecommerce hero photograph of the product against a uniform pure #FFFFFF background. Use clean high-key softbox lighting and a small natural contact shadow directly beneath the product. No horizon, floor sweep, gradient, props, text, border, or scenery; every background pixel away from the product and its contact shadow must be pure white.",
  wood_table: "Place the product on a premium warm oak tabletop in a refined artisan studio. Use soft directional window light, a neutral blurred wall, restrained natural styling, and a realistic contact shadow.",
  lifestyle_indoor: "Place the product as the hero object in an elegant minimal contemporary interior with warm neutral materials, soft daylight, shallow depth of field, and believable premium lifestyle context.",
  outdoor: "Place the product in a refined outdoor editorial setting on a pale stone surface, with natural daylight, subtle greenery in soft bokeh, fresh colors, and a realistic grounded shadow."
};

const emptyScenePrompts: Record<SceneId, string> = {
  white_studio: "An empty seamless warm-white professional photo studio with a subtle light-gray floor sweep and large softbox lighting.",
  wood_table: "An empty premium warm oak tabletop in a refined artisan studio, with soft directional window light and a neutral blurred wall.",
  lifestyle_indoor: "An empty product display surface in an elegant minimal contemporary interior with warm neutral materials, soft daylight, and shallow depth of field.",
  outdoor: "An empty pale stone product pedestal in a refined outdoor editorial setting with natural daylight and subtle greenery in soft bokeh."
};

const angleVariantPrompts: Record<AngleVariant, string> = {
  three_quarter_left: "Rotate the camera to a restrained three-quarter view from the left side of the product, as if a photographer stepped a few degrees to the left. Keep the exact same lens height, distance, and framing tightness as the reference.",
  high_angle: "Rotate the camera to a gentle elevated three-quarter angle looking slightly down at the product, as if a photographer raised the camera a few centimeters. Do not switch to a full top-down flat-lay view.",
  close_up: "Move the camera closer for a tight detail shot that fills the frame with the product's material, texture, and craftsmanship, keeping the same viewing angle as the reference."
};

export class SceneGenerationService {
  constructor(
    private readonly config: AppConfig,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  activeMode(): CompositionMode {
    if (this.config.IMAGE_COMPOSITION_MODE === "local") return "local";
    if (this.config.IMAGE_COMPOSITION_MODE === "openai") return "openai";
    if (this.config.IMAGE_COMPOSITION_MODE === "hybrid") return "hybrid";
    return this.hasConfiguredProvider() ? "hybrid" : "local";
  }

  async generateBackground(sceneId: SceneId) {
    this.assertConfigured();
    const provider = this.activeProvider();
    const prompt = [
      "Create one photorealistic premium ecommerce background plate with no product and no foreground subject.",
      emptyScenePrompts[sceneId],
      "Keep the central 65 percent of the frame empty and visually calm so a real isolated product can be composited there later.",
      "Use believable perspective, a clear horizontal support surface around the lower third, coherent studio lighting, and natural depth.",
      "The final image must look like a finished catalog photograph, never a behind-the-scenes studio setup. Keep all softboxes, lamps, light stands, tripods, reflectors, cables, cameras, and other photography equipment outside the frame.",
      "Do not include products, people, hands, text, logos, packaging, floating objects, borders, collage, watermark, or UI. Square composition."
    ].join(" ");

    const response = await this.request(
      provider === "azure-mai"
        ? `${this.azureEndpoint()}/mai/v1/images/generations`
        : "https://api.openai.com/v1/images/generations",
      {
      method: "POST",
      headers: provider === "azure-mai"
        ? { "api-key": this.config.AZURE_MAI_API_KEY!, "Content-Type": "application/json" }
        : { Authorization: `Bearer ${this.config.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: provider === "azure-mai" ? this.config.AZURE_MAI_DEPLOYMENT : this.config.OPENAI_IMAGE_MODEL,
        prompt,
        ...(provider === "azure-mai"
          ? { width: 1024, height: 1024 }
          : { quality: this.config.OPENAI_BACKGROUND_QUALITY, size: "1024x1024", output_format: "png" })
      }),
      signal: AbortSignal.timeout(180_000)
    });
    return this.readImage(response, provider, "generateBackground");
  }

  async generate(products: Buffer | Buffer[], sceneId: SceneId) {
    this.assertConfigured();
    const provider = this.activeProvider();

    const sourceProducts = (Array.isArray(products) ? products : [products]).slice(0, provider === "openai" ? 3 : 1);
    const normalizedProducts: Buffer[] = [];
    // Decode and encode one reference at a time. libvips native allocations are
    // outside Node's heap, so Promise.all could OOM a 512 MB instance even though
    // JavaScript heap metrics looked healthy.
    for (const product of sourceProducts) {
      normalizedProducts.push(await sharp(product)
        .rotate()
        .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
        // JPEG greatly reduces upload time versus PNG while 4:4:4 keeps logos and
        // fine product edges intact. Transparent legacy cutouts are flattened white.
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 94, chromaSubsampling: "4:4:4" })
        .toBuffer());
    }
    const multipleReferences = normalizedProducts.length > 1;
    const prompt = [
      `Re-photograph the exact physical product from ${multipleReferences ? "all supplied reference views" : "the supplied reference"} as a premium commercial ecommerce photograph; do not merely paste it onto a new background.`,
      multipleReferences
        ? "All images show the same product. Use the first image as the main composition reference and the remaining views only to verify geometry, branding, materials, texture, and details that may be hidden in the first view. Resolve conflicts in favor of details visible most clearly; never combine or duplicate products."
        : "Only one product view is available, so keep any camera-angle change restrained and do not invent hidden geometry.",
      "Infer the product category from the reference and use the professional camera height, focal length, viewpoint, composition, and scale normally chosen by a specialist product photographer for that category.",
      `Correct an amateur tilted camera, keystone distortion, awkward framing, and weak perspective to a believable front or restrained three-quarter hero view. ${multipleReferences ? "Use the additional views to support an accurate, modest perspective change." : "Keep viewpoint changes conservative."}`,
      "The reference product is immutable: preserve its identity, silhouette, proportions, color, material, texture, seams, stitching, pattern, logo, label, readable text, buttons, pockets, hardware, wheels, lights, and every other visible design detail.",
      "For garments preserve the exact cut, length, sleeves, neckline, fabric, print and construction. For vehicles preserve the exact body style, model-defining geometry, paint, trim, wheels and lights. For packaged goods preserve all typography and packaging geometry.",
      "Never redesign the product, change its model, remove or add parts, mirror asymmetric details, invent branding, or replace visible text. Do not expose a substantially new side whose details cannot be supported by the reference.",
      scenePrompts[sceneId],
      "Relight the product naturally for the scene while keeping its true base color. Keep the full product visible, uncropped, correctly scaled, sharply focused, and grounded with coherent perspective, reflections, contact shadow, and depth of field.",
      "No people, hands, duplicate products, floating objects, added text, borders, collage, watermark, or UI. Square composition."
    ].join(" ");

    const form = new FormData();
    form.append("model", provider === "azure-mai" ? this.config.AZURE_MAI_DEPLOYMENT! : this.config.OPENAI_IMAGE_MODEL);
    for (const [index, product] of normalizedProducts.entries()) {
      form.append(provider === "azure-mai" ? "image" : "image[]", new Blob([new Uint8Array(product)], { type: "image/jpeg" }), `product-view-${index + 1}.jpg`);
    }
    form.append("prompt", prompt);
    if (provider === "openai") {
      form.append("quality", this.config.OPENAI_IMAGE_QUALITY);
      form.append("size", "1024x1024");
      form.append("output_format", "png");
    }

    const response = await this.request(provider === "azure-mai"
      ? `${this.azureEndpoint()}/mai/v1/images/edits`
      : "https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: provider === "azure-mai"
        ? { "api-key": this.config.AZURE_MAI_API_KEY! }
        : { Authorization: `Bearer ${this.config.OPENAI_API_KEY}` },
      body: form,
      signal: AbortSignal.timeout(180_000)
    });

    return this.readImage(response, provider, "generate");
  }

  /**
   * Re-photographs an already AI-generated hero image (not the raw upload) from a
   * different camera angle only. Reusing the clean hero as reference means the model
   * doesn't need to re-derive scene, lighting, or color, unlike generate().
   */
  async generateAngleVariant(heroImage: Buffer, sceneId: SceneId, angleVariant: AngleVariant) {
    this.assertConfigured();
    const provider = this.activeProvider();

    const normalizedHero = await sharp(heroImage)
      .rotate()
      .resize(1024, 1024, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } })
      .png()
      .toBuffer();
    const prompt = [
      "This reference image is an already-finished, correctly lit and correctly colored premium ecommerce product photograph. Re-photograph the exact same product in the exact same scene from a different camera angle only.",
      angleVariantPrompts[angleVariant],
      "Keep the scene, background, lighting direction, color grading, and product identity completely unchanged from the reference. The reference product is immutable: preserve its identity, silhouette, proportions, color, material, texture, seams, stitching, pattern, logo, label, readable text, and every other visible design detail exactly.",
      "Never redesign the product, change its model, remove or add parts, invent branding, or replace visible text. Do not expose a substantially new side whose details cannot be supported by the reference.",
      "Sharp focus, coherent perspective, reflections, contact shadow, and depth of field consistent with the reference scene.",
      "No people, hands, duplicate products, added text, borders, collage, watermark, or UI. Square composition."
    ].join(" ");

    const form = new FormData();
    form.append("model", provider === "azure-mai" ? this.config.AZURE_MAI_DEPLOYMENT! : this.config.OPENAI_IMAGE_MODEL);
    form.append(provider === "azure-mai" ? "image" : "image[]", new Blob([new Uint8Array(normalizedHero)], { type: "image/png" }), "hero.png");
    form.append("prompt", prompt);
    if (provider === "openai") {
      form.append("quality", this.config.OPENAI_IMAGE_QUALITY);
      form.append("size", "1024x1024");
      form.append("output_format", "png");
    }

    const response = await this.request(provider === "azure-mai"
      ? `${this.azureEndpoint()}/mai/v1/images/edits`
      : "https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: provider === "azure-mai"
        ? { "api-key": this.config.AZURE_MAI_API_KEY! }
        : { Authorization: `Bearer ${this.config.OPENAI_API_KEY}` },
      body: form,
      signal: AbortSignal.timeout(180_000)
    });

    return this.readImage(response, provider, "generateAngleVariant");
  }

  private assertConfigured() {
    if (!this.hasConfiguredProvider()) {
      throw new SceneGenerationError(
        "Yapay zekâ sahne üretimi seçili ancak görsel sağlayıcısı yapılandırılmamış.",
        503,
        "IMAGE_PROVIDER_NOT_CONFIGURED"
      );
    }
  }

  private hasConfiguredProvider() {
    if (this.config.IMAGE_AI_PROVIDER === "azure-mai") return this.hasAzureMaiConfig();
    if (this.config.IMAGE_AI_PROVIDER === "openai") return Boolean(this.config.OPENAI_API_KEY);
    return this.hasAzureMaiConfig() || Boolean(this.config.OPENAI_API_KEY);
  }

  private activeProvider(): ImageAiProvider {
    if (this.config.IMAGE_AI_PROVIDER === "azure-mai") return "azure-mai";
    if (this.config.IMAGE_AI_PROVIDER === "openai") return "openai";
    return this.hasAzureMaiConfig() ? "azure-mai" : "openai";
  }

  private hasAzureMaiConfig() {
    return Boolean(this.config.AZURE_MAI_ENDPOINT && this.config.AZURE_MAI_API_KEY && this.config.AZURE_MAI_DEPLOYMENT);
  }

  private azureEndpoint() {
    return this.config.AZURE_MAI_ENDPOINT!.replace(/\/+$/, "");
  }

  private async request(url: string, init: RequestInit) {
    try {
      return await this.fetchImpl(url, init);
    } catch (error) {
      throw new SceneGenerationError(
        error instanceof Error && error.name === "TimeoutError"
          ? "Yapay zekâ sahne üretimi zaman aşımına uğradı. Tekrar deneyin."
          : "Yapay zekâ görsel servisine ulaşılamadı. Tekrar deneyin.",
        502,
        "IMAGE_PROVIDER_UNAVAILABLE"
      );
    }
  }

  private async readImage(response: Response, provider: ImageAiProvider, operation: "generate" | "generateBackground" | "generateAngleVariant") {
    if (!response.ok) {
      const providerMessage = await extractProviderMessage(response);
      const authFailure = response.status === 401 || response.status === 403;
      const billingFailure = response.status === 429 && /quota|billing|credit/i.test(providerMessage);
      throw new SceneGenerationError(
        authFailure
          ? `${provider === "azure-mai" ? "Azure MAI" : "OpenAI"} görsel modeli için anahtar yetkisi eksik.`
          : billingFailure
            ? `${provider === "azure-mai" ? "Azure MAI" : "OpenAI"} görsel üretim kotası veya kullanım limiti yetersiz.`
            : `Yapay zekâ sahnesi üretilemedi (${response.status}). ${providerMessage}`.trim(),
        authFailure || billingFailure ? 503 : 502,
        authFailure ? "IMAGE_PROVIDER_AUTH_FAILED" : billingFailure ? "IMAGE_PROVIDER_QUOTA_EXCEEDED" : "IMAGE_PROVIDER_FAILED"
      );
    }

    const payload = await response.json() as { data?: Array<{ b64_json?: string }>; usage?: Record<string, unknown> };
    const encoded = payload.data?.[0]?.b64_json;
    if (!encoded) throw new SceneGenerationError("Görsel sağlayıcısı geçerli bir görsel döndürmedi.", 502, "INVALID_IMAGE_PROVIDER_OUTPUT");
    const output = Buffer.from(encoded, "base64");
    const metadata = await sharp(output).metadata().catch(() => undefined);
    if (!metadata?.width || !metadata.height) throw new SceneGenerationError("Üretilen görsel okunamadı.", 502, "INVALID_IMAGE_PROVIDER_OUTPUT");
    this.logUsage(provider, operation, payload.usage);
    return output;
  }

  /**
   * Logs the provider's own reported token usage per AI image call (not an estimate).
   * Lets us ground future quality/cost tradeoffs in real billing data instead of
   * scraped public pricing, which is inconsistent across sources.
   */
  private logUsage(provider: ImageAiProvider, operation: "generate" | "generateBackground" | "generateAngleVariant", usage: Record<string, unknown> | undefined) {
    const model = provider === "azure-mai" ? this.config.AZURE_MAI_DEPLOYMENT : this.config.OPENAI_IMAGE_MODEL;
    console.log(JSON.stringify({
      event: "image_ai_usage",
      provider,
      operation,
      model,
      usage: usage ?? null,
      timestamp: new Date().toISOString()
    }));
  }
}

async function extractProviderMessage(response: Response) {
  const payload = await response.json().catch(() => undefined) as { error?: { message?: string } } | undefined;
  return payload?.error?.message?.slice(0, 240) ?? "";
}
