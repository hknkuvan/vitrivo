import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";
import { ImageService } from "../src/services/image-service.js";
import { BackgroundRemovalService } from "../src/services/background-removal-service.js";
import { SceneGenerationService } from "../src/services/scene-generation-service.js";
import type { ObjectStorage } from "../src/services/object-storage.js";

class MemoryStorage implements ObjectStorage {
  readonly objects = new Map<string, Buffer>();
  mode() { return "local" as const; }
  async put(key: string, body: Buffer) { this.objects.set(key, body); }
  async get(key: string) { const value = this.objects.get(key); if (!value) throw new Error(`missing ${key}`); return value; }
  async delete(key: string) { this.objects.delete(key); }
  async signedGetUrl(key: string) { return `https://example.test/${key}`; }
}

const sourcePhoto = () => sharp({ create: { width: 600, height: 600, channels: 3, background: "#c9b79a" } })
  .composite([{ input: Buffer.from('<svg width="240" height="320"><rect width="240" height="320" rx="24" fill="#1f2937"/></svg>'), left: 180, top: 140 }])
  .jpeg()
  .toBuffer();

/** Sağlayıcı kesimi: kaynakla aynı boyut, opak özne + gerçek şeffaf fon. */
const providerCutout = () => sharp({ create: { width: 600, height: 600, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: Buffer.from('<svg width="240" height="320"><rect width="240" height="320" rx="24" fill="#1f2937"/></svg>'), left: 180, top: 140 }])
  .png()
  .toBuffer();

describe("Q01 — Beyaz fon ↔ gerçek şeffaf arka plan sözleşme ayrımı", () => {
  it("Beyaz Fon: GPT Image 2 low, opak PNG üretir ve segmentasyon sağlayıcısını hiç çağırmaz", async () => {
    const storage = new MemoryStorage();
    storage.objects.set("product.jpg", await sourcePhoto());
    const white = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#ffffff" } }).png().toBuffer();
    let segmentationCalls = 0;
    const openAiFetch = (async (url: string) => {
      expect(String(url)).toContain("api.openai.com");
      return new Response(JSON.stringify({ data: [{ b64_json: white.toString("base64") }], usage: {} }), { status: 200 });
    }) as typeof fetch;
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key", BACKGROUND_REMOVAL_MODE: "removebg", REMOVE_BG_API_KEY: "rb-key" });
    const bg = new BackgroundRemovalService(config, (async () => { segmentationCalls += 1; throw new Error("segmentasyon çağrılmamalıydı"); }) as typeof fetch);
    const service = new ImageService(config, bg, new SceneGenerationService(config, openAiFetch), storage);

    const result = await service.createAiWhiteBackground("product.jpg", "user");

    expect(result).toMatchObject({ mode: "openai:white-background", provider: "openai", model: "gpt-image-2", quality: "low" });
    expect((await sharp(storage.objects.get(result.objectKey)!).metadata()).hasAlpha).not.toBe(true);
    expect(segmentationCalls).toBe(0);
  });

  it("Gerçek şeffaf: yalnız remove.bg/PhotoRoom sağlayıcısını çağırır, gerçek alfa döndürür, OpenAI'ye gitmez", async () => {
    const storage = new MemoryStorage();
    storage.objects.set("product.jpg", await sourcePhoto());
    let openAiCalls = 0;
    let segmentationUrl = "";
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key", BACKGROUND_REMOVAL_MODE: "removebg", REMOVE_BG_API_KEY: "rb-key" });
    const bg = new BackgroundRemovalService(config, (async (url: string | URL | Request) => {
      segmentationUrl = String(url);
      return new Response(await providerCutout(), { status: 200, headers: { "content-type": "image/png" } });
    }) as typeof fetch);
    const openAi = new SceneGenerationService(config, (async () => { openAiCalls += 1; throw new Error("OpenAI çağrılmamalıydı"); }) as typeof fetch);
    const service = new ImageService(config, bg, openAi, storage);

    const result = await service.createTransparentCutout("product.jpg", "user");

    expect(segmentationUrl).toBe("https://api.remove.bg/v1.0/removebg");
    expect(result.mode).toBe("removebg");
    expect(result.provider).toMatch(/^removebg:/);
    expect((await sharp(storage.objects.get(result.objectKey)!).ensureAlpha().stats()).channels.at(-1)!.min).toBeLessThan(10);
    expect(openAiCalls).toBe(0);
  });

  it("Gerçek şeffaf: doğrulanmış sağlayıcı yoksa kredi düşmeden açık hata (sessiz local-basic yok)", async () => {
    const storage = new MemoryStorage();
    storage.objects.set("product.jpg", await sourcePhoto());
    const config = readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "local-basic" });
    const service = new ImageService(config, new BackgroundRemovalService(config), undefined, storage);

    expect(service.supportsAlphaCutout()).toBe(false);
    await expect(service.createTransparentCutout("product.jpg", "user")).rejects.toMatchObject({
      code: "BACKGROUND_PROVIDER_NOT_CONFIGURED",
      statusCode: 503
    });
  });

  it("Gerçek şeffaf: sağlayıcı 402/kota hatasında QUOTA_EXCEEDED döner, düşük kaliteli çıktı üretmez", async () => {
    const storage = new MemoryStorage();
    storage.objects.set("product.jpg", await sourcePhoto());
    const config = readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "photoroom", PHOTOROOM_API_KEY: "pr-key" });
    const bg = new BackgroundRemovalService(config, (async () => new Response("payment required", { status: 402 })) as typeof fetch);
    const service = new ImageService(config, bg, undefined, storage);

    await expect(service.createTransparentCutout("product.jpg", "user")).rejects.toMatchObject({
      code: "BACKGROUND_PROVIDER_QUOTA_EXCEEDED"
    });
  });
});

