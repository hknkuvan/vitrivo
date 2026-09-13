import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";

const config = readConfig({
  NODE_ENV: "test",
  JWT_SECRET: "test-secret-at-least-sixteen",
  PUBLIC_BASE_URL: "http://localhost:3000",
  DATABASE_URL: undefined,
  OPENAI_API_KEY: undefined,
  RESEND_API_KEY: undefined,
  PASSWORD_RESET_FROM_EMAIL: undefined,
  REQUIRE_EMAIL_VERIFICATION: true,
  STORAGE_MODE: "local",
  GLOBAL_RATE_LIMIT_PER_MINUTE: 1000,
  AUTH_RATE_LIMIT_PER_MINUTE: 1000,
  BACKGROUND_REMOVAL_MODE: "local-basic",
  WELCOME_CREDIT_AMOUNT: 0 // bu dosyadaki bakiye varsayımları hoş geldin kredisinden bağımsız — o davranış tests/welcome-credit.test.ts'de.
});
const { app, jobWorker } = createApp({ config });
let token = "";
const storagePath = path.resolve(process.cwd(), "storage");

beforeAll(async () => {
  await mkdir(storagePath, { recursive: true });
});

afterAll(async () => {
  jobWorker.stop();
  await rm(storagePath, { recursive: true, force: true });
});

