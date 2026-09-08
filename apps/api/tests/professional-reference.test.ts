import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import { ImageService } from "../src/services/image-service.js";
import { SceneGenerationService } from "../src/services/scene-generation-service.js";
import { distinctReferenceCount, dedupeReferences } from "../src/services/reference-set-service.js";
import type { ObjectStorage } from "../src/services/object-storage.js";
import type { ProductIdentityAnalyzer, ProductIdentityComparison } from "../src/services/product-identity-service.js";

class MemoryStorage implements ObjectStorage {
  readonly objects = new Map<string, Buffer>();
  mode() { return "local" as const; }
  async put(key: string, body: Buffer) { this.objects.set(key, body); }
  async get(key: string) { const value = this.objects.get(key); if (!value) throw new Error(`missing ${key}`); return value; }
  async delete(key: string) { this.objects.delete(key); }
  async signedGetUrl(key: string) { return `https://example.test/${key}`; }
}

const passed: ProductIdentityComparison = {
  passed: true, overallScore: 92, shapeScore: 92, colorScore: 92, materialScore: 90, brandingScore: 95, severeMismatch: false, reasons: [], evaluationAvailable: true
};
const safeAnalyzer: ProductIdentityAnalyzer = {
  available: () => true,
  assess: async () => ({ route: "generative", productKind: "shoe", transparentOrGlass: false, criticalTextOrLogo: false, reasons: [], confident: true }),
  compare: async () => passed
};

const photoA = () => sharp({ create: { width: 640, height: 640, channels: 3, background: "#8a94a0" } })
  .composite([{ input: Buffer.from('<svg width="640" height="640"><rect x="120" y="80" width="260" height="440" rx="30" fill="#22303c"/><circle cx="250" cy="200" r="40" fill="#c0392b"/></svg>') }])
  .jpeg().toBuffer();
const photoB = () => sharp({ create: { width: 640, height: 640, channels: 3, background: "#43506a" } })
  .composite([{ input: Buffer.from('<svg width="640" height="640"><polygon points="80,520 360,120 560,520" fill="#e0e6ef"/><rect x="260" y="300" width="120" height="220" fill="#111"/></svg>') }])
  .jpeg().toBuffer();

async function capturePrompt(storage: MemoryStorage, refKeys: string[]) {
  let prompt = "";
  const fakeFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    const body = init?.body;
    if (body instanceof FormData && typeof body.get("prompt") === "string") prompt = String(body.get("prompt"));
    const out = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#eee" } }).png().toBuffer();
    return new Response(JSON.stringify({ data: [{ b64_json: out.toString("base64") }] }), { status: 200 });
  }) as typeof fetch;
  const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key" });
  const service = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage, safeAnalyzer);
  await service.composeProfessional(refKeys[0]!, "white_studio", "user", refKeys);
  return prompt;
}

describe("Q04 — referans benzerliği ve açı kilidi", () => {
  it("distinctReferenceCount yakın kopyayı tek sayar, farklı fotoğrafı ayrı sayar", async () => {
    const a = await photoA();
    expect(await distinctReferenceCount([a, Buffer.from(a)])).toBe(1);
    expect(await distinctReferenceCount([a, await photoB()])).toBe(2);
    expect((await dedupeReferences([a, Buffer.from(a), await photoB()])).length).toBe(2);
  });

  it("iki yakın-kopya referans → açı KİLİTLİ prompt (viewpoint guard)", async () => {
    const storage = new MemoryStorage();
    const a = await photoA();
    storage.objects.set("r1.jpg", a);
    storage.objects.set("r2.jpg", Buffer.from(a));
    const prompt = await capturePrompt(storage, ["r1.jpg", "r2.jpg"]);
    expect(prompt).toContain("VIEWPOINT GUARD");
    expect(prompt).not.toContain("modest camera-angle change is allowed");
  });

  it("birbirinden farklı iki referans → desteklenen açı değişimi promptu", async () => {
    const storage = new MemoryStorage();
    storage.objects.set("r1.jpg", await photoA());
    storage.objects.set("r2.jpg", await photoB());
    const prompt = await capturePrompt(storage, ["r1.jpg", "r2.jpg"]);
    expect(prompt).toContain("modest camera-angle change is allowed");
  });

  it("composeAngleVariant: iki yakın-kopya referans gerçek açı değişimi için reddedilir", async () => {
    const storage = new MemoryStorage();
    const a = await photoA();
    storage.objects.set("hero.png", a);
    storage.objects.set("r1.png", a);
    storage.objects.set("r2.png", Buffer.from(a));
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key" });
    const service = new ImageService(config, undefined, new SceneGenerationService(config, (async () => new Response("{}", { status: 200 })) as typeof fetch), storage, safeAnalyzer);
    await expect(service.composeAngleVariant("hero.png", "white_studio", "three_quarter_left", "user", ["r1.png", "r2.png"]))
      .rejects.toThrow(/yakın kopyas|farklı açılardan/);
  });

  it("profesyonel üretim sonucu route + tablo sürümü + attempt taşır", async () => {
    const storage = new MemoryStorage();
    storage.objects.set("r1.jpg", await photoA());
    storage.objects.set("r2.jpg", await photoB());
    const fakeFetch = (async () => new Response(JSON.stringify({ data: [{ b64_json: (await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#eee" } }).png().toBuffer()).toString("base64") }] }), { status: 200 })) as typeof fetch;
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key" });
    const service = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage, safeAnalyzer);
    const result = await service.composeProfessional("r1.jpg", "white_studio", "user", ["r1.jpg", "r2.jpg"]);
    expect(result).toMatchObject({ route: "professional_reshoot", attempts: 1 });
    expect(typeof (result as { routeVersion?: string }).routeVersion).toBe("string");
  });
});
