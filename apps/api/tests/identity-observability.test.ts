import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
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

const failed: ProductIdentityComparison = {
  passed: false, overallScore: 55, shapeScore: 50, colorScore: 60, materialScore: 58,
  brandingScore: 40, severeMismatch: true, reasons: ["shape drift"]
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe("kimlik kontrolü gözlemlenebilirliği ve maliyet sınırı", () => {
  afterEach(() => vi.restoreAllMocks());

  it("yapılandırılmış log ürün rotası/deneme sayısı/kimlik puanı/sonucu içerir, görsel veya e-posta yazmaz", async () => {
    const source = await sharp({ create: { width: 400, height: 400, channels: 4, background: "#cc5533" } }).png().toBuffer();
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#eeeeee" } }).png().toBuffer();
    const storage = new MemoryStorage(); storage.objects.set("source.png", source);
    const fakeFetch = (async () => new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), { status: 200 })) as typeof fetch;
    const analyzer: ProductIdentityAnalyzer = {
      available: () => true,
      assess: async () => ({ route: "generative", productKind: "shoe", transparentOrGlass: false, criticalTextOrLogo: false, reasons: [] }),
      compare: async () => failed
    };
    const config = readConfig({ NODE_ENV: "test", IMAGE_AI_PROVIDER: "openai", IMAGE_COMPOSITION_MODE: "openai", OPENAI_API_KEY: "test-key" });
    const service = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage, analyzer);
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);

    // Hakan kararı: ikinci kimlik hatasında artık Kimliği Koru'ya sessiz düşmüyor, hata fırlatıp iade ediyor.
    await expect(service.composeProfessional("source.png", "white_studio", "user-1", [], "fashion", "job-abc-123")).rejects.toThrow(/kimliği yeterince korunamadı/);

    const identityLogs = logSpy.mock.calls
      .map(([line]) => JSON.parse(String(line)))
      .filter((entry) => entry.event === "product_identity_check");
    expect(identityLogs).toHaveLength(1);
    expect(identityLogs[0]).toMatchObject({
      event: "product_identity_check", job_id: "job-abc-123", route: "generative",
      generation_attempts: 2, identity_score: 55, outcome: "rejected"
    });
    const serialized = JSON.stringify(identityLogs[0]);
    expect(serialized).not.toContain("user-1");
    expect(serialized).not.toContain("@");
    expect(serialized).not.toContain("base64");
    expect(serialized.length).toBeLessThan(300); // görsel/base64 içerseydi bu kısa kalamazdı
  });

  it("angle-variant ikinci kimlik hatasında worker ek üretim yapmadan işi başarısız sayar ve krediyi iade eder", async () => {
    const hero = await sharp({ create: { width: 400, height: 400, channels: 4, background: "#3355cc" } }).png().toBuffer();
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#dddddd" } }).png().toBuffer();
    const storage = new MemoryStorage();
    storage.objects.set("hero.png", hero);
    // Q04: referanslar birbirinden yeterince farklı olmalı (yakın-kopya kontrolü).
    storage.objects.set("ref1.png", hero);
    storage.objects.set("ref2.png", await sharp({ create: { width: 400, height: 400, channels: 4, background: "#cc8833" } })
      .composite([{ input: Buffer.from('<svg width="400" height="400"><rect x="40" y="200" width="320" height="160" fill="#112233"/></svg>') }]).png().toBuffer());
    let generationCalls = 0;
    const fakeFetch = (async () => {
      generationCalls += 1;
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), { status: 200 });
    }) as typeof fetch;
    const analyzer: ProductIdentityAnalyzer = {
      available: () => true,
      assess: async () => ({ route: "generative", productKind: "shoe", transparentOrGlass: false, criticalTextOrLogo: false, reasons: [] }),
      compare: async () => failed // her karşılaştırma başarısız — worker'ın ekstra üretim yapmadığını kanıtlar
    };
    const config = readConfig({ NODE_ENV: "test", IMAGE_AI_PROVIDER: "openai", IMAGE_COMPOSITION_MODE: "openai", OPENAI_API_KEY: "test-key" });
    const imageService = new ImageService(config, undefined, new SceneGenerationService(config, fakeFetch), storage, analyzer);
    const store = new MemoryStore();
    await store.createUser({ id: "u1", email: "worker-test@example.com", createdAt: new Date().toISOString() });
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
    expect(generationCalls).toBe(2); // 1. deneme + 1 strict retry — worker'ın genel hata-yeniden-deneme döngüsü tetiklenmedi
    expect(finalJob?.attempts).toBe(1); // claimNextJob tam olarak bir kez arttırdı, IdentityValidationError işi kuyruğa geri koymadı
  });
});
