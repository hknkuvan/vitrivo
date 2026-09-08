import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";
import { InputGateService, InputGateError } from "../src/services/input-gate-service.js";
import type { PlacementTarget } from "../src/domain.js";

/** Kalite kapısını geçen "iyi" ürün fotoğrafı: yeterli çözünürlük, orta parlaklık, bol kenar. */
async function goodPhoto(size = 900) {
  const rects = Array.from({ length: 60 }, (_v, i) => {
    const x = (i * 137) % (size - 60);
    const y = (i * 97) % (size - 60);
    return `<rect x="${x}" y="${y}" width="44" height="60" fill="${i % 2 ? "#1f2937" : "#e5e7eb"}"/>`;
  }).join("");
  return sharp({ create: { width: size, height: size, channels: 3, background: "#9aa3af" } })
    .composite([{ input: Buffer.from(`<svg width="${size}" height="${size}">${rects}</svg>`) }])
    .jpeg({ quality: 92 })
    .toBuffer();
}

/** Kalite kapısına takılan fotoğraf: küçük + düz (bulanık/çok düşük çözünürlük). */
async function badPhoto() {
  return sharp({ create: { width: 240, height: 240, channels: 3, background: "#111111" } }).jpeg().toBuffer();
}

const region = (over: Partial<PlacementTarget["region"]> = {}): PlacementTarget["region"] => ({ x: 0.3, y: 0.3, width: 0.4, height: 0.4, ...over });

describe("Q02 — InputGateService (mod bazlı giriş + hedef sözleşmesi)", () => {
  const gate = new InputGateService();

  it("iyi foto + geçerli hedef → kabul", async () => {
    const result = await gate.assertVisualizationReady(await goodPhoto(), "clothing", "top", { region: region(), surface: "body" }, "tr");
    expect(result.usedDefault).toBe(false);
    expect(result.target.bodyPart).toBe("torso");
  });

  it("hedef gönderilmezse güvenli varsayılan uygulanır (eski istemci crash olmaz)", async () => {
    const result = await gate.assertVisualizationReady(await goodPhoto(), "home", "seating", undefined, "tr");
    expect(result.usedDefault).toBe(true);
    expect(result.target.surface).toBe("floor");
  });

  it("bulanık/çok düşük çözünürlük foto → hedef kontrolünden ÖNCE INPUT_QUALITY reddi", async () => {
    await expect(gate.assertVisualizationReady(await badPhoto(), "clothing", "top", { region: region() }, "en"))
      .rejects.toMatchObject({ code: expect.stringMatching(/^INPUT_QUALITY_/) });
  });

  it("takıda ankraj yoksa → JEWELRY_ANCHOR_MISSING", async () => {
    await expect(gate.assertVisualizationReady(await goodPhoto(), "jewelry", "ring", { region: region() }, "tr"))
      .rejects.toMatchObject({ code: "JEWELRY_ANCHOR_MISSING", statusCode: 422 });
  });

  it("evde yanlış yüzey (yol) → WRONG_ROOM_SURFACE", async () => {
    await expect(gate.assertVisualizationReady(await goodPhoto(), "home", "seating", { region: region(), surface: "road" }, "tr"))
      .rejects.toMatchObject({ code: "WRONG_ROOM_SURFACE" });
  });

  it("araçta yüzey yoksa → VEHICLE_SURFACE_MISSING; duvar yüzeyi → WRONG_VEHICLE_SURFACE (yolsuz sahne)", async () => {
    await expect(gate.assertVisualizationReady(await goodPhoto(), "vehicle", "car", { region: region() }, "tr"))
      .rejects.toMatchObject({ code: "VEHICLE_SURFACE_MISSING" });
    await expect(gate.assertVisualizationReady(await goodPhoto(), "vehicle", "car", { region: region(), surface: "wall" }, "tr"))
      .rejects.toMatchObject({ code: "WRONG_VEHICLE_SURFACE" });
  });

  it("elbise/dış giyimde kişinin tamamı kadraja girmiyorsa → GARMENT_NOT_FULLY_VISIBLE", async () => {
    await expect(gate.assertVisualizationReady(await goodPhoto(), "clothing", "dress", { region: region({ height: 0.18 }), surface: "body" }, "tr"))
      .rejects.toMatchObject({ code: "GARMENT_NOT_FULLY_VISIBLE" });
  });

  it("yanlış organ (küpe için parmak) → TARGET_WRONG_BODY_PART", async () => {
    await expect(gate.assertVisualizationReady(await goodPhoto(), "jewelry", "earring", { region: region(), anchor: { x: 0.5, y: 0.3 }, bodyPart: "finger" }, "tr"))
      .rejects.toMatchObject({ code: "TARGET_WRONG_BODY_PART" });
  });

  it("çok küçük hedef bölge → TARGET_TOO_SMALL, düzeltilebilir yönlendirme ile", async () => {
    try {
      await gate.assertVisualizationReady(await goodPhoto(), "home", "decor", { region: region({ width: 0.05, height: 0.05 }), surface: "table" }, "en");
      throw new Error("beklenen ret gelmedi");
    } catch (error) {
      expect(error).toBeInstanceOf(InputGateError);
      expect((error as InputGateError).code).toBe("TARGET_TOO_SMALL");
      expect((error as InputGateError).guidance).toMatchObject({ tr: expect.any(String), en: expect.any(String) });
    }
  });
});

