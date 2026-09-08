import {
  EXPECTED_BODY_PART,
  type PlacementSurface,
  type PlacementTarget,
  type VisualizationMode,
  type VisualizationSubtype
} from "../domain.js";
import { ImageQualityService } from "./image-quality-service.js";

type Lang = "tr" | "en";

/**
 * Q02: ücretli üretim çağrısından ÖNCE fırlatılır. Bu hata worker'a hiç ulaşmaz —
 * route katmanında yakalanıp kredi düşülmeden döndürülür.
 */
export class InputGateError extends Error {
  constructor(
    message: string,
    readonly statusCode = 422,
    readonly code = "INPUT_REJECTED",
    readonly guidance?: { tr: string; en: string }
  ) {
    super(message);
  }
}

const REQUIRED_SURFACE: Record<VisualizationMode, PlacementSurface[]> = {
  clothing: ["body"],
  jewelry: ["body"],
  home: ["floor", "wall", "table"],
  vehicle: ["road", "ground"]
};

const MIN_REGION_AREA = 0.015; // hedef bölge kadrajın en az %1,5'i olmalı
const MAX_REGION_AREA = 0.96;

function pick(language: Lang, tr: string, en: string) {
  return language === "tr" ? tr : en;
}

function guide(tr: string, en: string) {
  return { tr, en };
}

/** Q02: her modun kendi hedef-bölge sözleşmesi + ortak foto kalite kapısı. */
export class InputGateService {
  constructor(private readonly quality = new ImageQualityService()) {}

  /**
   * @returns Doğrulanmış (gerekirse güvenli varsayılana tamamlanmış) hedef.
   * @throws InputGateError — kötü foto veya sözleşmeye aykırı hedef.
   */
  async assertVisualizationReady(
    itemPhoto: Buffer,
    mode: VisualizationMode,
    subtype: VisualizationSubtype,
    target: PlacementTarget | undefined,
    language: Lang = "tr"
  ): Promise<{ target: PlacementTarget; usedDefault: boolean }> {
    // 1) Ortak foto kalite kapısı — bulanık, karanlık, aşırı sıkıştırılmış, çok düşük çözünürlük.
    const report = await this.quality.analyze(itemPhoto);
    const critical = report.issues.find((issue) => issue.severity === "critical");
    if (critical) {
      throw new InputGateError(
        pick(language, critical.message, "The product photo is not usable: it is too blurry, too dark, too bright, or too low resolution."),
        422,
        `INPUT_QUALITY_${critical.code}`,
        guide(
          "Ürün fotoğrafını daha iyi ışıkta, net ve yüksek çözünürlükte yeniden çekin.",
          "Retake the product photo in better light, sharp and at higher resolution."
        )
      );
    }

    // 2) Hedef-bölge sözleşmesi.
    if (!target) {
      return { target: defaultTarget(mode, subtype), usedDefault: true };
    }
    this.assertRegion(target.region, language);

    if (mode === "jewelry") {
      if (!target.anchor) {
        throw new InputGateError(
          pick(language, "Takının takılacağı noktayı işaretleyin.", "Mark where the jewelry should sit."),
          422,
          "JEWELRY_ANCHOR_MISSING",
          guide("Kulak, boyun, bilek veya parmak üzerinde bir nokta seçin.", "Pick a point on the ear, neck, wrist, or finger.")
        );
      }
      if (!within01(target.anchor.x) || !within01(target.anchor.y)) {
        throw new InputGateError("Yerleştirme noktası fotoğrafın dışında.", 422, "JEWELRY_ANCHOR_OUT_OF_BOUNDS");
      }
    }

    if (mode === "home") {
      if (!target.surface) {
        throw new InputGateError(
          pick(language, "Ürünün konacağı zemini veya duvarı seçin.", "Choose the floor or wall where the item goes."),
          422,
          "ROOM_SURFACE_MISSING"
        );
      }
      if (!REQUIRED_SURFACE.home.includes(target.surface)) {
        throw new InputGateError(
          pick(language, "Ev ürünleri yalnız zemin, duvar veya masa yüzeyine yerleştirilir.", "Home items can only be placed on a floor, wall, or table."),
          422,
          "WRONG_ROOM_SURFACE"
        );
      }
    }

    if (mode === "vehicle") {
      if (!target.surface) {
        throw new InputGateError(
          pick(language, "Aracın duracağı yol veya zemin alanını seçin.", "Choose the road or ground the vehicle will sit on."),
          422,
          "VEHICLE_SURFACE_MISSING"
        );
      }
      if (!REQUIRED_SURFACE.vehicle.includes(target.surface)) {
        throw new InputGateError(
          pick(language, "Araç yalnız sürülebilir yol veya park zeminine yerleştirilir.", "A vehicle can only be placed on a drivable road or parking ground."),
          422,
          "WRONG_VEHICLE_SURFACE"
        );
      }
    }

    if (mode === "clothing" && target.surface && target.surface !== "body") {
      throw new InputGateError(
        pick(language, "Kıyafet yalnız bir kişinin üzerine giydirilir.", "Clothing can only be worn on a person."),
        422,
        "CLOTHING_REGION_MISMATCH"
      );
    }

    // 3) Yanlış organ: istemci açık bir bodyPart gönderdiyse alttürle tutarlı olmalı.
    const expected = EXPECTED_BODY_PART[`${mode}:${subtype}`];
    if (expected && target.bodyPart && target.bodyPart !== expected) {
      throw new InputGateError(
        pick(
          language,
          `Bu ürün için beklenen bölge "${expected}"; gönderilen "${target.bodyPart}".`,
          `Expected body area "${expected}" for this item; received "${target.bodyPart}".`
        ),
        422,
        "TARGET_WRONG_BODY_PART"
      );
    }

    // 4) Kıyafetin eksik görünmesi: elbise/dış giyim için hedef bölge dikey olarak çok kısa.
    if (mode === "clothing" && (subtype === "dress" || subtype === "outerwear") && target.region.height < 0.3) {
      throw new InputGateError(
        pick(language, "Elbise/dış giyim için kişinin tamamı kadraja girmeli.", "The full person must be in frame for a dress or outerwear."),
        422,
        "GARMENT_NOT_FULLY_VISIBLE"
      );
    }

    return {
      target: { ...target, bodyPart: target.bodyPart ?? expected, surface: target.surface ?? defaultSurface(mode) },
      usedDefault: false
    };
  }

