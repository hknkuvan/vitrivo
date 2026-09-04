import sharp from "sharp";

export type ImageQualitySeverity = "warning" | "critical";
export type ImageQualityGrade = "good" | "usable" | "retake";

export type ImageQualityIssue = {
  code: "LOW_RESOLUTION" | "VERY_LOW_RESOLUTION" | "TOO_DARK" | "TOO_BRIGHT" | "BLURRY" | "LOW_CONTRAST";
  severity: ImageQualitySeverity;
  message: string;
};

export type ImageQualityReport = {
  grade: ImageQualityGrade;
  score: number;
  width: number;
  height: number;
  brightness: number;
  contrast: number;
  blurScore: number;
  enhanced: boolean;
  issues: ImageQualityIssue[];
};

export class ImageQualityService {
  async analyze(input: Buffer): Promise<ImageQualityReport> {
    const metadata = await sharp(input).metadata();
    if (!metadata.width || !metadata.height) throw new Error("Görsel boyutları okunamadı.");

    const { data, info } = await sharp(input)
      .rotate()
      .flatten({ background: "white" })
      .resize(256, 256, { fit: "inside", withoutEnlargement: false })
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true });

    let sum = 0;
    for (const value of data) sum += value;
    const brightness = sum / data.length;
    let squaredDistance = 0;
    for (const value of data) squaredDistance += (value - brightness) ** 2;
    const contrast = Math.sqrt(squaredDistance / data.length);
    const blurScore = laplacianVariance(data, info.width, info.height);
    const issues: ImageQualityIssue[] = [];
    let score = 100;
    const shortestSide = Math.min(metadata.width, metadata.height);

    if (shortestSide < 512) {
      issues.push({ code: "VERY_LOW_RESOLUTION", severity: "critical", message: "Fotoğraf çözünürlüğü çok düşük. Ürünü daha yakından ve en az 768 px çözünürlükte çekin." });
      score -= 40;
    } else if (shortestSide < 900) {
      issues.push({ code: "LOW_RESOLUTION", severity: "warning", message: "Fotoğraf çözünürlüğü düşük; küçük yazı ve ürün detayları yumuşayabilir." });
      score -= 15;
    }

    if (brightness < 38) {
      issues.push({ code: "TOO_DARK", severity: "critical", message: "Fotoğraf çok karanlık. Ürünü pencereye dönük veya daha güçlü ışıkta yeniden çekin." });
      score -= 35;
    } else if (brightness < 68) {
      issues.push({ code: "TOO_DARK", severity: "warning", message: "Fotoğraf karanlık; ürün rengi ve dokusu doğru görünmeyebilir." });
      score -= 18;
    } else if (brightness > 244 && contrast < 18) {
      issues.push({ code: "TOO_BRIGHT", severity: "critical", message: "Fotoğraf aşırı aydınlık ve ürün detayları seçilemiyor. Pozlamayı azaltıp yeniden çekin." });
      score -= 35;
    } else if (brightness > 228 && contrast < 28) {
      issues.push({ code: "TOO_BRIGHT", severity: "warning", message: "Fotoğraf fazla aydınlık; açık renkli ürün detayları kaybolabilir." });
      score -= 15;
    }

    if (blurScore < 12) {
      issues.push({ code: "BLURRY", severity: "critical", message: "Fotoğraf belirgin biçimde bulanık. Telefonu sabit tutup ürüne dokunarak yeniden odaklayın." });
      score -= 40;
    } else if (blurScore < 32) {
      issues.push({ code: "BLURRY", severity: "warning", message: "Fotoğraf biraz bulanık; logo ve ince detaylar bozulabilir." });
      score -= 18;
    }

    if (contrast < 14 && !issues.some((issue) => issue.code === "TOO_DARK" || issue.code === "TOO_BRIGHT")) {
      issues.push({ code: "LOW_CONTRAST", severity: "warning", message: "Ürün arka plandan yeterince ayrışmıyor. Daha sade ve zıt renkli bir fon deneyin." });
      score -= 12;
    }

    const boundedScore = Math.max(0, score);
    const grade: ImageQualityGrade = issues.some((issue) => issue.severity === "critical")
      ? "retake"
      : boundedScore < 78
        ? "usable"
        : "good";
    return {
      grade,
      score: boundedScore,
      width: metadata.width,
      height: metadata.height,
      brightness: round(brightness),
      contrast: round(contrast),
      blurScore: round(blurScore),
      enhanced: false,
      issues
    };
  }

  async enhance(input: Buffer, report: ImageQualityReport) {
    const metadata = await sharp(input).metadata();
    // AI providers receive at most 1024 px references and cutouts are capped at
    // 2048 px. Keeping a 12–25 MP original in R2 only increases upload, download,
    // decode memory and latency without improving the generated result.
    let pipeline = sharp(input)
      .rotate()
      .resize({ width: 2560, height: 2560, fit: "inside", withoutEnlargement: true })
      .toColourspace("srgb");
    let enhanced = false;

    if (report.grade !== "retake" && !metadata.hasAlpha) {
      if (report.brightness < 105) {
        pipeline = pipeline.linear(1.04, 5);
        enhanced = true;
      } else if (report.brightness > 205) {
        pipeline = pipeline.linear(0.98, -2);
        enhanced = true;
      }
      if (report.blurScore >= 32 && report.blurScore < 150) {
        pipeline = pipeline.sharpen({ sigma: 0.45 });
        enhanced = true;
      }
    }

    const buffer = metadata.hasAlpha
      ? await pipeline.png({ compressionLevel: 8 }).toBuffer()
      : await pipeline.jpeg({ quality: 92, chromaSubsampling: "4:4:4" }).toBuffer();
    return { buffer, extension: metadata.hasAlpha ? "png" : "jpg", contentType: metadata.hasAlpha ? "image/png" : "image/jpeg", enhanced };
  }
}

function laplacianVariance(data: Buffer, width: number, height: number) {
  if (width < 3 || height < 3) return 0;
  let count = 0;
  let sum = 0;
  let sumSquares = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const index = y * width + x;
      const laplacian = data[index - width]! + data[index - 1]! - (4 * data[index]!) + data[index + 1]! + data[index + width]!;
      sum += laplacian;
      sumSquares += laplacian * laplacian;
      count += 1;
    }
  }
  const mean = sum / count;
  return Math.max(0, (sumSquares / count) - (mean * mean));
}

function round(value: number) {
  return Math.round(value * 10) / 10;
}
