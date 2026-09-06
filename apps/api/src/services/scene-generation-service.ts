import sharp from "sharp";
import type { AppConfig } from "../config.js";
import type { AngleVariant, SceneId, VisualizationMode, VisualizationSubtype } from "../domain.js";
import { estimateBflCostUsd } from "./pricing.js";

export type CompositionMode = "hybrid" | "openai" | "local";
type ImageAiProvider = "openai" | "azure-mai" | "bfl";
export type ProfessionalGenerationOptions = {
  anglePolicy?: "locked" | "reference_supported";
  identityFeedback?: string[];
  strictRetry?: boolean;
};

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

export type OpenAiQuality = "low" | "medium" | "high";

/** Hakan'ın verdiği tam metin — "Kimliği Koru" için GPT-Image-2 studio-sahne üretim promptu. */
const IDENTITY_LOCK_SCENE_PROMPT = `You are a precision commercial product photo retoucher. Image 1 is the authoritative product reference.

IDENTITY LOCK:
Preserve the exact product identity, silhouette, geometry, proportions, camera viewpoint, perspective, materials, colors, surface texture, seams, edges, branding, logos, labels and all readable typography. Do not redesign, beautify, simplify, replace, bend, enlarge, shrink or invent any part of the product.

Edit only the environment surrounding the product. Replace the original background with the requested professional commercial scene. Keep the product in its original orientation and perspective. Create physically plausible studio lighting, natural contact shadows, ambient reflections and correct grounding. Props must never cover or touch important product details.

For transparent or reflective products, preserve the exact outer shape, rim, thickness, branding and material identity while making transparency, refraction and reflections physically consistent with the new environment.

No additional products, duplicated parts, invented text, altered logo, watermark, border or promotional writing. Produce a clean, photorealistic commercial photograph.`;

/** Hakan'ın verdiği tam metin — "Profesyonel Yeniden Çekim" için GPT-Image-2 promptu. */
const PROFESSIONAL_RESHOOT_PROMPT = `You are an expert commercial product photographer creating a premium photorealistic product photograph.

The supplied reference images define the product's true identity. Preserve its exact design, dimensions, proportions, construction, colors, materials, textures, stitching, edges, accessories, logos, labels and typography. Never invent, remove, replace or distort product features.

If only one product reference is supplied, keep the original camera angle, product orientation and perspective. Improve only composition, framing, lighting, sharpness, background, grounding and commercial presentation.

If multiple views of the same product are supplied, create only the requested controlled viewpoint using details supported by those references. Do not invent unseen product geometry.

Place the product naturally in the requested scene. Use realistic professional photography, physically plausible studio or environmental lighting, accurate contact shadows, subtle reflections, correct scale and natural depth of field. The product must look grounded rather than pasted into the scene.

Prioritize catalog accuracy over artistic creativity. Props must remain secondary and must not cover the product. No altered branding, fake text, duplicated components, malformed geometry, watermarks, borders or promotional writing.`;

