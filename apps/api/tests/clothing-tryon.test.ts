import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";
import { ImageService } from "../src/services/image-service.js";
import { SceneGenerationService } from "../src/services/scene-generation-service.js";
import type { ObjectStorage } from "../src/services/object-storage.js";
import type { ProductIdentityAnalyzer, TryOnInputAssessment } from "../src/services/product-identity-service.js";

class MemoryStorage implements ObjectStorage {
  readonly objects = new Map<string, Buffer>();
  mode() { return "local" as const; }
  async put(key: string, body: Buffer) { this.objects.set(key, body); }
  async get(key: string) { const value = this.objects.get(key); if (!value) throw new Error(`missing ${key}`); return value; }
  async delete(key: string) { this.objects.delete(key); }
  async signedGetUrl(key: string) { return `https://example.test/${key}`; }
}

const okAssessment: TryOnInputAssessment = { available: true, personCount: 1, garmentMatchesSubtype: true, fullBodyVisible: true, targetAreaVisible: true, reasons: [] };

function analyzerWith(tryOn: TryOnInputAssessment | undefined): ProductIdentityAnalyzer {
  return {
    available: () => true,
    assess: async () => ({ route: "generative", productKind: "other", transparentOrGlass: false, criticalTextOrLogo: false, reasons: [], confident: true }),
    compare: async () => ({ passed: true, overallScore: 92, shapeScore: 92, colorScore: 92, materialScore: 92, brandingScore: 92, severeMismatch: false, reasons: [], evaluationAvailable: true }),
    ...(tryOn ? { assessTryOnInput: async () => tryOn } : {})
  };
}

const photo = (w = 600, h = 800) => sharp({ create: { width: w, height: h, channels: 3, background: "#a9b2bd" } }).jpeg().toBuffer();

async function gateService(tryOn: TryOnInputAssessment | undefined) {
  const storage = new MemoryStorage();
  storage.objects.set("person.jpg", await photo());
  storage.objects.set("garment.jpg", await photo(500, 500));
  const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key" });
  return new ImageService(config, undefined, new SceneGenerationService(config, (async () => new Response("{}", { status: 200 })) as typeof fetch), storage, analyzerWith(tryOn));
}

describe("Q05 — Kıyafet Deneme giriş kapısı (ücretli çağrıdan önce)", () => {
  it("çoklu kişi → TRYON_MULTIPLE_PEOPLE", async () => {
    const service = await gateService({ ...okAssessment, personCount: 2 });
    await expect(service.assertClothingTryOnReady("person.jpg", "garment.jpg", "top", "tr"))
      .rejects.toMatchObject({ code: "TRYON_MULTIPLE_PEOPLE", statusCode: 422 });
  });

  it("kişi yok → TRYON_NO_PERSON", async () => {
    const service = await gateService({ ...okAssessment, personCount: 0 });
    await expect(service.assertClothingTryOnReady("person.jpg", "garment.jpg", "top", "tr"))
      .rejects.toMatchObject({ code: "TRYON_NO_PERSON" });
  });

  it("yanlış giysi tipi → TRYON_WRONG_GARMENT_TYPE", async () => {
    const service = await gateService({ ...okAssessment, garmentMatchesSubtype: false });
    await expect(service.assertClothingTryOnReady("person.jpg", "garment.jpg", "dress", "en"))
      .rejects.toMatchObject({ code: "TRYON_WRONG_GARMENT_TYPE" });
  });

  it("elbise + eksik beden → TRYON_BODY_NOT_FULLY_VISIBLE; üstte tam boy zorunlu değil", async () => {
    const service = await gateService({ ...okAssessment, fullBodyVisible: false });
    await expect(service.assertClothingTryOnReady("person.jpg", "garment.jpg", "dress", "tr"))
      .rejects.toMatchObject({ code: "TRYON_BODY_NOT_FULLY_VISIBLE" });
    await expect(service.assertClothingTryOnReady("person.jpg", "garment.jpg", "top", "tr")).resolves.toBeUndefined();
  });

  it("vision yapılandırılmamış (available:false) → kapı uygulanmaz, geçişe izin", async () => {
    const service = await gateService({ ...okAssessment, available: false, personCount: 5 });
    await expect(service.assertClothingTryOnReady("person.jpg", "garment.jpg", "top", "tr")).resolves.toBeUndefined();
  });

  it("analyzer assessTryOnInput sağlamıyorsa → sessizce geçer", async () => {
    const service = await gateService(undefined);
    await expect(service.assertClothingTryOnReady("person.jpg", "garment.jpg", "top", "tr")).resolves.toBeUndefined();
  });
});

