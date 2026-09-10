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

  it("PhotoRoom tam çözünürlüklü, gerçek alfa kanallı kesim döndürür", async () => {
    const input = await sharp({ create: { width: 420, height: 420, channels: 4, background: "white" } })
      .composite([{ input: Buffer.from('<svg width="200" height="260"><rect width="200" height="260" rx="20" fill="#1565c0"/></svg>'), left: 110, top: 80 }])
      .jpeg()
      .toBuffer();
    // Sağlayıcı çıktısı: kaynakla en az aynı boyutta, opak özne + şeffaf fon.
    const cutout = await sharp({ create: { width: 420, height: 420, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: Buffer.from('<svg width="200" height="260"><rect width="200" height="260" rx="20" fill="#1565c0"/></svg>'), left: 110, top: 80 }])
      .png()
      .toBuffer();
    const fakeFetch = (async () => new Response(cutout, { status: 200, headers: { "content-type": "image/png" } })) as typeof fetch;
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "photoroom", PHOTOROOM_API_KEY: "test-key" }),
      fakeFetch
    );
    const result = await service.remove(input, "product.jpg");
    expect(result.mode).toBe("photoroom");
    expect((await sharp(result.buffer).metadata()).hasAlpha).toBe(true);
  });

  it("PhotoRoom kota/ödeme hatasında (402) sessizce düşmez — açık QUOTA_EXCEEDED döner", async () => {
    const input = await sharp({ create: { width: 200, height: 200, channels: 3, background: "white" } }).jpeg().toBuffer();
    const fakeFetch = (async () => new Response("payment required", { status: 402 })) as typeof fetch;
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "photoroom", PHOTOROOM_API_KEY: "test-key" }),
      fakeFetch
    );
    await expect(service.remove(input, "product.jpg")).rejects.toMatchObject({ code: "BACKGROUND_PROVIDER_QUOTA_EXCEEDED", statusCode: 503 });
  });

  it("açık PHOTOROOM modu production'da da geçerlidir (activeMode)", () => {
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "production", JWT_SECRET: "test-secret-with-at-least-32-characters", DATABASE_URL: "postgres://u:p@localhost:5432/t", BACKGROUND_REMOVAL_MODE: "photoroom", PHOTOROOM_API_KEY: "pr-test-key" })
    );
    expect(service.activeMode()).toBe("photoroom");
    expect(service.providerLabel()).toBe("photoroom:segment-full-v1");
  });

  it("auto modunda düz fon da güvenilir segmentasyondan geçer", async () => {
    const input = await sharp({ create: { width: 420, height: 420, channels: 4, background: "white" } })
      .composite([{ input: Buffer.from('<svg width="160" height="240"><rect width="160" height="240" fill="#111827"/></svg>'), left: 130, top: 90 }])
      .png()
      .toBuffer();
    let externalCallCount = 0;
    const cutout = await sharp(await opaqueSubjectPng()).resize(420, 420).png().toBuffer();
    const fakeFetch = (async () => {
      externalCallCount += 1;
      return new Response(cutout, { status: 200 });
    }) as typeof fetch;
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "auto", REMOVE_BG_API_KEY: "rb-test-key" }),
      fakeFetch
    );

    const result = await service.remove(input, "simple.png");

    expect(result.mode).toBe("removebg");
    expect(externalCallCount).toBe(1);
  });

  it("V30: auto modunda karmaşık mağaza fotoğrafını remove.bg'ye yollar, yerel dikdörtgen kesime göndermez", async () => {
    const input = await sharp({ create: { width: 480, height: 720, channels: 3, background: "#d8c7ad" } })
      .composite([{ input: Buffer.from('<svg width="480" height="720"><rect width="480" height="180" fill="#202124"/><rect y="180" width="480" height="230" fill="#b7aa94"/><rect y="410" width="480" height="310" fill="#765136"/><circle cx="240" cy="330" r="135" fill="#f3eee3"/><rect x="150" y="430" width="180" height="210" rx="50" fill="#9b6b42"/></svg>') }])
      .jpeg()
      .toBuffer();
    const cutout = await sharp({ create: { width: 220, height: 220, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: Buffer.from('<svg width="130" height="150"><rect width="130" height="150" rx="18" fill="#1565c0"/></svg>'), left: 45, top: 35 }])
      .png()
      .toBuffer();
    let seenUrl = "";
    let externalCallCount = 0;
    const fakeFetch = (async (url: string | URL | Request) => {
      externalCallCount += 1;
      seenUrl = String(url);
      return new Response(await sharp(cutout).resize(480, 720).png().toBuffer(), { status: 200, headers: { "content-type": "image/png" } });
    }) as typeof fetch;
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "auto", REMOVE_BG_API_KEY: "rb-test-key" }),
      fakeFetch
    );

    const result = await service.remove(input, "store-photo.jpg");

    expect(result.mode).toBe("removebg");
    expect(seenUrl).toBe("https://api.remove.bg/v1.0/removebg");
    expect(externalCallCount).toBe(1);
  });

  it("bilinen beyaz AI fonunda ucuz kesimi zorlar", async () => {
    const input = await sharp({ create: { width: 420, height: 420, channels: 3, background: "white" } })
      .composite([{ input: Buffer.from('<svg width="170" height="230"><rect width="170" height="230" rx="28" fill="#7c3aed"/></svg>'), left: 125, top: 95 }])
      .png()
      .toBuffer();
    let externalCallCount = 0;
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "test", BACKGROUND_REMOVAL_MODE: "removebg", REMOVE_BG_API_KEY: "rb-test-key" }),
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
    expect(formSize).toBe("full");
    expect(service.providerLabel()).toMatch(/^removebg:/);
  });

  it("production'da known-white ipucu beyaz ürünleri renk eşiğiyle silemez", async () => {
    const input = await sharp({ create: { width: 420, height: 420, channels: 4, background: "white" } })
      .composite([{ input: Buffer.from('<svg width="160" height="240"><rect width="160" height="240" fill="#111827"/></svg>'), left: 130, top: 90 }])
      .png()
      .toBuffer();
    let externalCalls = 0;
    const output = await sharp(await opaqueSubjectPng()).resize(420, 420).png().toBuffer();
    const service = new BackgroundRemovalService(
      readConfig({ NODE_ENV: "production", JWT_SECRET: "test-secret-with-at-least-32-characters", DATABASE_URL: "postgres://u:p@localhost:5432/t", BACKGROUND_REMOVAL_MODE: "auto", REMOVE_BG_API_KEY: "rb-test-key" }),
      (async () => { externalCalls += 1; return new Response(output, {status:200}); }) as typeof fetch
    );
    const result = await service.remove(input, "simple.png", "local-basic");
    expect(result.mode).toBe("removebg");
    expect(externalCalls).toBe(1);
    expect(service.activeMode()).toBe("removebg");
  });

  it("433x577 önizlemeyi 1920x2560 kaynak için tam çözünürlük diye kabul etmez", async () => {
    const output = await sharp(await opaqueSubjectPng()).resize(433, 577).png().toBuffer();
    const source = await sharp({create:{width:1920,height:2560,channels:3,background:'white'}}).jpeg().toBuffer();
    const service = new BackgroundRemovalService(readConfig({NODE_ENV:'test',BACKGROUND_REMOVAL_MODE:'removebg',REMOVE_BG_API_KEY:'test'}),
      (async()=>new Response(output,{status:200})) as typeof fetch);
    await expect(service.remove(source,'source.jpg')).rejects.toMatchObject({code:'BACKGROUND_PROVIDER_LOW_RESOLUTION'});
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