  private assertRegion(region: PlacementTarget["region"], language: Lang) {
    const inside =
      within01(region.x) && within01(region.y) &&
      region.width > 0 && region.height > 0 &&
      region.x + region.width <= 1.001 && region.y + region.height <= 1.001;
    if (!inside) {
      throw new InputGateError("Hedef bölge fotoğraf sınırlarının dışında.", 422, "TARGET_REGION_OUT_OF_BOUNDS");
    }
    const area = region.width * region.height;
    if (area < MIN_REGION_AREA) {
      throw new InputGateError(
        pick(language, "Seçilen alan çok küçük; ürün burada net görünmez.", "The selected area is too small for the product to read clearly."),
        422,
        "TARGET_TOO_SMALL",
        guide("Ürünü daha büyük gösteren bir bölge seçin veya daha yakından çekin.", "Pick a larger area or shoot the product closer.")
      );
    }
    if (area > MAX_REGION_AREA) {
      throw new InputGateError("Seçilen alan neredeyse tüm kareyi kaplıyor.", 422, "TARGET_TOO_LARGE");
    }
  }
}

function within01(value: number) {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}

function defaultSurface(mode: VisualizationMode): PlacementSurface {
  return mode === "home" ? "floor" : mode === "vehicle" ? "ground" : "body";
}

function defaultTarget(mode: VisualizationMode, subtype: VisualizationSubtype): PlacementTarget {
  return {
    region: { x: 0.28, y: 0.28, width: 0.44, height: 0.44 },
    surface: defaultSurface(mode),
    anchor: mode === "jewelry" ? { x: 0.5, y: 0.5 } : undefined,
    bodyPart: EXPECTED_BODY_PART[`${mode}:${subtype}`]
  };
}