describe("Q02 — HTTP: reddedilen girdide iş oluşmaz, kredi hareket etmez", () => {
  const config = readConfig({
    NODE_ENV: "test",
    JWT_SECRET: "test-secret-at-least-sixteen",
    DATABASE_URL: undefined,
    OPENAI_API_KEY: "test-key",
    REQUIRE_EMAIL_VERIFICATION: false,
    STORAGE_MODE: "local",
    GLOBAL_RATE_LIMIT_PER_MINUTE: 1000,
    AUTH_RATE_LIMIT_PER_MINUTE: 1000,
    IMAGE_COMPOSITION_MODE: "local",
    BACKGROUND_REMOVAL_MODE: "local-basic",
    WELCOME_CREDIT_AMOUNT: 0
  });
  const { app, jobWorker } = createApp({ config, startWorker: false });
  const storagePath = path.resolve(process.cwd(), "storage");

  beforeAll(async () => { await mkdir(storagePath, { recursive: true }); });
  afterAll(async () => { jobWorker.stop(); await rm(storagePath, { recursive: true, force: true }); });

  async function authWithCredits(email: string, amount: number) {
    const signup = await request(app).post("/api/auth/signup").send({ email, password: "guclu-sifre-123", accepted_terms: true });
    const token = signup.body.access_token as string;
    await request(app).post("/api/dev/credits").set("Authorization", `Bearer ${token}`).send({ amount }).expect(200);
    return token;
  }
  const balance = async (token: string) => (await request(app).get("/api/credits").set("Authorization", `Bearer ${token}`)).body.balance;

  it("home + surface=road → 422 WRONG_ROOM_SURFACE, kredi 3'te kalır, iş yok", async () => {
    const token = await authWithCredits("q02a@example.com", 3);
    const item = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${token}`).attach("image", await goodPhoto(), "item.jpg");
    const ctx = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${token}`).attach("image", await goodPhoto(1000), "ctx.jpg");

    const res = await request(app).post("/api/images/visualize").set("Authorization", `Bearer ${token}`).send({
      mode: "home", subtype: "seating",
      item_object_key: item.body.object_key, context_object_key: ctx.body.object_key,
      target: { region: region(), surface: "road" }, language: "tr"
    });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe("WRONG_ROOM_SURFACE");
    expect(await balance(token)).toBe(3);
  });

  it("geçerli hedef → 202 ve kredi düşer", async () => {
    const token = await authWithCredits("q02b@example.com", 3);
    const item = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${token}`).attach("image", await goodPhoto(), "item.jpg");
    const ctx = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${token}`).attach("image", await goodPhoto(1000), "ctx.jpg");

    const res = await request(app).post("/api/images/visualize").set("Authorization", `Bearer ${token}`).send({
      mode: "home", subtype: "seating",
      item_object_key: item.body.object_key, context_object_key: ctx.body.object_key,
      target: { region: region(), surface: "floor" }, language: "tr"
    });

    expect(res.status).toBe(202);
    expect(await balance(token)).toBe(0);
  });
});
