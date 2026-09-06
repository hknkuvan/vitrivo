import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";

const storagePath = path.resolve(process.cwd(), "storage");

beforeAll(async () => {
  await mkdir(storagePath, { recursive: true });
});

afterAll(async () => {
  await rm(storagePath, { recursive: true, force: true });
});

async function signupAndVerify(app: import("express").Express, email: string) {
  const signup = await request(app).post("/api/auth/signup").send({ email, password: "guclu-sifre-123", accepted_terms: true });
  expect(signup.status).toBe(201);
  const verified = await request(app).post("/api/auth/verify-email").send({ token: signup.body.verification_token });
  return verified.body.access_token as string;
}

describe("Global AI bütçe kapağı", () => {
  it("AI_GLOBAL_JOB_LIMIT_PER_DAY tanımsızsa kısıtlama yapmaz", async () => {
    const config = readConfig({
      NODE_ENV: "test", JWT_SECRET: "test-secret-at-least-sixteen", DATABASE_URL: undefined,
      REQUIRE_EMAIL_VERIFICATION: true, STORAGE_MODE: "local", GLOBAL_RATE_LIMIT_PER_MINUTE: 1000, AUTH_RATE_LIMIT_PER_MINUTE: 1000
    });
    const { app } = createApp({ config, startWorker: false });
    const token = await signupAndVerify(app, "no-cap@example.com");
    const image = await sharp({ create: { width: 32, height: 32, channels: 3, background: "#ffffff" } }).png().toBuffer();
    const upload = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${token}`).attach("image", image, "a.png");
    const removeBg = await request(app).post("/api/images/remove-bg").set("Authorization", `Bearer ${token}`).send({ object_key: upload.body.object_key });
    expect(removeBg.status).toBe(202);
  });

  it("kapak dolunca farklı kullanıcının isteğini de 503 AI_CAPACITY_REACHED ile reddeder", async () => {
    const config = readConfig({
      NODE_ENV: "test", JWT_SECRET: "test-secret-at-least-sixteen", DATABASE_URL: undefined,
      REQUIRE_EMAIL_VERIFICATION: true, STORAGE_MODE: "local", GLOBAL_RATE_LIMIT_PER_MINUTE: 1000, AUTH_RATE_LIMIT_PER_MINUTE: 1000,
      AI_GLOBAL_JOB_LIMIT_PER_DAY: 1
    });
    const { app } = createApp({ config, startWorker: false });
    const image = await sharp({ create: { width: 32, height: 32, channels: 3, background: "#ffffff" } }).png().toBuffer();

    const firstToken = await signupAndVerify(app, "cap-user-one@example.com");
    const firstUpload = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${firstToken}`).attach("image", image, "a.png");
    const firstRemoveBg = await request(app).post("/api/images/remove-bg").set("Authorization", `Bearer ${firstToken}`).send({ object_key: firstUpload.body.object_key });
    expect(firstRemoveBg.status).toBe(202);

    const secondToken = await signupAndVerify(app, "cap-user-two@example.com");
    const secondUpload = await request(app).post("/api/images/upload").set("Authorization", `Bearer ${secondToken}`).attach("image", image, "b.png");
    const secondRemoveBg = await request(app).post("/api/images/remove-bg").set("Authorization", `Bearer ${secondToken}`).send({ object_key: secondUpload.body.object_key });
    expect(secondRemoveBg.status).toBe(503);
    expect(secondRemoveBg.body.code).toBe("AI_CAPACITY_REACHED");
  });
});
