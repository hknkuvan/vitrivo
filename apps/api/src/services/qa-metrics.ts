import sharp from "sharp";

/**
 * Madde 9 (VITRIVO son tamamlama turu, 2026-09-13): Görsel QA ÖLÇÜM altyapısı.
 *
 * Bu modül SALT OKUNUR ölçüm fonksiyonları içerir — hiçbir üretim/servis yolundan
 * (job-worker.ts, image-service.ts, app.ts route'ları) ÇAĞRILMAZ ve kullanıcıya
 * dönen çıktıyı hiçbir şekilde değiştirmez. Yalnızca `qa/` script'lerinden ve
 * kendi testlerinden (qa-metrics.test.ts) kullanılır — mevcut `qa-background.ts`
 * gibi araçların ürettiği before/after görselleri ÜZERİNE, insan gözünün yanında
 * nesnel/tekrarlanabilir sayısal bir ölçüm katmanı ekler.
 */

export type AlphaCoverageReport = {
  width: number;
  height: number;
  /** alpha > 250 olan piksellerin oranı — "tam opak konu" alanı. */
  opaquePixelRatio: number;
  /** 5 <= alpha <= 250 olan piksellerin oranı — kenar yumuşatma/geçiş bandı. */
  softEdgePixelRatio: number;
  /** alpha < 5 olan piksellerin oranı — tam şeffaf/arka plan. */
  transparentPixelRatio: number;
};

/**
 * Bir PNG kesimin alfa kanalını histogram'lar. Sağlıklı bir ürün kesimi genelde
 * gözle görülür ama küçük bir yumuşak kenar bandına sahiptir (tamamen 0/255 ikili
 * bir maske, testere dişi/pikselli kenar anlamına gelir); bu fonksiyon o oranı
 * ölçülebilir kılar — bir kabul EŞİĞİ dayatmaz (eşikler QA/insan incelemesinde).
 */
export async function measureAlphaCoverage(buffer: Buffer): Promise<AlphaCoverageReport> {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const channels = info.channels;
  const totalPixels = info.width * info.height;
  let opaque = 0;
  let soft = 0;
  let transparent = 0;
  for (let index = 0; index < totalPixels; index += 1) {
    const alpha = data[index * channels + (channels - 1)]!;
    if (alpha > 250) opaque += 1;
    else if (alpha < 5) transparent += 1;
    else soft += 1;
  }
  return {
    width: info.width,
    height: info.height,
    opaquePixelRatio: round4(opaque / totalPixels),
    softEdgePixelRatio: round4(soft / totalPixels),
    transparentPixelRatio: round4(transparent / totalPixels)
  };
}

export type BorderWhitenessReport = {
  /** Kenar şeridindeki ortalama renk (RGB, 0-255). */
  averageColor: { r: number; g: number; b: number };
  /** Ortalama rengin saf beyazdan (255,255,255) öklid sapması — 0 = mükemmel beyaz. */
  deviationFromWhite: number;
};

/**
 * Görselin dış kenarındaki ince bir şeritteki ortalama rengi ölçer ve saf beyazdan
 * sapmasını hesaplar. "Beyaz fon" kompozisyon çıktılarının (composeProfessional
 * white_studio, createAiWhiteBackground) gerçekten temiz/tekdüze beyaz kalıp
 * kalmadığını nesnel biçimde izlemek için — üretim mantığına dokunmaz.
 */
export async function measureBorderWhiteness(buffer: Buffer, borderFraction = 0.04): Promise<BorderWhitenessReport> {
  const flattened = await sharp(buffer).flatten({ background: "#ffffff" }).raw().toBuffer({ resolveWithObject: true });
  const { data, info } = flattened;
  const channels = info.channels;
  const borderPx = Math.max(1, Math.round(Math.min(info.width, info.height) * borderFraction));
  let sumR = 0, sumG = 0, sumB = 0, count = 0;
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const onBorder = x < borderPx || y < borderPx || x >= info.width - borderPx || y >= info.height - borderPx;
      if (!onBorder) continue;
      const offset = (y * info.width + x) * channels;
      sumR += data[offset]!;
      sumG += data[offset + 1]!;
      sumB += data[offset + 2]!;
      count += 1;
    }
  }
  const averageColor = { r: Math.round(sumR / count), g: Math.round(sumG / count), b: Math.round(sumB / count) };
  const deviationFromWhite = round4(Math.sqrt(
    (255 - averageColor.r) ** 2 + (255 - averageColor.g) ** 2 + (255 - averageColor.b) ** 2
  ));
  return { averageColor, deviationFromWhite };
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}
