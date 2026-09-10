import request from "supertest";
import sharp from "sharp";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";
import { MemoryStore } from "../src/store.js";

const storagePath = path.resolve(process.cwd(), "storage");
beforeAll(async () => { await mkdir(storagePath, { recursive: true }); });
afterAll(async () => { await rm(storagePath, { recursive: true, force: true }); });

function baseConfig() {
  return readConfig({
    NODE_ENV: "test", JWT_SECRET: "test-secret-at-least-sixteen", DATABASE_URL: undefined,
    STORAGE_MODE: "local", OPENAI_API_KEY: "test-key",
    GLOBAL_RATE_LIMIT_PER_MINUTE: 1000, AUTH_RATE_LIMIT_PER_MINUTE: 1000
  });
}

async function setup() {
  const store = new MemoryStore();
  const { app } = createApp({ config: baseConfig(), store, startWorker: false });
  const email = `idem-${Math.random().toString(36).slice(2)}@example.com`;
  const signup = await request(app).post("/api/auth/signup")
    .send({ email, password: "guclu-sifre-123", accepted_terms: true }).expect(201);
  const token = signup.body.access_token as string;
  const userId = (await store.findUserByEmail(email))!.id;
  await request(app).post("/api/dev/credits").set("Authorization", `Bearer ${token}`).send({ amount: 9 }).expect(200);
  const png = await sharp({ create: { width: 24, height: 24, channels: 4, background: "#ccc" } }).png().toBuffer();
  const upload = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${token}`).attach("image", png, "p.png");
  return { app, store, token, userId, objectKey: upload.body.object_key as string };
}

const compose = (objectKey: string) => ({ bg_removed_object_key: objectKey, scene_id: "white_studio", mode: "perspective" });

describe("V04 — istemci-tekrarı idempotency", () => {
  it("aynı Idempotency-Key ile tekrarlanan istek tek iş ve tek kredi düşümü üretir", async () => {
    const { app, store, token, userId, objectKey } = await setup();
    const key = "compose-key-abcdef123456";
    const first = await request(app).post("/api/images/compose").set("Authorization", `Bearer ${token}`).set("Idempotency-Key", key).send(compose(objectKey)).expect(202);
    const second = await request(app).post("/api/images/compose").set("Authorization", `Bearer ${token}`).set("Idempotency-Key", key).send(compose(objectKey)).expect(202);
    expect(second.body.job_id).toBe(first.body.job_id);
    expect(second.body.balance).toBe(first.body.balance);
    expect(await store.creditBalance(userId)).toBe(8); // 2 welcome + 9 dev - 3 (tek düşüm)
    const jobs = await store.listJobsForUser(userId);
    expect(jobs.filter((j) => j.kind === "compose")).toHaveLength(1);
  });

  it("farklı anahtar ikinci bir iş ve ikinci kredi düşümü üretir", async () => {
    const { app, token, objectKey } = await setup();
    const a = await request(app).post("/api/images/compose").set("Authorization", `Bearer ${token}`).set("Idempotency-Key", "key-one-aaaaaaaa11").send(compose(objectKey)).expect(202);
    const b = await request(app).post("/api/images/compose").set("Authorization", `Bearer ${token}`).set("Idempotency-Key", "key-two-bbbbbbbb22").send(compose(objectKey)).expect(202);
    expect(b.body.job_id).not.toBe(a.body.job_id);
    expect(b.body.balance).toBe(a.body.balance - 3);
  });

  it("başlıksız istek her seferinde yeni iş üretir (geriye uyumlu)", async () => {
    const { app, token, objectKey } = await setup();
    const a = await request(app).post("/api/images/compose").set("Authorization", `Bearer ${token}`).send(compose(objectKey)).expect(202);
    const b = await request(app).post("/api/images/compose").set("Authorization", `Bearer ${token}`).send(compose(objectKey)).expect(202);
    expect(b.body.job_id).not.toBe(a.body.job_id);
  });

  it("yetersiz bakiye (402) saklanmaz — bakiye eklenince aynı anahtarla retry çalışır", async () => {
    const { app, token, objectKey } = await setup();
    for (const k of ["a11111111111", "b22222222222", "c33333333333"]) {
      await request(app).post("/api/images/compose").set("Authorization", `Bearer ${token}`).set("Idempotency-Key", `spend-${k}`).send(compose(objectKey)).expect(202);
    }
    const key = "retry-after-topup-123456";
    const denied = await request(app).post("/api/images/compose").set("Authorization", `Bearer ${token}`).set("Idempotency-Key", key).send(compose(objectKey)).expect(402);
    expect(denied.body.code).toBe("INSUFFICIENT_CREDITS");
    await request(app).post("/api/dev/credits").set("Authorization", `Bearer ${token}`).send({ amount: 3 }).expect(200);
    const ok = await request(app).post("/api/images/compose").set("Authorization", `Bearer ${token}`).set("Idempotency-Key", key).send(compose(objectKey)).expect(202);
    expect(ok.body.job_id).toBeTruthy();
  });
});
