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
    const config = readConfig({ NODE_ENV: "test", IMAGE_AI_PROVIDER: "openai", OPENAI_API_KEY: "test-key", OPENAI_IMAGE_MODEL: "gpt-image-2", OPENAI_IMAGE_QUALITY: "medium" });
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

  it("kıyafet denemeyi doğrudan FASHN v1.6 quality moduna yollar", async () => {
    const generated = await sharp({ create: { width: 864, height: 1296, channels: 3, background: "#ddd" } }).png().toBuffer();
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      if (calls.length === 1) return new Response(JSON.stringify({ id: "fashn-task-1", error: null }), { status: 200 });
      return new Response(JSON.stringify({
        id: "fashn-task-1",
        status: "completed",
        output: [`data:image/png;base64,${generated.toString("base64")}`],
        error: null
      }), { status: 200 });
    }) as typeof fetch;
    const config = readConfig({
      NODE_ENV: "test",
      IMAGE_AI_PROVIDER: "bfl",
      BFL_API_KEY: "bfl-test-key",
      FASHN_API_KEY: "fashn-test-key",
      VIRTUAL_TRYON_MODE: "quality"
    });
    const garment = await sharp({ create: { width: 700, height: 900, channels: 3, background: "#a33" } }).jpeg().toBuffer();
    const person = await sharp({ create: { width: 800, height: 1200, channels: 3, background: "#ccc" } }).jpeg().toBuffer();

    const result = await new SceneGenerationService(config, fakeFetch).visualize(garment, person, "clothing", "dress");

    expect(calls[0]?.url).toBe("https://api.fashn.ai/v1/run");
    expect(new Headers(calls[0]?.init?.headers).get("authorization")).toBe("Bearer fashn-test-key");
    const request = JSON.parse(String(calls[0]?.init?.body)) as { model_name: string; inputs: Record<string, unknown> };
    expect(request.model_name).toBe("tryon-v1.6");
    expect(request.inputs.model_image).toMatch(/^data:image\/jpeg;base64,/);
    expect(request.inputs.garment_image).toMatch(/^data:image\/jpeg;base64,/);
    expect(request.inputs.category).toBe("one-pieces");
    expect(request.inputs.mode).toBe("quality");
    expect(request.inputs.return_base64).toBe(true);
    expect(calls[1]?.url).toBe("https://api.fashn.ai/v1/status/fashn-task-1");
    expect((await sharp(result).metadata()).height).toBe(1296);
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
      IMAGE_AI_PROVIDER: "openai",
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
      IMAGE_AI_PROVIDER: "openai",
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
    expect(String(capturedForm?.get("prompt"))).toContain("ANGLE LOCK");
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
      IMAGE_AI_PROVIDER: "openai",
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
      IMAGE_AI_PROVIDER: "openai",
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

  it("FLUX.2 Klein 9B düzenleme isteğini çoklu referansla yollar, sonucu bekler ve indirir", async () => {
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#f4f4f4" } }).png().toBuffer();
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      if (calls.length === 1) {
        return new Response(JSON.stringify({ id: "flux-task-1", polling_url: "https://api.bfl.ai/v1/get_result?id=flux-task-1", cost: 4.5 }), { status: 200 });
      }
      if (calls.length === 2) {
        return new Response(JSON.stringify({ status: "Ready", result: { sample: "https://delivery.example/result.png" } }), { status: 200 });
      }
      return new Response(generated, { status: 200, headers: { "content-type": "image/png" } });
    }) as typeof fetch;
    const config = readConfig({
      NODE_ENV: "test",
      IMAGE_AI_PROVIDER: "bfl",
      BFL_API_KEY: "bfl-test-key",
      BFL_IMAGE_MODEL: "flux-2-klein-9b",
      IMAGE_COMPOSITION_MODE: "openai"
    });
    const references = await Promise.all(["#d22f4f", "#2f5fd2"].map((background) =>
      sharp({ create: { width: 640, height: 800, channels: 3, background } }).jpeg().toBuffer()
    ));

    const result = await new SceneGenerationService(config, fakeFetch).generate(references, "wood_table");

    expect(calls[0]?.url).toBe("https://api.bfl.ai/v1/flux-2-klein-9b");
    expect(new Headers(calls[0]?.init?.headers).get("x-key")).toBe("bfl-test-key");
    const body = JSON.parse(String(calls[0]?.init?.body)) as Record<string, unknown>;
    expect(body.input_image).toEqual(expect.any(String));
    expect(body.input_image_2).toEqual(expect.any(String));
    expect(body.width).toBe(1024);
    expect(body.height).toBe(1024);
    expect(body.prompt_upsampling).toBe(false);
    expect(String(body.prompt)).toContain("Image 1 is the source of truth");
    expect(String(body.prompt)).toContain("images 2 and 3 are additional views");
    expect(calls[1]?.url).toContain("get_result");
    expect(calls[2]?.url).toBe("https://delivery.example/result.png");
    expect((await sharp(result).metadata()).width).toBe(1024);
  });
});
