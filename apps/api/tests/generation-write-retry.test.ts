import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import { ImageService } from "../src/services/image-service.js";
import type { ObjectStorage } from "../src/services/object-storage.js";
import type { ProductIdentityAnalyzer, ProductIdentityComparison } from "../src/services/product-identity-service.js";
import { SceneGenerationService } from "../src/services/scene-generation-service.js";

/** İlk `failCount` yazma denemesinde R2 500 gibi geçici bir hata fırlatır, sonra normal çalışır. */
class FlakyStorage implements ObjectStorage {
  readonly objects = new Map<string, Buffer>();
  putAttempts = 0;
  constructor(private failCount: number) {}
  mode() { return "local" as const; }
  async put(key: string, body: Buffer) {
    this.putAttempts += 1;
    if (this.putAttempts <= this.failCount) throw new Error("R2 geçici hata (503)");
    this.objects.set(key, body);
  }
  async get(key: string) { const value = this.objects.get(key); if (!value) throw new Error(`missing ${key}`); return value; }
  async delete(key: string) { this.objects.delete(key); }
  async signedGetUrl(key: string) { return `https://example.test/${key}`; }
}

const passed: ProductIdentityComparison = {
  passed: true, overallScore: 91, shapeScore: 92, colorScore: 90, materialScore: 88,
  brandingScore: 95, severeMismatch: false, reasons: []
};

describe("V03 — üretimden sonraki geçici depolama hatası ücretli üretimi tekrarlatmaz", () => {
  it("R2 iki kez 500 dönüp üçüncüde başarılı olursa sceneGeneration yalnız bir kez çağrılır", async () => {
    const source = await sharp({ create: { width: 500, height: 500, channels: 4, background: "#cc5533" } }).png().toBuffer();
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#eeeeee" } }).png().toBuffer();
    const storage = new FlakyStorage(2);
    storage.objects.set("shoe.png", source); // ilk kayıt doğrudan map'e — put() sayaçını etkilemez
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

    const result = await service.composeProfessional("shoe.png", "white_studio", "user", [], "fashion");

    expect(generationCalls).toBe(1); // R2 hatası nedeniyle ikinci bir ücretli üretim tetiklenmedi
    expect(storage.putAttempts).toBe(3); // 2 başarısız + 1 başarılı deneme
    expect(result.mode).toBe("openai");
    expect(storage.objects.has(result.objectKey)).toBe(true);
  });

  it("depolama sürekli başarısız olursa hatayı yutmadan yukarı fırlatır", async () => {
    const source = await sharp({ create: { width: 500, height: 500, channels: 4, background: "#cc5533" } }).png().toBuffer();
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#eeeeee" } }).png().toBuffer();
    const storage = new FlakyStorage(99);
    storage.objects.set("shoe.png", source);
    const fakeFetch = (async () => new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), { status: 200 })) as typeof fetch;
    const analyzer: ProductIdentityAnalyzer = {
      available: () => true,
      assess: async () => ({ route: "generative", productKind: "shoe", transparentOrGlass: false, criticalTextOrLogo: false, reasons: [] }),
      compare: async () => passed
    };
    const config = readConfig({ NODE_ENV: "test", IMAGE_AI_PROVIDER: "openai", IMAGE_COMPOSITION_MODE: "openai", OPENAI_API_KEY: "test-key" });
    const service = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage, analyzer);

    await expect(service.composeProfessional("shoe.png", "white_studio", "user", [], "fashion")).rejects.toThrow(/R2/);
  });
});
