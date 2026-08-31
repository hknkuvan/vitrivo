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
  STORAGE_MODE: "local",
  GLOBAL_RATE_LIMIT_PER_MINUTE: 1000,
  AUTH_RATE_LIMIT_PER_MINUTE: 1000,
  IMAGE_COMPOSITION_MODE: "local",
  BACKGROUND_REMOVAL_MODE: "local-basic"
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
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const result = await request(app).get(`/api/images/${jobId}`).set("Authorization", `Bearer ${token}`);
    if (["completed", "failed", "cancelled"].includes(result.body.status)) return result;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("Görsel işi zamanında tamamlanmadı.");
}

describe("MVP API", () => {
  it("kullanıcı oluşturur ve başlangıç bakiyesini sıfır döndürür", async () => {
    const signup = await request(app).post("/api/auth/signup").send({ email: "butik@example.com", password: "guclu-sifre" });
    expect(signup.status).toBe(201);
    token = signup.body.access_token;
    const credits = await request(app).get("/api/credits").set("Authorization", `Bearer ${token}`);
    expect(credits.body.balance).toBe(0);
  });

  it("yerel Türkçe ürün açıklaması üretir", async () => {
    const response = await request(app).post("/api/copy/generate").set("Authorization", `Bearer ${token}`).send({ product_name: "Keten Çanta", features: ["el yapımı", "fermuarlı"] });
    expect(response.status).toBe(200);
    expect(response.body.text).toContain("Keten Çanta");
  });

  it("kredisiz kompozisyonu reddeder", async () => {
    const response = await request(app).post("/api/images/compose").set("Authorization", `Bearer ${token}`).send({ bg_removed_object_key: "olmayan.png", scene_id: "white_studio" });
    expect(response.status).toBe(402);
  });

  it("görseli yükler, arka plan adımından geçirir ve yerel sahne üretir", async () => {
    await request(app).post("/api/dev/credits").set("Authorization", `Bearer ${token}`).send({ amount: 2 }).expect(200);
    const image = await sharp({ create: { width: 500, height: 500, channels: 4, background: "#ffffff" } })
      .composite([{ input: Buffer.from('<svg width="260" height="320"><rect x="10" y="10" width="240" height="300" rx="30" fill="#d92f5a"/></svg>'), left: 120, top: 90 }])
      .png()
      .toBuffer();
    const upload = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${token}`).attach("image", image, "urun.png");
    expect(upload.status).toBe(200);
    const remove = await request(app).post("/api/images/remove-bg").set("Authorization", `Bearer ${token}`).send({ object_key: upload.body.object_key });
    expect(remove.status).toBe(202);
    const removed = await waitForJob(remove.body.job_id);
    expect(removed.body.status).toBe("completed");
    expect(removed.body.processing_mode).toBe("local-basic");
    const compose = await request(app).post("/api/images/compose").set("Authorization", `Bearer ${token}`).send({ bg_removed_object_key: removed.body.bg_removed_object_key, scene_id: "wood_table" });
    expect(compose.status).toBe(202);
    const composed = await waitForJob(compose.body.job_id);
    expect(composed.body.status).toBe("completed");
    expect(composed.body.final_url).toContain("/storage/");
    expect(compose.body.balance).toBe(1);
    expect(composed.body.processing_mode).toBe("local");
  });

  it("premium perspektif işinin üç kredisini iptalde bir kez iade eder", async () => {
    const isolated = createApp({ config, startWorker: false });
    const signup = await request(isolated.app).post("/api/auth/signup").send({ email: "cancel@example.com", password: "guclu-sifre" });
    const cancelToken = signup.body.access_token;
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
  });

  it("çıkışta sunucu oturumunu iptal eder", async () => {
    const signup = await request(app).post("/api/auth/signup").send({ email: "logout@example.com", password: "guclu-sifre" });
    const auth = { Authorization: `Bearer ${signup.body.access_token}` };
    await request(app).get("/api/auth/me").set(auth).expect(200);
    await request(app).post("/api/auth/logout").set(auth).expect(204);
    await request(app).get("/api/auth/me").set(auth).expect(401);
  });

  it("tek kullanımlık anahtarla şifreyi yeniler ve eski oturumları kapatır", async () => {
    const signup = await request(app).post("/api/auth/signup").send({ email: "reset@example.com", password: "eski-sifre-123" });
    const forgot = await request(app).post("/api/auth/forgot-password").send({ email: "reset@example.com" }).expect(202);
    expect(forgot.body.reset_token).toBeTypeOf("string");
    await request(app).post("/api/auth/reset-password").send({ token: forgot.body.reset_token, password: "yeni-sifre-456" }).expect(200);
    await request(app).get("/api/auth/me").set("Authorization", `Bearer ${signup.body.access_token}`).expect(401);
    await request(app).post("/api/auth/login").send({ email: "reset@example.com", password: "eski-sifre-123" }).expect(401);
    await request(app).post("/api/auth/login").send({ email: "reset@example.com", password: "yeni-sifre-456" }).expect(200);
    await request(app).post("/api/auth/reset-password").send({ token: forgot.body.reset_token, password: "baska-sifre-789" }).expect(400);
  });

  it("şifre doğrulamasıyla hesabı ve oturumu siler", async () => {
    const signup = await request(app).post("/api/auth/signup").send({ email: "delete@example.com", password: "hesap-sifre-123" });
    const auth = { Authorization: `Bearer ${signup.body.access_token}` };
    await request(app).delete("/api/account").set(auth).send({ password: "yanlis-sifre" }).expect(401);
    await request(app).delete("/api/account").set(auth).send({ password: "hesap-sifre-123" }).expect(204);
    await request(app).post("/api/auth/login").send({ email: "delete@example.com", password: "hesap-sifre-123" }).expect(401);
  });
});
