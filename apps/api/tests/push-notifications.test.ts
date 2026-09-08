import { describe, expect, it, vi } from "vitest";
import { isExpoPushToken, messageForJob, PushNotificationService } from "../src/services/push-notification-service.js";
import { MemoryStore } from "../src/store.js";
import type { ImageJob } from "../src/domain.js";

function job(overrides: Partial<ImageJob> = {}): ImageJob {
  return {
    id: "job-1", userId: "user-1", objectKey: "k", kind: "compose", status: "completed",
    attempts: 1, maxAttempts: 3, cancellationRequested: false, creditCost: 1, creditRefunded: false,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), ...overrides
  } as ImageJob;
}

describe("Expo push token doğrulaması", () => {
  it("geçerli Expo token biçimlerini kabul eder", () => {
    expect(isExpoPushToken("ExponentPushToken[abc123]")).toBe(true);
    expect(isExpoPushToken("ExpoPushToken[xyz]")).toBe(true);
  });
  it("geçersiz / rastgele dizeleri reddeder", () => {
    expect(isExpoPushToken("not-a-token")).toBe(false);
    expect(isExpoPushToken("ExponentPushToken[]")).toBe(false);
    expect(isExpoPushToken("")).toBe(false);
  });
});

describe("bildirim metni", () => {
  it("completed işte TR/EN 'hazır' mesajı", () => {
    expect(messageForJob(job({ status: "completed" }), "tr").title).toBe("Görseliniz hazır");
    expect(messageForJob(job({ status: "completed" }), "en").title).toBe("Your image is ready");
  });
  it("failed işte sade hata mesajı, kredi iadesi belirtir", () => {
    expect(messageForJob(job({ status: "failed" }), "tr").body).toContain("iade");
    expect(messageForJob(job({ status: "failed" }), "en").body).toContain("refunded");
  });
});

describe("PushNotificationService.send", () => {
  it("geçersiz token'ları eler, Expo API'sine tek istek atar, gönderilen sayısını döner", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    const service = new PushNotificationService(undefined, fetchMock as unknown as typeof fetch);
    const result = await service.send(
      [{ token: "ExponentPushToken[a]", language: "tr" }, { token: "bogus", language: "tr" }],
      job()
    );
    expect(result.sent).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse((fetchMock.mock.calls[0]![1] as RequestInit).body as string);
    expect(body).toHaveLength(1);
    expect(body[0].data).toEqual({ jobId: "job-1", status: "completed" });
  });

  it("hiç geçerli token yoksa istek atmaz", async () => {
    const fetchMock = vi.fn();
    const service = new PushNotificationService(undefined, fetchMock as unknown as typeof fetch);
    expect(await service.send([{ token: "bogus", language: "tr" }], job())).toEqual({ sent: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Expo hatası fırlatmaz — worker'ı bloke etmez", async () => {
    const service = new PushNotificationService(undefined, (async () => { throw new Error("network down"); }) as unknown as typeof fetch);
    await expect(service.send([{ token: "ExponentPushToken[a]", language: "tr" }], job())).resolves.toEqual({ sent: 0 });
  });

  it("access token ayarlıysa Authorization başlığı ekler", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    const service = new PushNotificationService("secret-token", fetchMock as unknown as typeof fetch);
    await service.send([{ token: "ExponentPushToken[a]", language: "tr" }], job());
    const headers = (fetchMock.mock.calls[0]![1] as RequestInit).headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer secret-token");
  });
});

describe("iş başına tek bildirim (idempotent)", () => {
  it("markJobNotified ilk çağrıda true, sonra false", async () => {
    const store = new MemoryStore();
    expect(await store.markJobNotified("job-1", "completed")).toBe(true);
    expect(await store.markJobNotified("job-1", "completed")).toBe(false);
    expect(await store.markJobNotified("job-2", "failed")).toBe(true);
  });

  it("push token'ları kullanıcıya bağlı, silme temizler", async () => {
    const store = new MemoryStore();
    await store.savePushToken("user-1", "ExponentPushToken[a]", "ios", "tr");
    await store.savePushToken("user-2", "ExponentPushToken[b]", "ios", "en");
    expect(await store.listPushTokensForUser("user-1")).toEqual([{ token: "ExponentPushToken[a]", language: "tr" }]);
    await store.deletePushToken("ExponentPushToken[a]");
    expect(await store.listPushTokensForUser("user-1")).toEqual([]);
    expect(await store.listPushTokensForUser("user-2")).toHaveLength(1);
  });
});
