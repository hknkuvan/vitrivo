import OpenAI from "openai";
import sharp from "sharp";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import type { VisualizationMode, VisualizationSubtype } from "../domain.js";

export type ProductIdentityRoute = "strict_validation" | "generative";
export type ProductKind = "shoe" | "furniture" | "simple_accessory" | "other";

export type ProductRiskAssessment = {
  route: ProductIdentityRoute;
  productKind: ProductKind;
  transparentOrGlass: boolean;
  criticalTextOrLogo: boolean;
  reasons: string[];
  /** Q04: risk analizi gerçekten çalıştı mı. false → temkinli varsayım; Profesyonel Yeniden Çekim'i bloke etmez. */
  confident?: boolean;
};

export type ProductIdentityComparison = {
  evaluationAvailable?: boolean;
  passed: boolean;
  overallScore: number;
  shapeScore: number;
  colorScore: number;
  materialScore: number;
  brandingScore: number;
  contextScore?: number;
  placementScore?: number;
  severeMismatch: boolean;
  reasons: string[];
};

export type IdentityComparisonContext = {
  mode: VisualizationMode;
  subtype: VisualizationSubtype;
  contextImage: Buffer;
};

/** Q05: Kıyafet Deneme ücretli çağrı öncesi giriş kontrolü. */
export type TryOnInputAssessment = {
  available: boolean;
  personCount: number;
  garmentMatchesSubtype: boolean;
  fullBodyVisible: boolean;
  targetAreaVisible: boolean;
  reasons: string[];
};

export interface ProductIdentityAnalyzer {
  available(): boolean;
  assess(references: Buffer[], category?: string): Promise<ProductRiskAssessment>;
  compare(references: Buffer[], candidate: Buffer, criticalTextOrLogo: boolean, context?: IdentityComparisonContext): Promise<ProductIdentityComparison>;
  assessTryOnInput?(personImage: Buffer, garmentImage: Buffer, subtype: VisualizationSubtype): Promise<TryOnInputAssessment>;
}

const assessmentSchema = z.object({
  product_kind: z.enum(["shoe", "furniture", "simple_accessory", "other"]),
  transparent_or_glass: z.boolean(),
  critical_text_or_logo: z.boolean(),
  reasons: z.array(z.string()).max(5)
});

const comparisonSchema = z.object({
  score_scale: z.literal("0_to_100"),
  overall_score: z.number().int().min(0).max(100),
  shape_score: z.number().int().min(0).max(100),
  color_score: z.number().int().min(0).max(100),
  material_score: z.number().int().min(0).max(100),
  branding_score: z.number().int().min(0).max(100),
  severe_mismatch: z.boolean(),
  reasons: z.array(z.string()).max(6)
});

const contextComparisonSchema = z.object({
  score_scale: z.literal("0_to_100"),
  context_score: z.number().int().min(0).max(100),
  placement_score: z.number().int().min(0).max(100),
  severe_mismatch: z.boolean(),
  reasons: z.array(z.string()).max(6)
});

const assessmentJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["product_kind", "transparent_or_glass", "critical_text_or_logo", "reasons"],
  properties: {
    product_kind: { type: "string", enum: ["shoe", "furniture", "simple_accessory", "other"] },
    transparent_or_glass: { type: "boolean" },
    critical_text_or_logo: { type: "boolean" },
    reasons: { type: "array", maxItems: 5, items: { type: "string" } }
  }
} as const;

const comparisonJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["score_scale", "overall_score", "shape_score", "color_score", "material_score", "branding_score", "severe_mismatch", "reasons"],
  properties: {
    score_scale: { type: "string", enum: ["0_to_100"] },
    overall_score: { type: "integer", minimum: 0, maximum: 100, description: "Identity fidelity percentage: 100 is identical, 0 is unrelated. Never a 0-1 probability." },
    shape_score: { type: "integer", minimum: 0, maximum: 100 },
    color_score: { type: "integer", minimum: 0, maximum: 100 },
    material_score: { type: "integer", minimum: 0, maximum: 100 },
    branding_score: { type: "integer", minimum: 0, maximum: 100 },
    severe_mismatch: { type: "boolean" },
    reasons: { type: "array", maxItems: 6, items: { type: "string" } }
  }
} as const;

export class ProductIdentityService implements ProductIdentityAnalyzer {
  constructor(private readonly config: AppConfig) {}

  available() {
    return Boolean(this.config.OPENAI_API_KEY);
  }

