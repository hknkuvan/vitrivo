import sharp from "sharp";
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import { BackgroundRemovalService } from "../src/services/background-removal-service.js";

describe("BackgroundRemovalService", () => {
  const localModelPath = path.resolve(process.cwd(), "..", "..", "models", "u2netp.onnx");
  it("düz beyaz fonu gerçekten şeffaflaştırır", async () => {
    const input = await sharp({ create: { width: 420, height: 420, channels: 4, background: "white" } })
      .composite([{ input: Buffer.from('<svg width="220" height="280"><rect width="220" height="280" rx="24" fill="#1565c0"/></svg>'), left: 100, top: 70 }])
      .png()
      .toBuffer();
    const service = new BackgroundRemovalService(readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "local-basic" }));
    const result = await service.remove(input, "product.png");
    const { data, info } = await sharp(result.buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const cornerAlpha = data[3];
    const centerAlpha = data[((Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * 4) + 3];

    expect(result.mode).toBe("local-basic");
    expect(cornerAlpha).toBeLessThan(10);
    expect(centerAlpha).toBeGreaterThan(245);
  });

  it("PhotoRoom çıktısının gerçekten alfa kanalı taşımasını doğrular", async () => {
    const transparentPng = await sharp({ create: { width: 20, height: 20, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const fakeFetch = (async () => new Response(transparentPng, { status: 200, headers: { "content-type": "image/png" } })) as typeof fetch;
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "photoroom", PHOTOROOM_API_KEY: "test-key" }),
      fakeFetch
    );
    const result = await service.remove(Buffer.from("input"), "product.jpg");
    expect(result.mode).toBe("photoroom");
    expect((await sharp(result.buffer).metadata()).hasAlpha).toBe(true);
  });

  it("BiRefNet v2 sonucunu güvenli bir şeffaf PNG olarak doğrular", async () => {
    const transparentPng = await sharp({ create: { width: 32, height: 32, channels: 4, background: { r: 20, g: 40, b: 60, alpha: 0 } } }).png().toBuffer();
    let requestBody: Record<string, unknown> | undefined;
    const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      expect(String(url)).toBe("https://fal.run/fal-ai/birefnet/v2");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Key fal-test-key");
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Response.json({ image: { url: `data:image/png;base64,${transparentPng.toString("base64")}` } });
    }) as typeof fetch;
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "fal-birefnet", FAL_KEY: "fal-test-key" }),
      fakeFetch
    );

    const input = await sharp({ create: { width: 80, height: 60, channels: 3, background: "white" } }).jpeg().toBuffer();
    const result = await service.remove(input, "product.jpg");

    expect(result.mode).toBe("fal-birefnet");
    expect(requestBody?.model).toBe("General Use (Light)");
    expect(requestBody?.sync_mode).toBe(true);
    expect(String(requestBody?.image_url)).toMatch(/^data:image\/jpeg;base64,/);
    expect((await sharp(result.buffer).metadata()).hasAlpha).toBe(true);
  });

  it("auto modunda düz fon için harici servise para harcamaz", async () => {
    const input = await sharp({ create: { width: 420, height: 420, channels: 4, background: "white" } })
      .composite([{ input: Buffer.from('<svg width="160" height="240"><rect width="160" height="240" fill="#111827"/></svg>'), left: 130, top: 90 }])
      .png()
      .toBuffer();
    let externalCallCount = 0;
    const fakeFetch = (async () => {
      externalCallCount += 1;
      throw new Error("Harici servis çağrılmamalıydı");
    }) as typeof fetch;
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "auto", FAL_KEY: "fal-test-key" }),
      fakeFetch
    );

    const result = await service.remove(input, "simple.png");

    expect(result.mode).toBe("local-basic");
    expect(externalCallCount).toBe(0);
  });

  it("auto modunda karmaşık mağaza fotoğrafını basit dikdörtgen kesime göndermez", async () => {
    const input = await sharp({ create: { width: 480, height: 720, channels: 3, background: "#d8c7ad" } })
      .composite([{ input: Buffer.from('<svg width="480" height="720"><rect width="480" height="180" fill="#202124"/><rect y="180" width="480" height="230" fill="#b7aa94"/><rect y="410" width="480" height="310" fill="#765136"/><circle cx="240" cy="330" r="135" fill="#f3eee3"/><rect x="150" y="430" width="180" height="210" rx="50" fill="#9b6b42"/></svg>') }])
      .jpeg()
      .toBuffer();
    const transparentPng = await sharp({ create: { width: 32, height: 48, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    let externalCallCount = 0;
    const fakeFetch = (async () => {
      externalCallCount += 1;
      return Response.json({ image: { url: `data:image/png;base64,${transparentPng.toString("base64")}` } });
    }) as typeof fetch;
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "auto", FAL_KEY: "fal-test-key" }),
      fakeFetch
    );

    const result = await service.remove(input, "store-photo.jpg");

    expect(result.mode).toBe("fal-birefnet");
    expect(externalCallCount).toBe(1);
  });

  it("bilinen beyaz AI fonunda ucuz kesimi zorlar", async () => {
    const input = await sharp({ create: { width: 420, height: 420, channels: 3, background: "white" } })
      .composite([{ input: Buffer.from('<svg width="170" height="230"><rect width="170" height="230" rx="28" fill="#7c3aed"/></svg>'), left: 125, top: 95 }])
      .png()
      .toBuffer();
    let externalCallCount = 0;
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "fal-birefnet", FAL_KEY: "fal-test-key" }),
      (async () => { externalCallCount += 1; throw new Error("Harici servis çağrılmamalıydı"); }) as typeof fetch
    );

    const result = await service.remove(input, "ai-white.png", "local-basic");

    expect(result.mode).toBe("local-basic");
    expect(externalCallCount).toBe(0);
  });

  const opaqueSubjectPng = (specks = false) =>
    sharp({ create: { width: 220, height: 220, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(
        specks
          ? Array.from({ length: 26 }, (_unused, index) => ({
              input: Buffer.from('<svg width="5" height="5"><rect width="5" height="5" fill="#111"/></svg>'),
              left: 8 + (index * 37) % 200,
              top: 8 + (index * 53) % 200
            }))
          : [{ input: Buffer.from('<svg width="130" height="150"><rect width="130" height="150" rx="18" fill="#1565c0"/></svg>'), left: 45, top: 35 }]
      )
      .png()
      .toBuffer();

  it("V28: remove.bg'yi type=product ve tam çözünürlükle çağırır ve kesimi doğrular", async () => {
    const output = await opaqueSubjectPng();
    let seenUrl = "";
    let seenApiKey: string | null = null;
    let formType: FormDataEntryValue | null = null;
    let formSize: FormDataEntryValue | null = null;
    const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      seenUrl = String(url);
      seenApiKey = new Headers(init?.headers).get("X-Api-Key");
      const body = init?.body as FormData;
      formType = body.get("type");
      formSize = body.get("size");
      return new Response(output, { status: 200, headers: { "content-type": "image/png" } });
    }) as typeof fetch;
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "removebg", REMOVE_BG_API_KEY: "rb-test-key" }),
      fakeFetch
    );

    const input = await sharp({ create: { width: 90, height: 70, channels: 3, background: "white" } }).jpeg().toBuffer();
    const result = await service.remove(input, "product.jpg");

    expect(result.mode).toBe("removebg");
    expect(seenUrl).toBe("https://api.remove.bg/v1.0/removebg");
    expect(seenApiKey).toBe("rb-test-key");
    expect(formType).toBe("product");
    expect(formSize).toBe("auto");
    expect(service.providerLabel()).toMatch(/^removebg:/);
  });

  it("V28: REMOVE_BG_API_KEY varken auto modu düz beyaz fonu yine yerelde bırakır", async () => {
    const input = await sharp({ create: { width: 420, height: 420, channels: 4, background: "white" } })
      .composite([{ input: Buffer.from('<svg width="160" height="240"><rect width="160" height="240" fill="#111827"/></svg>'), left: 130, top: 90 }])
      .png()
      .toBuffer();
    let externalCalls = 0;
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "auto", REMOVE_BG_API_KEY: "rb-test-key" }),
      (async () => { externalCalls += 1; throw new Error("çağrılmamalıydı"); }) as typeof fetch
    );
    const result = await service.remove(input, "simple.png");
    expect(result.mode).toBe("local-basic");
    expect(externalCalls).toBe(0);
    expect(service.activeMode()).toBe("removebg");
  });

  it("V28: remove.bg yetki hatasında sessizce yerele düşmeden açık hata döner", async () => {
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "removebg", REMOVE_BG_API_KEY: "bad-key" }),
      (async () => new Response(JSON.stringify({ errors: [{ title: "Invalid API Key" }] }), { status: 403 })) as typeof fetch
    );
    const source = await sharp({ create: { width: 60, height: 60, channels: 3, background: "white" } }).jpeg().toBuffer();
    await expect(service.remove(source, "product.jpg")).rejects.toMatchObject({
      code: "BACKGROUND_PROVIDER_AUTH_FAILED"
    });
  });

  it("V28: remove.bg kota/ödeme hatasında ücretli pakete geçmeden hata döner", async () => {
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "removebg", REMOVE_BG_API_KEY: "rb-test-key" }),
      (async () => new Response(JSON.stringify({ errors: [{ title: "Insufficient credits" }] }), { status: 402 })) as typeof fetch
    );
    const source = await sharp({ create: { width: 60, height: 60, channels: 3, background: "white" } }).jpeg().toBuffer();
    await expect(service.remove(source, "product.jpg")).rejects.toMatchObject({
      code: "BACKGROUND_PROVIDER_QUOTA_EXCEEDED"
    });
  });

  it("V28: paramparça maskeyi kullanıcıya göstermeden reddeder", async () => {
    const shattered = await opaqueSubjectPng(true);
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "removebg", REMOVE_BG_API_KEY: "rb-test-key" }),
      (async () => new Response(shattered, { status: 200, headers: { "content-type": "image/png" } })) as typeof fetch
    );
    const source = await sharp({ create: { width: 60, height: 60, channels: 3, background: "white" } }).jpeg().toBuffer();
    await expect(service.remove(source, "product.jpg")).rejects.toMatchObject({
      code: "CUTOUT_MASK_FRAGMENTED"
    });
  });

  it("V28: anahtar yoksa removebg modu açıkça unavailable döner", async () => {
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "removebg" }),
      (async () => { throw new Error("çağrılmamalıydı"); }) as typeof fetch
    );
    const source = await sharp({ create: { width: 60, height: 60, channels: 3, background: "white" } }).jpeg().toBuffer();
    await expect(service.remove(source, "product.jpg")).rejects.toMatchObject({
      code: "BACKGROUND_PROVIDER_NOT_CONFIGURED"
    });
  });

  it.runIf(existsSync(localModelPath))("karmaşık fonda yerel AI modeliyle gerçek alfa maskesi üretir", async () => {
    const input = await sharp({ create: { width: 480, height: 360, channels: 3, background: "#7eb5d6" } })
      .composite([
        { input: Buffer.from('<svg width="480" height="360"><rect y="230" width="480" height="130" fill="#6f9654"/><circle cx="360" cy="75" r="70" fill="#d7e8a6"/><rect x="170" y="65" width="145" height="240" rx="45" fill="#be3f50"/></svg>') }
      ])
      .jpeg()
      .toBuffer();
    const service = new BackgroundRemovalService(readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "local-ai", LOCAL_BG_MODEL_PATH: localModelPath }));
    const result = await service.remove(input, "complex.jpg");
    const { data, info } = await sharp(result.buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const cornerAlpha = data[3];
    const centerAlpha = data[((Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * 4) + 3];
    expect(result.mode).toBe("local-ai");
    expect(cornerAlpha).toBeLessThan(100);
    expect(centerAlpha).toBeGreaterThan(120);
  });
});
