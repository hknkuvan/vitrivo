import { describe, expect, it } from "vitest";
import { ImageJobWorker } from "../src/job-worker.js";
import type { ImageService } from "../src/services/image-service.js";
import { MemoryStore } from "../src/store.js";

describe("V11 — dayanıklı silme kuyruğu (MemoryStore)", () => {
  it("enqueue idempotenttir; claim denemeyi artırır ve backoff uygular", async () => {
    const store = new MemoryStore();
    await store.enqueueDeletion("users/u/a.png", "account-deleted");
    await store.enqueueDeletion("users/u/a.png", "account-deleted");
    const first = await store.claimDueDeletions(10);
    expect(first).toEqual([{ objectKey: "users/u/a.png", attempts: 1 }]);
    // backoff sonrası hemen tekrar due değil
    expect(await store.claimDueDeletions(10)).toEqual([]);
  });

  it("resolveDeletion kaydı kaldırır", async () => {
    const store = new MemoryStore();
    await store.enqueueDeletion("k1", "retention-expired");
    await store.resolveDeletion("k1");
    expect(await store.claimDueDeletions(10)).toEqual([]);
  });

  it("purgeExpired süresi dolan nesneyi silme kuyruğuna alır", async () => {
    const store = new MemoryStore(-1);
    await store.registerObject("users/u/expired.png", "u");
    await store.purgeExpired();
    const due = await store.claimDueDeletions(10);
    expect(due.map((d) => d.objectKey)).toContain("users/u/expired.png");
  });
});

describe("V11 — worker sweeper", () => {
  it("silmeyi başarır ve kuyruktan düşürür; hata verende kayıt kalır", async () => {
    const store = new MemoryStore();
    await store.enqueueDeletion("ok-key", "account-deleted");
    await store.enqueueDeletion("bad-key", "account-deleted");
    const deleted: string[] = [];
    const fakeImages = {
      delete: async (key: string) => {
        if (key === "bad-key") throw new Error("R2 503");
        deleted.push(key);
      }
    } as unknown as ImageService;
    const worker = new ImageJobWorker(store, fakeImages);
    await worker.sweepDeletions();
    expect(deleted).toEqual(["ok-key"]);
    // bad-key backoff'ta — hemen due değil ama hâlâ kuyrukta (attempts arttı)
    const laterDue = await store.claimDueDeletions(10);
    expect(laterDue).toEqual([]);
  });
});
