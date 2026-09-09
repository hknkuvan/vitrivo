/**
 * Q08: worker loglarındaki `job_telemetry` satırlarından mod başına rapor üretir.
 * Kullanım: npm run qa:report -- path/to/worker-logs.jsonl
 */
import { readFileSync } from "node:fs";

const file = process.argv[2];
if (!file) {
  console.error("Kullanım: npm run qa:report -- <telemetry.jsonl>");
  process.exit(1);
}

type Row = {
  event: string; kind: string; status: string; route: string | null;
  prompt_version: string; attempts: number; credit_cost: number; credit_refunded: boolean;
  error_code: string | null; total_ms: number | null; worker_ms: number;
};

const rows: Row[] = [];
for (const line of readFileSync(file, "utf8").split("\n")) {
  const start = line.indexOf("{");
  if (start < 0) continue;
  try {
    const parsed = JSON.parse(line.slice(start)) as Row;
    if (parsed?.event === "job_telemetry") rows.push(parsed);
  } catch { /* telemetri olmayan satır */ }
}

if (rows.length === 0) {
  console.log("job_telemetry satırı bulunamadı.");
  process.exit(0);
}

const percentile = (values: number[], p: number) => {
  if (values.length === 0) return "-";
  const sorted = [...values].sort((a, b) => a - b);
  return String(sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]);
};

const byRoute = new Map<string, Row[]>();
for (const row of rows) {
  const key = row.route ?? row.kind;
  const bucket = byRoute.get(key) ?? [];
  bucket.push(row);
  byRoute.set(key, bucket);
}

console.log(`QA telemetri raporu — ${rows.length} iş, ${byRoute.size} rota\n`);
console.log("rota/mod | iş | tamamlandı | başarısız | iade | p50 ms | p95 ms | prompt sürümü");
console.log("-".repeat(90));
for (const [key, group] of [...byRoute.entries()].sort()) {
  const completed = group.filter((row) => row.status === "completed").length;
  const failed = group.filter((row) => row.status === "failed").length;
  const refunded = group.filter((row) => row.credit_refunded).length;
  const durations = group.map((row) => row.total_ms ?? row.worker_ms).filter((value): value is number => Number.isFinite(value));
  console.log(`${key} | ${group.length} | ${completed} | ${failed} | ${refunded} | ${percentile(durations, 50)} | ${percentile(durations, 95)} | ${group[0]?.prompt_version ?? "-"}`);
}
console.log(
  "\nNot: gerçek USD/kabul edilen çıktı ve insan-kabul oranı bu rapordan çıkmaz — " +
  "onlar Hakan onaylı ücretli koşu + kör insan değerlendirmesi gerektirir (bkz. qa/README.md)."
);
