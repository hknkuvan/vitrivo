import OpenAI from "openai";
import sharp from "sharp";
import { z } from "zod";
import type { AppConfig } from "../config.js";

export type ProductIdentityRoute = "identity_preserved" | "generative";
export type ProductKind = "shoe" | "furniture" | "simple_accessory" | "other";

export type ProductRiskAssessment = {
  route: ProductIdentityRoute;
  productKind: ProductKind;
  transparentOrGlass: boolean;
  criticalTextOrLogo: boolean;
  reasons: string[];
};

export type ProductIdentityComparison = {
  passed: boolean;
  overallScore: number;
  shapeScore: number;
  colorScore: number;
  materialScore: number;
  brandingScore: number;
  severeMismatch: boolean;
  reasons: string[];
};

export interface ProductIdentityAnalyzer {
  available(): boolean;
  assess(references: Buffer[], category?: string): Promise<ProductRiskAssessment>;
  compare(references: Buffer[], candidate: Buffer, criticalTextOrLogo: boolean): Promise<ProductIdentityComparison>;
}

const assessmentSchema = z.object({
  product_kind: z.enum(["shoe", "furniture", "simple_accessory", "other"]),
  transparent_or_glass: z.boolean(),
  critical_text_or_logo: z.boolean(),
  reasons: z.array(z.string()).max(5)
});

const comparisonSchema = z.object({
  overall_score: z.number().min(0).max(100),
  shape_score: z.number().min(0).max(100),
  color_score: z.number().min(0).max(100),
  material_score: z.number().min(0).max(100),
  branding_score: z.number().min(0).max(100),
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
  required: ["overall_score", "shape_score", "color_score", "material_score", "branding_score", "severe_mismatch", "reasons"],
  properties: {
    overall_score: { type: "number", minimum: 0, maximum: 100 },
    shape_score: { type: "number", minimum: 0, maximum: 100 },
    color_score: { type: "number", minimum: 0, maximum: 100 },
    material_score: { type: "number", minimum: 0, maximum: 100 },
    branding_score: { type: "number", minimum: 0, maximum: 100 },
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
        reasons: output.reasons
      };
    } catch (error) {
      console.warn("Ürün kimlik risk analizi başarısız; güvenli rota seçildi:", error instanceof Error ? error.message : error);
      return conservativeAssessment("Ürün riski doğrulanamadığı için Kimliği Koru seçildi.");
    }
  }

  async compare(references: Buffer[], candidate: Buffer, criticalTextOrLogo: boolean): Promise<ProductIdentityComparison> {
    if (!this.available()) return failedComparison("Kimlik karşılaştırma servisi yapılandırılmamış.");
    try {
      const output = comparisonSchema.parse(await this.structuredVision(
        "vitrivo_identity_comparison",
        comparisonJsonSchema,
        [
          "Compare one generated ecommerce photograph against reference photos of the exact same physical product.",
          "All images except the last are SOURCE REFERENCES; the LAST image is the GENERATED CANDIDATE.",
          "Allow only changes caused by lighting, background, crop, lens correction, and a viewpoint supported by the source references.",
          "Score identity fidelity for geometry/silhouette, proportions and part count; base color/pattern; material/texture/transparency/contents; and exact visible logo, label, typography and markings.",
          "Set severe_mismatch true for redesigned geometry, missing or added parts, changed contents/liquid level, invented or corrupted text/logo, materially wrong color/material, or an unsupported new side.",
          "Do not reward photographic beauty. Judge whether a buyer would receive the exact same product."
        ].join(" "),
        [...references.slice(0, 3), candidate]
      ));
      const passed = identityScoresPass({
        overallScore: output.overall_score,
        shapeScore: output.shape_score,
        colorScore: output.color_score,
        materialScore: output.material_score,
        brandingScore: output.branding_score,
        severeMismatch: output.severe_mismatch
      }, criticalTextOrLogo, this.config.PRODUCT_IDENTITY_MIN_SCORE);
      return {
        passed,
        overallScore: output.overall_score,
        shapeScore: output.shape_score,
        colorScore: output.color_score,
        materialScore: output.material_score,
        brandingScore: output.branding_score,
        severeMismatch: output.severe_mismatch,
        reasons: output.reasons
      };
    } catch (error) {
      console.warn("Ürün kimlik karşılaştırması başarısız:", error instanceof Error ? error.message : error);
      return failedComparison("Kimlik puanı güvenilir biçimde hesaplanamadı.");
    }
  }

  private async structuredVision(name: string, schema: Record<string, unknown>, prompt: string, images: Buffer[]) {
    const client = new OpenAI({ apiKey: this.config.OPENAI_API_KEY });
    const content: Array<{ type: "input_text"; text: string } | { type: "input_image"; image_url: string; detail: "high" }> = [
      { type: "input_text", text: prompt }
    ];
    for (const image of images) {
      const normalized = await sharp(image).rotate().resize(640, 640, { fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#ffffff" }).jpeg({ quality: 84, chromaSubsampling: "4:4:4" }).toBuffer();
      content.push({ type: "input_image", image_url: `data:image/jpeg;base64,${normalized.toString("base64")}`, detail: "high" });
    }
    const response = await client.responses.create({
      model: this.config.OPENAI_MODEL,
      input: [{ role: "user", content }],
      text: { format: { type: "json_schema", name, strict: true, schema } },
      max_output_tokens: 350,
      store: false
    });
    return JSON.parse(response.output_text) as unknown;
  }
}

export function chooseProductIdentityRoute(productKind: ProductKind, transparentOrGlass: boolean, criticalTextOrLogo: boolean): ProductIdentityRoute {
  const allowed = productKind === "shoe" || productKind === "furniture" || productKind === "simple_accessory";
  return allowed && !transparentOrGlass && !criticalTextOrLogo ? "generative" : "identity_preserved";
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
  return { route: "identity_preserved", productKind: "other", transparentOrGlass: false, criticalTextOrLogo: true, reasons: [reason] };
}

function failedComparison(reason: string): ProductIdentityComparison {
  return { passed: false, overallScore: 0, shapeScore: 0, colorScore: 0, materialScore: 0, brandingScore: 0, severeMismatch: true, reasons: [reason] };
}
