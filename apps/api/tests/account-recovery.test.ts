import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";

/**
 * Madde 4 (VITRIVO son tamamlama turu, 2026-09-13): Auth/hesap kurtarma denetimi.
 * Kapsam: şifre sıfırlama token süresi/tekrar kullanım, e-posta doğrulama token
 * süresi, forgot-password'ün var olmayan hesap için de aynı jenerik yanıtı vermesi
 * (enumeration koruması, gövde düzeyinde — zamanlama yan kanalı için ayrıca
 * app.ts'te `TIMING_SAFE_DUMMY_HASH` ve e-posta gönderiminin request'i bloklamaması
 * eklendi, bkz. app.ts yorumları; otomatik zamanlama testi CI'da güvenilmez
 * olacağından buraya eklenmedi).
 */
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
  WELCOME_CREDIT_AMOUNT: 0
});
const { app, jobWorker } = createApp({ config });
const storagePath = path.resolve(process.cwd(), "storage");

beforeAll(async () => {
  await mkdir(storagePath, { recursive: true });
});

afterAll(async () => {
  jobWorker.stop();
  await rm(storagePath, { recursive: true, force: true });
});

afterEach(() => {
  vi.useRealTimers();
});

async function signupAndVerify(email: string, password: string, targetApp = app) {
  const signup = await request(targetApp).post("/api/auth/signup").send({ email, password, accepted_terms: true }).expect(201);
  const verificationToken = signup.body.verification_token as string;
  const verify = await request(targetApp).post("/api/auth/verify-email").send({ token: verificationToken }).expect(200);
  return { accessToken: verify.body.access_token as string };
}

describe("Madde 4 — auth/hesap kurtarma denetimi", () => {
  it("süresi dolmuş şifre sıfırlama token'ı reddedilir", async () => {
    await signupAndVerify("expiring-reset@example.com", "eski-sifre-123");
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const forgot = await request(app).post("/api/auth/forgot-password").send({ email: "expiring-reset@example.com" }).expect(202);
    expect(forgot.body.reset_token).toBeTypeOf("string");
    vi.advanceTimersByTime(31 * 60 * 1000); // 30 dk geçerlilik süresini aş
    await request(app).post("/api/auth/reset-password").send({ token: forgot.body.reset_token, password: "yeni-sifre-456" }).expect(400);
    vi.useRealTimers();
    // Süresi dolmuş token'la şifre değişmediği için eski şifreyle giriş hâlâ çalışmalı.
    await request(app).post("/api/auth/login").send({ email: "expiring-reset@example.com", password: "eski-sifre-123" }).expect(200);
  });

  it("süresi dolmuş e-posta doğrulama token'ı reddedilir", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const signup = await request(app).post("/api/auth/signup").send({ email: "expiring-verify@example.com", password: "sifre-123456", accepted_terms: true }).expect(201);
    vi.advanceTimersByTime(24 * 60 * 60 * 1000 + 60_000); // 24 saat geçerlilik süresini aş
    await request(app).post("/api/auth/verify-email").send({ token: signup.body.verification_token }).expect(400);
  });

  it("forgot-password kayıtlı olmayan e-posta için de aynı jenerik yanıtı verir (enumeration koruması)", async () => {
    const known = await request(app).post("/api/auth/forgot-password").send({ email: "unknown-account-probe@example.com" }).expect(202);
    // Var olmayan hesapta token asla üretilmez/döndürülmez.
    expect(known.body.reset_token).toBeUndefined();
    expect(known.body.message).toMatch(/kayıtlıysa|registered/i);
  });

  it("resend-verification kayıtlı olmayan e-posta için de aynı jenerik yanıtı verir ve hata fırlatmaz", async () => {
    const response = await request(app).post("/api/auth/resend-verification").send({ email: "unknown-resend-probe@example.com", language: "tr" }).expect(202);
    expect(response.body.verification_token).toBeUndefined();
  });

  it("aynı şifre sıfırlama token'ı ikinci kez kullanılamaz (tek kullanımlık)", async () => {
    await signupAndVerify("reuse-reset@example.com", "eski-sifre-abc1");
    const forgot = await request(app).post("/api/auth/forgot-password").send({ email: "reuse-reset@example.com" }).expect(202);
    await request(app).post("/api/auth/reset-password").send({ token: forgot.body.reset_token, password: "yeni-sifre-def2" }).expect(200);
    await request(app).post("/api/auth/reset-password").send({ token: forgot.body.reset_token, password: "baska-sifre-ghi3" }).expect(400);
  });

  it("e-posta/şifre ile kayıtlı hesaba aynı e-postayla sosyal giriş yapılınca YENİ hesap açılmaz, mevcut hesapla birleşir", async () => {
    const social = createApp({
      config,
      socialVerifier: { verify: async (provider) => ({ provider, subject: "google-merge-subject", email: "merge-conflict@example.com", emailVerified: true, issuedAt: Math.floor(Date.now() / 1000) }) }
    });
    // Aynı store'u (aynı app) kullanmak kritik — iki ayrı createApp() çağrısı iki ayrı
    // bellek-içi store demek, o zaman "birleşme" hiç test edilmemiş olurdu.
    await signupAndVerify("merge-conflict@example.com", "eski-sifre-xyz1", social.app);
    const signedIn = await request(social.app).post("/api/auth/social").send({ provider: "google", identity_token: "merge-conflict-token-long-enough" }).expect(200);
    const profile = await request(social.app).get("/api/auth/me").set("Authorization", `Bearer ${signedIn.body.access_token}`).expect(200);
    // Aynı kullanıcı: şifre YİNE geçerli olmalı (yeni/ayrı bir hesap açılmadı).
    expect(profile.body).toMatchObject({ email: "merge-conflict@example.com", has_password: true, providers: ["google"] });
    await request(social.app).post("/api/auth/login").send({ email: "merge-conflict@example.com", password: "eski-sifre-xyz1" }).expect(200);
    social.jobWorker.stop();
  });

  it("var olmayan/yanlış şifre ve var olmayan hesap aynı jenerik login hatasını döner (gövde düzeyinde enumeration koruması)", async () => {
    await signupAndVerify("timing-probe@example.com", "dogru-sifre-abc1");
    const wrongPassword = await request(app).post("/api/auth/login").send({ email: "timing-probe@example.com", password: "yanlis-sifre-xyz1" }).expect(401);
    const noAccount = await request(app).post("/api/auth/login").send({ email: "hicbir-hesap-yok@example.com", password: "herhangi-bir-sey1" }).expect(401);
    expect(wrongPassword.body.error).toBe(noAccount.body.error);
  });
});