async function waitForJob(jobId: string) {
  for (let attempt = 0; attempt < 300; attempt += 1) {
    const result = await request(app).get(`/api/images/${jobId}`).set("Authorization", `Bearer ${token}`);
    if (["completed", "failed", "cancelled"].includes(result.body.status)) return result;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("Görsel işi zamanında tamamlanmadı.");
}

async function signupAndVerify(target: typeof app, email: string, password = "guclu-sifre-123") {
  const signup = await request(target).post("/api/auth/signup").send({ email, password, accepted_terms: true });
  expect(signup.status).toBe(201);
  expect(signup.body.access_token).toBeUndefined();
  const verified = await request(target).post("/api/auth/verify-email").send({ token: signup.body.verification_token });
  expect(verified.status).toBe(200);
  return { signup, accessToken: verified.body.access_token as string };
}

describe("MVP API", () => {
  it("kullanıcı oluşturur ve başlangıç bakiyesini sıfır döndürür", async () => {
    const signup = await request(app).post("/api/auth/signup").send({ email: "butik@example.com", password: "guclu-sifre-123", accepted_terms: true });
    expect(signup.status).toBe(201);
    await request(app).post("/api/auth/login").send({ email: "butik@example.com", password: "guclu-sifre-123" }).expect(403);
    const verified = await request(app).post("/api/auth/verify-email").send({ token: signup.body.verification_token }).expect(200);
    await request(app).post("/api/auth/verify-email").send({ token: signup.body.verification_token }).expect(400);
    token = verified.body.access_token;
    const credits = await request(app).get("/api/credits").set("Authorization", `Bearer ${token}`);
    expect(credits.body.balance).toBe(0);
  });

  it("Apple kredi paketlerini ve yasal sayfaları yayınlar", async () => {
    const products = await request(app).get("/api/iap/products").set("Authorization", `Bearer ${token}`).expect(200);
    expect(products.body.configured).toBe(true);
    expect(products.body.products).toEqual([
      { product_id: "com.hakankuvan.vitrivo.credits.10", credits: 10 },
      { product_id: "com.hakankuvan.vitrivo.credits.30", credits: 30 },
      { product_id: "com.hakankuvan.vitrivo.credits.100", credits: 100 }
    ]);
    await request(app).get("/privacy").expect("Content-Type", /html/).expect(200);
    await request(app).get("/terms").expect("Content-Type", /html/).expect(200);
    await request(app).get("/support").expect("Content-Type", /html/).expect(200);
  });

  it("doğrulanmış Google kimliğini hesaba bağlar ve sahte token sonucunu doğrudan kabul etmez", async () => {
    const social = createApp({
      config,
      socialVerifier: { verify: async (provider, identityToken) => {
        if (identityToken !== "verified-by-test-provider-token") throw new Error("invalid provider token");
        return { provider, subject: "google-user-42", email: "social@example.com", emailVerified: true, issuedAt: Math.floor(Date.now() / 1000) };
      } }
    });
    const signedIn = await request(social.app).post("/api/auth/social").send({ provider: "google", identity_token: "verified-by-test-provider-token" });
    expect(signedIn.status).toBe(200);
    const profile = await request(social.app).get("/api/auth/me").set("Authorization", `Bearer ${signedIn.body.access_token}`).expect(200);
    expect(profile.body).toMatchObject({ email: "social@example.com", email_verified: true, has_password: false, providers: ["google"] });
    const second = await request(social.app).post("/api/auth/social").send({ provider: "google", identity_token: "verified-by-test-provider-token" });
    expect(second.status).toBe(200);
    const secondProfile = await request(social.app).get("/api/auth/me").set("Authorization", `Bearer ${second.body.access_token}`).expect(200);
    expect(secondProfile.body.id).toBe(profile.body.id);
    social.jobWorker.stop();
  });

  it("sosyal hesap silerken oturum sahibinin kimliğini yeniden doğrular", async () => {
    const social = createApp({
      config,
      startWorker: false,
      socialVerifier: { verify: async (provider, identityToken) => ({
        provider,
        subject: identityToken === "owner-provider-token-long" ? "owner-subject" : "other-subject",
        email: identityToken === "owner-provider-token-long" ? "owner@example.com" : "other@example.com",
        emailVerified: true,
        issuedAt: identityToken === "stale-owner-token-long" ? Math.floor(Date.now() / 1000) - 3600 : Math.floor(Date.now() / 1000)
      }) }
    });
    const signedIn = await request(social.app).post("/api/auth/social").send({ provider: "google", identity_token: "owner-provider-token-long" }).expect(200);
    const auth = { Authorization: `Bearer ${signedIn.body.access_token}` };
    const stale = await request(social.app).delete("/api/account").set(auth).send({ provider: "google", identity_token: "stale-owner-token-long" }).expect(401);
    expect(stale.body.code).toBe("SOCIAL_REAUTH_REQUIRED");
    await request(social.app).delete("/api/account").set(auth).send({ provider: "google", identity_token: "other-provider-token-long" }).expect(401);
    await request(social.app).get("/api/auth/me").set(auth).expect(200);
    await request(social.app).delete("/api/account").set(auth).send({ provider: "google", identity_token: "owner-provider-token-long" }).expect(204);
    await request(social.app).get("/api/auth/me").set(auth).expect(401);
  });

  it("doğrulanmış e-posta vermeyen sosyal sağlayıcıyı reddeder", async () => {
    const social = createApp({
      config,
      startWorker: false,
      socialVerifier: { verify: async (provider) => ({ provider, subject: "unverified", email: "unverified@example.com", emailVerified: false, issuedAt: Math.floor(Date.now() / 1000) }) }
    });
    const response = await request(social.app).post("/api/auth/social").send({ provider: "google", identity_token: "provider-token-long-enough" });
    expect(response.status).toBe(422);
    expect(response.body.code).toBe("SOCIAL_EMAIL_REQUIRED");
  });

  it("APPLE_CLIENT_ID yoksa Apple doğrulaması bundle ID'ye düşer (yapılandırılmamış hatası vermez)", async () => {
    const { SocialIdentityService } = await import("../src/services/social-identity-service.js");
    const service = new SocialIdentityService(readConfig({ ...config, APPLE_CLIENT_ID: undefined, APPLE_BUNDLE_ID: "com.hakankuvan.vitrivo" }));
    await expect(service.verify("apple", "sahte-token")).rejects.toMatchObject({ code: "SOCIAL_IDENTITY_INVALID" });
  });

  it("yerel Türkçe ürün açıklaması üretir", async () => {
    const response = await request(app).post("/api/copy/generate").set("Authorization", `Bearer ${token}`).send({ product_name: "Keten Çanta", features: ["el yapımı", "fermuarlı"] });
    expect(response.status).toBe(200);
    expect(response.body.text).toContain("Keten Çanta");
  });

  it("İngilizce cihaz için İngilizce ürün açıklaması üretir", async () => {
    const response = await request(app).post("/api/copy/generate").set("Authorization", `Bearer ${token}`).send({ product_name: "Linen Bag", features: ["handmade", "zippered"], language: "en" });
    expect(response.status).toBe(200);
    expect(response.body.text).toContain("Linen Bag");
    expect(response.body.text).toContain("stylish");
  });

  it("çok açılı ürün taramasını kalite ve kimlik koruma açısından analiz eder", async () => {
    const keys: string[] = [];
    for (const color of ["#d92f5a", "#325ad9", "#2f9d61"]) {
      const image = await sharp({ create: { width: 1000, height: 1000, channels: 4, background: "#ffffff" } })
        .composite([{ input: Buffer.from(`<svg width="520" height="640"><rect x="20" y="20" width="480" height="600" rx="60" fill="${color}"/></svg>`), left: 240, top: 180 }])
        .png().toBuffer();
      const upload = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${token}`).attach("image", image, "urun.png");
      keys.push(upload.body.object_key);
    }
    const scan = await request(app).post("/api/product-scans/analyze").set("Authorization", `Bearer ${token}`).send({ object_keys: keys, category: "fashion" });
    expect(scan.status).toBe(200);
    expect(scan.body).toMatchObject({ category: "fashion", coverage_score: 100, readiness: "ready" });
    expect(scan.body.fidelity_score).toBeGreaterThan(75);
    expect(scan.body.views).toHaveLength(3);
    expect(scan.body.packages.map((item: { id: string }) => item.id)).toEqual(["quick_listing", "pro_reshoot", "complete_listing"]);
  });

  it("kredisiz kompozisyonu reddeder", async () => {
    const isolated = createApp({ config: readConfig({ ...config, OPENAI_API_KEY: "test-key" }), startWorker: false });
    const signup = await signupAndVerify(isolated.app, "no-credit-compose@example.com");
    const response = await request(isolated.app).post("/api/images/compose").set("Authorization", `Bearer ${signup.accessToken}`).send({ bg_removed_object_key: "olmayan.png", scene_id: "white_studio" });
    expect(response.status).toBe(402);
    isolated.jobWorker.stop();
  });

  it("başka kullanıcıya ait profesyonel çekim referansını kredi harcamadan reddeder", async () => {
    const isolated = createApp({ config: readConfig({ ...config, OPENAI_API_KEY: "test-key" }), startWorker: false });
    const owner = await signupAndVerify(isolated.app, "reference-owner@example.com");
    const attacker = await signupAndVerify(isolated.app, "reference-attacker@example.com");
    await request(isolated.app).post("/api/dev/credits").set("Authorization", `Bearer ${attacker.accessToken}`).send({ amount: 3 }).expect(200);
    const image = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#7b52cc" } }).png().toBuffer();
    const ownerUpload = await request(isolated.app).post("/api/images/upload").set("Authorization", `Bearer ${owner.accessToken}`).attach("image", image, "owner.png");
    const attackerUpload = await request(isolated.app).post("/api/images/upload").set("Authorization", `Bearer ${attacker.accessToken}`).attach("image", image, "attacker.png");

    await request(isolated.app).post("/api/images/compose").set("Authorization", `Bearer ${attacker.accessToken}`).send({
      bg_removed_object_key: attackerUpload.body.object_key,
      scene_id: "lifestyle_indoor",
      mode: "perspective",
      reference_object_keys: [attackerUpload.body.object_key, ownerUpload.body.object_key]
    }).expect(404);

    const credits = await request(isolated.app).get("/api/credits").set("Authorization", `Bearer ${attacker.accessToken}`).expect(200);
    expect(credits.body.balance).toBe(3);
  });

  it("gerçek hayatta gör işinde iki görselin sahipliğini doğrular ve yalnız geçerli istekte 3 kredi tüketir", async () => {
    const isolated = createApp({ config: readConfig({ ...config, OPENAI_API_KEY: "test-key" }), startWorker: false });
    const owner = await signupAndVerify(isolated.app, "visual-owner@example.com");
    const user = await signupAndVerify(isolated.app, "visual-user@example.com");
    const auth = { Authorization: `Bearer ${user.accessToken}` };
    await request(isolated.app).post("/api/dev/credits").set(auth).send({ amount: 3 }).expect(200);
    // Q02 giriş kalite kapısını geçen gerçekçi foto: yeterli çözünürlük + bol kenar.
    const image = await sharp({ create: { width: 900, height: 900, channels: 3, background: "#9aa3af" } })
      .composite([{ input: Buffer.from(`<svg width="900" height="900">${Array.from({ length: 60 }, (_v, i) => `<rect x="${(i * 137) % 840}" y="${(i * 97) % 840}" width="44" height="60" fill="${i % 2 ? "#1f2937" : "#e5e7eb"}"/>`).join("")}</svg>`) }])
      .jpeg({ quality: 92 })
      .toBuffer();
    const item = await request(isolated.app).post("/api/images/upload").set(auth).attach("image", image, "item.jpg");
    const context = await request(isolated.app).post("/api/images/upload").set(auth).attach("image", image, "room.jpg");
    const foreign = await request(isolated.app).post("/api/images/upload").set("Authorization", `Bearer ${owner.accessToken}`).attach("image", image, "foreign.jpg");

    await request(isolated.app).post("/api/images/visualize").set(auth).send({ mode: "home", subtype: "seating", item_object_key: item.body.object_key, context_object_key: foreign.body.object_key }).expect(404);
    expect((await request(isolated.app).get("/api/credits").set(auth)).body.balance).toBe(3);

    const created = await request(isolated.app).post("/api/images/visualize").set(auth).send({ mode: "home", subtype: "seating", item_object_key: item.body.object_key, context_object_key: context.body.object_key }).expect(202);
    expect(created.body.balance).toBe(0);
    const job = await request(isolated.app).get(`/api/images/${created.body.job_id}`).set(auth).expect(200);
    expect(job.body).toMatchObject({ kind: "compose", status: "pending", processing_mode: "visualize:home:seating", reference_count: 1 });
    isolated.jobWorker.stop();
  });

  it("görseli yükler, arka plan adımını işler ve sağlayıcısız profesyonel üretime sessiz yerel fallback yapmaz", async () => {
    await request(app).post("/api/dev/credits").set("Authorization", `Bearer ${token}`).send({ amount: 2 }).expect(200);
    const image = await sharp({ create: { width: 1000, height: 1000, channels: 4, background: "#ffffff" } })
      .composite([{ input: Buffer.from('<svg width="520" height="640"><rect x="20" y="20" width="480" height="600" rx="60" fill="#d92f5a"/></svg>'), left: 240, top: 180 }])
      .png()
      .toBuffer();
    const upload = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${token}`).attach("image", image, "urun.png");
    expect(upload.status).toBe(200);
    expect(upload.body.quality.grade).toMatch(/good|usable/);
    expect(upload.body.quality).toMatchObject({ width: 1000, height: 1000 });
    const perspective = await request(app).post("/api/images/fix-perspective").set("Authorization", `Bearer ${token}`).send({
      object_key: upload.body.object_key,
      corners: [{ x: 0.26, y: 0.2 }, { x: 0.74, y: 0.2 }, { x: 0.74, y: 0.8 }, { x: 0.26, y: 0.8 }]
    });
    expect(perspective.status).toBe(200);
    expect(perspective.body.preview_url).toContain("/storage/");
    // Madde 7: mobilde çağrılmıyor, yalnız Deprecation başlığıyla işaretli — davranış aynı.
    expect(perspective.headers["deprecation"]).toBe("true");
    const remove = await request(app).post("/api/images/remove-bg").set("Authorization", `Bearer ${token}`).send({ object_key: upload.body.object_key });
    expect(remove.status).toBe(202);
    const removed = await waitForJob(remove.body.job_id);
    expect(removed.body.status, removed.body.error).toBe("completed");
    expect(removed.body.processing_mode).toBe("local-basic");
    expect(removed.body.thumbnail_url).toContain("/storage/");
    const removalGallery = await request(app).get("/api/images").set("Authorization", `Bearer ${token}`).expect(200);
    expect(removalGallery.body.jobs).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: remove.body.job_id, kind: "remove_background", result_object_key: removed.body.bg_removed_object_key, thumbnail_url: expect.stringContaining("/storage/") })
    ]));
    const compose = await request(app).post("/api/images/compose").set("Authorization", `Bearer ${token}`).send({ bg_removed_object_key: removed.body.bg_removed_object_key, scene_id: "wood_table" });
    expect(compose.status).toBe(503);
    expect(compose.body.code).toBe("IMAGE_PROVIDER_NOT_CONFIGURED");
  }, 15_000);

  it("premium perspektif işinin üç kredisini iptalde bir kez iade eder", async () => {
    const isolated = createApp({ config: readConfig({ ...config, OPENAI_API_KEY: "test-key" }), startWorker: false });
    const signup = await signupAndVerify(isolated.app, "cancel@example.com");
    const cancelToken = signup.accessToken;
    await request(isolated.app).post("/api/dev/credits").set("Authorization", `Bearer ${cancelToken}`).send({ amount: 3 }).expect(200);
    const image = await sharp({ create: { width: 20, height: 20, channels: 4, background: "#fff" } }).png().toBuffer();
    const upload = await request(isolated.app).post("/api/images/upload").set("Authorization", `Bearer ${cancelToken}`).attach("image", image, "cancel.png");
    const compose = await request(isolated.app).post("/api/images/compose").set("Authorization", `Bearer ${cancelToken}`).send({ bg_removed_object_key: upload.body.object_key, scene_id: "white_studio", mode: "perspective" });
    expect(compose.body.balance).toBe(0);
    await request(isolated.app).post(`/api/images/${compose.body.job_id}/cancel`).set("Authorization", `Bearer ${cancelToken}`).expect(202);
    const credits = await request(isolated.app).get("/api/credits").set("Authorization", `Bearer ${cancelToken}`);
    expect(credits.body.balance).toBe(3);
    const cancelled = await request(isolated.app).get(`/api/images/${compose.body.job_id}`).set("Authorization", `Bearer ${cancelToken}`);
    expect(cancelled.body.status).toBe("cancelled");
    expect(cancelled.body.credit_refunded).toBe(true);
    const history = await request(isolated.app).get("/api/credits/history").set("Authorization", `Bearer ${cancelToken}`).expect(200);
    // V10: bağımsız defter — spend/refund kayıtları job id'sini reference olarak taşır.
    expect(history.body.transactions).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: "spend", amount: -3, reference: compose.body.job_id }),
      expect.objectContaining({ type: "refund", amount: 3, reference: compose.body.job_id }),
      expect.objectContaining({ type: "admin_grant", amount: 3 })
    ]));
    expect(history.body.balance).toBe(3);
  });

  it("açı varyasyonu isteği 1 kredi tüketir ve angle_variant iş kaydı oluşturur", async () => {
    const isolated = createApp({ config: readConfig({ ...config, OPENAI_API_KEY: "test-key" }), startWorker: false });
    const signup = await signupAndVerify(isolated.app, "angle@example.com");
    const angleToken = signup.accessToken;
    await request(isolated.app).post("/api/dev/credits").set("Authorization", `Bearer ${angleToken}`).send({ amount: 1 }).expect(200);
    const image = await sharp({ create: { width: 20, height: 20, channels: 4, background: "#fff" } }).png().toBuffer();
    const upload = await request(isolated.app).post("/api/images/upload").set("Authorization", `Bearer ${angleToken}`).attach("image", image, "hero.png");
    const referenceTwo = await request(isolated.app).post("/api/images/upload").set("Authorization", `Bearer ${angleToken}`).attach("image", image, "side.png");
    const variant = await request(isolated.app).post("/api/images/angle-variant").set("Authorization", `Bearer ${angleToken}`).send({
      object_key: upload.body.object_key, scene_id: "white_studio", angle: "three_quarter_left",
      reference_object_keys: [upload.body.object_key, referenceTwo.body.object_key]
    });
    expect(variant.status).toBe(202);
    expect(variant.body.balance).toBe(0);
    const job = await request(isolated.app).get(`/api/images/${variant.body.job_id}`).set("Authorization", `Bearer ${angleToken}`);
    expect(job.body.kind).toBe("angle_variant");
    expect(job.body.angle).toBe("three_quarter_left");
    expect(job.body.reference_count).toBe(2);
  });

  it("gerçek açı değişimini iki referans olmadan ve kredi harcamadan reddeder", async () => {
    const isolated = createApp({ config: readConfig({ ...config, OPENAI_API_KEY: "test-key" }), startWorker: false });
    const signup = await signupAndVerify(isolated.app, "angle-guard@example.com");
    const auth = { Authorization: `Bearer ${signup.accessToken}` };
    await request(isolated.app).post("/api/dev/credits").set(auth).send({ amount: 1 }).expect(200);
    const image = await sharp({ create: { width: 20, height: 20, channels: 4, background: "#fff" } }).png().toBuffer();
    const upload = await request(isolated.app).post("/api/images/upload").set(auth).attach("image", image, "hero.png");
    const variant = await request(isolated.app).post("/api/images/angle-variant").set(auth).send({
      object_key: upload.body.object_key, scene_id: "white_studio", angle: "high_angle", reference_object_keys: [upload.body.object_key]
    }).expect(400);
    expect(variant.body.code).toBe("ANGLE_REFERENCES_REQUIRED");
    expect((await request(isolated.app).get("/api/credits").set(auth)).body.balance).toBe(1);
  });

  it("editör, filigran ve çoklu boyut çıktısını kullanıcıya ait gerçek objeler olarak üretir", async () => {
    const signup = await signupAndVerify(app, "studio-tools@example.com");
    const auth = { Authorization: `Bearer ${signup.accessToken}` };
    const image = await sharp({ create: { width: 900, height: 700, channels: 3, background: "#d9c9a7" } }).jpeg().toBuffer();
    const upload = await request(app).post("/api/images/upload").set(auth).attach("image", image, "source.jpg").expect(200);

    const adjusted = await request(app).post("/api/images/adjust").set(auth).send({
      object_key: upload.body.object_key, brightness: 1.08, saturation: 1.12, warmth: 0.2, sharpness: 0.8
    }).expect(200);
    expect(adjusted.body.preview_url).toContain("/storage/");

    const watermarked = await request(app).post("/api/images/watermark").set(auth).send({
      object_key: adjusted.body.object_key, text: "Vitrivo", opacity: 0.7, position: "southeast"
    }).expect(200);
    expect(watermarked.body.preview_url).toContain("/storage/");
    // Madde 7: mobilde çağrılmıyor, yalnız Deprecation başlığıyla işaretli — davranış aynı.
    expect(watermarked.headers["deprecation"]).toBe("true");

    const exported = await request(app).post("/api/images/export-sizes").set(auth).send({
      object_key: watermarked.body.object_key, presets: ["square_1080", "portrait_4_5"]
    }).expect(200);
    expect(exported.body.outputs).toHaveLength(2);
    expect(exported.body.outputs[1]).toMatchObject({ preset: "portrait_4_5", width: 1080, height: 1350 });

    const history = await request(app).get("/api/images").set(auth).expect(200);
    expect(history.body.jobs.filter((job: { processing_mode?: string }) => ["adjust", "watermark", "export:square_1080", "export:portrait_4_5"].includes(job.processing_mode ?? ""))).toHaveLength(4);

    await request(app).post("/api/images/adjust").set(auth).send({ object_key: "users/foreign/photo.png" }).expect(404);
  }, 15_000);

  it("toplu katalog isteği ürün başına gerçek iş ve kredi kaydı oluşturur", async () => {
    const isolated = createApp({ config, startWorker: false });
    const signup = await signupAndVerify(isolated.app, "batch@example.com");
    const auth = { Authorization: `Bearer ${signup.accessToken}` };
    await request(isolated.app).post("/api/dev/credits").set(auth).send({ amount: 6 }).expect(200);
    const keys: string[] = [];
    for (const color of ["#b32e58", "#3458c9"]) {
      const image = await sharp({ create: { width: 128, height: 128, channels: 3, background: color } }).png().toBuffer();
      const upload = await request(isolated.app).post("/api/images/upload").set(auth).attach("image", image, "item.png").expect(200);
      keys.push(upload.body.object_key);
    }
    const batch = await request(isolated.app).post("/api/images/batch-compose").set(auth).send({ object_keys: keys, scene_id: "white_studio" }).expect(202);
    expect(batch.body.job_ids).toHaveLength(2);
    expect(batch.body.balance).toBe(0);
    for (const jobId of batch.body.job_ids) {
      const job = await request(isolated.app).get(`/api/images/${jobId}`).set(auth).expect(200);
      expect(job.body).toMatchObject({ status: "pending", processing_mode: "perspective:auto:medium", credit_refunded: false });
    }
    isolated.jobWorker.stop();
  });

  it("çıkışta sunucu oturumunu iptal eder", async () => {
    const signup = await signupAndVerify(app, "logout@example.com");
    const auth = { Authorization: `Bearer ${signup.accessToken}` };
    await request(app).get("/api/auth/me").set(auth).expect(200);
    await request(app).post("/api/auth/logout").set(auth).expect(204);
    await request(app).get("/api/auth/me").set(auth).expect(401);
  });

  it("tek kullanımlık anahtarla şifreyi yeniler ve eski oturumları kapatır", async () => {
    const signup = await signupAndVerify(app, "reset@example.com", "eski-sifre-123");
    const forgot = await request(app).post("/api/auth/forgot-password").send({ email: "reset@example.com" }).expect(202);
    expect(forgot.body.reset_token).toBeTypeOf("string");
    await request(app).post("/api/auth/reset-password").send({ token: forgot.body.reset_token, password: "yeni-sifre-456" }).expect(200);
    await request(app).get("/api/auth/me").set("Authorization", `Bearer ${signup.accessToken}`).expect(401);
    await request(app).post("/api/auth/login").send({ email: "reset@example.com", password: "eski-sifre-123" }).expect(401);
    await request(app).post("/api/auth/login").send({ email: "reset@example.com", password: "yeni-sifre-456" }).expect(200);
    await request(app).post("/api/auth/reset-password").send({ token: forgot.body.reset_token, password: "baska-sifre-789" }).expect(400);
  });

  it("şifre doğrulamasıyla hesabı ve oturumu siler", async () => {
    const signup = await signupAndVerify(app, "delete@example.com", "hesap-sifre-123");
    const auth = { Authorization: `Bearer ${signup.accessToken}` };
    await request(app).delete("/api/account").set(auth).send({ password: "yanlis-sifre" }).expect(401);
    await request(app).delete("/api/account").set(auth).send({ password: "hesap-sifre-123" }).expect(204);
    await request(app).post("/api/auth/login").send({ email: "delete@example.com", password: "hesap-sifre-123" }).expect(401);
  });

  it("REQUIRE_EMAIL_VERIFICATION kapalıyken kayıt anında oturum açar", async () => {
    const openApp = createApp({ config: readConfig({ ...config, REQUIRE_EMAIL_VERIFICATION: false }), startWorker: false }).app;
    const signup = await request(openApp).post("/api/auth/signup").send({ email: "acik@example.com", password: "acik-sifre-123", accepted_terms: true });
    expect(signup.status).toBe(201);
    expect(signup.body.requires_email_verification).toBe(false);
    expect(typeof signup.body.access_token).toBe("string");
    await request(openApp).post("/api/auth/login").send({ email: "acik@example.com", password: "acik-sifre-123" }).expect(200);
  });
});
