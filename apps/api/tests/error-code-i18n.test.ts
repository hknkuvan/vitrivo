import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Madde 3 (VITRIVO son tamamlama turu, 2026-09-13): "TR/EN tam tarama + eksik
 * anahtar testi". Bu dosya, apps/api'nin ürettiği hata kodlarının apps/mobile
 * tarafında gerçekten yerelleştirildiğini statik olarak doğrular; yeni bir hata
 * kodu eklenip mobile/errorMessages.ts güncellenmezse bu test kırılır.
 *
 * Kapsam dışı (bilerek):
 * - image-quality-service.ts kodları (LOW_RESOLUTION, TOO_DARK, ...) — bunlar
 *   errorMessages.ts'in `messages` tablosundan değil, lib.tsx'teki ayrı
 *   `qualityIssueMessage()` fonksiyonundan yerelleştirilir (doğrulandı, madde 3
 *   denetiminde elle kontrol edildi).
 * - InputGateError kodları (TRYON_NO_PERSON, CLOTHING_REGION_MISMATCH, ...) —
 *   bunlar statik bir tabloya ihtiyaç duymaz; sunucu `pick(language, tr, en)`
 *   ile isteğin dilinde gerçek metni üretir ve `{ ..., localized: true }` ile
 *   işaretler, mobil bunu code'a bakmadan doğrudan gösterir (bkz. ikinci test).
 */

function collectTsFiles(dir: string, exclude: Set<string> = new Set()): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (exclude.has(entry)) continue;
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) out.push(...collectTsFiles(full, exclude));
    else if (entry.endsWith(".ts") && !entry.endsWith(".test.ts")) out.push(full);
  }
  return out;
}

const CODE_ASSIGN_RE = /\b(?:code|errorCode|error_code)\s*[:=]\s*"([A-Z][A-Z0-9_]*)"/g;

/** `new ClassName(...)` çağrısındaki dengeli parantez içeriğinden BÜYÜK_HARF
 * literallerini çıkarır; bu sınıflarda kod her zaman bir konumsal string argümanı
 * (mesajdan sonra) olarak geçer. */
function extractPositionalCodes(src: string, className: string): string[] {
  const codes: string[] = [];
  const callRe = new RegExp(`new ${className}\\(`, "g");
  let m: RegExpExecArray | null;
  while ((m = callRe.exec(src))) {
    let depth = 0;
    let i = m.index + m[0].length - 1;
    const start = i;
    for (; i < src.length; i += 1) {
      if (src[i] === "(") depth += 1;
      else if (src[i] === ")") { depth -= 1; if (depth === 0) break; }
    }
    const callText = src.slice(start, i + 1);
    const literals = [...callText.matchAll(/"([A-Z][A-Z0-9_]*)"/g)].map((x) => x[1]);
    if (literals.length > 0) codes.push(literals[0]);
  }
  return codes;
}

const apiSrcDir = join(__dirname, "..", "src");
const errorMessagesPath = join(__dirname, "..", "..", "mobile", "errorMessages.ts");
const appTsPath = join(apiSrcDir, "app.ts");

describe("Madde 3 — TR/EN eksik anahtar testi", () => {
  it("apps/api'nin ürettiği statik hata kodlarının tamamı mobile/errorMessages.ts içinde karşılanıyor", () => {
    const files = collectTsFiles(apiSrcDir, new Set(["image-quality-service.ts"]));
    const codes = new Set<string>();
    for (const file of files) {
      const src = readFileSync(file, "utf8");
      for (const match of src.matchAll(CODE_ASSIGN_RE)) codes.add(match[1]);
      for (const className of ["BackgroundRemovalError", "SceneGenerationError", "SocialIdentityError", "AppleIapError"]) {
        for (const code of extractPositionalCodes(src, className)) codes.add(code);
      }
    }

    const errorMessagesSrc = readFileSync(errorMessagesPath, "utf8");
    const mapKeys = new Set([...errorMessagesSrc.matchAll(/^\s*([A-Z][A-Z0-9_]*):\s*\[/gm)].map((m) => m[1]));

    const uncovered = [...codes].filter((code) => {
      if (mapKeys.has(code)) return false;
      if (code.startsWith("INPUT_")) return false; // localizeErrorCode prefiks kuralı
      if (code.startsWith("SCENE_")) return false; // localizeErrorCode prefiks kuralı
      if (code.endsWith("_DISABLED")) return false; // dinamik `${mode}_DISABLED`, localizeErrorCode suffiks kuralı
      return true;
    });

    expect(
      uncovered,
      `Yeni/kapsanmayan hata kodları bulundu: ${uncovered.join(", ")}. apps/mobile/errorMessages.ts içindeki 'messages' tablosuna TR/EN çifti ekleyin (veya localizeErrorCode'a uygun bir prefiks/suffiks kuralı ekleyin).`,
    ).toEqual([]);
  });

  it("InputGateError yanıtları mobilin code'a bakmadan güvenebileceği `localized: true` bayrağını taşıyor", () => {
    const appSrc = readFileSync(appTsPath, "utf8");
    const match = appSrc.match(/if \(error instanceof InputGateError\) \{[\s\S]{0,800}?\n\s*\}/);
    expect(match, "InputGateError yakalama bloğu app.ts içinde bulunamadı").toBeTruthy();
    expect(match![0]).toContain("localized: true");
    expect(match![0]).toContain("error: error.message");
  });
});
