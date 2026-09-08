import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import { ImageService } from "../src/services/image-service.js";
import { BackgroundRemovalService } from "../src/services/background-removal-service.js";
import { SceneGenerationService } from "../src/services/scene-generation-service.js";
import type { ObjectStorage } from "../src/services/object-storage.js";
import type { ProductIdentityAnalyzer } from "../src/services/product-identity-service.js";

class MemoryStorage implements ObjectStorage {
  readonly objects = new Map<string, Buffer>();
  mode() { return "local" as const; }
  async put(key: string, body: Buffer) { this.objects.set(key, body); }
  async get(key: string) { const value = this.objects.get(key); if (!value) throw new Error(`missing ${key}`); return value; }
  async delete(key: string) { this.objects.delete(key); }
  async signedGetUrl(key: string) { return `https://example.test/${key}`; }
}

const identityRoute: ProductIdentityAnalyzer = {
  available: () => true,
  assess: async () => ({ route: "identity_preserved", productKind: "other", transparentOrGlass: true, criticalTextOrLogo: true, reasons: ["glass", "logo"] }),
  compare: async () => ({ passed: true, overallScore: 95, shapeScore: 95, colorScore: 95, materialScore: 95, brandingScore: 95, severeMismatch: false, reasons: [] })
};

/** Şeffaf fonlu, yüksek-doygunluklu dikey ürün kesimi. */
const tallCutout = () => sharp({ create: { width: 500, height: 620, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: Buffer.from('<svg width="180" height="470"><rect width="180" height="470" fill="#1565c0"/></svg>'), left: 160, top: 70 }])
  .png()
  .toBuffer();

describe("Q03 — Kimliği Koru: kaynak-piksel kilitli kompozit", () => {
  it("üretken çağrıya (sahne plakası) ürün pikselleri HİÇ girmez", async () => {
    const storage = new MemoryStorage();
    const cutout = await tallCutout();
    storage.objects.set("product.png", cutout);
    const plate = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#efe3d2" } }).png().toBuffer();

    let generativeCalls = 0;
    let sawFormData = false;
    let sawProductBytes = false;
    const productB64 = cutout.toString("base64");
    const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      generativeCalls += 1;
      expect(String(url)).toContain("/images/generations");
      if (init?.body instanceof FormData) sawFormData = true;
      if (typeof init?.body === "string" && init.body.includes(productB64.slice(0, 64))) sawProductBytes = true;
      return new Response(JSON.stringify({ data: [{ b64_json: plate.toString("base64") }] }), { status: 200 });
    }) as typeof fetch;

    const config = readConfig({ NODE_ENV: "test", IMAGE_COMPOSITION_MODE: "hybrid", OPENAI_API_KEY: "test-key" });
    const service = new ImageService(config, new BackgroundRemovalService(config), new SceneGenerationService(config, fakeFetch), storage, identityRoute);

    const result = await service.compose("product.png", "wood_table", "user", "hybrid", []);

    expect(result.mode).toBe("hybrid");
    expect(generativeCalls).toBe(1); // yalnız boş sahne plakası
    expect(sawFormData).toBe(false); // Images Edit (görselli) endpoint'i değil
    expect(sawProductBytes).toBe(false);
  });

  it("ürün pikselleri toleransla korunur ve dikey oran bozulmaz", async () => {
    const storage = new MemoryStorage();
    storage.objects.set("product.png", await tallCutout());
    const plate = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#dddddd" } }).png().toBuffer();
    const fakeFetch = (async () => new Response(JSON.stringify({ data: [{ b64_json: plate.toString("base64") }] }), { status: 200 })) as typeof fetch;
    const config = readConfig({ NODE_ENV: "test", IMAGE_COMPOSITION_MODE: "hybrid", OPENAI_API_KEY: "test-key" });
    const service = new ImageService(config, new BackgroundRemovalService(config), new SceneGenerationService(config, fakeFetch), storage, identityRoute);

    const result = await service.compose("product.png", "wood_table", "user", "hybrid", []);
    const out = storage.objects.get(result.objectKey)!;
    const { data, info } = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

    // Ürün mavisi (#1565c0) korunmuş bir piksel bul.
    let bluePixels = 0;
    let minX = info.width, maxX = 0, minY = info.height, maxY = 0;
    for (let y = 0; y < info.height; y += 2) {
      for (let x = 0; x < info.width; x += 2) {
        const o = (y * info.width + x) * info.channels;
        if (data[o]! < 60 && data[o + 1]! > 60 && data[o + 1]! < 130 && data[o + 2]! > 150) {
          bluePixels += 1;
          minX = Math.min(minX, x); maxX = Math.max(maxX, x);
          minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        }
      }
    }
    expect(bluePixels).toBeGreaterThan(200);
    // Dikey ürün dikey kalır (yükseklik > genişlik).
    expect(maxY - minY).toBeGreaterThan(maxX - minX);
    // Çıktı opak (galeri/marketplace için) — alfa kanalı yok.
    expect((await sharp(out).metadata()).hasAlpha).not.toBe(true);
  });

  it("kesim sağlayıcısı başarısızsa (402) açık hata döner ve üretken sahne çağrısı YAPILMAZ", async () => {
    const storage = new MemoryStorage();
    // Opak kaynak → composeIdentityPreserved kesim çağırır.
    storage.objects.set("opaque.jpg", await sharp({ create: { width: 500, height: 500, channels: 3, background: "#8899aa" } }).jpeg().toBuffer());

    let sceneCalls = 0;
    const routingFetch = (async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes("api.openai.com")) { sceneCalls += 1; return new Response(JSON.stringify({ data: [{ b64_json: "" }] }), { status: 200 }); }
      return new Response("payment required", { status: 402 }); // remove.bg
    }) as typeof fetch;

    const config = readConfig({ NODE_ENV: "test", IMAGE_COMPOSITION_MODE: "hybrid", OPENAI_API_KEY: "test-key", BACKGROUND_REMOVAL_MODE: "removebg", REMOVE_BG_API_KEY: "rb-key" });
    const service = new ImageService(config, new BackgroundRemovalService(config, routingFetch), new SceneGenerationService(config, routingFetch), storage, identityRoute);

    await expect(service.compose("opaque.jpg", "wood_table", "user", "hybrid", []))
      .rejects.toMatchObject({ code: "BACKGROUND_PROVIDER_QUOTA_EXCEEDED" });
    expect(sceneCalls).toBe(0);
  });

  it("boş sahne plakası promptu ürün / ikinci nesne / merkez engeli üretmeyi yasaklar", async () => {
    let body = "";
    const fakeFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      body = String(init?.body);
      return new Response(JSON.stringify({ data: [{ b64_json: (await sharp({ create: { width: 8, height: 8, channels: 3, background: "#fff" } }).png().toBuffer()).toString("base64") }] }), { status: 200 });
    }) as typeof fetch;
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key" });
    await new SceneGenerationService(config, fakeFetch).identityLockScene("wood_table");
    const prompt = String(JSON.parse(body).prompt);
    expect(prompt).toMatch(/EMPTY/i);
    expect(prompt).toMatch(/no product/i);
    expect(prompt).toMatch(/occluders/i);
  });
});
