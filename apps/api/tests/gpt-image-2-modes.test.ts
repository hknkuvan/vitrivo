import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import type { ImageJob } from "../src/domain.js";
import { ImageJobWorker } from "../src/job-worker.js";
import { ImageService } from "../src/services/image-service.js";
import type { ObjectStorage } from "../src/services/object-storage.js";
import type { ProductIdentityAnalyzer, ProductIdentityComparison } from "../src/services/product-identity-service.js";
import { SceneGenerationService } from "../src/services/scene-generation-service.js";
import { MemoryStore } from "../src/store.js";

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
const failed: ProductIdentityComparison = {
  passed: false, overallScore: 55, shapeScore: 50, colorScore: 60, materialScore: 58,
  brandingScore: 40, severeMismatch: true, reasons: ["shape drift"]
};

function sleep(ms: number) { return new Promise((resolve) => setTimeout(resolve, ms)); }

describe("Beyaz Fon + Profesyonel Yeniden Çekim — zorunlu gpt-image-2", () => {
  it("Arka Planı Kaldır: onaylı sıkı promptla gpt-image-2 low ve opak beyaz PNG ister", async () => {
    const source = await sharp({ create: { width: 500, height: 500, channels: 3, background: "#ccaa88" } }).jpeg().toBuffer();
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#ffffff" } }).png().toBuffer();
    const storage = new MemoryStorage(); storage.objects.set("product.jpg", source);
    let sentForm: FormData | undefined;
    const fakeFetch = (async (url: string, init: RequestInit) => {
      expect(String(url)).toBe("https://api.openai.com/v1/images/edits");
      sentForm = init.body as FormData;
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }], usage: { input_tokens: 10, output_tokens: 5 } }), { status: 200 });
    }) as typeof fetch;
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key" });
    const service = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage);

    const result = await service.createAiWhiteBackground("product.jpg", "user");

    expect(sentForm?.get("model")).toBe("gpt-image-2");
    expect(sentForm?.get("quality")).toBe("low");
    expect(sentForm?.get("size")).toBe("1024x1024");
    expect(sentForm?.get("output_format")).toBe("png");
    expect(sentForm?.get("background")).toBe("opaque");
    expect(String(sentForm?.get("prompt"))).toContain("DO NOT redraw, regenerate");
    expect(String(sentForm?.get("prompt"))).toContain("same relative size and coordinates");
    expect(result).toMatchObject({ mode: "openai:white-background", provider: "openai", model: "gpt-image-2", quality: "low" });
    expect(storage.objects.get(result.objectKey)).toEqual(generated);
  });

  it("Arka Planı Kaldır: kalıcı OpenAI yetki hatasında işi tekrar etmez ve 1 krediyi iade eder", async () => {
    const source = await sharp({ create: { width: 500, height: 500, channels: 3, background: "#ccaa88" } }).jpeg().toBuffer();
    const storage = new MemoryStorage(); storage.objects.set("product.jpg", source);
    let providerCalls = 0;
    const fakeFetch = (async () => {
      providerCalls += 1;
      return new Response(JSON.stringify({ error: { message: "invalid key" } }), { status: 401 });
    }) as typeof fetch;
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "bad-key" });
    const imageService = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage);
    const store = new MemoryStore();
    await store.createUser({ id: "u-white", email: "white-test@example.com", createdAt: new Date().toISOString() });
    await store.addCredits("u-white", 1);
    const now = new Date().toISOString();
    const job: ImageJob = {
      id: randomUUID(), userId: "u-white", objectKey: "product.jpg", kind: "remove_background",
      status: "pending", attempts: 0, maxAttempts: 3, cancellationRequested: false,
      creditCost: 1, creditRefunded: false, processingMode: "ai-white", createdAt: now, updatedAt: now
    };
    expect(await store.consumeCreditsAndSaveJob("u-white", 1, job)).toBe(true);
    const worker = new ImageJobWorker(store, imageService);
    worker.wake();

    let finalJob: ImageJob | undefined;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      finalJob = await store.getJob(job.id);
      if (finalJob?.status === "failed") break;
      await sleep(20);
    }

    expect(finalJob?.status).toBe("failed");
    expect(finalJob?.errorCode).toBe("IMAGE_PROVIDER_AUTH_FAILED");
    expect(finalJob?.creditRefunded).toBe(true);
    expect(await store.creditBalance("u-white")).toBe(1);
    expect(providerCalls).toBe(1);
  });

  it("Profesyonel Yeniden Çekim: gpt-image-2 Images Edit API'sini çağırır, provider/model/quality metadata döner", async () => {
    const source = await sharp({ create: { width: 500, height: 500, channels: 4, background: "#cc5533" } }).png().toBuffer();
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#eeeeee" } }).png().toBuffer();
    const storage = new MemoryStorage(); storage.objects.set("shoe.png", source);
    const requests: string[] = [];
    const fakeFetch = (async (url: string) => {
      requests.push(String(url));
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), { status: 200 });
    }) as typeof fetch;
    const analyzer: ProductIdentityAnalyzer = {
      available: () => true,
      assess: async () => ({ route: "generative", productKind: "shoe", transparentOrGlass: false, criticalTextOrLogo: false, reasons: [] }),
      compare: async () => passed
    };
    // IMAGE_AI_PROVIDER bilerek bfl bırakıldı — professionalReshootGenerate bunu görmezden gelip yine de gpt-image-2 kullanmalı.
    const config = readConfig({ NODE_ENV: "test", IMAGE_AI_PROVIDER: "bfl", BFL_API_KEY: "unused", OPENAI_API_KEY: "test-key" });
    const service = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage, analyzer);

    const result = await service.composeProfessional("shoe.png", "white_studio", "user", [], "fashion");

    expect(requests).toEqual(["https://api.openai.com/v1/images/edits"]);
    expect(result.mode).toBe("openai");
    expect((result as { provider: string }).provider).toBe("openai");
    expect((result as { model: string }).model).toBe("gpt-image-2");
    expect((result as { quality: string }).quality).toBe("medium");
  });

  it("V31: eski istemciden gelen quality=high yok sayılır, gpt-image-2'ye yine medium gönderilir", async () => {
    const source = await sharp({ create: { width: 500, height: 500, channels: 4, background: "#cc5533" } }).png().toBuffer();
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#eeeeee" } }).png().toBuffer();
    const storage = new MemoryStorage(); storage.objects.set("shoe.png", source);
    let sentQuality: string | undefined;
    const fakeFetch = (async (_url: string, init: RequestInit) => {
      const form = init.body as FormData;
      sentQuality = String(form.get("quality"));
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), { status: 200 });
    }) as typeof fetch;
    const analyzer: ProductIdentityAnalyzer = {
      available: () => true,
      assess: async () => ({ route: "generative", productKind: "shoe", transparentOrGlass: false, criticalTextOrLogo: false, reasons: [] }),
      compare: async () => passed
    };
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key" });
    const service = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage, analyzer);

    // 7. argüman ("high") eski istemci sözleşmesi — router değişmemeli.
    await service.composeProfessional("shoe.png", "white_studio", "user", [], "fashion", undefined, "high" as never);

    expect(sentQuality).toBe("medium");
  });

  it("Profesyonel Yeniden Çekim: tek referansta kontrollü perspektif düzeltmesi yapılır, görünmeyen yüzler serbest bırakılmaz", async () => {
    const source = await sharp({ create: { width: 500, height: 500, channels: 4, background: "#cc5533" } }).png().toBuffer();
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#eeeeee" } }).png().toBuffer();
    const storage = new MemoryStorage(); storage.objects.set("shoe.png", source);
    let sentPrompt = "";
    const fakeFetch = (async (_url: string, init: RequestInit) => {
      const form = init.body as FormData;
      sentPrompt = String(form.get("prompt"));
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), { status: 200 });
    }) as typeof fetch;
    const analyzer: ProductIdentityAnalyzer = {
      available: () => true,
      assess: async () => ({ route: "generative", productKind: "shoe", transparentOrGlass: false, criticalTextOrLogo: false, reasons: [] }),
      compare: async () => passed
    };
    const config = readConfig({ NODE_ENV: "test", IMAGE_AI_PROVIDER: "openai", OPENAI_API_KEY: "test-key" });
    const service = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage, analyzer);

    await service.composeProfessional("shoe.png", "white_studio", "user", [], "fashion");

    expect(sentPrompt).toContain("VIEWPOINT GUARD");
    expect(sentPrompt).toContain("allowing restrained lens, camera-height, tilt, keystone and framing corrections");
    expect(sentPrompt).toContain("Do not reveal a new side or invent hidden geometry");
  });

  it("Profesyonel Yeniden Çekim: ikinci kimlik hatasında worker ekstra üretim yapmadan işi başarısız sayar ve krediyi iade eder", async () => {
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
      compare: async () => failed
    };
    const config = readConfig({ NODE_ENV: "test", IMAGE_AI_PROVIDER: "openai", OPENAI_API_KEY: "test-key" });
    const imageService = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage, analyzer);
    const store = new MemoryStore();
    await store.createUser({ id: "u1", email: "reshoot-test@example.com", createdAt: new Date().toISOString() });
    await store.addCredits("u1", 3);
    const worker = new ImageJobWorker(store, imageService);
    const now = new Date().toISOString();
    const job: ImageJob = {
      id: randomUUID(), userId: "u1", objectKey: "shoe.png", referenceObjectKeys: [], sceneId: "white_studio",
      kind: "compose", status: "pending", attempts: 0, maxAttempts: 3, cancellationRequested: false,
      creditCost: 3, creditRefunded: false, processingMode: "perspective:fashion:medium", createdAt: now, updatedAt: now
    };
    await store.saveJob(job);
    await store.consumeCredits("u1", 3);

    worker.wake();
    let finalJob: ImageJob | undefined;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      finalJob = await store.getJob(job.id);
      if (finalJob?.status === "failed") break;
      await sleep(20);
    }

    expect(finalJob?.status).toBe("failed");
    expect(finalJob?.creditRefunded).toBe(true);
    expect(await store.creditBalance("u1")).toBe(3);
    expect(generationCalls).toBe(2); // 1. deneme + 1 kontrollü retry — üçüncü ücretli üretim yok
    expect(finalJob?.attempts).toBe(1); // worker genel retry döngüsüne girmedi
  });
});
