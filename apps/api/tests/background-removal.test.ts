import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import { BackgroundRemovalService } from "../src/services/background-removal-service.js";

describe("BackgroundRemovalService", () => {
  it("düz beyaz fonu gerçekten şeffaflaştırır", async () => {
    const input = await sharp({ create: { width: 420, height: 420, channels: 4, background: "white" } })
      .composite([{ input: Buffer.from('<svg width="220" height="280"><rect width="220" height="280" rx="24" fill="#1565c0"/></svg>'), left: 100, top: 70 }])
      .png()
      .toBuffer();
    const service = new BackgroundRemovalService(readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "local-basic" }));
    const result = await service.remove(input, "product.png");
    const { data, info } = await sharp(result.buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const cornerAlpha = data[3];
    const centerAlpha = data[((Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * 4) + 3];

    expect(result.mode).toBe("local-basic");
    expect(cornerAlpha).toBeLessThan(10);
    expect(centerAlpha).toBeGreaterThan(245);
  });

  it("PhotoRoom çıktısının gerçekten alfa kanalı taşımasını doğrular", async () => {
    const transparentPng = await sharp({ create: { width: 20, height: 20, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const fakeFetch = (async () => new Response(transparentPng, { status: 200, headers: { "content-type": "image/png" } })) as typeof fetch;
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "photoroom", PHOTOROOM_API_KEY: "test-key" }),
      fakeFetch
    );
    const result = await service.remove(Buffer.from("input"), "product.jpg");
    expect(result.mode).toBe("photoroom");
    expect((await sharp(result.buffer).metadata()).hasAlpha).toBe(true);
  });
});
