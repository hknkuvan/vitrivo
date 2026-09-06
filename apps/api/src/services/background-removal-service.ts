import { existsSync } from "node:fs";
import sharp from "sharp";
import * as ort from "onnxruntime-node";
import type { AppConfig } from "../config.js";

export type BackgroundRemovalMode = "removebg" | "fal-birefnet" | "photoroom" | "local-ai" | "local-basic";

/** V28: aynı kaynak+segmentasyon sürümü için doğrulanmış kesimi tekrar üretmemek üzere sürüm etiketi. */
export const SEGMENTATION_VERSION = "removebg-product-v1";

export type BackgroundRemovalResult = {
  buffer: Buffer;
  mode: BackgroundRemovalMode;
  qualityNotice?: string;
};

export class BackgroundRemovalError extends Error {
  constructor(
    message: string,
    readonly statusCode = 422,
    readonly code = "BACKGROUND_REMOVAL_FAILED"
  ) {
    super(message);
  }
}

export class BackgroundRemovalService {
  constructor(
    private readonly config: AppConfig,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  activeMode(): BackgroundRemovalMode {
    if (this.config.BACKGROUND_REMOVAL_MODE === "local-basic") return "local-basic";
    if (this.config.BACKGROUND_REMOVAL_MODE === "removebg") return "removebg";
    if (this.config.BACKGROUND_REMOVAL_MODE === "photoroom") return "photoroom";
    if (this.config.BACKGROUND_REMOVAL_MODE === "fal-birefnet") return "fal-birefnet";
    if (this.config.BACKGROUND_REMOVAL_MODE === "local-ai") return "local-ai";
    // V28: yüksek çözünürlüklü segmentasyon için tercih edilen sağlayıcı remove.bg'dir.
    if (this.config.REMOVE_BG_API_KEY) return "removebg";
    if (this.config.FAL_KEY) return "fal-birefnet";
    return existsSync(this.config.LOCAL_BG_MODEL_PATH) ? "local-ai" : "local-basic";
  }

  /** V28: /health'in sağlayıcı adını anahtarı sızdırmadan bildirmesi için. */
  providerLabel(): string {
    const mode = this.activeMode();
    if (mode === "removebg") return `removebg:${SEGMENTATION_VERSION}`;
    return mode;
  }

  async remove(input: Buffer, filename: string, preferredMode?: "local-basic"): Promise<BackgroundRemovalResult> {
    // AI ile ürettiğimiz tek renk beyaz stüdyo çıktısında pahalı/kararsız
    // segmentasyon yerine deterministik renk tabanlı kesim kullanılır.
    if (preferredMode === "local-basic") return this.removeLocally(input);
    if (this.config.BACKGROUND_REMOVAL_MODE === "auto") {
      if (await this.hasSimpleBackground(input)) return this.removeLocally(input);
      // V28: karmaşık fonda önce yüksek çözünürlüklü segmentasyon sağlayıcısı.
      if (this.config.REMOVE_BG_API_KEY) return this.removeWithRemoveBg(input, filename);
      if (this.config.FAL_KEY) return this.removeWithFal(input);
      if (existsSync(this.config.LOCAL_BG_MODEL_PATH)) return this.removeWithLocalAi(input);
      return this.removeLocally(input);
    }
    const mode = this.activeMode();
    if (mode === "removebg") return this.removeWithRemoveBg(input, filename);
    if (mode === "photoroom") return this.removeWithPhotoRoom(input, filename);
    if (mode === "fal-birefnet") return this.removeWithFal(input);
    if (mode === "local-ai") return this.removeWithLocalAi(input);
    return this.removeLocally(input);
  }

  private async removeWithLocalAi(input: Buffer): Promise<BackgroundRemovalResult> {
    if (!existsSync(this.config.LOCAL_BG_MODEL_PATH)) {
      throw new BackgroundRemovalError(
        "Yerel arka plan AI modeli sunucuda bulunamadı.",
        503,
        "BACKGROUND_PROVIDER_NOT_CONFIGURED"
      );
    }

    const prepared = await sharp(input)
      .rotate()
      .flatten({ background: "white" })
      .resize(320, 320, { fit: "fill" })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const tensorData = new Float32Array(3 * 320 * 320);
    const mean = [0.485, 0.456, 0.406];
    const std = [0.229, 0.224, 0.225];
    for (let y = 0; y < 320; y += 1) {
      for (let x = 0; x < 320; x += 1) {
        const pixel = (y * 320 + x) * prepared.info.channels;
        const plane = y * 320 + x;
        for (let channel = 0; channel < 3; channel += 1) {
          tensorData[channel * 320 * 320 + plane] = ((prepared.data[pixel + channel]! / 255) - mean[channel]!) / std[channel]!;
        }
      }
    }

    let session: ort.InferenceSession;
    try {
      // Do not cache the ONNX session on Render Free. Its native model/activation
      // memory is outside V8's heap and a cached session keeps the process above
      // the 512 MB instance limit long after the request has completed.
      session = await ort.InferenceSession.create(this.config.LOCAL_BG_MODEL_PATH, {
        executionProviders: ["cpu"],
        graphOptimizationLevel: "all",
        intraOpNumThreads: 1,
        interOpNumThreads: 1
      });
    } catch (error) {
      throw new BackgroundRemovalError(
        `Yerel arka plan AI modeli başlatılamadı${error instanceof Error ? `: ${error.message}` : "."}`,
        503,
        "BACKGROUND_PROVIDER_UNAVAILABLE"
      );
    }

    const inputName = session.inputNames[0];
    const outputName = session.outputNames[0];
    if (!inputName || !outputName) {
      await session.release();
      throw new BackgroundRemovalError("Yerel AI modeli geçersiz.", 503, "INVALID_PROVIDER_OUTPUT");
    }
    const inputTensor = new ort.Tensor("float32", tensorData, [1, 3, 320, 320]);
    let prediction: ort.Tensor | undefined;
    const mask = Buffer.alloc(320 * 320);
    try {
      const outputs = await session.run({ [inputName]: inputTensor });
      prediction = outputs[outputName] as ort.Tensor;
      const values = prediction.data as Float32Array;
      if (values.length < 320 * 320) throw new Error("Yerel AI maskesi geçersiz.");
      let minimum = Number.POSITIVE_INFINITY;
      let maximum = Number.NEGATIVE_INFINITY;
      for (let index = 0; index < 320 * 320; index += 1) {
        minimum = Math.min(minimum, values[index]!);
        maximum = Math.max(maximum, values[index]!);
      }
      const range = Math.max(maximum - minimum, 1e-6);
      for (let index = 0; index < mask.length; index += 1) {
        const raw = (values[index]! - minimum) / range;
        const normalized = Math.max(0, Math.min(1, (raw - 0.035) / 0.93));
        // Soft edges remain natural while weak background noise is suppressed.
        const refined = normalized * normalized * (3 - (2 * normalized));
        mask[index] = Math.round(refined * 255);
      }
    } catch (error) {
      throw new BackgroundRemovalError(
        `Yerel arka plan AI işlemi tamamlanamadı${error instanceof Error ? `: ${error.message}` : "."}`,
        502,
        "BACKGROUND_REMOVAL_FAILED"
      );
    } finally {
      prediction?.dispose();
      inputTensor.dispose();
      // Release before decoding the high-resolution source. This prevents ONNX
      // activations and the 2048 px Sharp buffers from coexisting in native RAM.
      await session.release().catch((error) => console.error("ONNX oturumu serbest bırakılamadı:", error));
    }
    retainPrimaryForeground(mask, 320, 320);

    const original = await sharp(input)
      .rotate()
      .resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const resizedMask = await sharp(mask, { raw: { width: 320, height: 320, channels: 1 } })
      .resize(original.info.width, original.info.height, { kernel: sharp.kernel.lanczos3 })
      .blur(0.35)
      .extractChannel(0)
      .raw()
      .toBuffer();
    for (let index = 0; index < original.info.width * original.info.height; index += 1) {
      const alphaOffset = index * original.info.channels + 3;
      original.data[alphaOffset] = Math.min(original.data[alphaOffset]!, resizedMask[index]!);
    }
    return {
      buffer: await sharp(original.data, { raw: original.info }).png({ compressionLevel: 9 }).toBuffer(),
      mode: "local-ai"
    };
  }

  private async removeWithRemoveBg(input: Buffer, filename: string): Promise<BackgroundRemovalResult> {
    const apiKey = this.config.REMOVE_BG_API_KEY;
    if (!apiKey) {
      // V28: anahtar yoksa sessizce düşük kaliteli yerel kesime düşme — açıkça unavailable.
      throw new BackgroundRemovalError(
        "Yüksek çözünürlüklü arka plan servisi şu anda yapılandırılmamış.",
        503,
        "BACKGROUND_PROVIDER_NOT_CONFIGURED"
      );
    }

    // 25 MP / 12 MB sağlayıcı sınırının altında kalmak için kaynağı sınırla; oran korunur.
    const normalized = await sharp(input)
      .rotate()
      .resize({ width: 4000, height: 4000, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 95, chromaSubsampling: "4:4:4" })
      .toBuffer();

    const form = new FormData();
    form.append("image_file", new Blob([new Uint8Array(normalized)]), filename || "product.jpg");
    form.append("size", "auto");
    form.append("type", "product");
    form.append("format", "png");
    form.append("crop", "false");

    let response: Response;
    try {
      response = await this.fetchImpl("https://api.remove.bg/v1.0/removebg", {
        method: "POST",
        headers: { "X-Api-Key": apiKey },
        body: form,
        signal: AbortSignal.timeout(45_000)
      });
    } catch (error) {
      throw providerConnectionError(error, "remove.bg");
    }

    if (!response.ok) throw await providerResponseError(response, "remove.bg");

    const result = Buffer.from(await response.arrayBuffer());
    const metadata = await sharp(result).metadata().catch(() => undefined);
    if (!metadata?.width || !metadata.height || !metadata.hasAlpha) {
      throw new BackgroundRemovalError("Arka plan servisi şeffaf bir görsel döndürmedi.", 502, "INVALID_PROVIDER_OUTPUT");
    }

    await assertCutoutQuality(result);
    return { buffer: result, mode: "removebg" };
  }

  private async removeWithFal(input: Buffer): Promise<BackgroundRemovalResult> {
    if (!this.config.FAL_KEY) {
      throw new BackgroundRemovalError(
        "BiRefNet modu seçili ancak FAL API anahtarı yapılandırılmamış.",
        503,
        "BACKGROUND_PROVIDER_NOT_CONFIGURED"
      );
    }

    const normalized = await sharp(input)
      .rotate()
      .resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 92, chromaSubsampling: "4:4:4" })
      .toBuffer();
    let response: Response;
    try {
      response = await this.fetchImpl("https://fal.run/fal-ai/birefnet/v2", {
        method: "POST",
        headers: {
          Authorization: `Key ${this.config.FAL_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          image_url: `data:image/jpeg;base64,${normalized.toString("base64")}`,
          model: "General Use (Light)",
          operating_resolution: "1024x1024",
          refine_foreground: true,
          output_mask: false,
          output_format: "png",
          sync_mode: true
        }),
        signal: AbortSignal.timeout(90_000)
      });
    } catch (error) {
      throw providerConnectionError(error, "BiRefNet");
    }

    if (!response.ok) throw await providerResponseError(response, "BiRefNet");
    const payload = await response.json().catch(() => undefined) as { image?: { url?: string } } | undefined;
    const outputUrl = payload?.image?.url;
    if (!outputUrl) {
      throw new BackgroundRemovalError("BiRefNet geçerli bir görsel döndürmedi.", 502, "INVALID_PROVIDER_OUTPUT");
    }

    let result: Buffer;
    if (outputUrl.startsWith("data:image/")) {
      const encoded = outputUrl.match(/^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/)?.[1];
      if (!encoded) throw new BackgroundRemovalError("BiRefNet görsel verisi okunamadı.", 502, "INVALID_PROVIDER_OUTPUT");
      result = Buffer.from(encoded, "base64");
    } else {
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(outputUrl);
      } catch {
        throw new BackgroundRemovalError("BiRefNet geçersiz bir görsel adresi döndürdü.", 502, "INVALID_PROVIDER_OUTPUT");
      }
      if (parsedUrl.protocol !== "https:") {
        throw new BackgroundRemovalError("BiRefNet güvenli olmayan bir görsel adresi döndürdü.", 502, "INVALID_PROVIDER_OUTPUT");
      }
      let imageResponse: Response;
      try {
        imageResponse = await this.fetchImpl(parsedUrl, { signal: AbortSignal.timeout(30_000) });
      } catch (error) {
        throw providerConnectionError(error, "BiRefNet sonuç");
      }
      if (!imageResponse.ok) throw await providerResponseError(imageResponse, "BiRefNet sonuç");
      const contentLength = Number(imageResponse.headers.get("content-length") ?? 0);
      if (contentLength > 20 * 1024 * 1024) {
        throw new BackgroundRemovalError("BiRefNet sonucu izin verilen boyutu aşıyor.", 502, "INVALID_PROVIDER_OUTPUT");
      }
      result = Buffer.from(await imageResponse.arrayBuffer());
    }

    const metadata = await sharp(result).metadata().catch(() => undefined);
    if (!metadata?.width || !metadata.height || !metadata.hasAlpha) {
      throw new BackgroundRemovalError("BiRefNet şeffaf bir görsel döndürmedi.", 502, "INVALID_PROVIDER_OUTPUT");
    }
    return { buffer: result, mode: "fal-birefnet" };
  }

  private async hasSimpleBackground(input: Buffer) {
    const { data, info } = await sharp(input)
      .rotate()
      .flatten({ background: "white" })
      .resize(96, 96, { fit: "fill" })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const samples: number[][] = [[], [], []];
    const border = 8;
    for (let y = 0; y < info.height; y += 2) {
      for (let x = 0; x < info.width; x += 2) {
        if (x >= border && x < info.width - border && y >= border && y < info.height - border) continue;
        const offset = (y * info.width + x) * info.channels;
        for (let channel = 0; channel < 3; channel += 1) samples[channel]!.push(data[offset + channel]!);
      }
    }
    const deviations = samples.map((values) => standardDeviation(values));

    // Yalnızca gerçekten tekdüze fonları basit kesime gönder. Bir mağaza,
    // masa veya oda fotoğrafının bir kenarı tesadüfen düz olsa bile dört
    // köşenin birbirinden farklı olması güvenli biçimde AI yolunu seçtirir.
    const cornerSize = 10;
    const corners = [
      [0, 0],
      [info.width - cornerSize, 0],
      [0, info.height - cornerSize],
      [info.width - cornerSize, info.height - cornerSize]
    ].map(([startX, startY]) => {
      const totals = [0, 0, 0];
      let count = 0;
      for (let y = startY!; y < startY! + cornerSize; y += 2) {
        for (let x = startX!; x < startX! + cornerSize; x += 2) {
          const offset = (y * info.width + x) * info.channels;
          for (let channel = 0; channel < 3; channel += 1) totals[channel] = totals[channel]! + data[offset + channel]!;
          count += 1;
        }
      }
      return totals.map((total) => total / count);
    });
    const cornerRanges = [0, 1, 2].map((channel) => {
      const values = corners.map((corner) => corner[channel]!);
      return Math.max(...values) - Math.min(...values);
    });
    return Math.max(...deviations) <= 14 && Math.max(...cornerRanges) <= 28;
  }

  private async removeWithPhotoRoom(input: Buffer, filename: string): Promise<BackgroundRemovalResult> {
    if (!this.config.PHOTOROOM_API_KEY) {
      throw new BackgroundRemovalError(
        "PhotoRoom modu seçili ancak sunucu API anahtarı yapılandırılmamış.",
        503,
        "BACKGROUND_PROVIDER_NOT_CONFIGURED"
      );
    }

    const form = new FormData();
    form.append("image_file", new Blob([new Uint8Array(input)]), filename);
    form.append("format", "png");
    form.append("channels", "rgba");
    form.append("size", "hd");

    let response: Response;
    try {
      response = await this.fetchImpl("https://sdk.photoroom.com/v1/segment", {
        method: "POST",
        headers: { "x-api-key": this.config.PHOTOROOM_API_KEY },
        body: form,
        signal: AbortSignal.timeout(45_000)
      });
    } catch (error) {
      throw new BackgroundRemovalError(
        error instanceof Error && error.name === "TimeoutError"
          ? "Arka plan servisi zaman aşımına uğradı. Tekrar deneyin."
          : "Arka plan servisine ulaşılamadı. Tekrar deneyin.",
        502,
        "BACKGROUND_PROVIDER_UNAVAILABLE"
      );
    }

    if (!response.ok) {
      const statusCode = response.status === 401 || response.status === 403 ? 503 : 502;
      const code = response.status === 401 || response.status === 403
        ? "BACKGROUND_PROVIDER_AUTH_FAILED"
        : "BACKGROUND_PROVIDER_FAILED";
      throw new BackgroundRemovalError(
        response.status === 401 || response.status === 403
          ? "Arka plan servisi anahtarı geçersiz veya yetkisiz."
          : `Arka plan servisi isteği tamamlayamadı (${response.status}).`,
        statusCode,
        code
      );
    }

    const result = Buffer.from(await response.arrayBuffer());
    const metadata = await sharp(result).metadata().catch(() => undefined);
    if (!metadata?.hasAlpha) {
      throw new BackgroundRemovalError("Arka plan servisi şeffaf bir görsel döndürmedi.", 502, "INVALID_PROVIDER_OUTPUT");
    }
    return { buffer: result, mode: "photoroom" };
  }

  private async removeLocally(input: Buffer): Promise<BackgroundRemovalResult> {
    const { data, info } = await sharp(input)
      .rotate()
      .resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const { width, height, channels } = info;
    if (channels !== 4) throw new BackgroundRemovalError("Görsel RGBA biçimine dönüştürülemedi.");

    const background = estimateBackground(data, width, height, channels);
    const pixelCount = width * height;
    const visited = new Uint8Array(pixelCount);
    const queue = new Int32Array(pixelCount);
    let head = 0;
    let tail = 0;
    const toleranceSquared = this.config.LOCAL_BG_TOLERANCE ** 2;

    const matchesBackground = (pixelIndex: number) => {
      const offset = pixelIndex * channels;
      const dr = data[offset]! - background.r;
      const dg = data[offset + 1]! - background.g;
      const db = data[offset + 2]! - background.b;
      return dr * dr + dg * dg + db * db <= toleranceSquared;
    };

    const enqueue = (pixelIndex: number) => {
      if (visited[pixelIndex] || !matchesBackground(pixelIndex)) return;
      visited[pixelIndex] = 1;
      queue[tail++] = pixelIndex;
    };

    for (let x = 0; x < width; x++) {
      enqueue(x);
      enqueue((height - 1) * width + x);
    }
    for (let y = 1; y < height - 1; y++) {
      enqueue(y * width);
      enqueue(y * width + width - 1);
    }

    while (head < tail) {
      const current = queue[head++]!;
      const x = current % width;
      const y = Math.floor(current / width);
      if (x > 0) enqueue(current - 1);
      if (x + 1 < width) enqueue(current + 1);
      if (y > 0) enqueue(current - width);
      if (y + 1 < height) enqueue(current + width);
    }

    const removedRatio = tail / pixelCount;
    if (removedRatio < 0.03) {
      throw new BackgroundRemovalError(
        "Bu fotoğrafın arka planı karmaşık görünüyor. Yüksek kaliteli arka plan AI modeli şu anda kullanılamıyor.",
        422,
        "COMPLEX_BACKGROUND_REQUIRES_PROVIDER"
      );
    }
    if (removedRatio > 0.995) {
      throw new BackgroundRemovalError(
        "Fotoğrafta arka plandan ayrılabilen bir ürün bulunamadı. Daha kontrast bir fotoğraf deneyin.",
        422,
        "SUBJECT_NOT_FOUND"
      );
    }

    const hardMask = Buffer.alloc(pixelCount);
    for (let index = 0; index < pixelCount; index++) hardMask[index] = visited[index] ? 0 : 255;
    const softened = await sharp(hardMask, { raw: { width, height, channels: 1 } })
      .blur(1.2)
      .raw()
      .toBuffer({ resolveWithObject: true });

    for (let index = 0; index < pixelCount; index++) {
      const alphaOffset = index * channels + 3;
      const maskAlpha = softened.data[index * softened.info.channels]!;
      data[alphaOffset] = Math.min(data[alphaOffset]!, maskAlpha);
    }

    const output = await sharp(data, { raw: { width, height, channels: 4 } })
      .png({ compressionLevel: 9 })
      .toBuffer();
    return {
      buffer: output,
      mode: "local-basic",
      qualityNotice: "Temel silme modu düz ve tek renkli arka planlar için optimize edilmiştir."
    };
  }
}

/**
 * V28: sağlayıcı kesimini kullanıcıya göstermeden önce doğrular. Geçmezse sonuç
 * yayımlanmaz; kullanıcıdan daha iyi bir fotoğraf istenir (kredi düşülmez).
 * Ayrı parçalı ürünlere (bir çift ayakkabı, saplı çanta) izin verir; yalnızca
 * tamamen boş, aşırı dolu veya paramparça maskeleri reddeder.
 */
async function assertCutoutQuality(png: Buffer) {
  const size = 512;
  const { data, info } = await sharp(png)
    .resize(size, size, { fit: "inside", withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const pixelCount = width * height;

  const solid = new Uint8Array(pixelCount);
  let foreground = 0;
  let borderOpaque = 0;
  let borderTotal = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      const opaque = data[index * channels + 3]! >= 128;
      if (opaque) {
        solid[index] = 1;
        foreground += 1;
      }
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        borderTotal += 1;
        if (opaque) borderOpaque += 1;
      }
    }
  }

  const foregroundRatio = foreground / pixelCount;
  if (foregroundRatio < 0.004) {
    throw new BackgroundRemovalError(
      "Fotoğrafta arka plandan ayrılabilen net bir ürün bulunamadı. Ürünü kadraja tam sığdıran, kontrastlı bir fotoğraf deneyin.",
      422,
      "CUTOUT_SUBJECT_NOT_FOUND"
    );
  }
  if (foregroundRatio > 0.93 || borderOpaque / Math.max(borderTotal, 1) > 0.4) {
    throw new BackgroundRemovalError(
      "Arka plan bu fotoğrafta güvenli biçimde ayrılamadı. Ürünün etrafında biraz boşluk bırakan bir fotoğraf deneyin.",
      422,
      "CUTOUT_BACKGROUND_NOT_REMOVED"
    );
  }

  const components = connectedComponentSizes(solid, width, height);
  components.sort((a, b) => b - a);
  const largest = components[0] ?? 0;
  const topTwo = largest + (components[1] ?? 0);
  if (largest / foreground < 0.25 || topTwo / foreground < 0.8) {
    throw new BackgroundRemovalError(
      "Ürün maskesi parçalı çıktı; ince sap, askı veya kenar ayrıntıları kaybolmuş olabilir. Daha net ve iyi aydınlatılmış bir fotoğraf deneyin.",
      422,
      "CUTOUT_MASK_FRAGMENTED"
    );
  }
}

function connectedComponentSizes(solid: Uint8Array, width: number, height: number): number[] {
  const labels = new Int32Array(width * height).fill(-1);
  const queue = new Int32Array(width * height);
  const sizes: number[] = [];
  for (let start = 0; start < solid.length; start += 1) {
    if (solid[start] !== 1 || labels[start] !== -1) continue;
    let head = 0;
    let tail = 0;
    labels[start] = sizes.length;
    queue[tail++] = start;
    while (head < tail) {
      const current = queue[head++]!;
      const x = current % width;
      const y = Math.floor(current / width);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const nextX = x + dx;
          const nextY = y + dy;
          if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) continue;
          const next = nextY * width + nextX;
          if (solid[next] !== 1 || labels[next] !== -1) continue;
          labels[next] = sizes.length;
          queue[tail++] = next;
        }
      }
    }
    sizes.push(tail);
  }
  return sizes;
}

function retainPrimaryForeground(mask: Buffer, width: number, height: number) {
  const labels = new Int32Array(width * height);
  labels.fill(-1);
  const queue = new Int32Array(width * height);
  const componentSizes: number[] = [];
  const threshold = 18;
  let component = 0;

  for (let start = 0; start < mask.length; start += 1) {
    if (labels[start] !== -1 || mask[start]! < threshold) continue;
    let head = 0;
    let tail = 0;
    labels[start] = component;
    queue[tail++] = start;
    while (head < tail) {
      const current = queue[head++]!;
      const x = current % width;
      const y = Math.floor(current / width);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const nextX = x + dx;
          const nextY = y + dy;
          if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) continue;
          const next = nextY * width + nextX;
          if (labels[next] !== -1 || mask[next]! < threshold) continue;
          labels[next] = component;
          queue[tail++] = next;
        }
      }
    }
    componentSizes.push(tail);
    component += 1;
  }

  if (componentSizes.length <= 1) return;
  const largest = Math.max(...componentSizes);
  const minimumKeptSize = Math.max(48, Math.floor(largest * 0.18));
  for (let index = 0; index < mask.length; index += 1) {
    const label = labels[index]!;
    if (label < 0 || componentSizes[label]! < minimumKeptSize) mask[index] = 0;
  }
}

function standardDeviation(values: number[]) {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.sqrt(values.reduce((sum, value) => sum + ((value - mean) ** 2), 0) / values.length);
}

function providerConnectionError(error: unknown, provider: string) {
  return new BackgroundRemovalError(
    error instanceof Error && error.name === "TimeoutError"
      ? `${provider} arka plan servisi zaman aşımına uğradı. Tekrar deneyin.`
      : `${provider} arka plan servisine ulaşılamadı. Tekrar deneyin.`,
    502,
    "BACKGROUND_PROVIDER_UNAVAILABLE"
  );
}

async function providerResponseError(response: Response, provider: string) {
  const authFailure = response.status === 401 || response.status === 403;
  const quotaFailure = response.status === 402 || response.status === 429;
  return new BackgroundRemovalError(
    authFailure
      ? `${provider} arka plan servisi anahtarı geçersiz veya yetkisiz.`
      : quotaFailure
        ? `${provider} bakiyesi veya kullanım limiti yetersiz.`
        : `${provider} arka plan servisi isteği tamamlayamadı (${response.status}).`,
    authFailure || quotaFailure ? 503 : 502,
    authFailure ? "BACKGROUND_PROVIDER_AUTH_FAILED" : quotaFailure ? "BACKGROUND_PROVIDER_QUOTA_EXCEEDED" : "BACKGROUND_PROVIDER_FAILED"
  );
}

function estimateBackground(data: Buffer, width: number, height: number, channels: number) {
  const samples: Array<{ r: number; g: number; b: number }> = [];
  const patch = Math.max(4, Math.min(24, Math.floor(Math.min(width, height) * 0.04)));
  const addPatch = (startX: number, startY: number) => {
    for (let y = startY; y < startY + patch; y += 2) {
      for (let x = startX; x < startX + patch; x += 2) {
        const offset = (y * width + x) * channels;
        samples.push({ r: data[offset]!, g: data[offset + 1]!, b: data[offset + 2]! });
      }
    }
  };
  addPatch(0, 0);
  addPatch(width - patch, 0);
  addPatch(0, height - patch);
  addPatch(width - patch, height - patch);
  const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
  return {
    r: median(samples.map((sample) => sample.r)),
    g: median(samples.map((sample) => sample.g)),
    b: median(samples.map((sample) => sample.b))
  };
}