  async assess(references: Buffer[], category = "auto"): Promise<ProductRiskAssessment> {
    if (!this.available()) return conservativeAssessment("Kimlik analiz servisi yapılandırılmamış.");
    try {
      const output = assessmentSchema.parse(await this.structuredVision(
        "vitrivo_product_risk",
        assessmentJsonSchema,
        [
          "Classify the exact ecommerce product in the supplied reference images for a safe image-edit routing decision.",
          `The user-selected category is ${category}; treat it only as a hint and trust visible evidence.`,
          "Set transparent_or_glass true for glass, transparent/translucent products, clear windows, bottles, jars, or packaging whose transparency/refraction is identity-critical.",
          "Set critical_text_or_logo true when any visible brand mark, label, model name, printed wording, engraving, serial-like marking, or distinctive typography must remain exact.",
          "product_kind may be shoe, furniture, or simple_accessory only when that description is visually unambiguous. A simple_accessory is a logo-free, non-transparent, geometrically simple object. Everything else is other.",
          "Return concise reasons based only on visible evidence."
        ].join(" "),
        references.slice(0, 3)
      ));
      const route = chooseProductIdentityRoute(output.product_kind, output.transparent_or_glass, output.critical_text_or_logo);
      return {
        route,
        productKind: output.product_kind,
        transparentOrGlass: output.transparent_or_glass,
        criticalTextOrLogo: output.critical_text_or_logo,
        reasons: output.reasons,
        confident: true
      };
    } catch (error) {
      console.warn("Ürün kimlik risk analizi başarısız; güvenli rota seçildi:", error instanceof Error ? error.message : error);
      return conservativeAssessment("Ürün riski doğrulanamadığı için sıkı kimlik doğrulaması seçildi.");
    }
  }

  /**
   * Q05: Kıyafet Deneme'de ücretli görsel çağrısından ÖNCE ucuz bir vision kontrolü
   * (gpt-4.1-mini). Vision yapılandırılmamışsa `available:false` döner — çağıran
   * geçişe izin verir (kapı uygulanamaz), sonuç yine Beta etiketiyle sunulur.
   */
  async assessTryOnInput(personImage: Buffer, garmentImage: Buffer, subtype: VisualizationSubtype): Promise<TryOnInputAssessment> {
    if (!this.available()) {
      return { available: false, personCount: 1, garmentMatchesSubtype: true, fullBodyVisible: true, targetAreaVisible: true, reasons: [] };
    }
    try {
      const schema = {
        type: "object", additionalProperties: false,
        required: ["person_count", "garment_matches_subtype", "full_body_visible", "target_area_visible", "reasons"],
        properties: {
          person_count: { type: "integer", minimum: 0, maximum: 20 },
          garment_matches_subtype: { type: "boolean" },
          full_body_visible: { type: "boolean" },
          target_area_visible: { type: "boolean" },
          reasons: { type: "array", maxItems: 6, items: { type: "string" } }
        }
      } as const;
      const output = z.object({
        person_count: z.number().int(),
        garment_matches_subtype: z.boolean(),
        full_body_visible: z.boolean(),
        target_area_visible: z.boolean(),
        reasons: z.array(z.string()).max(6)
      }).parse(await this.structuredVision(
        "vitrivo_tryon_input",
        schema,
        [
          "Exactly TWO images follow: first the PERSON PHOTO, second the GARMENT REFERENCE.",
          `The user wants a virtual clothing preview for garment type "${subtype}" (top, bottom, dress, or outerwear).`,
          "person_count: how many distinct real people appear in the PERSON PHOTO (0 if none / not a person photo).",
          "garment_matches_subtype: true only if the GARMENT REFERENCE is clearly the requested garment type.",
          "full_body_visible: true if the person is shown at least from head to hips (top/bottom) or head to ankles (dress/outerwear) with the target area unobstructed.",
          "target_area_visible: true if the body region that would wear this garment is visible and not cropped or hidden.",
          "Report concise observable reasons only."
        ].join(" "),
        [personImage, garmentImage],
        ["PERSON PHOTO:", "GARMENT REFERENCE:"]
      ));
      return {
        available: true,
        personCount: output.person_count,
        garmentMatchesSubtype: output.garment_matches_subtype,
        fullBodyVisible: output.full_body_visible,
        targetAreaVisible: output.target_area_visible,
        reasons: output.reasons
      };
    } catch (error) {
      console.warn("Kıyafet deneme giriş kontrolü başarısız; geçişe izin verildi:", error instanceof Error ? error.message : error);
      return { available: false, personCount: 1, garmentMatchesSubtype: true, fullBodyVisible: true, targetAreaVisible: true, reasons: [] };
    }
  }

