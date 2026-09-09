import sharp from "sharp";
import type { AppConfig } from "../config.js";
import type { AngleVariant, PlacementTarget, SceneId, VisualizationMode, VisualizationSubtype } from "../domain.js";
import { GPT_IMAGE_2_ESTIMATED_USD } from "./pricing.js";

export type CompositionMode = "hybrid" | "openai" | "local";
/** Q08: prompt sürümü — telemetride route/model/quality ile birlikte kaydedilir. */
export const PROMPT_VERSION = "2026-09-08-q";
export type ProfessionalGenerationOptions = {
  anglePolicy?: "locked" | "reference_supported";
  identityFeedback?: string[];
  strictRetry?: boolean;
};

/**
 * V31: bütün üretken fotoğraf modları tek motorda birleşti — OpenAI `gpt-image-2`
 * Images Edit/Generation API, production'da sabit `quality=medium`. FLUX/BFL ve
 * Azure MAI çalışma zamanı yolları kaldırıldı; hiçbir moda sessiz fallback yok.
 * Arka plan kaldırma (remove.bg) ve perspektif düzeltme bu servise girmez.
 */
const OPENAI_IMAGE_MODEL = "gpt-image-2";
/** V31: production kalite tek değerdir. `low`/`high` hiçbir istekle üretilemez. */
export const FIXED_IMAGE_QUALITY = "medium" as const;
export type OpenAiQuality = typeof FIXED_IMAGE_QUALITY;

/**
 * Hakan'ın gerçek ürün fotoğrafıyla onayladığı düşük maliyetli beyaz-fon talimatı.
 * Bu bir alfa-maskesi üretmez; kaynak ürünü aynı kadrajda tutarak nihai beyaz fonlu
 * e-ticaret görseli üretir.
 */
export const WHITE_BACKGROUND_EDIT_PROMPT = `STRICT BACKGROUND-ONLY EDIT. Preserve the photographed product and everything belonging to it exactly as in the input: identical pixel appearance, geometry, dimensions, camera angle, perspective, position, scale, crop, contents, transparent or reflective materials, stitching, logos, readable text, colors and textures. DO NOT redraw, regenerate, retouch, enhance, enlarge, shrink, rotate, recenter, reshape, relight or alter the product. DO NOT change or invent any logo letters or text. Change ONLY the surrounding background, surface and unrelated props into a perfectly uniform solid pure white (#FFFFFF) background, edge to edge. Keep the product at exactly the same relative size and coordinates. Preserve the exact original product silhouette and natural semi-transparent edge pixels. No border, no props, no added text, no watermark and no new shadow.`;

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

