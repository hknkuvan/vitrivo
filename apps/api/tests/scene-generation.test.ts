import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import { SceneGenerationService } from "../src/services/scene-generation-service.js";

describe("SceneGenerationService — V31: tek motor gpt-image-2, sabit quality=medium", () => {
  it("V31: ev yerleştirmesini gpt-image-2 Images Edit'e yollar (sahne ilk, ürün ikinci, medium)", async () => {
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "white" } }).png().toBuffer();
    let url = "";
    let form: FormData | undefined;
    const fakeFetch = (async (u: string | URL | Request, init?: RequestInit) => {
      url = String(u);
      form = init?.body as FormData;
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), { status: 200 });
    }) as typeof fetch;
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "openai-key" });
    const item = await sharp({ create: { width: 300, height: 300, channels: 3, background: "#cc3355" } }).png().toBuffer();
    const room = await sharp({ create: { width: 600, height: 400, channels: 3, background: "#dddddd" } }).png().toBuffer();

    await new SceneGenerationService(config, fakeFetch).visualize(item, room, "home", "seating");

    expect(url).toBe("https://api.openai.com/v1/images/edits");
    const images = form?.getAll("image[]") ?? [];
    expect((images[0] as File).name).toBe("placement-scene.png");
    expect((images[1] as File).name).toBe("product-reference.png");
    expect(form?.get("model")).toBe("gpt-image-2");
    expect(form?.get("quality")).toBe("medium");
    expect(form?.get("input_fidelity")).toBeNull();
    expect(String(form?.get("prompt"))).toContain("exact furniture or home accessory");
    expect(String(form?.get("prompt"))).toContain("selected category is seating");
  });

  it("V31: OpenAI yoksa takı yerleştirmesi iş başlamadan 503 döner, sessiz fallback yok", async () => {
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "" });
    const item = await sharp({ create: { width: 200, height: 200, channels: 3, background: "#fc0" } }).jpeg().toBuffer();
    const hand = await sharp({ create: { width: 200, height: 200, channels: 3, background: "#eca" } }).jpeg().toBuffer();
    await expect(
      new SceneGenerationService(config, (async () => { throw new Error("çağrılmamalıydı"); }) as typeof fetch)
        .visualize(item, hand, "jewelry", "ring")
    ).rejects.toMatchObject({ code: "PLACEMENT_PROVIDER_NOT_CONFIGURED", statusCode: 503 });
  });

  it("V27: kıyafet denemeyi gpt-image-2 Images Edit'e yollar (kişi ilk, kıyafet ikinci, medium beta)", async () => {
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#ddd" } }).png().toBuffer();
    let url = "";
    let form: FormData | undefined;
    const fakeFetch = (async (u: string | URL | Request, init?: RequestInit) => {
      url = String(u);
      form = init?.body as FormData;
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), { status: 200 });
    }) as typeof fetch;
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "openai-key" });
    const garment = await sharp({ create: { width: 700, height: 900, channels: 3, background: "#a33" } }).jpeg().toBuffer();
    const person = await sharp({ create: { width: 800, height: 1200, channels: 3, background: "#ccc" } }).jpeg().toBuffer();

    await new SceneGenerationService(config, fakeFetch).visualize(garment, person, "clothing", "dress");

    expect(url).toBe("https://api.openai.com/v1/images/edits");
    const images = form?.getAll("image[]") ?? [];
    expect((images[0] as File).name).toBe("person.png");
    expect((images[1] as File).name).toBe("garment-reference.png");
    expect(form?.get("model")).toBe("gpt-image-2");
    expect(form?.get("quality")).toBe("medium");
    expect(String(form?.get("prompt"))).toContain("full-length dress");
    expect(String(form?.get("prompt"))).toContain("visual preview only");
  });

  it("V27: OpenAI yoksa kıyafet denemesi başlamadan 503 döner, FLUX'a düşmez", async () => {
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "" });
    const garment = await sharp({ create: { width: 200, height: 260, channels: 3, background: "#a33" } }).jpeg().toBuffer();
    const person = await sharp({ create: { width: 200, height: 300, channels: 3, background: "#ccc" } }).jpeg().toBuffer();
    await expect(
      new SceneGenerationService(config, (async () => { throw new Error("çağrılmamalıydı"); }) as typeof fetch)
        .visualize(garment, person, "clothing", "top")
    ).rejects.toMatchObject({ code: "CLOTHING_TRYON_PROVIDER_NOT_CONFIGURED", statusCode: 503 });
  });

  it("hibrit mod için ürünsüz arka planı sabit medium kalitede ister", async () => {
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
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key", IMAGE_COMPOSITION_MODE: "hybrid" });

    const result = await new SceneGenerationService(config, fakeFetch).generateBackground("white_studio");

    expect(capturedUrl).toContain("/v1/images/generations");
    expect(capturedBody?.model).toBe("gpt-image-2");
    expect(capturedBody?.quality).toBe("medium");
    expect(capturedBody?.size).toBe("1024x1024");
    expect(String(capturedBody?.prompt)).toContain("no product");
    expect((await sharp(result).metadata()).width).toBe(1024);
  });

  it("GPT-Image-2 sahne düzenlemesini medium kalite ve ürün koruma talimatıyla gönderir", async () => {
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "white" } }).png().toBuffer();
    let capturedForm: FormData | undefined;
    const fakeFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      capturedForm = init?.body as FormData;
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }) as typeof fetch;
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key", IMAGE_COMPOSITION_MODE: "openai" });
    const product = await sharp({ create: { width: 300, height: 400, channels: 4, background: "#2878c8" } }).png().toBuffer();
    const result = await new SceneGenerationService(config, fakeFetch).generate(product, "wood_table");

    expect(capturedForm?.get("model")).toBe("gpt-image-2");
    expect(capturedForm?.get("quality")).toBe("medium");
    expect(capturedForm?.get("input_fidelity")).toBeNull();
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
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key", IMAGE_COMPOSITION_MODE: "openai" });
    const references = await Promise.all(["#d22f4f", "#2f5fd2", "#2fa265"].map((background) =>
      sharp({ create: { width: 700, height: 900, channels: 3, background } }).jpeg().toBuffer()
    ));

    await new SceneGenerationService(config, fakeFetch).generate(references, "lifestyle_indoor");

    expect(capturedForm?.getAll("image[]")).toHaveLength(3);
    expect(capturedForm?.get("input_fidelity")).toBeNull();
    expect(String(capturedForm?.get("prompt"))).toContain("All images show the same product");
    expect(String(capturedForm?.get("prompt"))).toContain("additional views");
  });

  it.each([['clothing','top'],['jewelry','necklace'],['home','seating'],['vehicle','car']] as const)("%s retry uses the evaluator's actual defect feedback", async (mode, subtype) => {
    const reference = await sharp({create:{width:100,height:120,channels:3,background:'red'}}).png().toBuffer();
    let sent: FormData | undefined;
    const config = readConfig({NODE_ENV:'test',OPENAI_API_KEY:'test'});
    const service = new SceneGenerationService(config,(async (_url,init)=>{
      sent=init?.body as FormData;
      return new Response(JSON.stringify({data:[{b64_json:reference.toString('base64')}]}),{status:200});
    }) as typeof fetch);
    await service.visualize(reference,reference,mode,subtype,['The logo was duplicated.']);
    expect(sent?.getAll('image[]')).toHaveLength(2);
    expect(String(sent?.get('prompt'))).toContain('The logo was duplicated.');
    expect(sent?.get('quality')).toBe('medium');
  });

  it("açı varyasyonunda hero görseli referans alır ve sahne/ışığı sabit tutmasını ister", async () => {
    const generated = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "white" } }).png().toBuffer();
    let capturedForm: FormData | undefined;
    let capturedUrl = "";
    const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedForm = init?.body as FormData;
      return new Response(JSON.stringify({ data: [{ b64_json: generated.toString("base64") }] }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }) as typeof fetch;
    const config = readConfig({ NODE_ENV: "test", OPENAI_API_KEY: "test-key", IMAGE_COMPOSITION_MODE: "openai" });
    const hero = await sharp({ create: { width: 1024, height: 1024, channels: 4, background: "#2878c8" } }).png().toBuffer();
    const result = await new SceneGenerationService(config, fakeFetch).generateAngleVariant(hero, "white_studio", "three_quarter_left");

    expect(capturedUrl).toBe("https://api.openai.com/v1/images/edits");
    expect(capturedForm?.get("model")).toBe("gpt-image-2");
    expect(capturedForm?.get("quality")).toBe("medium");
    expect(capturedForm?.get("image[]")).toBeInstanceOf(Blob);
    expect(String(capturedForm?.get("prompt"))).toContain("three-quarter view from the left side");
    expect(String(capturedForm?.get("prompt"))).toContain("Keep the scene, background, lighting direction, color grading");
    expect((await sharp(result).metadata()).width).toBe(1024);
  });
});
