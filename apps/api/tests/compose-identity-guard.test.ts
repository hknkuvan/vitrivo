import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import { ImageService } from "../src/services/image-service.js";
import type { ObjectStorage } from "../src/services/object-storage.js";
import type { ProductIdentityAnalyzer, ProductIdentityComparison } from "../src/services/product-identity-service.js";
import { SceneGenerationService } from "../src/services/scene-generation-service.js";

class MemoryStorage implements ObjectStorage {
  readonly objects = new Map<string, Buffer>();
  mode() { return "local" as const; }
  async put(key: string, body: Buffer) { this.objects.set(key, body); }
  async get(key: string) { const value = this.objects.get(key); if (!value) throw new Error(`missing ${key}`); return value; }
  async delete(key: string) { this.objects.delete(key); }
  async signedGetUrl(key: string) { return `https://example.test/${key}`; }
}

const passed: ProductIdentityComparison = {
  passed: true, overallScore: 91, shapeScore: 92, colorScore: 90, materialScore: 88,
  brandingScore: 95, severeMismatch: false, reasons: []
};

describe("V01 — düz compose() sağlayıcı ayarıyla kimlik korumasını atlayamaz", () => {
  it("IMAGE_COMPOSITION_MODE=openai iken cam/logolu ürünü Kimliği Koru ile işler, üretken çağrı yapmaz", async () => {
    const source = await sharp({ create: { width: 500, height: 500, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: Buffer.from('<svg width="260" height="330"><rect width="260" height="330" rx="30" fill="#bb7755"/></svg>'), left: 120, top: 80 }]).png().toBuffer();
    const storage = new MemoryStorage(); storage.objects.set("glass.png", source);
    let generationCalls = 0;
    const fakeFetch = (async () => { generationCalls += 1; throw new Error("must not generate"); }) as typeof fetch;
    const analyzer: ProductIdentityAnalyzer = {
      available: () => true,
      assess: async () => ({ route: "identity_preserved", productKind: "other", transparentOrGlass: true, criticalTextOrLogo: true, reasons: ["glass", "logo"] }),
      compare: async () => passed
    };
    // Eskiden bu mod (perspektif DEĞİL, sadece sağlayıcı ayarı openai) kimlik kontrolünü tamamen atlayıp
    // doğrudan sceneGeneration.generate() çağırırdı — V01 bunu composeProfessional ile aynı hatta bağladı.
    const config = readConfig({ NODE_ENV: "test", IMAGE_AI_PROVIDER: "openai", IMAGE_COMPOSITION_MODE: "openai", OPENAI_API_KEY: "test-key" });
    const service = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage, analyzer);

    const result = await service.compose("glass.png", "white_studio", "user", "hybrid", []);

    expect(generationCalls).toBe(0);
    expect(result.mode).toBe("hybrid");
    expect(storage.objects.has(result.objectKey)).toBe(true);
  });

  it("güvenli üründe kimlik kontrolünden geçen üretimi kabul eder", async () => {
    const source = await sharp({ create: { width: 500, height: 500, channels: 4, background: "#cc5533" } }).png().toBuffer();
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#eeeeee" } }).png().toBuffer();
    const storage = new MemoryStorage(); storage.objects.set("shoe.png", source);
    let generationCalls = 0;
    const fakeFetch = (async () => {
      generationCalls += 1;
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), { status: 200 });
    }) as typeof fetch;
    const analyzer: ProductIdentityAnalyzer = {
      available: () => true,
      assess: async () => ({ route: "generative", productKind: "shoe", transparentOrGlass: false, criticalTextOrLogo: false, reasons: [] }),
      compare: async () => passed
    };
    const config = readConfig({ NODE_ENV: "test", IMAGE_AI_PROVIDER: "openai", IMAGE_COMPOSITION_MODE: "openai", OPENAI_API_KEY: "test-key" });
    const service = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage, analyzer);

    const result = await service.compose("shoe.png", "white_studio", "user", "hybrid", []);

    expect(generationCalls).toBe(1);
    expect(result.mode).toBe("openai");
    expect(result.objectKey).toBeTruthy();
  });
});
