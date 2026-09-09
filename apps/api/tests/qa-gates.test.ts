import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";
import { modeGate, allModeGates } from "../src/mode-gate.js";
import { QA_MANIFEST_VERSION, QA_MODES } from "../qa/manifest.js";
import { MemoryStore } from "../src/store.js";
import { ImageJobWorker } from "../src/job-worker.js";
import type { ImageJob } from "../src/domain.js";
import type { ImageService } from "../src/services/image-service.js";

describe("Q08 — MODE_GATES yapılandırması", () => {
  it("tanımsız anahtar 'on', geçersiz JSON boş kayıt", () => {
    const config = readConfig({ NODE_ENV: "test", MODE_GATES: '{"jewelry":"off","home":"beta","garbage":"nope"}' });
    expect(modeGate(config, "jewelry")).toBe("off");
    expect(modeGate(config, "home")).toBe("beta");
    expect(modeGate(config, "vehicle")).toBe("on");
    const bad = readConfig({ NODE_ENV: "test", MODE_GATES: "not json" });
    expect(modeGate(bad, "professional")).toBe("on");
  });

  it("clothing: MODE_GATES ile CLOTHING_TRYON_MODE'un daha kısıtlısı kazanır", () => {
    expect(modeGate(readConfig({ NODE_ENV: "test", CLOTHING_TRYON_MODE: "off", MODE_GATES: '{"clothing":"on"}' }), "clothing")).toBe("off");
    expect(modeGate(readConfig({ NODE_ENV: "test", CLOTHING_TRYON_MODE: "beta", MODE_GATES: '{"clothing":"off"}' }), "clothing")).toBe("off");
    expect(modeGate(readConfig({ NODE_ENV: "test", CLOTHING_TRYON_MODE: "beta", MODE_GATES: "{}" }), "clothing")).toBe("beta");
  });

  it("allModeGates beş modu döndürür", () => {
    expect(Object.keys(allModeGates(readConfig({ NODE_ENV: "test" }))).sort())
      .toEqual(["clothing", "home", "jewelry", "professional", "vehicle"]);
  });
});

describe("Q08 — QA manifesti", () => {
  it("sürümlü ve Q01–Q07'yi kapsar; her mod ≥%90 eşik", () => {
    expect(QA_MANIFEST_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}/);
    const covered = new Set(QA_MODES.map((mode) => mode.covers));
    for (const q of ["Q01", "Q02", "Q03", "Q04", "Q05", "Q06", "Q07"]) expect(covered.has(q)).toBe(true);
    for (const mode of QA_MODES) {
      expect(mode.humanAcceptThreshold).toBeGreaterThanOrEqual(0.9);
      expect(mode.contractChecks.length).toBeGreaterThan(0);
    }
    expect(JSON.stringify(QA_MODES)).not.toMatch(/samples\//);
  });
});

