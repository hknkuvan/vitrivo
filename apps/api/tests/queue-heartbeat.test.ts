import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { ImageJob } from "../src/domain.js";
import { MemoryStore } from "../src/store.js";

function processingJob(overrides: Partial<ImageJob> = {}): ImageJob {
  const now = new Date().toISOString();
  return {
    id: randomUUID(), userId: "u1", objectKey: "x.png", kind: "remove_background", status: "processing",
    attempts: 1, maxAttempts: 3, cancellationRequested: false, creditCost: 0, creditRefunded: false,
    createdAt: now, updatedAt: now, ...overrides
  };
}

describe("V06 — kuyruk heartbeat / stale-job geri alma", () => {
  it("touchJob çağrılmazsa 8 dakikayı aşan 'processing' iş başka bir worker tarafından yeniden sahiplenir", async () => {
    vi.useFakeTimers();
    try {
      const store = new MemoryStore();
      const job = processingJob({ updatedAt: new Date().toISOString() });
      await store.saveJob(job);

      vi.advanceTimersByTime(9 * 60 * 1000); // heartbeat yok — 8dk eşiğini geçti

      const reclaimed = await store.claimNextJob("worker-2");
      expect(reclaimed?.id).toBe(job.id);
      expect(reclaimed?.attempts).toBe(2); // ikinci worker'ın kendi denemesi olarak sayıldı
    } finally {
      vi.useRealTimers();
    }
  });

  it("touchJob periyodik çağrılırsa aynı iş 8 dakika sonra hâlâ 'stale' sayılmaz", async () => {
    vi.useFakeTimers();
    try {
      const store = new MemoryStore();
      const job = processingJob({ updatedAt: new Date().toISOString() });
      await store.saveJob(job);

      // job-worker.ts'teki heartbeat'i simüle et: 2dk'da bir touchJob.
      for (let minute = 0; minute < 9; minute += 2) {
        vi.advanceTimersByTime(2 * 60 * 1000);
        await store.touchJob(job.id);
      }

      const reclaimed = await store.claimNextJob("worker-2");
      expect(reclaimed).toBeUndefined(); // hâlâ taze — çift işlenmedi
    } finally {
      vi.useRealTimers();
    }
  });

  it("touchJob yalnızca 'processing' durumundaki işi tazeler, tamamlanmış işe dokunmaz", async () => {
    const store = new MemoryStore();
    const completed = processingJob({ status: "completed", updatedAt: "2020-01-01T00:00:00.000Z" });
    await store.saveJob(completed);

    await store.touchJob(completed.id);

    const fetched = await store.getJob(completed.id);
    expect(fetched?.updatedAt).toBe("2020-01-01T00:00:00.000Z"); // değişmedi
  });
});
