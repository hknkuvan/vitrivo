import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { MemoryStore } from "../src/store.js";
import { ImageJobWorker } from "../src/job-worker.js";
import { packStageKeys, type ImageJob, type PackStage } from "../src/domain.js";
import type { ImageService } from "../src/services/image-service.js";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Calls = { hero: number; isolate: number; scenes: string[] };

/** Aşama başına deterministik kontrol için sahte ImageService. */
function fakeImages(opts: { heroFails?: boolean; failScene?: string } = {}): { images: ImageService; calls: Calls } {
  const calls: Calls = { hero: 0, isolate: 0, scenes: [] };
  const images = {
    async composeProfessional() {
      calls.hero += 1;
      if (opts.heroFails) throw new Error("hero üretilemedi");
      return { objectKey: "users/u1/hero.png", mode: "openai", route: "professional_reshoot" };
    },
    async removeBackground() {
      calls.isolate += 1;
      return { objectKey: "users/u1/cutout.png", mode: "local-basic" };
    },
    async compose(_key: string, sceneId: string) {
      calls.scenes.push(sceneId);
      if (opts.failScene === sceneId) throw new Error(`sahne ${sceneId} üretilemedi`);
      return { objectKey: `users/u1/${sceneId}.png`, mode: "hybrid" };
    },
    async delete() {}
  } as unknown as ImageService;
  return { images, calls };
}

async function seed(store: MemoryStore, stages?: PackStage[], status: ImageJob["status"] = "pending") {
  await store.createUser({ id: "u1", email: `pack-${randomUUID()}@example.com`, createdAt: new Date().toISOString() });
  await store.addCredits("u1", 5);
  const now = new Date().toISOString();
  const job: ImageJob = {
    id: randomUUID(), userId: "u1", objectKey: "users/u1/src.jpg", referenceObjectKeys: ["users/u1/ref1.jpg"],
    sceneId: "white_studio", kind: "sales_pack", status, attempts: 0, maxAttempts: 3,
    cancellationRequested: false, creditCost: 5, creditRefunded: false, processingMode: "sales_pack:auto",
    stages: stages ?? packStageKeys.map((key) => ({ key, status: "pending", attempts: 0 })),
    createdAt: now, updatedAt: now
  };
  expect(await store.consumeCreditsAndSaveJob("u1", 5, job)).toBe(true);
  return job;
}

async function run(store: MemoryStore, images: ImageService, jobId: string) {
  const worker = new ImageJobWorker(store, images);
  worker.wake();
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const job = await store.getJob(jobId);
    if (job && ["completed", "failed", "cancelled"].includes(job.status)) return job;
    await sleep(15);
  }
  throw new Error("pack zamanında bitmedi");
}

describe("Q07 — dayanıklı üçlü satış paketi", () => {
  it("tam koşu: 4 aşama tamamlanır, hero 1 kez üretilir, 5 kredi tek düşer", async () => {
    const store = new MemoryStore();
    const job = await seed(store);
    const { images, calls } = fakeImages();
    const done = await run(store, images, job.id);

    expect(done.status).toBe("completed");
    expect(done.stages?.every((s) => s.status === "completed")).toBe(true);
    expect(calls.hero).toBe(1);
    expect(calls.isolate).toBe(1);
    expect(calls.scenes.sort()).toEqual(["lifestyle_indoor", "wood_table"]);
    expect(done.resultObjectKey).toBe("users/u1/hero.png");
    expect(await store.creditBalance("u1")).toBe(0);
  });

  it("restart: hero tamamlanmışsa YENİDEN üretilmez, paket kalan aşamalardan biter", async () => {
    const store = new MemoryStore();
    const preStages: PackStage[] = packStageKeys.map((key) =>
      key === "hero"
        ? { key, status: "completed", attempts: 1, resultObjectKey: "users/u1/hero.png" }
        : { key, status: "pending", attempts: 0 }
    );
    const job = await seed(store, preStages);
    const { images, calls } = fakeImages();
    const done = await run(store, images, job.id);

    expect(done.status).toBe("completed");
    expect(calls.hero).toBe(0); // çift provider çağrısı YOK
    expect(calls.scenes.length).toBe(2);
    expect(await store.creditBalance("u1")).toBe(0); // çift kredi YOK
  });

  it("hero kalıcı başarısız: tam iade, sahne çıktısı (yetim nesne) üretilmez", async () => {
    const store = new MemoryStore();
    const job = await seed(store);
    const { images, calls } = fakeImages({ heroFails: true });
    const done = await run(store, images, job.id);

    expect(done.status).toBe("failed");
    expect(calls.scenes.length).toBe(0);
    expect(done.creditRefunded).toBe(true);
    expect(await store.creditBalance("u1")).toBe(5);
    expect(calls.hero).toBe(2); // deneme kapağı (PACK_STAGE_MAX_ATTEMPTS)
  });

  it("kısmi teslim: bir sahne başarısızsa 2 görsel teslim + eksik görsel başına 2 kredi tek iade", async () => {
    const store = new MemoryStore();
    const job = await seed(store);
    const { images } = fakeImages({ failScene: "wood_table" });
    const done = await run(store, images, job.id);

    expect(done.status).toBe("completed");
    const delivered = done.stages?.filter((s) => ["hero", "scene_lifestyle", "scene_warm"].includes(s.key) && s.status === "completed").length;
    expect(delivered).toBe(2);
    expect(done.creditRefunded).toBe(true);
    expect(await store.creditBalance("u1")).toBe(2); // 5 düştü, 1 eksik görsel × 2 iade
    expect(done.qualityNotice).toMatch(/2\/3/);
  });

  it("hero'dan önce iptal: sağlayıcı çağrısı yok, 5 kredi iade", async () => {
    const store = new MemoryStore();
    const job = await seed(store);
    // İş 'pending' iken cancellation bayrağı — worker claim edip cancelPack ile iade eder.
    await store.saveJob({ ...job, cancellationRequested: true });
    const { images, calls } = fakeImages();
    const done = await run(store, images, job.id);

    expect(["cancelled", "failed"]).toContain(done.status);
    expect(calls.hero).toBe(0);
    expect(await store.creditBalance("u1")).toBe(5);
  });
});
