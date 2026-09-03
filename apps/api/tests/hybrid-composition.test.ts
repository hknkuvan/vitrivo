import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { HybridCompositionService } from "../src/services/hybrid-composition-service.js";

describe("HybridCompositionService", () => {
  it("gerçek ürün piksellerini AI arka planının üzerine değiştirmeden yerleştirir", async () => {
    const product = await sharp({ create: { width: 300, height: 400, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: Buffer.from('<svg width="240" height="340"><rect width="240" height="340" rx="20" fill="#e21836"/></svg>'), left: 30, top: 30 }])
      .png()
      .toBuffer();
    const background = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#3b82f6" } }).png().toBuffer();

    const output = await new HybridCompositionService().compose(product, background, "white_studio");
    const metadata = await sharp(output).metadata();
    const centre = await sharp(output).extract({ left: 512, top: 500, width: 1, height: 1 }).raw().toBuffer();
    const corner = await sharp(output).extract({ left: 10, top: 10, width: 1, height: 1 }).raw().toBuffer();

    expect(metadata.width).toBe(1024);
    expect(metadata.height).toBe(1024);
    expect(metadata.format).toBe("png");
    expect(centre[0]).toBeGreaterThan(180);
    expect(centre[1]).toBeLessThan(80);
    expect(corner[2]).toBeGreaterThan(200);
  });

  it("beyaz stüdyo çıktısında AI fonunu kullanmayıp saf beyaz arka plan üretir", async () => {
    const product = await sharp({ create: { width: 220, height: 300, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: Buffer.from('<svg width="140" height="220"><rect width="140" height="220" rx="20" fill="#111827"/></svg>'), left: 40, top: 40 }])
      .png()
      .toBuffer();
    const intentionallyColoredBackground = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#3b82f6" } }).png().toBuffer();

    const output = await new HybridCompositionService().compose(product, intentionallyColoredBackground, "white_studio");
    const corner = await sharp(output).extract({ left: 10, top: 10, width: 1, height: 1 }).raw().toBuffer();

    expect([...corner.subarray(0, 3)]).toEqual([255, 255, 255]);
  });
});
