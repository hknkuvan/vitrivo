import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { ImageQualityService } from "../src/services/image-quality-service.js";

const service = new ImageQualityService();

describe("ImageQualityService", () => {
  it("net ve yeterli çözünürlükte ürünü kabul eder", async () => {
    const image = await sharp({ create: { width: 1200, height: 1200, channels: 3, background: "#eeeeee" } })
      .composite([{ input: Buffer.from('<svg width="700" height="800"><rect x="20" y="20" width="660" height="760" rx="45" fill="#293b8f"/><text x="160" y="420" font-size="120" fill="white">VITRIVO</text></svg>'), left: 250, top: 200 }])
      .png()
      .toBuffer();

    const report = await service.analyze(image);

    expect(report.grade).toBe("good");
    expect(report.issues).toHaveLength(0);
    expect(report.width).toBe(1200);
  });

  it("çok karanlık fotoğrafı yeniden çekilmesi için işaretler", async () => {
    const image = await sharp({ create: { width: 1200, height: 1200, channels: 3, background: "#090909" } }).png().toBuffer();

    const report = await service.analyze(image);

    expect(report.grade).toBe("retake");
    expect(report.issues.map((issue) => issue.code)).toContain("TOO_DARK");
  });

  it("düşük çözünürlüklü fotoğrafı yeniden çekilmesi için işaretler", async () => {
    const image = await sharp({ create: { width: 320, height: 400, channels: 3, background: "#888888" } })
      .composite([{ input: Buffer.from('<svg width="200" height="250"><rect width="200" height="250" fill="#fff"/></svg>'), left: 60, top: 70 }])
      .png()
      .toBuffer();

    const report = await service.analyze(image);

    expect(report.grade).toBe("retake");
    expect(report.issues.map((issue) => issue.code)).toContain("VERY_LOW_RESOLUTION");
  });

  it("hafif karanlık kullanılabilir fotoğrafı kaydetmeden önce aydınlatır", async () => {
    const image = await sharp({ create: { width: 1200, height: 1200, channels: 3, background: "#555555" } })
      .composite([{ input: Buffer.from('<svg width="700" height="800"><rect width="700" height="800" fill="#222"/><path d="M0 0L700 800M700 0L0 800" stroke="#bbb" stroke-width="20"/></svg>'), left: 250, top: 200 }])
      .jpeg()
      .toBuffer();
    const report = await service.analyze(image);
    const enhanced = await service.enhance(image, report);

    expect(report.grade).not.toBe("retake");
    expect(enhanced.enhanced).toBe(true);
    expect(enhanced.contentType).toBe("image/jpeg");
  });
});
