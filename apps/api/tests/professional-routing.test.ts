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

const failed: ProductIdentityComparison = {
  passed: false, overallScore: 62, shapeScore: 60, colorScore: 80, materialScore: 70,
  brandingScore: 50, severeMismatch: true, reasons: ["shape drift"]
};
const passed: ProductIdentityComparison = {
  passed: true, overallScore: 91, shapeScore: 92, colorScore: 90, materialScore: 88,
  brandingScore: 95, severeMismatch: false, reasons: []
};

describe("profesyonel çekim güvenli yönlendirmesi", () => {
  it("kimlik servisi bozuksa ikinci ücretli üretim yapmaz", async () => {
    const source = await sharp({create:{width:100,height:100,channels:3,background:'red'}}).png().toBuffer();
    const storage = new MemoryStorage(); storage.objects.set('source.png',source);
    let generations = 0;
    const config = readConfig({NODE_ENV:'test',OPENAI_API_KEY:'test'});
    const scene = new SceneGenerationService(config,(async()=>{
      generations++; return new Response(JSON.stringify({data:[{b64_json:source.toString('base64')}]}),{status:200});
    }) as typeof fetch);
    const analyzer: ProductIdentityAnalyzer = {
      available:()=>true,
      assess:async()=>({route:'generative',productKind:'shoe',transparentOrGlass:false,criticalTextOrLogo:false,reasons:[]}),
      compare:async()=>({...failed,evaluationAvailable:false})
    };
    await expect(new ImageService(config,undefined,scene,storage,analyzer).composeProfessional('source.png','white_studio')).rejects.toThrow(/kontrolü tamamlanamadı/);
    expect(generations).toBe(1);
  });
  it("güvenli üründe başarısız ilk çıktıyı göstermeden ikinci üretimi doğrular", async () => {
    const source = await sharp({ create: { width: 500, height: 500, channels: 4, background: "#cc5533" } }).png().toBuffer();
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#eeeeee" } }).png().toBuffer();
    const storage = new MemoryStorage(); storage.objects.set("source.png", source);
    let generationCalls = 0;
    const fakeFetch = (async () => {
      generationCalls += 1;
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), { status: 200 });
    }) as typeof fetch;
    const comparisons = [failed, passed];
    const analyzer: ProductIdentityAnalyzer = {
      available: () => true,
      assess: async () => ({ route: "generative", productKind: "shoe", transparentOrGlass: false, criticalTextOrLogo: false, reasons: [] }),
      compare: async () => comparisons.shift()!
    };
    const config = readConfig({ NODE_ENV: "test", IMAGE_AI_PROVIDER: "openai", IMAGE_COMPOSITION_MODE: "openai", OPENAI_API_KEY: "test-key" });
    const service = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage, analyzer);

    const result = await service.composeProfessional("source.png", "white_studio", "user", [], "fashion");

    expect(generationCalls).toBe(2);
    expect(result.mode).toBe("openai");
    expect(result.qualityNotice).toContain("%91");
  });

  it("Q04: Profesyonel Yeniden Çekim, güvenilir analizde cam/yazı-logo kritik ürünü Kimliği Koru'ya yönlendirir (üretken çağrı yok)", async () => {
    const source = await sharp({ create: { width: 500, height: 500, channels: 3, background: "#ffffff" } })
      .composite([{ input: Buffer.from('<svg width="200" height="300"><rect width="200" height="300" rx="20" fill="#1565c0"/></svg>'), left: 150, top: 100 }])
      .png().toBuffer();
    const storage = new MemoryStorage(); storage.objects.set("branded-glass.png", source);
    let generationCalls = 0;
    const fakeFetch = (async () => {
      generationCalls += 1;
      return new Response(JSON.stringify({ data: [{ b64_json: source.toString("base64") }] }), { status: 200 });
    }) as typeof fetch;
    const analyzer: ProductIdentityAnalyzer = {
      available: () => true,
      assess: async () => ({ route: "identity_preserved", productKind: "other", transparentOrGlass: true, criticalTextOrLogo: true, reasons: ["glass", "logo"], confident: true }),
      compare: async () => passed
    };
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key" });
    const service = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage, analyzer);

    const result = await service.composeProfessional("branded-glass.png", "white_studio", "user");

    // white_studio Kimliği Koru sahnesi lokal (saf beyaz) → hiç OpenAI çağrısı yok.
    expect(generationCalls).toBe(0);
    expect(result.mode).toBe("hybrid");
    expect(result.route).toBe("identity_preserved");
  });

  it("Q04: risk analizi güvenilir değilse (confident:false) profesyonel üretken hatta kalır — vision flaky diye degrade olmaz", async () => {
    const source = await sharp({ create: { width: 500, height: 500, channels: 4, background: "#cc5533" } }).png().toBuffer();
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#eeeeee" } }).png().toBuffer();
    const storage = new MemoryStorage(); storage.objects.set("branded-glass.png", source);
    let generationCalls = 0;
    const fakeFetch = (async () => {
      generationCalls += 1;
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), { status: 200 });
    }) as typeof fetch;
    const analyzer: ProductIdentityAnalyzer = {
      available: () => true,
      assess: async () => ({ route: "identity_preserved", productKind: "other", transparentOrGlass: true, criticalTextOrLogo: true, reasons: ["fallback"], confident: false }),
      compare: async () => passed
    };
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key" });
    const service = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage, analyzer);

    const result = await service.composeProfessional("branded-glass.png", "white_studio", "user");

    expect(generationCalls).toBe(1);
    expect(result.mode).toBe("openai");
    expect(result.route).toBe("professional_reshoot");
  });
});
