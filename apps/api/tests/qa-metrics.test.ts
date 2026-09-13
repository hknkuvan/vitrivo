import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { measureAlphaCoverage, measureBorderWhiteness } from "../src/services/qa-metrics.js";

/**
 * Madde 9 (VITRIVO son tamamlama turu, 2026-09-13): Görsel QA ölçüm altyapısı.
 * Bu ölçüm fonksiyonları hiçbir üretim çıktısını DEĞİŞTİRMEZ — yalnız sentetik,
 * bilinen-doğru fixture'lar üzerinde beklenen sayısal sonucu verdiklerini doğrular.
 */
describe("Madde 9 — qa-metrics (salt okunur görsel ölçüm)", () => {
  it("measureAlphaCoverage: tam opak görselde opaquePixelRatio ≈ 1, diğerleri ≈ 0", async () => {
    const buffer = await sharp({ create: { width: 40, height: 40, channels: 4, background: { r: 10, g: 20, b: 30, alpha: 1 } } }).png().toBuffer();
    const report = await measureAlphaCoverage(buffer);
    expect(report).toMatchObject({ width: 40, height: 40 });
    expect(report.opaquePixelRatio).toBeCloseTo(1, 2);
    expect(report.transparentPixelRatio).toBeCloseTo(0, 2);
    expect(report.softEdgePixelRatio).toBeCloseTo(0, 2);
  });

  it("measureAlphaCoverage: tam şeffaf görselde transparentPixelRatio ≈ 1", async () => {
    const buffer = await sharp({ create: { width: 30, height: 30, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const report = await measureAlphaCoverage(buffer);
    expect(report.transparentPixelRatio).toBeCloseTo(1, 2);
    expect(report.opaquePixelRatio).toBeCloseTo(0, 2);
  });

  it("measureAlphaCoverage: yarısı opak yarısı şeffaf bileşik görselde oranlar ~%50/%50", async () => {
    const opaqueHalf = await sharp({ create: { width: 20, height: 40, channels: 4, background: { r: 200, g: 0, b: 0, alpha: 1 } } }).png().toBuffer();
    const canvas = await sharp({ create: { width: 40, height: 40, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: opaqueHalf, left: 0, top: 0 }])
      .png()
      .toBuffer();
    const report = await measureAlphaCoverage(canvas);
    expect(report.opaquePixelRatio).toBeCloseTo(0.5, 1);
    expect(report.transparentPixelRatio).toBeCloseTo(0.5, 1);
  });

  it("measureBorderWhiteness: saf beyaz kenarlı görselde sapma 0'a çok yakın", async () => {
    const buffer = await sharp({ create: { width: 100, height: 100, channels: 3, background: "#ffffff" } }).png().toBuffer();
    const report = await measureBorderWhiteness(buffer);
    expect(report.averageColor).toEqual({ r: 255, g: 255, b: 255 });
    expect(report.deviationFromWhite).toBe(0);
  });

  it("measureBorderWhiteness: koyu gri kenarlı görselde sapma belirgin şekilde 0'dan büyük", async () => {
    const buffer = await sharp({ create: { width: 100, height: 100, channels: 3, background: "#808080" } }).png().toBuffer();
    const report = await measureBorderWhiteness(buffer);
    expect(report.deviationFromWhite).toBeGreaterThan(100);
  });
});