describe("Q01 — HTTP sözleşmesi", () => {
  const config = readConfig({
    NODE_ENV: "test",
    JWT_SECRET: "test-secret-at-least-sixteen",
    DATABASE_URL: undefined,
    OPENAI_API_KEY: undefined,
    REQUIRE_EMAIL_VERIFICATION: false,
    STORAGE_MODE: "local",
    GLOBAL_RATE_LIMIT_PER_MINUTE: 1000,
    AUTH_RATE_LIMIT_PER_MINUTE: 1000,
    IMAGE_COMPOSITION_MODE: "local",
    BACKGROUND_REMOVAL_MODE: "local-basic",
    WELCOME_CREDIT_AMOUNT: 0
  });
  const { app, jobWorker } = createApp({ config });
  const storagePath = path.resolve(process.cwd(), "storage");

  beforeAll(async () => { await mkdir(storagePath, { recursive: true }); });
  afterAll(async () => { jobWorker.stop(); await rm(storagePath, { recursive: true, force: true }); });

  it("/health iki sözleşmeyi ayrı bildirir ve anahtar sızdırmaz", async () => {
    const health = await request(app).get("/health").expect(200);
    expect(health.body.background_white).toBe("unavailable");
    expect(health.body.background_transparent).toBe("unavailable");
    expect(JSON.stringify(health.body)).not.toContain("rb-key");
  });

  it("remove-bg mode_hint=transparent: sağlayıcı yoksa 503, kredi düşmez, iş oluşmaz", async () => {
    const signup = await request(app).post("/api/auth/signup").send({ email: "q01@example.com", password: "guclu-sifre-123", accepted_terms: true });
    const token = signup.body.access_token as string;
    const image = await sharp({ create: { width: 200, height: 200, channels: 3, background: "#ddd" } }).jpeg().toBuffer();
    const upload = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${token}`).attach("image", image, "p.jpg");
    expect(upload.body.object_key).toBeTruthy();

    const before = (await request(app).get("/api/credits").set("Authorization", `Bearer ${token}`)).body.balance;
    const removeBg = await request(app).post("/api/images/remove-bg").set("Authorization", `Bearer ${token}`)
      .send({ object_key: upload.body.object_key, mode_hint: "transparent" });
    expect(removeBg.status).toBe(503);
    expect(removeBg.body.code).toBe("BACKGROUND_PROVIDER_NOT_CONFIGURED");
    const after = (await request(app).get("/api/credits").set("Authorization", `Bearer ${token}`)).body.balance;
    expect(after).toBe(before);
  });
});