describe("Q08 — HTTP yayın kapısı", () => {
  const base = {
    NODE_ENV: "test" as const, JWT_SECRET: "test-secret-at-least-sixteen", DATABASE_URL: undefined,
    OPENAI_API_KEY: "test-key", REQUIRE_EMAIL_VERIFICATION: false, STORAGE_MODE: "local" as const,
    GLOBAL_RATE_LIMIT_PER_MINUTE: 1000, AUTH_RATE_LIMIT_PER_MINUTE: 1000,
    IMAGE_COMPOSITION_MODE: "openai" as const, BACKGROUND_REMOVAL_MODE: "local-basic" as const, WELCOME_CREDIT_AMOUNT: 0
  };
  const photo = (w = 900, h = 900) => sharp({ create: { width: w, height: h, channels: 3, background: "#9aa3af" } })
    .composite([{ input: Buffer.from(`<svg width="${w}" height="${h}">${Array.from({ length: 50 }, (_v, i) => `<rect x="${(i * 131) % (w - 40)}" y="${(i * 91) % (h - 40)}" width="40" height="52" fill="${i % 2 ? "#1f2937" : "#eee"}"/>`).join("")}</svg>`) }])
    .jpeg({ quality: 92 }).toBuffer();
  const storagePath = path.resolve(process.cwd(), "storage");
  beforeAll(async () => { await mkdir(storagePath, { recursive: true }); });
  afterAll(async () => { await rm(storagePath, { recursive: true, force: true }); });

  async function auth(app: Parameters<typeof request>[0], email: string) {
    const signup = await request(app).post("/api/auth/signup").send({ email, password: "guclu-sifre-123", accepted_terms: true });
    const token = signup.body.access_token as string;
    await request(app).post("/api/dev/credits").set("Authorization", `Bearer ${token}`).send({ amount: 5 }).expect(200);
    return token;
  }

  it("MODE_GATES home=off → visualize home 503 HOME_DISABLED, kredi düşmez", async () => {
    const { app, jobWorker } = createApp({ config: readConfig({ ...base, MODE_GATES: '{"home":"off"}' }), startWorker: false });
    try {
      const token = await auth(app, "q08home@example.com");
      const item = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${token}`).attach("image", await photo(400, 400), "i.jpg");
      const ctx = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${token}`).attach("image", await photo(), "c.jpg");
      const res = await request(app).post("/api/images/visualize").set("Authorization", `Bearer ${token}`).send({
        mode: "home", subtype: "seating", item_object_key: item.body.object_key, context_object_key: ctx.body.object_key,
        target: { region: { x: 0.3, y: 0.4, width: 0.4, height: 0.4 }, surface: "floor" }
      });
      expect(res.status).toBe(503);
      expect(res.body.code).toBe("HOME_DISABLED");
      expect((await request(app).get("/api/credits").set("Authorization", `Bearer ${token}`)).body.balance).toBe(5);
      expect((await request(app).get("/health")).body.mode_gates.home).toBe("off");
    } finally { jobWorker.stop(); }
  });

  it("MODE_GATES professional=off → compose perspective 503 PROFESSIONAL_DISABLED", async () => {
    const { app, jobWorker } = createApp({ config: readConfig({ ...base, MODE_GATES: '{"professional":"off"}' }), startWorker: false });
    try {
      const token = await auth(app, "q08pro@example.com");
      const up = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${token}`).attach("image", await photo(), "p.jpg");
      const res = await request(app).post("/api/images/compose").set("Authorization", `Bearer ${token}`).send({
        bg_removed_object_key: up.body.object_key, scene_id: "white_studio", mode: "perspective", reference_object_keys: [up.body.object_key]
      });
      expect(res.status).toBe(503);
      expect(res.body.code).toBe("PROFESSIONAL_DISABLED");
    } finally { jobWorker.stop(); }
  });
});

describe("Q08 — iş telemetrisi", () => {
  it("terminal iş için required alanlı tek job_telemetry satırı basar", async () => {
    const store = new MemoryStore();
    await store.createUser({ id: "u1", email: "q08tel@example.com", createdAt: new Date().toISOString() });
    await store.addCredits("u1", 5);
    const now = new Date().toISOString();
    const job: ImageJob = {
      id: randomUUID(), userId: "u1", objectKey: "users/u1/s.jpg", referenceObjectKeys: [],
      sceneId: "white_studio", kind: "sales_pack", status: "pending", attempts: 0, maxAttempts: 3,
      cancellationRequested: false, creditCost: 5, creditRefunded: false, processingMode: "sales_pack:auto",
      stages: [
        { key: "hero", status: "pending", attempts: 0 }, { key: "isolate", status: "pending", attempts: 0 },
        { key: "scene_lifestyle", status: "pending", attempts: 0 }, { key: "scene_warm", status: "pending", attempts: 0 }
      ],
      createdAt: now, updatedAt: now
    };
    await store.consumeCreditsAndSaveJob("u1", 5, job);
    const images = {
      async composeProfessional() { return { objectKey: "users/u1/hero.png", mode: "openai", route: "professional_reshoot" }; },
      async removeBackground() { return { objectKey: "users/u1/cut.png", mode: "local-basic" }; },
      async compose(_k: string, sceneId: string) { return { objectKey: `users/u1/${sceneId}.png`, mode: "hybrid" }; },
      async delete() {}
    } as unknown as ImageService;

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const worker = new ImageJobWorker(store, images);
    worker.wake();
    for (let attempt = 0; attempt < 200; attempt += 1) {
      if ((await store.getJob(job.id))?.status === "completed") break;
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
    const telemetry = logSpy.mock.calls
      .map(([line]) => { try { return JSON.parse(String(line)); } catch { return undefined; } })
      .filter((entry) => entry?.event === "job_telemetry");
    logSpy.mockRestore();

    expect(telemetry.length).toBe(1);
    expect(telemetry[0]).toMatchObject({ job_id: job.id, kind: "sales_pack", status: "completed", credit_cost: 5 });
    for (const field of ["route", "prompt_version", "attempts", "credit_refunded", "total_ms", "stage_attempts"]) {
      expect(telemetry[0]).toHaveProperty(field);
    }
    expect(JSON.stringify(telemetry[0])).not.toContain("q08tel@example.com");
  });
});