const visualizationPrompts: Record<VisualizationMode, string> = {
  clothing: [
    "Create a realistic virtual clothing try-on. The first image is the person and must remain the base photograph. The second image is the exact garment to be worn.",
    "Replace only the garment region selected by its category. Preserve the person's face, identity, hair, skin, body shape, pose, hands, legs, background, camera, and all clothing outside that region.",
    "Preserve the garment's exact cut, length, neckline, sleeves, fabric, color, pattern, seams, buttons, labels, logo, and visible text. Fit it with natural drape, folds, occlusion, and lighting. Do not slim, reshape, beautify, or change the person."
  ].join(" "),
  jewelry: [
    "Create a realistic virtual jewelry try-on. The first image is the person's target body area and must remain the base photograph. The second image is the exact jewelry item.",
    "Place exactly one copy on the anatomically correct anchor for its category, at physically believable scale and orientation. Preserve the person's identity, anatomy, skin texture, pose, clothing, and background.",
    "Preserve the jewelry's exact geometry, metal color, stones, setting, engraving, logo, and proportions. Add only natural contact, occlusion, reflection, and shadow. Never alter fingers, ears, neck, wrist, or facial features."
  ].join(" "),
  home: [
    "Create a realistic interior placement preview. The first image is the real room and must remain the base photograph. The second image is the exact furniture or home accessory to place.",
    "Add exactly one copy in a plausible open location without redesigning the room or removing existing objects. Preserve walls, doors, windows, floor, architecture, camera position, and the product's exact shape, material, color, pattern, hardware, logo, and proportions.",
    "Match floor plane, perspective, lens, physical scale, ambient light, contact shadow, reflections, occlusion, and depth of field. The item must be stable, usable, and not float or intersect nearby objects."
  ].join(" "),
  vehicle: [
    "Create a realistic vehicle placement preview. The first image is the destination scene and must remain the base photograph. The second image is the exact vehicle to place.",
    "Add exactly one vehicle on a plausible drivable ground area. Preserve the destination, camera, weather, and all unrelated objects. Preserve the vehicle's exact body style, paint, trim, wheels, lights, windows, accessories, badges, plate geometry, and model-defining proportions.",
    "Match road plane, perspective, lens, physical scale, ambient light, tire contact, suspension stance, reflections, occlusion, and natural contact shadow. Do not redesign, tune, damage, duplicate, crop, or make the vehicle float."
  ].join(" ")
};