  async compare(references: Buffer[], candidate: Buffer, criticalTextOrLogo: boolean, context?: IdentityComparisonContext): Promise<ProductIdentityComparison> {
    if (!this.available()) return failedComparison("Kimlik karşılaştırma servisi yapılandırılmamış.");
    try {
      const productPromise = this.structuredVision(
        "vitrivo_identity_comparison",
        comparisonJsonSchema,
        [
          "Compare one generated ecommerce photograph against reference photos of the exact same physical product.",
          "SCORING CONTRACT: every score is an INTEGER PERCENTAGE from 0 to 100. 100 = exact match, 90 = close match with minor acceptable differences, 50 = substantial drift, 0 = unrelated. Identical source and candidate images must score 100, NEVER 1. Do not use normalized 0-1 scores or probabilities. Set score_scale to 0_to_100.",
          `The FIRST ${Math.min(references.length, 3)} image(s) are PRODUCT REFERENCES; the LAST image is the GENERATED CANDIDATE. No person/room canvas reference is included in this product-only check.`,
          context ? "Allow only the mode-specific wearing or placement transformations described below." : "Allow only changes caused by lighting, background, crop, lens correction, and a viewpoint supported by the source references.",
          context ? visualizationComparisonInstructions(context) : "Compare the product itself, not the background or its position in the frame. For glass/metal, physically appropriate changes to environmental reflections and refraction are allowed; preserve shape, material and contents.",
          "Score identity fidelity for geometry/silhouette, proportions and part count; base color/pattern; material/texture/transparency/contents; and exact visible logo, label, typography and markings.",
          "If no branding or readable text exists in the source and none was invented in the candidate, branding_score is 100. Do not penalize absent branding or unreadable microscopic text without visible evidence of alteration.",
          "Set severe_mismatch true for redesigned geometry, missing or added parts, changed contents/liquid level, invented or corrupted text/logo, materially wrong color/material, or an unsupported new side.",
          "Do not reward photographic beauty. Judge whether a buyer would receive the exact same product."
        ].join(" "),
        [...references.slice(0, 3), candidate]
      );
      // Product and canvas judgments must be independent. A real negative control
      // (correct car, beach instead of source room) fooled the combined evaluator.
      // They are independent network calls, so execute them concurrently instead
      // of adding both evaluator latencies to every generation.
      const canvasPromise = context ? this.compareCanvas(context, candidate) : Promise.resolve(undefined);
      const [rawOutput, canvas] = await Promise.all([productPromise, canvasPromise]);
      const output = comparisonSchema.parse(rawOutput);
      const contextScore = canvas?.context_score;
      const placementScore = canvas?.placement_score;
      const contextPassed = !context || (canvas !== undefined && !canvas.severe_mismatch && canvas.context_score >= 85 && canvas.placement_score >= 80);
      const reasons = [...(canvas?.reasons ?? []), ...output.reasons];
      if (contextScore !== undefined && contextScore < 85) reasons.push("Restore the original person's identity/anatomy, room structure and unedited framing outside the target region.");
      if (placementScore !== undefined && placementScore < 80) reasons.push("Correct target-region placement, realistic scale, grounding, occlusion and matching light.");
      const passed = contextPassed && identityScoresPass({
        overallScore: output.overall_score,
        shapeScore: output.shape_score,
        colorScore: output.color_score,
        materialScore: output.material_score,
        brandingScore: output.branding_score,
        severeMismatch: output.severe_mismatch
      }, criticalTextOrLogo, this.config.PRODUCT_IDENTITY_MIN_SCORE);
      return {
        evaluationAvailable: true,
        contextScore,
        placementScore,
        passed,
        overallScore: output.overall_score,
        shapeScore: output.shape_score,
        colorScore: output.color_score,
        materialScore: output.material_score,
        brandingScore: output.branding_score,
        severeMismatch: output.severe_mismatch || Boolean(canvas?.severe_mismatch),
        reasons
      };
    } catch (error) {
      console.warn("Ürün kimlik karşılaştırması başarısız:", error instanceof Error ? error.message : error);
      return failedComparison("Kimlik puanı güvenilir biçimde hesaplanamadı.");
    }
  }

  private async compareCanvas(context: IdentityComparisonContext, candidate: Buffer) {
    return contextComparisonSchema.parse(await this.structuredVision(
      "vitrivo_canvas_comparison",
      {
        type: "object", additionalProperties: false,
        required: ["score_scale", "context_score", "placement_score", "severe_mismatch", "reasons"],
        properties: {
          score_scale: { type: "string", enum: ["0_to_100"] },
          context_score: { type: "integer", minimum: 0, maximum: 100 },
          placement_score: { type: "integer", minimum: 0, maximum: 100 },
          severe_mismatch: { type: "boolean" },
          reasons: { type: "array", maxItems: 6, items: { type: "string" } }
        }
      },
      [
        "Verify whether an image edit preserved its SOURCE CANVAS. Exactly TWO images follow: first ORIGINAL CANVAS, second EDITED RESULT. No product reference photo is provided in this check.",
        `Requested edit: ${context.mode}/${context.subtype}, insert/wear the item in the original canvas.`,
        "The RESULT must depict the SAME person/room/location and SAME camera framing as the ORIGINAL CANVAS. A different setting is NEVER acceptable, even if the product looks correct or the new scene is attractive. Compare the actual content of the two images, not their presence in this request.",
        "For example, original empty indoor room vs resulting outdoor car park is context_score 0 and severe_mismatch true. The fact that the original file still exists does not count as preserving it in the result.",
        "For people compare facial structure, expression, skin, hair, pose, hands and clothes outside the target region. For places compare walls, openings, horizon, road markings and existing objects. Only item-covered regions and physically necessary shadows/occlusion may change. Natural clothing folds are allowed; a different person, remodeled room or missing anatomy is not.",
        "context_score: INTEGER 0-100, 100 = same original canvas outside the edit, 0 = unrelated/destroyed. placement_score: INTEGER 0-100 for correct selected region, realistic scale, contact, lighting and occlusion. severe_mismatch is true for wrong person/location, malformed anatomy, floating/misplaced item or missing target region. Give concise observable defect reasons, not generic praise."
      ].join(" "),
      [context.contextImage, candidate],
      ["ORIGINAL CANVAS — this person/location must survive the edit:", "EDITED RESULT — compare its unedited areas directly to the ORIGINAL CANVAS:"]
    ));
  }