/** Hakan'ın verdiği tam metin — "Profesyonel Yeniden Çekim" için GPT-Image-2 promptu. */
const PROFESSIONAL_RESHOOT_PROMPT = `You are an expert commercial product photographer creating a premium photorealistic product photograph.

The supplied reference images define the product's true identity. Preserve its exact design, dimensions, proportions, construction, colors, materials, textures, stitching, edges, accessories, logos, labels and typography. Never invent, remove, replace or distort product features.

If only one product reference is supplied, preserve the visible sides and all supported geometry, but correct an amateur camera tilt, keystone distortion, weak perspective, poor lens choice and awkward framing into a restrained professional hero viewpoint. A small optical viewpoint correction is allowed; never rotate far enough to reveal an unsupported side or invent hidden geometry.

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
    "Place the referenced jewelry on the anatomically correct anchor for its category, at physically believable scale and orientation. Preserve the person's identity, anatomy, skin texture, pose, clothing, and background.",
    "Preserve the jewelry's exact geometry, metal color, stones, setting, engraving, logo, and proportions. Add only natural contact, occlusion, reflection, and shadow. Never alter fingers, ears, neck, wrist, or facial features."
  ].join(" "),
  home: [
    "Create a realistic interior placement preview. The first image is the real room and must remain the base photograph. The second image is the exact furniture or home accessory to place.",
    "Add exactly one copy in a plausible open location without redesigning the room or removing existing objects. Preserve walls, doors, windows, floor, architecture, camera position, and the product's exact shape, material, color, pattern, hardware, logo, and proportions.",
    "Match the category-appropriate supporting surface, perspective, lens, physical scale, ambient light, contact shadow, reflections, occlusion, and depth of field. The item must be stable, usable, and not float or intersect nearby objects."
  ].join(" "),
  vehicle: [
    "Create a realistic vehicle placement preview. The first image is the destination scene and must remain the base photograph. The second image is the exact vehicle to place.",
    "Add exactly one vehicle on a plausible drivable ground area. Preserve the destination, camera, weather, and all unrelated objects. Preserve the vehicle's exact body style, paint, trim, wheels, lights, windows, accessories, badges, plate geometry, and model-defining proportions.",
    "Match road plane, perspective, lens, physical scale, ambient light, tire contact, suspension stance, reflections, occlusion, and natural contact shadow. Do not redesign, tune, damage, duplicate, crop, or make the vehicle float."
  ].join(" ")
};

/** V27: gpt-image-2 kıyafet denemesi için üst/alt/elbise/dış giyim bölge + kimlik promptları. */
const clothingRegionPrompts = {
  top: "Replace ONLY the upper-body garment (t-shirt, shirt, blouse, sweater or knit). Keep trousers, skirt, shoes, and every lower-body item exactly as in the person photo.",
  bottom: "Replace ONLY the lower-body garment (trousers, jeans, shorts or skirt). Keep the top, jacket, shoes and every upper-body item exactly as in the person photo.",
  dress: "Replace the full-length dress or one-piece garment covering torso and legs together. Keep shoes, outerwear, bags and accessories exactly as in the person photo.",
  outerwear: "Replace ONLY the outer layer (jacket, coat, blazer or cardigan) worn over the existing clothes. Keep the inner top, trousers/skirt and shoes exactly as in the person photo."
} as const;

export type ClothingSubtype = keyof typeof clothingRegionPrompts;

// A wall picture, a rug and a chair must not share a generic floor-placement rule.
const placementRegionPrompts: Record<Exclude<VisualizationSubtype, ClothingSubtype>, string> = {
  earring: "Anchor to the visible earlobe/piercing, not hair or cheek. Reproduce the referenced earring design once per visible ear when a matching pair is shown; do not invent a second different design or expose a hidden ear. Use realistic ear-relative size and gravity.",
  necklace: "Drape one continuous chain naturally around the neck under hair where occluded. Center the pendant on the chest with gravity, following the visible neckline. Keep the exact pendant, stone count and chain construction; do not stretch the pendant or turn it into a choker.",
  bracelet: "Wrap one bracelet around the visible wrist with continuous geometry and natural skin contact; the rear section is occluded by the wrist. Do not place it on the palm or forearm, duplicate it or change fingers.",
  ring: "Place one ring on one clearly visible finger near its base. The band must wrap around that finger and be occluded behind it. Preserve finger count and joints, stone setting and ring proportions; do not add a second ring.",
  seating: "Place the chair/sofa on open floor with every supporting foot/base grounded. Use doorways and room features for approximate human seating scale. Preserve the exact back, arms, base and upholstery; leave practical access around it.",
  table: "Ground all table legs/base on the room floor; match tabletop perspective to the camera and use plausible human scale. Preserve the reference's exact leg count, top shape and construction.",
  lighting: "Infer the fixture type only from the product reference: floor lamp stands on the floor, table lamp on a suitable existing surface, pendant hangs from the ceiling, sconce mounts to a wall. Do not convert between fixture types or invent furniture to support it.",
  rug: "Lay the rug FLAT on the floor plane, never upright or hovering. Perspective-foreshorten its exact pattern, border and rectangular/round outline consistently with the room. Preserve its weave and pattern rather than painting a new one.",
  wall_art: "Mount the artwork FLUSH on a suitable visible wall at plausible eye height, never on the floor. Preserve the exact artwork, frame and aspect ratio; match the wall plane and add only a subtle frame contact shadow.",
  decor: "Infer the intended support from the object: place tabletop decor on an existing suitable surface, floor decor on the floor, wall decor against a wall. Never invent a table or remodel the room to make the object fit.",
  car: "Place one complete car within an open parking/driving area with all visible tires grounded. Preserve the reference's visible side and front/rear; choose placement to suit that viewpoint instead of inventing a new car side. Preserve wheel spoke pattern, grille, lamps and badges.",
  motorcycle: "Place one motorcycle on open paved ground, with two wheels aligned and supported by a visible reference-supported stand if present. Keep mirrors, handlebars, forks, exhaust and bodywork intact; no rider or invented car-like wheels.",
  bicycle: "Place one bicycle on suitable ground with its two wheels in the same plane, preserving frame triangles, spokes, chain, pedals and handlebars. Use a plausible supported stance without inventing a rider.",
  other: "Infer the vehicle type from the reference and place it on a physically appropriate open surface with its actual support points grounded. Preserve its original orientation and visible construction; do not convert it into a car."
};

const contextCanvasInstruction = "CANVAS LOCK: Image 1 defines the output framing, camera position and aspect ratio. Retain its complete field of view; do not crop, zoom, stretch anatomy, expand the scene or recompose into a square. Image 2 supplies ONLY the item: never import its backdrop, mannequin, model, stand, packaging or studio shadow. Change only the target region and physically necessary contact shadows/occlusions. Match the sharpness, lighting and grain of Image 1, without global beauty retouching.";

/** Preserve the base photo's ratio at approximately 1 MP, within GPT Image 2's size contract. */
export function visualizationOutputSize(width: number, height: number): string {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 || Math.max(width / height, height / width) > 3) {
    throw new SceneGenerationError("Yerleştirme fotoğrafı en fazla 3:1 en-boy oranında olmalı.", 400, "INVALID_CONTEXT_ASPECT_RATIO");
  }
  const scale = Math.sqrt((1024 * 1024) / (width * height));
  const w = Math.floor(width * scale / 16) * 16;
  const h = Math.floor(height * scale / 16) * 16;
  // Quantization must not push an exactly 3:1 photo beyond the API limit.
  return `${Math.min(w, h * 3)}x${Math.min(h, w * 3)}`;
}

type Operation = "generate" | "generateBackground" | "generateAngleVariant" | "visualize" | "identityLockGenerate" | "professionalReshootGenerate" | "whiteBackgroundEdit";

export class SceneGenerationService {
  constructor(
    private readonly config: AppConfig,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  activeMode(): CompositionMode {
    if (this.config.IMAGE_COMPOSITION_MODE === "local") return "local";
    if (this.config.IMAGE_COMPOSITION_MODE === "openai") return "openai";
    if (this.config.IMAGE_COMPOSITION_MODE === "hybrid") return "hybrid";
    return this.config.OPENAI_API_KEY ? "hybrid" : "local";
  }

  /**
   * V31: EXIF yönünü düzeltir, gereksiz küçültme yapmadan API'nin desteklediği sınır
   * içinde tutar ve ürün kaynağını yeniden JPEG'e sıkıştırmaz — PNG olarak yollar ki
   * logo/yazı/doku kaybı olmasın. `input_fidelity` hiçbir yerde gönderilmez.
   */
  private async prepareReference(buffer: Buffer): Promise<Buffer> {
    return sharp(buffer)
      .rotate()
      .resize(2048, 2048, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .png({ compressionLevel: 9 })
      .toBuffer();
  }

  /** GPT-Image-2 low ile yalnız çevreyi saf beyaza çeviren nihai katalog çıktısı. */
  async whiteBackgroundEdit(input: Buffer) {
    this.assertConfigured();
    const normalized = await this.prepareReference(input);
    const form = new FormData();
    form.append("model", OPENAI_IMAGE_MODEL);
    form.append("image", new Blob([new Uint8Array(normalized)], { type: "image/png" }), "product.png");
    form.append("prompt", WHITE_BACKGROUND_EDIT_PROMPT);
    form.append("quality", "low");
    form.append("size", "1024x1024");
    form.append("output_format", "png");
    form.append("background", "opaque");

    const response = await this.request("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.config.OPENAI_API_KEY}` },
      body: form,
      signal: AbortSignal.timeout(180_000)
    });
    return this.readImage(response, "whiteBackgroundEdit", "low");
  }

  async generateBackground(sceneId: SceneId) {
    this.assertConfigured();
    const prompt = [
      "Create one photorealistic premium ecommerce background plate with no product and no foreground subject.",
      emptyScenePrompts[sceneId],
      "Keep the central 65 percent of the frame empty and visually calm so a real isolated product can be composited there later.",
      "Use believable perspective, a clear horizontal support surface around the lower third, coherent studio lighting, and natural depth.",
      "The final image must look like a finished catalog photograph, never a behind-the-scenes studio setup. Keep all softboxes, lamps, light stands, tripods, reflectors, cables, cameras, and other photography equipment outside the frame.",
      "Do not include products, people, hands, text, logos, packaging, floating objects, borders, collage, watermark, or UI. Square composition."
    ].join(" ");

    const response = await this.request("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.config.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OPENAI_IMAGE_MODEL,
        prompt,
        quality: FIXED_IMAGE_QUALITY,
        size: "1024x1024",
        output_format: "png"
      }),
      signal: AbortSignal.timeout(180_000)
    });
    return this.readImage(response, "generateBackground");
  }

  async generate(products: Buffer | Buffer[], sceneId: SceneId, options: ProfessionalGenerationOptions = {}) {
    this.assertConfigured();

    const sourceProducts = (Array.isArray(products) ? products : [products]).slice(0, 3);
    const normalizedProducts: Buffer[] = [];
    // Decode and encode one reference at a time. libvips native allocations are
    // outside Node's heap, so Promise.all could OOM a small instance even though
    // JavaScript heap metrics looked healthy.
    for (const product of sourceProducts) {
      normalizedProducts.push(await this.prepareReference(product));
    }
    const multipleReferences = normalizedProducts.length > 1;
    const anglePolicy = options.anglePolicy ?? (multipleReferences ? "reference_supported" : "locked");
    const angleInstruction = anglePolicy === "reference_supported"
      ? "A modest camera-angle change is allowed only where the supplied reference views directly support the newly visible geometry."
      : "ANGLE LOCK: retain the source camera side, elevation, visible faces, and viewpoint. Correct only mild tilt, keystone and framing; do not rotate the product or reveal a new side.";
    const retryInstruction = options.strictRetry
      ? `This is a strict identity-correction retry. The previous candidate was rejected${options.identityFeedback?.length ? ` because: ${options.identityFeedback.join("; ")}` : " for product drift"}. Correct those failures while preserving the exact source product.`
      : "";
    const prompt = [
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
    ].filter(Boolean).join(" ");

    const form = new FormData();
    form.append("model", OPENAI_IMAGE_MODEL);
    for (const [index, product] of normalizedProducts.entries()) {
      form.append("image[]", new Blob([new Uint8Array(product)], { type: "image/png" }), `product-view-${index + 1}.png`);
    }
    form.append("prompt", prompt);
    form.append("quality", FIXED_IMAGE_QUALITY);
    form.append("size", "1024x1024");
    form.append("output_format", "png");

    const response = await this.request("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.config.OPENAI_API_KEY}` },
      body: form,
      signal: AbortSignal.timeout(180_000)
    });
    return this.readImage(response, "generate");
  }

  /**
   * Re-photographs an already AI-generated hero image (not the raw upload) from a
   * different camera angle only. Reusing the clean hero as reference means the model
   * doesn't need to re-derive scene, lighting, or color, unlike generate().
   */
  async generateAngleVariant(heroImage: Buffer, sceneId: SceneId, angleVariant: AngleVariant, identityFeedback: string[] = [], sourceReferences: Buffer[] = []) {
    this.assertConfigured();
    void sceneId;

    const normalizedHero = await sharp(heroImage)
      .rotate()
      .resize(1024, 1024, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } })
      .png()
      .toBuffer();
    const normalizedReferences: Buffer[] = [];
    for (const reference of sourceReferences.slice(0, 3)) {
      normalizedReferences.push(await this.prepareReference(reference));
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
    ].filter(Boolean).join(" ");

    const form = new FormData();
    form.append("model", OPENAI_IMAGE_MODEL);
    form.append("image[]", new Blob([new Uint8Array(normalizedHero)], { type: "image/png" }), "hero.png");
    for (const [index, reference] of normalizedReferences.entries()) {
      form.append("image[]", new Blob([new Uint8Array(reference)], { type: "image/png" }), `source-reference-${index + 1}.png`);
    }
    form.append("prompt", prompt);
    form.append("quality", FIXED_IMAGE_QUALITY);
    form.append("size", "1024x1024");
    form.append("output_format", "png");

    const response = await this.request("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.config.OPENAI_API_KEY}` },
      body: form,
      signal: AbortSignal.timeout(180_000)
    });
    return this.readImage(response, "generateAngleVariant");
  }

  /**
   * "Kimliği Koru" — ürüne özgü, boş profesyonel stüdyo sahnesi üretir. Ürün pikselleri BU
   * çağrıya hiç girmez (yalnızca sahne/arka plan üretilir, kompoze etme çağıranın işi) — bu
   * yüzden ürünün açısı/geometrisi/logosu yapı gereği asla değişmez. HER ZAMAN gpt-image-2
   * `quality=medium` kullanır; anahtar yoksa açıkça 503 döner.
   */
  async identityLockScene(sceneId: SceneId, _quality: OpenAiQuality = FIXED_IMAGE_QUALITY) {
    if (!this.config.OPENAI_API_KEY) {
      throw new SceneGenerationError("Kimliği Koru için OpenAI (gpt-image-2) yapılandırılmamış.", 503, "IDENTITY_LOCK_PROVIDER_NOT_CONFIGURED");
    }
    const response = await this.request("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.config.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OPENAI_IMAGE_MODEL,
        prompt: ["Create an EMPTY photorealistic commercial product photography background plate. No reference image is attached and no product is to be invented.", emptyScenePrompts[sceneId], "The central 65 percent must be empty. Use a continuous supporting surface in the foreground with subtle frontal perspective; no raised pedestal, objects or occluders in the central placement area. Soft natural light. Do not show studio equipment, text, logos, people, products, borders or watermarks."].join(" "),
        quality: FIXED_IMAGE_QUALITY,
        size: "1024x1024",
        output_format: "png"
      }),
      signal: AbortSignal.timeout(180_000)
    });
    return this.readImage(response, "identityLockGenerate");
  }

  /**
   * "Profesyonel Yeniden Çekim" — Hakan'ın verdiği tam prompt ile gpt-image-2 Images Edit API'si.
   * Sabit `quality=medium`; eski istemciden gelen `high`/`premium_quality` rotayı değiştirmez.
   * Tek referansta açı kilitli; 2-3 referansla desteklenen açı değişimi.
   */
  async professionalReshootGenerate(products: Buffer[], sceneId: SceneId, options: { anglePolicy?: "locked" | "reference_supported"; strictRetry?: boolean; identityFeedback?: string[]; quality?: OpenAiQuality } = {}) {
    if (!this.config.OPENAI_API_KEY) {
      throw new SceneGenerationError("Profesyonel Yeniden Çekim için OpenAI (gpt-image-2) yapılandırılmamış.", 503, "PROFESSIONAL_RESHOOT_PROVIDER_NOT_CONFIGURED");
    }
    void options.quality;
    const normalizedProducts: Buffer[] = [];
    for (const product of products.slice(0, 3)) {
      normalizedProducts.push(await this.prepareReference(product));
    }
    const multipleReferences = normalizedProducts.length > 1;
    const anglePolicy = options.anglePolicy ?? (multipleReferences ? "reference_supported" : "locked");
    const angleInstruction = anglePolicy === "reference_supported"
      ? "A modest camera-angle change is allowed only where the supplied reference views directly support the newly visible geometry."
      : "VIEWPOINT GUARD: preserve the same visible product sides and orientation, while allowing restrained lens, camera-height, tilt, keystone and framing corrections needed for a convincing professional hero photograph. Do not reveal a new side or invent hidden geometry.";
    const retryInstruction = options.strictRetry
      ? `This is a strict identity-correction retry. The previous candidate was rejected${options.identityFeedback?.length ? ` because: ${options.identityFeedback.join("; ")}` : " for product drift"}. Correct those failures while preserving the exact reference product.`
      : "";
    const prompt = [PROFESSIONAL_RESHOOT_PROMPT, angleInstruction, retryInstruction, scenePrompts[sceneId]].filter(Boolean).join(" ");

    const form = new FormData();
    form.append("model", OPENAI_IMAGE_MODEL);
    for (const [index, product] of normalizedProducts.entries()) {
      form.append("image[]", new Blob([new Uint8Array(product)], { type: "image/png" }), `product-view-${index + 1}.png`);
    }
    form.append("prompt", prompt);
    form.append("quality", FIXED_IMAGE_QUALITY);
    form.append("size", "1024x1024");
    form.append("output_format", "png");

    const response = await this.request("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.config.OPENAI_API_KEY}` },
      body: form,
      signal: AbortSignal.timeout(180_000)
    });
    return this.readImage(response, "professionalReshootGenerate");
  }

  /**
   * V26/V31: "Gerçek hayatta gör" dağıtıcısı. Bütün modlar gpt-image-2 Images Edit —
   * kıyafet için beta hattı, takı/ev/araç için yerleştirme önizlemesi. Sessiz fallback yok.
   */
  async visualize(itemImage: Buffer, contextImage: Buffer, mode: VisualizationMode, subtype: VisualizationSubtype, identityFeedback: string[] = [], target?: PlacementTarget) {
    // Keep the context first: the image edit model treats it as the canvas to retain.
    const context = await this.prepareReference(contextImage);
    const item = await this.prepareReference(itemImage);

    // Q06: doğrulanmış ankraj/bölge/zemin/ölçü prompt'a taşınır.
    const targetInstruction = target ? placementTargetInstruction(mode, subtype, target) : "";

    if (mode === "clothing") {
      return this.clothingTryOn(context, item, subtype as ClothingSubtype, identityFeedback, targetInstruction);
    }
    return this.placementPreview(context, item, mode, subtype, identityFeedback, targetInstruction);
  }

  /**
   * V27: kıyafet deneme — gpt-image-2 Images Edit API. Birinci girdi kişi, ikinci girdi tam
   * kıyafet referansı. `medium` kalite + beta etiketi. OpenAI yoksa iş başlamadan 503 döner.
   */
  async clothingTryOn(personImage: Buffer, garmentImage: Buffer, subtype: ClothingSubtype, identityFeedback: string[] = [], targetInstruction = "") {
    if (!this.config.OPENAI_API_KEY) {
      throw new SceneGenerationError(
        "Kıyafet deneme (beta) için OpenAI (gpt-image-2) yapılandırılmamış.",
        503,
        "CLOTHING_TRYON_PROVIDER_NOT_CONFIGURED"
      );
    }
    const prompt = [
      visualizationPrompts.clothing,
      clothingRegionPrompts[subtype],
      targetInstruction,
      contextCanvasInstruction,
      identityFeedback.length ? `Correct the previous candidate's specific defects: ${identityFeedback.join("; ")}. Rebuild from the original references, preserving all unaffected details.` : "",
      "Preserve the person's face, hair, skin tone, body shape, pose, hands, and the entire background exactly. Do not slim, retouch, or restyle the person.",
      "This is a visual preview only; it does not guarantee real-world fit or size.",
      "Return one photorealistic finished photograph based on the first image, never a collage, panel, or side-by-side. No added text, labels, borders, watermark, extra people, or duplicated garments."
    ].join(" ");

    const form = new FormData();
    form.append("model", OPENAI_IMAGE_MODEL);
    form.append("image[]", new Blob([new Uint8Array(personImage)], { type: "image/png" }), "person.png");
    form.append("image[]", new Blob([new Uint8Array(garmentImage)], { type: "image/png" }), "garment-reference.png");
    form.append("prompt", prompt);
    form.append("quality", FIXED_IMAGE_QUALITY);
    const personSize = await sharp(personImage).metadata();
    form.append("size", visualizationOutputSize(personSize.width!, personSize.height!));
    form.append("output_format", "png");

    const response = await this.request("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.config.OPENAI_API_KEY}` },
      body: form,
      signal: AbortSignal.timeout(180_000)
    });
    return this.readImage(response, "visualize");
  }

  /**
   * V26/V31: takı / ev / araç yerleştirme önizlemesi — gpt-image-2 Images Edit. Birinci girdi
   * yerleştirme sahnesi (korunacak taban), ikinci girdi ürün referansı. OpenAI yoksa 503 döner.
   */
  async placementPreview(contextImage: Buffer, itemImage: Buffer, mode: Exclude<VisualizationMode, "clothing">, subtype: VisualizationSubtype, identityFeedback: string[] = [], targetInstruction = "") {
    if (!this.config.OPENAI_API_KEY) {
      throw new SceneGenerationError(
        `${mode} yerleştirme önizlemesi için OpenAI (gpt-image-2) yapılandırılmamış.`,
        503,
        "PLACEMENT_PROVIDER_NOT_CONFIGURED"
      );
    }
    const prompt = [
      visualizationPrompts[mode],
      contextCanvasInstruction,
      placementRegionPrompts[subtype as keyof typeof placementRegionPrompts],
      targetInstruction,
      identityFeedback.length ? `Correct the previous candidate's specific defects: ${identityFeedback.join("; ")}. Rebuild from the original references, preserving all unaffected details.` : "",
      `The selected category is ${subtype.replaceAll("_", " ")}; obey that placement region precisely.`,
      "Return one photorealistic finished photograph based on the first image, not a collage or comparison. The second image is reference material only and must not appear as a separate panel.",
      "Do not add text, labels, arrows, borders, UI, watermarks, extra people, extra products, or duplicate subjects. If scale cannot be known exactly, choose the most conservative physically plausible scale."
    ].join(" ");

    const form = new FormData();
    form.append("model", OPENAI_IMAGE_MODEL);
    form.append("image[]", new Blob([new Uint8Array(contextImage)], { type: "image/png" }), "placement-scene.png");
    form.append("image[]", new Blob([new Uint8Array(itemImage)], { type: "image/png" }), "product-reference.png");
    form.append("prompt", prompt);
    form.append("quality", FIXED_IMAGE_QUALITY);
    const contextSize = await sharp(contextImage).metadata();
    form.append("size", visualizationOutputSize(contextSize.width!, contextSize.height!));
    form.append("output_format", "png");

    const response = await this.request("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.config.OPENAI_API_KEY}` },
      body: form,
      signal: AbortSignal.timeout(180_000)
    });
    return this.readImage(response, "visualize");
  }

  private assertConfigured() {
    if (!this.config.OPENAI_API_KEY) {
      throw new SceneGenerationError(
        "Yapay zekâ sahne üretimi seçili ancak OpenAI (gpt-image-2) yapılandırılmamış.",
        503,
        "IMAGE_PROVIDER_NOT_CONFIGURED"
      );
    }
  }

  /**
   * V05: bir üretim çağrısının tahmini USD maliyeti — atomik bütçe rezervasyonu için.
   * V31: tek motor gpt-image-2 olduğundan sabit üst-sınır tahmini kullanılır.
   */
  estimateGenerationCostUsd(_referenceCount: number): { provider: "openai"; model: string; usd: number } {
    return { provider: "openai", model: OPENAI_IMAGE_MODEL, usd: GPT_IMAGE_2_ESTIMATED_USD };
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

  private async readImage(response: Response, operation: Operation, quality: "low" | OpenAiQuality = FIXED_IMAGE_QUALITY) {
    if (!response.ok) {
      const providerMessage = await extractProviderMessage(response);
      const authFailure = response.status === 401 || response.status === 403;
      const billingFailure = response.status === 429 && /quota|billing|credit/i.test(providerMessage);
      throw new SceneGenerationError(
        authFailure
          ? "OpenAI görsel modeli için anahtar yetkisi eksik."
          : billingFailure
            ? "OpenAI görsel üretim kotası veya kullanım limiti yetersiz."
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
    this.logUsage(operation, payload.usage, quality);
    return output;
  }

  /**
   * Logs the provider's own reported token usage per AI image call (not an estimate).
   * Lets us ground future quality/cost tradeoffs in real billing data instead of
   * scraped public pricing, which is inconsistent across sources.
   */
  private logUsage(operation: Operation, usage: Record<string, unknown> | undefined, quality: "low" | OpenAiQuality = FIXED_IMAGE_QUALITY) {
    console.log(JSON.stringify({
      event: "image_ai_usage",
      provider: "openai",
      operation,
      model: OPENAI_IMAGE_MODEL,
      quality,
      usage: usage ?? null,
      timestamp: new Date().toISOString()
    }));
  }
}

async function extractProviderMessage(response: Response) {
  const payload = await response.json().catch(() => undefined) as { error?: { message?: string } } | undefined;
  return payload?.error?.message?.slice(0, 240) ?? "";
}

/**
 * Q06: doğrulanmış hedef metadata'sını (ankraj/bölge/zemin/ölçü) modele verilecek kesin
 * yönergeye çevirir. Üretken düzenleme yalnız fiziksel entegrasyon içindir ve hedef
 * bölgeyle sınırlıdır; ankraj dışında kişi/oda/sahne değişmez.
 */
export function placementTargetInstruction(mode: VisualizationMode, subtype: VisualizationSubtype, target: PlacementTarget): string {
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const region = target.region;
  const regionText = `the marked region spanning x ${pct(region.x)}–${pct(region.x + region.width)}, y ${pct(region.y)}–${pct(region.y + region.height)} of the frame`;
  const measure = target.realMeasureMm
    ? `The item's real size is approximately ${Math.round(target.realMeasureMm)} mm; render it at a realistic scale for that measurement.`
    : "No real measurement was given: use a conservative, physically plausible scale and do NOT imply an exact fit or size.";
  const editScope = "Edit ONLY inside/around that region for physical integration (contact, occlusion, shadow, reflection). Everything outside it — the person, room, background, existing objects, framing and camera — must stay pixel-identical to the source canvas.";

  if (mode === "jewelry") {
    const anchor = target.anchor ? ` at the marked point (x ${pct(target.anchor.x)}, y ${pct(target.anchor.y)})` : "";
    const part = target.bodyPart ? ` on the ${target.bodyPart}` : "";
    return `Place the jewelry precisely${anchor}${part}, inside ${regionText}. Keep the body part's anatomy, the piece's part count, stones, settings and metal exactly as in the reference. ${measure} ${editScope}`;
  }
  if (mode === "home") {
    const surface = target.surface ?? "floor";
    return `Place the item on the ${surface} within ${regionText}, flush with that plane. No floating, no clipping through the wall/floor/ceiling or other furniture, no overlap with existing objects. ${measure} ${editScope}`;
  }
  if (mode === "vehicle") {
    const surface = target.surface ?? "ground";
    return `Park the vehicle on the drivable ${surface} within ${regionText}. Preserve exactly the vehicle side and orientation visible in the reference — do NOT invent an unseen side, redesign bodywork, wheels, lights or badges. All tyres rest on the ground with a real contact shadow. ${editScope}`;
  }
  // clothing
  return `Fit the garment within ${regionText} on the person. ${editScope}`;
}
