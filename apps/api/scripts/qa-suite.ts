/**
 * Q08: QA süiti. Varsayılan mod ÜCRETSİZDİR — yalnız manifesti ve sözleşme testlerinin
 * varlığını doğrular. Gerçek sağlayıcı koşusu `--live --max-usd=<N>` gerektirir ve bu
 * repoda kasıtlı olarak devre dışıdır (anahtarlar + Hakan onayıyla ayrıca yapılır).
 */
import { readdirSync } from "node:fs";
import path from "node:path";
import { QA_MANIFEST_VERSION, QA_MODES } from "../qa/manifest.js";

const args = process.argv.slice(2);
const live = args.includes("--live");
const maxUsdArg = args.find((value) => value.startsWith("--max-usd="));

if (live && !maxUsdArg) {
  console.error("HATA: --live için --max-usd=<N> zorunludur (Hakan onaylı USD üst limiti).");
  process.exit(1);
}
if (live) {
  console.error("HATA: gerçek API koşusu bu ortamda devre dışı. Anahtarlar ve Hakan onayıyla ayrıca çalıştırılır.");
  process.exit(1);
}

const testDir = path.resolve(process.cwd(), "tests");
const testFiles = new Set(readdirSync(testDir).filter((name) => name.endsWith(".test.ts")));

const COVERAGE: Record<string, string[]> = {
  Q01: ["background-contract.test.ts", "background-removal.test.ts"],
  Q02: ["input-gate.test.ts"],
  Q03: ["identity-preserved-composite.test.ts", "compose-identity-guard.test.ts"],
  Q04: ["professional-reference.test.ts", "professional-routing.test.ts"],
  Q05: ["clothing-tryon.test.ts"],
  Q06: ["placement-modes.test.ts"],
  Q07: ["sales-pack.test.ts"],
  Q08: ["qa-gates.test.ts"]
};

console.log(`QA süiti (mock + fixture) — manifest ${QA_MANIFEST_VERSION}`);
let ok = true;
for (const spec of QA_MODES) {
  const covering = COVERAGE[spec.covers] ?? [];
  const present = covering.filter((file) => testFiles.has(file));
  const status = present.length === covering.length && covering.length > 0 ? "PASS" : "EKSİK";
  if (status !== "PASS") ok = false;
  console.log(`  [${status}] ${spec.covers} ${spec.label} — gate önerisi: ${spec.recommendedGate}` +
    (spec.requiresLiveSamples ? " · genel açılış için 10 izinli örnek + kör QA gerekli" : "") +
    (present.length ? ` (${present.join(", ")})` : ` (beklenen: ${covering.join(", ")})`));
}
console.log(ok ? "\nTüm modların sözleşme testleri mevcut." : "\nBazı modların sözleşme testi eksik.");
process.exit(ok ? 0 : 1);
