import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";
import { createErrorReporter } from "../src/error-reporter.js";
import { MemoryStore } from "../src/store.js";

function baseConfig(overrides: Partial<Parameters<typeof readConfig>[0]> = {}) {
  return readConfig({
    NODE_ENV: "test", JWT_SECRET: "test-secret-at-least-sixteen", DATABASE_URL: undefined,
    STORAGE_MODE: "local", GLOBAL_RATE_LIMIT_PER_MINUTE: 1000, AUTH_RATE_LIMIT_PER_MINUTE: 1000,
    ...overrides
  });
}

describe("V23 — production yapılandırma fail-fast", () => {
  it("production'da DATABASE_URL yoksa readConfig hata verir", () => {
    expect(() => readConfig({
      NODE_ENV: "production",
      JWT_SECRET: "a".repeat(40),
      DATABASE_URL: undefined
    })).toThrowError(/DATABASE_URL/);
  });

  it("production'da DATABASE_URL varsa geçer", () => {
    expect(() => readConfig({
      NODE_ENV: "production",
      JWT_SECRET: "a".repeat(40),
      DATABASE_URL: "postgres://user:pass@host:5432/db"
    })).not.toThrow();
  });
});

describe("V23 — /health (liveness) ve /ready (readiness) ayrımı", () => {
  it("/health commit SHA ile hızlı 200 döner ve bağımlılık kontrol etmez", async () => {
    const { app } = createApp({ config: baseConfig({ GIT_COMMIT_SHA: "abc123def4567890" }), startWorker: false });
    const response = await request(app).get("/health").expect(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.commit).toBe("abc123def456");
  });

  it("/ready memory store'da 200 döner", async () => {
    const { app } = createApp({ config: baseConfig(), startWorker: false });
    const response = await request(app).get("/ready").expect(200);
    expect(response.body.ready).toBe(true);
    expect(response.body.checks.database).toBe("memory");
  });

  it("/ready DB ping başarısızsa 503 döner", async () => {
    const store = new MemoryStore();
    store.ping = async () => false;
    const { app } = createApp({ config: baseConfig({ DATABASE_URL: "postgres://x@y/z" }), store, startWorker: false });
    const response = await request(app).get("/ready").expect(503);
    expect(response.body.ready).toBe(false);
    expect(response.body.checks.database).toBe("unreachable");
  });
});

describe("V23 — istek kimliği ve hata raporlama", () => {
  it("her yanıt X-Request-Id başlığı taşır", async () => {
    const { app } = createApp({ config: baseConfig(), startWorker: false });
    const response = await request(app).get("/health").expect(200);
    expect(response.headers["x-request-id"]).toMatch(/^[\w-]{6,64}$/);
  });

  it("beklenmeyen hata 500 + request_id döner ve raporlanır", async () => {
    const store = new MemoryStore();
    const { app } = createApp({ config: baseConfig(), store, startWorker: false });
    const signup = await request(app).post("/api/auth/signup")
      .send({ email: "obs@example.com", password: "guclu-sifre-123", accepted_terms: true }).expect(201);
    store.creditBalance = async () => { throw new Error("db patladı"); };
    const response = await request(app).get("/api/credits")
      .set("Authorization", `Bearer ${signup.body.access_token}`).expect(500);
    expect(response.body.request_id).toMatch(/^[\w-]{6,64}$/);
    expect(response.headers["x-request-id"]).toBe(response.body.request_id);
  });

  it("error reporter bağlam içindeki token/e-posta alanlarını sızdırmaz", () => {
    const logs: string[] = [];
    const spy = vi.spyOn(console, "error").mockImplementation((line: string) => { logs.push(line); });
    const reporter = createErrorReporter(baseConfig());
    reporter.report(new Error("boom"), {
      requestId: "req-123456",
      userId: "user-abc",
      // @ts-expect-error — bilinçli olarak sızması yasak bir alan
      authorization: "Bearer secret-token",
      // @ts-expect-error
      email: "gizli@example.com"
    });
    spy.mockRestore();
    const payload = logs.join("\n");
    expect(payload).toContain("req-123456");
    expect(payload).toContain("user-abc");
    expect(payload).not.toContain("secret-token");
    expect(payload).not.toContain("gizli@example.com");
  });
});
