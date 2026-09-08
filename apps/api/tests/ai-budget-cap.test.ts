import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import type { ImageJob } from "../src/domain.js";
import { ImageJobWorker } from "../src/job-worker.js";
import { BudgetGuard, ImageService } from "../src/services/image-service.js";
import type { ObjectStorage } from "../src/services/object-storage.js";
import { GPT_IMAGE_2_ESTIMATED_USD, estimateOpenAiCostUsd } from "../src/services/pricing.js";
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

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe("pricing.ts — sürümlü fiyat tablosu", () => {
  it("V31: üretken görsel için gpt-image-2 sabit üst-sınır tahmini kullanılır", () => {
    expect(GPT_IMAGE_2_ESTIMATED_USD).toBeCloseTo(0.06, 5);
  });
  it("metin üretimi için OpenAI token tahmini hesaplanır", () => {
    expect(estimateOpenAiCostUsd(1_000_000, 0)).toBeCloseTo(0.4, 5);
    expect(estimateOpenAiCostUsd(0, 1_000_000)).toBeCloseTo(1.6, 5);
  });
});

describe("V05 — günlük USD bütçe kapağı, iş sayısı kapağından bağımsız", () => {
  it("bütçe reddedilirse hiçbir ücretli üretim çağrılmaz", async () => {
    const source = await sharp({ create: { width: 500, height: 500, channels: 4, background: "#cc5533" } }).png().toBuffer();
    const storage = new MemoryStorage(); storage.objects.set("shoe.png", source);
    let generationCalls = 0;
    const fakeFetch = (async () => { generationCalls += 1; throw new Error("must not generate"); }) as typeof fetch;
    const analyzer: ProductIdentityAnalyzer = {
      available: () => true,
      assess: async () => ({ route: "generative", productKind: "shoe", transparentOrGlass: false, criticalTextOrLogo: false, reasons: [] }),
      compare: async () => passed
    };
    const denyingGuard: BudgetGuard = {
      reserve: async () => ({ reserved: false }),
      settle: async () => {},
      release: async () => {}
    };
    const config = readConfig({ NODE_ENV: "test", IMAGE_AI_PROVIDER: "bfl", BFL_API_KEY: "test-key" });
    const service = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage, analyzer, denyingGuard);

    await expect(service.composeProfessional("shoe.png", "white_studio", "user", [], "fashion")).rejects.toThrow(/bütçe/i);
    expect(generationCalls).toBe(0);
  });

  it("bütçe yeterliyse üretim normal çalışır ve rezervasyon uzlaştırılır", async () => {
    const source = await sharp({ create: { width: 500, height: 500, channels: 4, background: "#cc5533" } }).png().toBuffer();
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#eeeeee" } }).png().toBuffer();
    const storage = new MemoryStorage(); storage.objects.set("shoe.png", source);
    const fakeFetch = (async () => new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), { status: 200 })) as typeof fetch;
    const analyzer: ProductIdentityAnalyzer = {
      available: () => true,
      assess: async () => ({ route: "generative", productKind: "shoe", transparentOrGlass: false, criticalTextOrLogo: false, reasons: [] }),
      compare: async () => passed
    };
    const settled: number[] = [];
    const guard: BudgetGuard = {
      reserve: async () => ({ reserved: true, reservationId: "r1" }),
      settle: async (_id, usd) => { settled.push(usd); },
      release: async () => {}
    };
    const config = readConfig({ NODE_ENV: "test", IMAGE_AI_PROVIDER: "openai", IMAGE_COMPOSITION_MODE: "openai", OPENAI_API_KEY: "test-key" });
    const service = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage, analyzer, guard);

    const result = await service.composeProfessional("shoe.png", "white_studio", "user", [], "fashion");

    expect(result.mode).toBe("openai");
    expect(settled).toHaveLength(1); // tek denemede geçti, bir rezervasyon uzlaştırıldı
  });

  it("işin ortasında bütçe dolarsa worker ekstra deneme yapmadan işi başarısız sayar ve krediyi iade eder", async () => {
    const hero = await sharp({ create: { width: 400, height: 400, channels: 4, background: "#3355cc" } }).png().toBuffer();
    const storage = new MemoryStorage();
    storage.objects.set("hero.png", hero);
    // Q04: yakın-kopya kontrolü — referanslar birbirinden yeterince farklı olmalı.
    storage.objects.set("ref1.png", hero);
    storage.objects.set("ref2.png", await sharp({ create: { width: 400, height: 400, channels: 4, background: "#cc8833" } })
      .composite([{ input: Buffer.from('<svg width="400" height="400"><rect x="40" y="200" width="320" height="160" fill="#112233"/></svg>') }]).png().toBuffer());
    let generationCalls = 0;
    const fakeFetch = (async () => { generationCalls += 1; throw new Error("must not generate"); }) as typeof fetch;
    const analyzer: ProductIdentityAnalyzer = {
      available: () => true,
      assess: async () => ({ route: "generative", productKind: "shoe", transparentOrGlass: false, criticalTextOrLogo: false, reasons: [] }),
      compare: async () => passed
    };
    const denyingGuard: BudgetGuard = { reserve: async () => ({ reserved: false }), settle: async () => {}, release: async () => {} };
    const config = readConfig({ NODE_ENV: "test", IMAGE_AI_PROVIDER: "bfl", BFL_API_KEY: "test-key" });
    const imageService = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage, analyzer, denyingGuard);
    const store = new MemoryStore();
    await store.createUser({ id: "u1", email: "budget-test@example.com", createdAt: new Date().toISOString() });
    await store.addCredits("u1", 1);
    const worker = new ImageJobWorker(store, imageService);
    const now = new Date().toISOString();
    const job: ImageJob = {
      id: randomUUID(), userId: "u1", objectKey: "hero.png", referenceObjectKeys: ["ref1.png", "ref2.png"],
      sceneId: "white_studio", angleVariant: "three_quarter_left", kind: "angle_variant", status: "pending",
      attempts: 0, maxAttempts: 3, cancellationRequested: false, creditCost: 1, creditRefunded: false,
      createdAt: now, updatedAt: now
    };
    await store.saveJob(job);
    await store.consumeCredits("u1", 1);

    worker.wake();
    let finalJob: ImageJob | undefined;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      finalJob = await store.getJob(job.id);
      if (finalJob?.status === "failed") break;
      await sleep(20);
    }

    expect(finalJob?.status).toBe("failed");
    expect(finalJob?.creditRefunded).toBe(true);
    expect(await store.creditBalance("u1")).toBe(1);
    expect(generationCalls).toBe(0); // rezervasyon reddedildiği için sağlayıcıya hiç istek gitmedi
    expect(finalJob?.attempts).toBe(1); // worker genel hata-retry döngüsüne girmedi
  });
});