  private async structuredVision(name: string, schema: Record<string, unknown>, prompt: string, images: Buffer[], labels?: string[]) {
    const client = new OpenAI({ apiKey: this.config.OPENAI_API_KEY });
    const content: Array<{ type: "input_text"; text: string } | { type: "input_image"; image_url: string; detail: "high" }> = [
      { type: "input_text", text: prompt }
    ];
    for (const [index, image] of images.entries()) {
      if (labels?.[index]) content.push({ type: "input_text", text: labels[index]! });
      const normalized = await sharp(image).rotate().resize(1280, 1280, { fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#ffffff" }).jpeg({ quality: 95, chromaSubsampling: "4:4:4" }).toBuffer();
      content.push({ type: "input_image", image_url: `data:image/jpeg;base64,${normalized.toString("base64")}`, detail: "high" });
    }
    const response = await client.responses.create({
      model: this.config.OPENAI_MODEL,
      input: [{ role: "user", content }],
      text: { format: { type: "json_schema", name, strict: true, schema } },
      max_output_tokens: 900,
      store: false
    });
    return JSON.parse(response.output_text) as unknown;
  }
}

export function chooseProductIdentityRoute(productKind: ProductKind, transparentOrGlass: boolean, criticalTextOrLogo: boolean): ProductIdentityRoute {
  const allowed = productKind === "shoe" || productKind === "furniture" || productKind === "simple_accessory";
  return allowed && !transparentOrGlass && !criticalTextOrLogo ? "generative" : "strict_validation";
}

export function identityScoresPass(
  scores: Pick<ProductIdentityComparison, "overallScore" | "shapeScore" | "colorScore" | "materialScore" | "brandingScore" | "severeMismatch">,
  criticalTextOrLogo: boolean,
  minimumOverall = 84
) {
  return !scores.severeMismatch
    && scores.overallScore >= minimumOverall
    && scores.shapeScore >= 82
    && scores.colorScore >= 80
    && scores.materialScore >= 76
    && (!criticalTextOrLogo || scores.brandingScore >= 92);
}

function conservativeAssessment(reason: string): ProductRiskAssessment {
  return { route: "strict_validation", productKind: "other", transparentOrGlass: false, criticalTextOrLogo: true, reasons: [reason], confident: false };
}

function failedComparison(reason: string): ProductIdentityComparison {
  return { evaluationAvailable: false, passed: false, overallScore: 0, shapeScore: 0, colorScore: 0, materialScore: 0, brandingScore: 0, severeMismatch: true, reasons: [reason] };
}

function visualizationComparisonInstructions(context: IdentityComparisonContext): string {
  const common = `Evaluate ${context.mode}/${context.subtype}. Locate the referenced product INSIDE the candidate, allowing placement scale, translation, natural occlusion and scene lighting. Judge the referenced product only; person/room preservation is checked independently. A missing product is a severe mismatch.`;
  const rules: Record<VisualizationMode, string> = {
    clothing: "Flat or hanging fabric becomes naturally draped on the person: folds, silhouette from wearing and garment pose are expected changes, NOT redesigned geometry. Check cut, neckline, sleeve/hem length, seams, pattern and logo.",
    jewelry: "Check piece count, stones/settings, metal, engraving, fastening and relative proportions; check plausible placement and scale at the selected body region. Natural partial occlusion by skin/hair is allowed.",
    home: "Check furniture/accessory geometry, legs, hardware, material and proportions. Allow perspective matching to the room and natural contact shadow.",
    vehicle: "Check body model, wheels, lights, paint and trim; allow reflections matching the destination. Unsupported redesigned bodywork is a severe mismatch."
  };
  return `${common} ${rules[context.mode]}`;
}
