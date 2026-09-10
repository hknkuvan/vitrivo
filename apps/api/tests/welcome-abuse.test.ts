import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";
import { MemoryStore } from "../src/store.js";

function baseConfig() {
  return readConfig({
    NODE_ENV: "test", JWT_SECRET: "test-secret-at-least-sixteen", DATABASE_URL: undefined,
    REQUIRE_EMAIL_VERIFICATION: false, STORAGE_MODE: "local",
    GLOBAL_RATE_LIMIT_PER_MINUTE: 1000, AUTH_RATE_LIMIT_PER_MINUTE: 1000
  });
}

const PW = "guclu-sifre-123";

async function signup(app: ReturnType<typeof createApp>["app"], email: string) {
  return request(app).post("/api/auth/signup").send({ email, password: PW, accepted_terms: true }).expect(201);
}
async function balance(app: ReturnType<typeof createApp>["app"], token: string) {
  return (await request(app).get("/api/credits").set("Authorization", `Bearer ${token}`).expect(200)).body.balance as number;
}

describe("V24 — hoş geldin kredisi kötüye kullanım sınırı", () => {
  it("hesabı silip aynı e-postayla yeniden açan ikinci kez hoş geldin kredisi almaz", async () => {
    const { app } = createApp({ config: baseConfig(), store: new MemoryStore(), startWorker: false });
    const first = await signup(app, "abuse@example.com");
    expect(await balance(app, first.body.access_token)).toBe(2);
    await request(app).delete("/api/account").set("Authorization", `Bearer ${first.body.access_token}`).send({ password: PW }).expect(204);
    const second = await signup(app, "abuse@example.com");
    expect(await balance(app, second.body.access_token)).toBe(0);
  });

  it("gmail nokta / +alias varyantları tek parmak izine indirgenir", async () => {
    const { app } = createApp({ config: baseConfig(), store: new MemoryStore(), startWorker: false });
    const first = await signup(app, "a.b.c+promo@gmail.com");
    expect(await balance(app, first.body.access_token)).toBe(2);
    await request(app).delete("/api/account").set("Authorization", `Bearer ${first.body.access_token}`).send({ password: PW }).expect(204);
    const second = await signup(app, "abc@gmail.com");
    expect(await balance(app, second.body.access_token)).toBe(0);
  });

  it("farklı gerçek e-posta normal şekilde hoş geldin kredisi alır", async () => {
    const { app } = createApp({ config: baseConfig(), store: new MemoryStore(), startWorker: false });
    const a = await signup(app, "person-one@example.com");
    const b = await signup(app, "person-two@example.com");
    expect(await balance(app, a.body.access_token)).toBe(2);
    expect(await balance(app, b.body.access_token)).toBe(2);
  });
});
