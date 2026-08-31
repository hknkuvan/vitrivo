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

  it("BiRefNet v2 sonucunu güvenli bir şeffaf PNG olarak doğrular", async () => {
    const transparentPng = await sharp({ create: { width: 32, height: 32, channels: 4, background: { r: 20, g: 40, b: 60, alpha: 0 } } }).png().toBuffer();
    let requestBody: Record<string, unknown> | undefined;
    const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      expect(String(url)).toBe("https://fal.run/fal-ai/birefnet/v2");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Key fal-test-key");
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Response.json({ image: { url: `data:image/png;base64,${transparentPng.toString("base64")}` } });
    }) as typeof fetch;
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "fal-birefnet", FAL_KEY: "fal-test-key" }),
      fakeFetch
    );

    const input = await sharp({ create: { width: 80, height: 60, channels: 3, background: "white" } }).jpeg().toBuffer();
    const result = await service.remove(input, "product.jpg");

    expect(result.mode).toBe("fal-birefnet");
    expect(requestBody?.model).toBe("General Use (Light)");
    expect(requestBody?.sync_mode).toBe(true);
    expect(String(requestBody?.image_url)).toMatch(/^data:image\/jpeg;base64,/);
    expect((await sharp(result.buffer).metadata()).hasAlpha).toBe(true);
  });

  it("auto modunda düz fon için harici servise para harcamaz", async () => {
    const input = await sharp({ create: { width: 420, height: 420, channels: 4, background: "white" } })
      .composite([{ input: Buffer.from('<svg width="160" height="240"><rect width="160" height="240" fill="#111827"/></svg>'), left: 130, top: 90 }])
      .png()
      .toBuffer();
    let externalCallCount = 0;
    const fakeFetch = (async () => {
      externalCallCount += 1;
      throw new Error("Harici servis çağrılmamalıydı");
    }) as typeof fetch;
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "auto", FAL_KEY: "fal-test-key" }),
      fakeFetch
    );

    const result = await service.remove(input, "simple.png");

    expect(result.mode).toBe("local-basic");
    expect(externalCallCount).toBe(0);
  });
});
