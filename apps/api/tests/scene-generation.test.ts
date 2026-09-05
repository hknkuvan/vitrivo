import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import { SceneGenerationService } from "../src/services/scene-generation-service.js";

describe("SceneGenerationService", () => {
  it("gerçek hayatta gör isteğinde bağlamı ilk, ürünü ikinci referans olarak yollar", async () => {
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "white" } }).png().toBuffer();
    let capturedForm: FormData | undefined;
    const fakeFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      capturedForm = init?.body as FormData;
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), { status: 200 });
    }) as typeof fetch;
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key", OPENAI_IMAGE_MODEL: "gpt-image-2", OPENAI_IMAGE_QUALITY: "medium" });
    const item = await sharp({ create: { width: 300, height: 300, channels: 3, background: "#cc3355" } }).png().toBuffer();
    const room = await sharp({ create: { width: 600, height: 400, channels: 3, background: "#dddddd" } }).png().toBuffer();

    await new SceneGenerationService(config, fakeFetch).visualize(item, room, "home", "seating");

    const images = capturedForm?.getAll("image[]") ?? [];
    expect(images).toHaveLength(2);
    expect((images[0] as File).name).toBe("base-context.jpg");
    expect((images[1] as File).name).toBe("exact-item-reference.jpg");
    expect(capturedForm?.get("quality")).toBe("medium");
    expect(String(capturedForm?.get("prompt"))).toContain("first image is the real room");
    expect(String(capturedForm?.get("prompt"))).toContain("exact furniture or home accessory");
    expect(String(capturedForm?.get("prompt"))).toContain("selected category is seating");
  });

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
    expect(String(capturedForm?.get("prompt"))).toContain("The reference product is immutable");
    expect(String(capturedForm?.get("prompt"))).toContain("professional camera height, focal length, viewpoint");
    expect(String(capturedForm?.get("prompt"))).toContain("warm oak tabletop");
    expect((await sharp(result).metadata()).width).toBe(1024);
  });

  it("profesyonel çekimde üç ürün açısını tek istekte yüksek sadakatli referans olarak yollar", async () => {
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "white" } }).png().toBuffer();
    let capturedForm: FormData | undefined;
    const fakeFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      capturedForm = init?.body as FormData;
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), { status: 200 });
    }) as typeof fetch;
    const config = readConfig({
      NODE_ENV: "test",
      OPENAI_API_KEY: "test-key",
      OPENAI_IMAGE_MODEL: "gpt-image-2",
      OPENAI_IMAGE_QUALITY: "medium",
      IMAGE_COMPOSITION_MODE: "openai"
    });
    const references = await Promise.all(["#d22f4f", "#2f5fd2", "#2fa265"].map((background) =>
      sharp({ create: { width: 700, height: 900, channels: 3, background } }).jpeg().toBuffer()
    ));

    await new SceneGenerationService(config, fakeFetch).generate(references, "lifestyle_indoor");

    expect(capturedForm?.getAll("image[]")).toHaveLength(3);
    expect(capturedForm?.get("input_fidelity")).toBeNull();
    expect(String(capturedForm?.get("prompt"))).toContain("All images show the same product");
    expect(String(capturedForm?.get("prompt"))).toContain("additional views");
  });

  it("açı varyasyonunda hero görseli referans alır ve sahne/ışığı sabit tutmasını ister", async () => {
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
      IMAGE_COMPOSITION_MODE: "openai"
    });
    const hero = await sharp({ create: { width: 1024, height: 1024, channels: 4, background: "#2878c8" } }).png().toBuffer();
    const result = await new SceneGenerationService(config, fakeFetch).generateAngleVariant(hero, "white_studio", "three_quarter_left");

    expect(capturedForm?.get("image[]")).toBeInstanceOf(Blob);
    expect(String(capturedForm?.get("prompt"))).toContain("three-quarter view from the left side");
    expect(String(capturedForm?.get("prompt"))).toContain("Keep the scene, background, lighting direction, color grading");
    expect((await sharp(result).metadata()).width).toBe(1024);
  });

  it("Azure MAI düzenleme API'sini deployment adı ve tek image alanıyla çağırır", async () => {
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "white" } }).png().toBuffer();
    let capturedUrl = "";
    let capturedHeaders: Headers | undefined;
    let capturedForm: FormData | undefined;
    const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedHeaders = new Headers(init?.headers);
      capturedForm = init?.body as FormData;
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }) as typeof fetch;
    const config = readConfig({
      NODE_ENV: "test",
      IMAGE_AI_PROVIDER: "azure-mai",
      AZURE_MAI_ENDPOINT: "https://example.services.ai.azure.com/",
      AZURE_MAI_API_KEY: "azure-test-key",
      AZURE_MAI_DEPLOYMENT: "mai-image-flash",
      IMAGE_COMPOSITION_MODE: "openai"
    });
    const product = await sharp({ create: { width: 300, height: 400, channels: 4, background: "#2878c8" } }).png().toBuffer();

    await new SceneGenerationService(config, fakeFetch).generate(product, "white_studio");

    expect(capturedUrl).toBe("https://example.services.ai.azure.com/mai/v1/images/edits");
    expect(capturedHeaders?.get("api-key")).toBe("azure-test-key");
    expect(capturedHeaders?.get("authorization")).toBeNull();
    expect(capturedForm?.get("model")).toBe("mai-image-flash");
    expect(capturedForm?.get("image")).toBeInstanceOf(Blob);
    expect(capturedForm?.get("image[]")).toBeNull();
    expect(capturedForm?.get("quality")).toBeNull();
  });

  it("Azure MAI arka plan üretiminde width ve height kullanır", async () => {
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#dfdfdf" } }).png().toBuffer();
    let capturedBody: Record<string, unknown> | undefined;
    const fakeFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), { status: 200 });
    }) as typeof fetch;
    const config = readConfig({
      NODE_ENV: "test",
      IMAGE_AI_PROVIDER: "azure-mai",
      AZURE_MAI_ENDPOINT: "https://example.services.ai.azure.com",
      AZURE_MAI_API_KEY: "azure-test-key",
      AZURE_MAI_DEPLOYMENT: "mai-image-flash"
    });

    await new SceneGenerationService(config, fakeFetch).generateBackground("outdoor");

    expect(capturedBody).toMatchObject({ model: "mai-image-flash", width: 1024, height: 1024 });
    expect(capturedBody).not.toHaveProperty("quality");
  });

  it("auto modda geçersiz olabilecek Azure ayarları yerine çalışan OpenAI anahtarını önceler", async () => {
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "white" } }).png().toBuffer();
    let capturedUrl = "";
    let capturedHeaders: Headers | undefined;
    const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedHeaders = new Headers(init?.headers);
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), { status: 200 });
    }) as typeof fetch;
    const config = readConfig({
      NODE_ENV: "test",
      IMAGE_AI_PROVIDER: "auto",
      OPENAI_API_KEY: "working-openai-key",
      AZURE_MAI_ENDPOINT: "https://stale.services.ai.azure.com",
      AZURE_MAI_API_KEY: "stale-azure-key",
      AZURE_MAI_DEPLOYMENT: "deployment-without-quota"
    });

    await new SceneGenerationService(config, fakeFetch).generateBackground("outdoor");

    expect(capturedUrl).toBe("https://api.openai.com/v1/images/generations");
    expect(capturedHeaders?.get("authorization")).toBe("Bearer working-openai-key");
    expect(capturedHeaders?.get("api-key")).toBeNull();
  });
});
