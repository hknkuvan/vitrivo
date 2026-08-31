import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import { SceneGenerationService } from "../src/services/scene-generation-service.js";

describe("SceneGenerationService", () => {
  it("hibrit mod için ürünsüz arka planı düşük kalitede ister", async () => {
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#dfdfdf" } }).png().toBuffer();
    let capturedBody: Record<string, unknown> | undefined;
    let capturedUrl = "";
    const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedBody = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }) as typeof fetch;
    const config = readConfig({
      NODE_ENV: "test",
      OPENAI_API_KEY: "test-key",
      IMAGE_COMPOSITION_MODE: "hybrid",
      OPENAI_BACKGROUND_QUALITY: "low"
    });

    const result = await new SceneGenerationService(config, fakeFetch).generateBackground("white_studio");

    expect(capturedUrl).toContain("/v1/images/generations");
    expect(capturedBody?.quality).toBe("low");
    expect(capturedBody?.size).toBe("1024x1024");
    expect(String(capturedBody?.prompt)).toContain("no product");
    expect((await sharp(result).metadata()).width).toBe(1024);
  });

  it("GPT-Image-2 isteğini orta kalite ve ürün koruma talimatıyla gönderir", async () => {
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "white" } }).png().toBuffer();
    let capturedForm: FormData | undefined;
    const fakeFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      capturedForm = init?.body as FormData;
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }) as typeof fetch;
    const config = readConfig({
      NODE_ENV: "test",
      OPENAI_API_KEY: "test-key",
      OPENAI_IMAGE_MODEL: "gpt-image-2",
      OPENAI_IMAGE_QUALITY: "medium",
      IMAGE_COMPOSITION_MODE: "openai"
    });
    const product = await sharp({ create: { width: 300, height: 400, channels: 4, background: "#2878c8" } }).png().toBuffer();
    const result = await new SceneGenerationService(config, fakeFetch).generate(product, "wood_table");

    expect(capturedForm?.get("model")).toBe("gpt-image-2");
    expect(capturedForm?.get("quality")).toBe("medium");
    expect(String(capturedForm?.get("prompt"))).toContain("Preserve the exact product identity");
    expect(String(capturedForm?.get("prompt"))).toContain("warm oak tabletop");
    expect((await sharp(result).metadata()).width).toBe(1024);
  });
});
