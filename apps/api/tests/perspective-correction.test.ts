import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { PerspectiveCorrectionError, PerspectiveCorrectionService } from "../src/services/perspective-correction-service.js";

const service = new PerspectiveCorrectionService();

describe("PerspectiveCorrectionService", () => {
  it("yamuk dörtgeni dikdörtgen PNG çıktısına dönüştürür", async () => {
    const input = await sharp({ create: { width: 1000, height: 800, channels: 3, background: "#f4f4f4" } })
      .composite([{ input: Buffer.from('<svg width="700" height="600"><polygon points="100,40 640,120 590,560 40,500" fill="#7130d8"/><circle cx="350" cy="300" r="80" fill="white"/></svg>'), left: 140, top: 100 }])
      .png()
      .toBuffer();

    const result = await service.correct(input, [
      { x: 0.24, y: 0.175 },
      { x: 0.78, y: 0.275 },
      { x: 0.73, y: 0.825 },
      { x: 0.18, y: 0.75 }
    ]);
    const metadata = await sharp(result.buffer).metadata();

    expect(metadata.format).toBe("png");
    expect(metadata.width).toBe(result.width);
    expect(metadata.height).toBe(result.height);
    expect(result.width).toBeGreaterThan(500);
    expect(result.height).toBeGreaterThan(400);
  });

  it("sırası bozuk veya kesişen köşeleri reddeder", async () => {
    const input = await sharp({ create: { width: 800, height: 800, channels: 3, background: "white" } }).png().toBuffer();

    await expect(service.correct(input, [
      { x: 0.1, y: 0.1 },
      { x: 0.9, y: 0.9 },
      { x: 0.9, y: 0.1 },
      { x: 0.1, y: 0.9 }
    ])).rejects.toBeInstanceOf(PerspectiveCorrectionError);
  });
});
