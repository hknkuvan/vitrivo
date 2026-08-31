import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { ShapeAnalysisService } from "../src/services/shape-analysis-service.js";

const service = new ShapeAnalysisService();

async function transparentCutout(svg: string) {
  return sharp({ create: { width: 300, height: 300, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: Buffer.from(svg), left: 0, top: 0 }])
    .png()
    .toBuffer();
}

describe("ShapeAnalysisService", () => {
  it("dikdörtgen bir kutu kesitini düz yüzey olarak işaretler", async () => {
    const input = await transparentCutout('<svg width="300" height="300"><rect x="40" y="60" width="200" height="150" fill="#334455"/></svg>');
    const report = await service.analyze(input);

    expect(report.isPlanar).toBe(true);
    expect(report.solidity).toBeGreaterThan(0.9);
    expect(report.rectangularity).toBeGreaterThan(0.9);
  });

  it("hafif açıyla çekilmiş (yamuk) bir kutuyu yine düz yüzey olarak işaretler", async () => {
    const input = await transparentCutout('<svg width="300" height="300"><polygon points="60,70 240,50 230,220 50,210" fill="#334455"/></svg>');
    const report = await service.analyze(input);

    expect(report.isPlanar).toBe(true);
  });

  it("içbükey bir yıldız şeklini (3D ürün vekili) düz yüzey olarak işaretlemez", async () => {
    const input = await transparentCutout(
      '<svg width="300" height="300"><polygon points="150,20 175,110 270,110 190,165 220,255 150,200 80,255 110,165 30,110 125,110" fill="#334455"/></svg>'
    );
    const report = await service.analyze(input);

    expect(report.isPlanar).toBe(false);
    expect(report.solidity).toBeLessThan(0.88);
  });

  it("yetersiz ön plan pikseli olan görseli düz yüzey olarak işaretlemez", async () => {
    const input = await transparentCutout('<svg width="300" height="300"><circle cx="150" cy="150" r="3" fill="#334455"/></svg>');
    const report = await service.analyze(input);

    expect(report.isPlanar).toBe(false);
    expect(report.foregroundRatio).toBe(0);
  });
});
