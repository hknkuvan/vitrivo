import sharp from "sharp";
import type { AppConfig } from "../config.js";

export type BackgroundRemovalMode = "photoroom" | "local-basic";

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
    if (this.config.BACKGROUND_REMOVAL_MODE === "photoroom") return "photoroom";
    return this.config.PHOTOROOM_API_KEY ? "photoroom" : "local-basic";
  }

  async remove(input: Buffer, filename: string): Promise<BackgroundRemovalResult> {
    const mode = this.activeMode();
    if (mode === "photoroom") return this.removeWithPhotoRoom(input, filename);
    return this.removeLocally(input);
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
        "Bu fotoğrafın arka planı karmaşık görünüyor. Temel mod için ürünü düz, tek renkli bir fon önünde çekin veya PhotoRoom API anahtarı ekleyin.",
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