describe("Q05 — SceneGenerationService.visualize kişi/kıyafet sırası", () => {
  it("clothing: birinci girdi kişi (context), ikinci girdi kıyafet (item)", async () => {
    let firstName = "";
    let secondName = "";
    const fakeFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      const body = init?.body as FormData;
      const files = body.getAll("image[]") as File[];
      firstName = files[0]?.name ?? "";
      secondName = files[1]?.name ?? "";
      return new Response(JSON.stringify({ data: [{ b64_json: (await sharp({ create: { width: 8, height: 8, channels: 3, background: "#fff" } }).png().toBuffer()).toString("base64") }] }), { status: 200 });
    }) as typeof fetch;
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key" });
    const svc = new SceneGenerationService(config, fakeFetch);
    await svc.visualize(await photo(500, 500), await photo(700, 1000), "clothing", "top");
    expect(firstName).toBe("person.png");
    expect(secondName).toBe("garment-reference.png");
  });
});

describe("Q05 — HTTP yayın kapısı", () => {
  const base = {
    NODE_ENV: "test" as const,
    JWT_SECRET: "test-secret-at-least-sixteen",
    DATABASE_URL: undefined,
    OPENAI_API_KEY: "test-key",
    REQUIRE_EMAIL_VERIFICATION: false,
    STORAGE_MODE: "local" as const,
    GLOBAL_RATE_LIMIT_PER_MINUTE: 1000,
    AUTH_RATE_LIMIT_PER_MINUTE: 1000,
    IMAGE_COMPOSITION_MODE: "local" as const,
    BACKGROUND_REMOVAL_MODE: "local-basic" as const,
    WELCOME_CREDIT_AMOUNT: 0
  };
  const storagePath = path.resolve(process.cwd(), "storage");
  beforeAll(async () => { await mkdir(storagePath, { recursive: true }); });
  afterAll(async () => { await rm(storagePath, { recursive: true, force: true }); });

  it("CLOTHING_TRYON_MODE=off → clothing visualize 503 CLOTHING_TRYON_DISABLED, kredi düşmez", async () => {
    const { app, jobWorker } = createApp({ config: readConfig({ ...base, CLOTHING_TRYON_MODE: "off" }), startWorker: false });
    try {
      const signup = await request(app).post("/api/auth/signup").send({ email: "q05off@example.com", password: "guclu-sifre-123", accepted_terms: true });
      const token = signup.body.access_token as string;
      await request(app).post("/api/dev/credits").set("Authorization", `Bearer ${token}`).send({ amount: 3 }).expect(200);
      const p = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${token}`).attach("image", await photo(), "p.jpg");
      const g = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${token}`).attach("image", await photo(500, 500), "g.jpg");
      const res = await request(app).post("/api/images/visualize").set("Authorization", `Bearer ${token}`).send({
        mode: "clothing", subtype: "top", item_object_key: g.body.object_key, context_object_key: p.body.object_key
      });
      expect(res.status).toBe(503);
      expect(res.body.code).toBe("CLOTHING_TRYON_DISABLED");
      expect((await request(app).get("/api/credits").set("Authorization", `Bearer ${token}`)).body.balance).toBe(3);
      expect((await request(app).get("/health")).body.virtual_try_on).toBe("unavailable");
    } finally { jobWorker.stop(); }
  });

  it("varsayılan mod beta → /health gpt-image-2:clothing-tryon-beta", async () => {
    const { app, jobWorker } = createApp({ config: readConfig(base), startWorker: false });
    try {
      expect((await request(app).get("/health")).body.virtual_try_on).toBe("gpt-image-2:clothing-tryon-beta");
    } finally { jobWorker.stop(); }
  });
});