const virtualTryOnCategories = {
  top: "tops",
  bottom: "bottoms",
  dress: "one-pieces",
  outerwear: "tops"
} as const;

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

    if (provider === "bfl") return this.generateWithBfl(prompt, [], "generateBackground");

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

  async generate(products: Buffer | Buffer[], sceneId: SceneId, options: ProfessionalGenerationOptions = {}) {
    this.assertConfigured();
    const provider = this.activeProvider();

    const sourceProducts = (Array.isArray(products) ? products : [products]).slice(0, provider === "azure-mai" ? 1 : 3);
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
    const anglePolicy = options.anglePolicy ?? (multipleReferences ? "reference_supported" : "locked");
    const angleInstruction = anglePolicy === "reference_supported"
      ? "A modest camera-angle change is allowed only where the supplied reference views directly support the newly visible geometry."
      : "ANGLE LOCK: retain the source camera side, elevation, visible faces, and viewpoint. Correct only mild tilt, keystone and framing; do not rotate the product or reveal a new side.";
    const retryInstruction = options.strictRetry
      ? `This is a strict identity-correction retry. The previous candidate was rejected${options.identityFeedback?.length ? ` because: ${options.identityFeedback.join("; ")}` : " for product drift"}. Correct those failures while preserving the exact source product.`
      : "";
    const standardPrompt = [
      `Re-photograph the exact physical product from ${multipleReferences ? "all supplied reference views" : "the supplied reference"} as a premium commercial ecommerce photograph; do not merely paste it onto a new background.`,
      multipleReferences
        ? "All images show the same product. Use the first image as the main composition reference and the additional views only to verify geometry, branding, materials, texture, and details that may be hidden in the first view. Resolve conflicts in favor of details visible most clearly; never combine or duplicate products."
        : "Only one product view is available, so keep any camera-angle change restrained and do not invent hidden geometry.",
      "Infer the product category from the reference and use the professional camera height, focal length, viewpoint, composition, and scale normally chosen by a specialist product photographer for that category.",
      `Correct an amateur tilted camera, keystone distortion, awkward framing, and weak perspective to a believable hero view. ${angleInstruction}`,
      "The reference product is immutable: preserve its identity, silhouette, proportions, color, material, texture, seams, stitching, pattern, logo, label, readable text, buttons, pockets, hardware, wheels, lights, and every other visible design detail.",
      "For garments preserve the exact cut, length, sleeves, neckline, fabric, print and construction. For vehicles preserve the exact body style, model-defining geometry, paint, trim, wheels and lights. For packaged goods preserve all typography and packaging geometry.",
      "Never redesign the product, change its model, remove or add parts, mirror asymmetric details, invent branding, or replace visible text. Do not expose a substantially new side whose details cannot be supported by the reference.",
      retryInstruction,
      scenePrompts[sceneId],
      "Relight the product naturally for the scene while keeping its true base color. Keep the full product visible, uncropped, correctly scaled, sharply focused, and grounded with coherent perspective, reflections, contact shadow, and depth of field.",
      "No people, hands, duplicate products, floating objects, added text, borders, collage, watermark, or UI. Square composition."
    ].join(" ");
    const prompt = provider === "bfl" && this.config.BFL_IMAGE_MODEL.includes("klein")
      ? [
          "Image 1 is the source of truth for one exact physical product. Create a new premium ecommerce photograph of this same product" + (multipleReferences ? "; images 2 and 3 are additional views of that identical product and provide geometry and detail evidence." : "."),
          "The finished photograph retains the reference product's exact silhouette, width-to-height proportions, transparent and opaque boundaries, material, surface texture, construction, colors, liquid level, contents, stitching, seams and every visible physical feature.",
          "Every existing mark, embossed character, label and logo remains in its original location, size, spelling, letter shapes and orientation. The product is an unchanged real object photographed again, rather than a redesigned or newly manufactured variation.",
          multipleReferences
            ? `Image 1 controls composition. The additional views clarify hidden geometry and markings while describing the same single product. ${angleInstruction}`
            : `The available view controls product geometry. ${angleInstruction}`,
          retryInstruction,
          "Show one complete product centered and fully inside the square frame, resting naturally on the support surface with physically accurate scale, contact, shadow, reflections and refraction.",
          scenePrompts[sceneId],
          "Photographed on a Hasselblad X2D with an 80mm product lens at natural eye-level, clean sharp focus across the product, realistic commercial lighting, neutral color science and high material fidelity. The surrounding scene stays visually quiet so the unchanged product is the clear hero."
        ].join(" ")
      : standardPrompt;

    if (provider === "bfl") return this.generateWithBfl(prompt, normalizedProducts, "generate");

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
  async generateAngleVariant(heroImage: Buffer, sceneId: SceneId, angleVariant: AngleVariant, identityFeedback: string[] = [], sourceReferences: Buffer[] = []) {
    this.assertConfigured();
    const provider = this.activeProvider();

    const normalizedHero = await sharp(heroImage)
      .rotate()
      .resize(1024, 1024, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } })
      .png()
      .toBuffer();
    const normalizedReferences: Buffer[] = [];
    if (provider !== "azure-mai") {
      for (const reference of sourceReferences.slice(0, 3)) {
        normalizedReferences.push(await sharp(reference).rotate().resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
          .flatten({ background: "#ffffff" }).jpeg({ quality: 92, chromaSubsampling: "4:4:4" }).toBuffer());
      }
    }
    const prompt = [
      "This reference image is an already-finished, correctly lit and correctly colored premium ecommerce product photograph. Re-photograph the exact same product in the exact same scene from a different camera angle only.",
      angleVariantPrompts[angleVariant],
      normalizedReferences.length > 0 ? "The remaining images are original reference views of this exact product. Use them only to verify newly visible geometry, materials, logos and markings; never merge or duplicate them." : "",
      "Keep the scene, background, lighting direction, color grading, and product identity completely unchanged from the reference. The reference product is immutable: preserve its identity, silhouette, proportions, color, material, texture, seams, stitching, pattern, logo, label, readable text, and every other visible design detail exactly.",
      "Never redesign the product, change its model, remove or add parts, invent branding, or replace visible text. Do not expose a substantially new side whose details cannot be supported by the reference.",
      identityFeedback.length > 0 ? `This is a strict correction retry. The previous result was rejected because: ${identityFeedback.join("; ")}. Correct every listed identity failure.` : "",
      "Sharp focus, coherent perspective, reflections, contact shadow, and depth of field consistent with the reference scene.",
      "No people, hands, duplicate products, added text, borders, collage, watermark, or UI. Square composition."
    ].join(" ");

    if (provider === "bfl") return this.generateWithBfl(prompt, [normalizedHero, ...normalizedReferences], "generateAngleVariant");

    const form = new FormData();
    form.append("model", provider === "azure-mai" ? this.config.AZURE_MAI_DEPLOYMENT! : this.config.OPENAI_IMAGE_MODEL);
    form.append(provider === "azure-mai" ? "image" : "image[]", new Blob([new Uint8Array(normalizedHero)], { type: "image/png" }), "hero.png");
    for (const [index, reference] of normalizedReferences.entries()) {
      form.append("image[]", new Blob([new Uint8Array(reference)], { type: "image/jpeg" }), `source-reference-${index + 1}.jpg`);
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

    return this.readImage(response, provider, "generateAngleVariant");
  }

  /**
   * "Kimliği Koru" — ürüne özgü, boş profesyonel stüdyo sahnesi üretir. Ürün pikselleri BU
   * çağrıya hiç girmez (yalnızca sahne/arka plan üretilir, kompoze etme çağıranın işi) — bu
   * yüzden ürünün açısı/geometrisi/logosu yapı gereği asla değişmez. HER ZAMAN OpenAI gpt-image-2
   * kullanır; `IMAGE_AI_PROVIDER`/`IMAGE_COMPOSITION_MODE` ne olursa olsun BFL/Azure'a sessizce
   * düşmez — anahtar yoksa açıkça 503 döner.
   */
  async identityLockScene(sceneId: SceneId, quality: OpenAiQuality = "medium") {
    if (!this.config.OPENAI_API_KEY) {
      throw new SceneGenerationError("Kimliği Koru için OpenAI (gpt-image-2) yapılandırılmamış.", 503, "IDENTITY_LOCK_PROVIDER_NOT_CONFIGURED");
    }
    const response = await this.request("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.config.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-image-2",
        prompt: [IDENTITY_LOCK_SCENE_PROMPT, "The scene must contain no product — only the empty environment described below, ready for a real product photograph to be composited into it afterward.", emptyScenePrompts[sceneId]].join(" "),
        quality,
        size: "1024x1024",
        output_format: "png"
      }),
      signal: AbortSignal.timeout(180_000)
    });
    return this.readImage(response, "openai", "identityLockGenerate", "gpt-image-2");
  }

  /**
   * "Profesyonel Yeniden Çekim" — Hakan'ın verdiği tam prompt ile gpt-image-2 Images Edit API'si.
   * HER ZAMAN OpenAI kullanır; sağlayıcı ayarı/fallback bunu BFL/Azure'a çeviremez. Tek referansta
   * açı kilitli (yalnız kadraj/ışık/arka plan iyileştirilir); 2-3 referansla desteklenen açı değişimi.
   */
  async professionalReshootGenerate(products: Buffer[], sceneId: SceneId, options: { anglePolicy?: "locked" | "reference_supported"; strictRetry?: boolean; identityFeedback?: string[]; quality?: OpenAiQuality } = {}) {
    if (!this.config.OPENAI_API_KEY) {
      throw new SceneGenerationError("Profesyonel Yeniden Çekim için OpenAI (gpt-image-2) yapılandırılmamış.", 503, "PROFESSIONAL_RESHOOT_PROVIDER_NOT_CONFIGURED");
    }
    const quality = options.quality ?? "medium";
    const normalizedProducts: Buffer[] = [];
    for (const product of products.slice(0, 3)) {
      normalizedProducts.push(await sharp(product).rotate().resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#ffffff" }).jpeg({ quality: 94, chromaSubsampling: "4:4:4" }).toBuffer());
    }
    const multipleReferences = normalizedProducts.length > 1;
    const anglePolicy = options.anglePolicy ?? (multipleReferences ? "reference_supported" : "locked");
    const angleInstruction = anglePolicy === "reference_supported"
      ? "A modest camera-angle change is allowed only where the supplied reference views directly support the newly visible geometry."
      : "ANGLE LOCK: keep the original camera angle, product orientation and perspective exactly as supplied in the single reference; do not rotate the product or reveal a new side.";
    const retryInstruction = options.strictRetry
      ? `This is a strict identity-correction retry. The previous candidate was rejected${options.identityFeedback?.length ? ` because: ${options.identityFeedback.join("; ")}` : " for product drift"}. Correct those failures while preserving the exact reference product.`
      : "";
    const prompt = [PROFESSIONAL_RESHOOT_PROMPT, angleInstruction, retryInstruction, scenePrompts[sceneId]].filter(Boolean).join(" ");

    const form = new FormData();
    form.append("model", "gpt-image-2");
    for (const [index, product] of normalizedProducts.entries()) {
      form.append("image[]", new Blob([new Uint8Array(product)], { type: "image/jpeg" }), `product-view-${index + 1}.jpg`);
    }
    form.append("prompt", prompt);
    form.append("quality", quality);
    form.append("size", "1024x1024");
    form.append("output_format", "png");

    const response = await this.request("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.config.OPENAI_API_KEY}` },
      body: form,
      signal: AbortSignal.timeout(180_000)
    });
    return this.readImage(response, "openai", "professionalReshootGenerate", "gpt-image-2");
  }

  async visualize(itemImage: Buffer, contextImage: Buffer, mode: VisualizationMode, subtype: VisualizationSubtype) {
    if (!this.hasConfiguredProvider()) {
      throw new SceneGenerationError(
        "Gerçek hayatta gör modu için görsel sağlayıcısı yapılandırılmamış.",
        503,
        "VISUALIZATION_PROVIDER_NOT_CONFIGURED"
      );
    }

    // Keep the context first: the image edit model treats it as the canvas to retain.
    // Normalize sequentially to keep native Sharp memory below Render Free limits.
    const context = await sharp(contextImage)
      .rotate().resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 94, chromaSubsampling: "4:4:4" }).toBuffer();
    const item = await sharp(itemImage)
      .rotate().resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 94, chromaSubsampling: "4:4:4" }).toBuffer();

    // Clothing needs body/garment geometry that a general image editor cannot
    // guarantee. Use FASHN directly (not through Fal) whenever it is configured.
    if (mode === "clothing" && this.config.FASHN_API_KEY) {
      return this.generateClothingTryOn(context, item, subtype as keyof typeof virtualTryOnCategories);
    }

    const prompt = [
      visualizationPrompts[mode],
      `The selected category is ${subtype.replaceAll("_", " ")}; obey that placement region precisely.`,
      "Return one photorealistic finished photograph based on the first image, not a collage or comparison. The second image is reference material only and must not appear as a separate panel.",
      "Do not add text, labels, arrows, borders, UI, watermarks, extra people, extra products, or duplicate subjects. If scale cannot be known exactly, choose the most conservative physically plausible scale."
    ].join(" ");

    const provider = this.activeProvider();
    if (provider === "bfl") return this.generateWithBfl(prompt, [context, item], "visualize");
    if (provider === "azure-mai") {
      throw new SceneGenerationError(
        "Gerçek hayatta gör modu seçili Azure sağlayıcısıyla çoklu referans desteklemiyor.",
        503,
        "VISUALIZATION_PROVIDER_NOT_CONFIGURED"
      );
    }

    const form = new FormData();
    form.append("model", this.config.OPENAI_IMAGE_MODEL);
    form.append("image[]", new Blob([new Uint8Array(context)], { type: "image/jpeg" }), "base-context.jpg");
    form.append("image[]", new Blob([new Uint8Array(item)], { type: "image/jpeg" }), "exact-item-reference.jpg");
    form.append("prompt", prompt);
    form.append("quality", this.config.OPENAI_IMAGE_QUALITY);
    form.append("size", "1024x1024");
    form.append("output_format", "png");

    const response = await this.request("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.config.OPENAI_API_KEY}` },
      body: form,
      signal: AbortSignal.timeout(180_000)
    });
    return this.readImage(response, "openai", "visualize");
  }

  private async generateClothingTryOn(
    personImage: Buffer,
    garmentImage: Buffer,
    subtype: keyof typeof virtualTryOnCategories
  ) {
    const headers = {
      Authorization: `Bearer ${this.config.FASHN_API_KEY}`,
      accept: "application/json",
      "Content-Type": "application/json"
    };
    const submitted = await this.request("https://api.fashn.ai/v1/run", {
      method: "POST",
      headers,
      body: JSON.stringify({
        model_name: "tryon-v1.6",
        inputs: {
          model_image: `data:image/jpeg;base64,${personImage.toString("base64")}`,
          garment_image: `data:image/jpeg;base64,${garmentImage.toString("base64")}`,
          category: virtualTryOnCategories[subtype],
          mode: this.config.VIRTUAL_TRYON_MODE,
          garment_photo_type: "auto",
          moderation_level: "permissive",
          num_samples: 1,
          segmentation_free: true,
          output_format: "png",
          return_base64: true
        }
      }),
      signal: AbortSignal.timeout(30_000)
    });
    if (!submitted.ok) throw await this.fashnResponseError(submitted);
    const task = await submitted.json() as { id?: string; error?: string };
    if (!task.id) throw new SceneGenerationError("Virtual try-on geçerli bir işlem kimliği döndürmedi.", 502, "INVALID_IMAGE_PROVIDER_OUTPUT");

    const deadline = Date.now() + 180_000;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 1_500));
      const polled = await this.request(`https://api.fashn.ai/v1/status/${encodeURIComponent(task.id)}`, {
        headers,
        signal: AbortSignal.timeout(15_000)
      });
      if (!polled.ok) throw await this.fashnResponseError(polled);
      const status = await polled.json() as { status?: string; output?: string[]; error?: string };
      if (status.status === "completed" && status.output?.[0]) {
        const output = await this.readFashnOutput(status.output[0]);
        console.log(JSON.stringify({
          event: "image_ai_usage",
          provider: "fashn",
          operation: "virtualTryOn",
          model: "tryon-v1.6",
          mode: this.config.VIRTUAL_TRYON_MODE,
          request_id: task.id,
          timestamp: new Date().toISOString()
        }));
        return output;
      }
      if (!["starting", "in_queue", "processing"].includes(status.status ?? "")) {
        throw new SceneGenerationError(`Virtual try-on tamamlanamadı. ${status.error ?? status.status ?? "Bilinmeyen hata"}`, 502, "VIRTUAL_TRYON_FAILED");
      }
    }
    throw new SceneGenerationError("Virtual try-on zaman aşımına uğradı. Tekrar deneyin.", 502, "IMAGE_PROVIDER_UNAVAILABLE");
  }

  private async readFashnOutput(value: string) {
    let output: Buffer;
    const dataUri = /^data:image\/(?:png|jpeg|jpg);base64,(.+)$/s.exec(value);
    if (dataUri?.[1]) {
      output = Buffer.from(dataUri[1], "base64");
    } else {
      const response = await this.request(value, { signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw new SceneGenerationError("Virtual try-on çıktısı indirilemedi.", 502, "IMAGE_PROVIDER_FAILED");
      output = Buffer.from(await response.arrayBuffer());
    }
    const metadata = await sharp(output).metadata().catch(() => undefined);
    if (!metadata?.width || !metadata.height) throw new SceneGenerationError("Virtual try-on çıktısı okunamadı.", 502, "INVALID_IMAGE_PROVIDER_OUTPUT");
    return output;
  }

  private async fashnResponseError(response: Response) {
    const payload = await response.json().catch(() => undefined) as { detail?: string; error?: string; message?: string } | undefined;
    const detail = String(payload?.detail ?? payload?.error ?? payload?.message ?? "").slice(0, 240);
    const unavailable = [401, 402, 403, 429].includes(response.status);
    return new SceneGenerationError(
      unavailable
        ? "Virtual try-on servisi şu anda kullanılamıyor. FASHN anahtarını ve bakiyeyi kontrol edin."
        : `Virtual try-on isteği başarısız (${response.status}). ${detail}`.trim(),
      unavailable ? 503 : 502,
      unavailable ? "VIRTUAL_TRYON_PROVIDER_UNAVAILABLE" : "VIRTUAL_TRYON_FAILED"
    );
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
    if (this.config.IMAGE_AI_PROVIDER === "bfl") return Boolean(this.config.BFL_API_KEY);
    if (this.config.IMAGE_AI_PROVIDER === "azure-mai") return this.hasAzureMaiConfig();
    if (this.config.IMAGE_AI_PROVIDER === "openai") return Boolean(this.config.OPENAI_API_KEY);
    return Boolean(this.config.OPENAI_API_KEY) || Boolean(this.config.BFL_API_KEY) || this.hasAzureMaiConfig();
  }

  /**
   * V05: bir üretim çağrısının tahmini USD maliyeti — atomik bütçe rezervasyonu için.
   * BFL için PLAN.md fiyat tablosuna göre kesin hesap; OpenAI/Azure için ölçülmüş liste
   * fiyatı yok, bilinen en yüksek BFL tahmininin üzerinde temkinli bir sabit kullanılır
   * (bütçeyi olduğundan az göstermemek için düşük değil yüksek tahmin tercih edilir).
   */
  estimateGenerationCostUsd(referenceCount: number): { provider: ImageAiProvider; model: string; usd: number } {
    const provider = this.activeProvider();
    if (provider === "bfl") {
      return { provider, model: this.config.BFL_IMAGE_MODEL, usd: estimateBflCostUsd(this.config.BFL_IMAGE_MODEL, referenceCount) };
    }
    const model = provider === "openai" ? this.config.OPENAI_IMAGE_MODEL : this.config.AZURE_MAI_DEPLOYMENT ?? "azure-mai";
    return { provider, model, usd: 0.06 };
  }

  private activeProvider(): ImageAiProvider {
    if (this.config.IMAGE_AI_PROVIDER === "bfl") return "bfl";
    if (this.config.IMAGE_AI_PROVIDER === "azure-mai") return "azure-mai";
    if (this.config.IMAGE_AI_PROVIDER === "openai") return "openai";
    // Auto mode prefers the generally available OpenAI route. Azure remains an
    // explicit opt-in/fallback for accounts that have a deployed image quota;
    // merely having stale Azure credentials must not break every image request.
    if (this.config.OPENAI_API_KEY) return "openai";
    if (this.config.BFL_API_KEY) return "bfl";
    return "azure-mai";
  }

  private hasAzureMaiConfig() {
    return Boolean(this.config.AZURE_MAI_ENDPOINT && this.config.AZURE_MAI_API_KEY && this.config.AZURE_MAI_DEPLOYMENT);
  }

  private azureEndpoint() {
    return this.config.AZURE_MAI_ENDPOINT!.replace(/\/+$/, "");
  }

  private async generateWithBfl(
    prompt: string,
    inputImages: Buffer[] = [],
    operation: "generate" | "generateBackground" | "generateAngleVariant" | "visualize" | "identityLockGenerate" | "professionalReshootGenerate" = "generate"
  ) {
    const body: Record<string, unknown> = {
      prompt,
      width: 1024,
      height: 1024,
      output_format: "png",
      prompt_upsampling: !this.config.BFL_IMAGE_MODEL.includes("klein"),
      safety_tolerance: 2
    };
    inputImages.slice(0, 8).forEach((image, index) => {
      body[index === 0 ? "input_image" : `input_image_${index + 1}`] = image.toString("base64");
    });

    const submitted = await this.request(`https://api.bfl.ai/v1/${this.config.BFL_IMAGE_MODEL}`, {
      method: "POST",
      headers: { "x-key": this.config.BFL_API_KEY!, accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000)
    });
    if (!submitted.ok) throw await this.bflResponseError(submitted);
    const task = await submitted.json() as { id?: string; polling_url?: string; cost?: number };
    if (!task.id || !task.polling_url) {
      throw new SceneGenerationError("FLUX geçerli bir işlem kimliği döndürmedi.", 502, "INVALID_IMAGE_PROVIDER_OUTPUT");
    }

    const deadline = Date.now() + 180_000;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 750));
      const polled = await this.request(task.polling_url, {
        headers: { "x-key": this.config.BFL_API_KEY!, accept: "application/json" },
        signal: AbortSignal.timeout(15_000)
      });
      if (!polled.ok) throw await this.bflResponseError(polled);
      const result = await polled.json() as { status?: string; result?: { sample?: string }; details?: unknown };
      if (result.status === "Ready" && result.result?.sample) {
        const imageResponse = await this.request(result.result.sample, { signal: AbortSignal.timeout(30_000) });
        if (!imageResponse.ok) throw await this.bflResponseError(imageResponse);
        const output = Buffer.from(await imageResponse.arrayBuffer());
        const metadata = await sharp(output).metadata().catch(() => undefined);
        if (!metadata?.width || !metadata.height) throw new SceneGenerationError("FLUX çıktısı okunamadı.", 502, "INVALID_IMAGE_PROVIDER_OUTPUT");
        this.logUsage("bfl", operation, { request_id: task.id, cost_credits: task.cost ?? null });
        return output;
      }
      if (["Error", "Failed", "Request Moderated", "Content Moderated", "Task not found"].includes(result.status ?? "")) {
        throw new SceneGenerationError(`FLUX işlemi tamamlanamadı (${result.status}).`, 502, "IMAGE_PROVIDER_FAILED");
      }
    }
    throw new SceneGenerationError("FLUX görsel üretimi zaman aşımına uğradı. Tekrar deneyin.", 502, "IMAGE_PROVIDER_UNAVAILABLE");
  }

  private async bflResponseError(response: Response) {
    const payload = await response.json().catch(() => undefined) as { detail?: string; error?: string; message?: string } | undefined;
    const message = String(payload?.detail ?? payload?.error ?? payload?.message ?? "").slice(0, 240);
    const authFailure = response.status === 401 || response.status === 403;
    const billingFailure = response.status === 402 || response.status === 429 && /credit|billing|balance|quota/i.test(message);
    return new SceneGenerationError(
      authFailure
        ? "FLUX API anahtarı geçersiz veya yetkisiz."
        : billingFailure
          ? "FLUX bakiyesi veya kullanım limiti yetersiz."
          : `FLUX görsel işlemi başarısız (${response.status}). ${message}`.trim(),
      authFailure || billingFailure ? 503 : 502,
      authFailure ? "IMAGE_PROVIDER_AUTH_FAILED" : billingFailure ? "IMAGE_PROVIDER_QUOTA_EXCEEDED" : "IMAGE_PROVIDER_FAILED"
    );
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

  private async readImage(response: Response, provider: ImageAiProvider, operation: "generate" | "generateBackground" | "generateAngleVariant" | "visualize" | "identityLockGenerate" | "professionalReshootGenerate", modelOverride?: string) {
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
    this.logUsage(provider, operation, payload.usage, modelOverride);
    return output;
  }

  /**
   * Logs the provider's own reported token usage per AI image call (not an estimate).
   * Lets us ground future quality/cost tradeoffs in real billing data instead of
   * scraped public pricing, which is inconsistent across sources.
   */
  private logUsage(provider: ImageAiProvider, operation: "generate" | "generateBackground" | "generateAngleVariant" | "visualize" | "identityLockGenerate" | "professionalReshootGenerate", usage: Record<string, unknown> | undefined, modelOverride?: string) {
    const model = modelOverride ?? (provider === "azure-mai" ? this.config.AZURE_MAI_DEPLOYMENT : provider === "bfl" ? this.config.BFL_IMAGE_MODEL : this.config.OPENAI_IMAGE_MODEL);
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
