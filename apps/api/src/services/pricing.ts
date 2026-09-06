/**
 * V05: sürümlü, tahmini sağlayıcı fiyat tablosu — PLAN.md "Maliyet notları ve kaynaklar —
 * 2026-09-06" bölümündeki rakamlarla eşleşir (planlama hesabı: çıktı 1024×1024, kaynak başına
 * en fazla 1 MP, standart liste fiyatı; vergi/kur/tekrar dahil değil).
 *
 * Bu, ATOMİK REZERVASYON için üst-sınır tahminidir — sağlayıcının gerçek faturası küçük
 * farklarla değişebilir. `image-service.ts` üretim tamamlandıktan sonra gerçek deneme sayısına
 * göre `Store.settleBudget`/`releaseBudget` ile uzlaştırır.
 */
export const PRICING_VERSION = "2026-09-06";

export type BflModel = "flux-2-klein-9b" | "flux-2-klein-4b" | "flux-2-pro" | "flux-2-klein-9b-preview" | "flux-2-pro-preview" | "flux-2-max" | "flux-2-flex";

export function estimateBflCostUsd(model: BflModel, referenceCount: number): number {
  const references = Math.max(1, referenceCount);
  if (model.startsWith("flux-2-klein-9b")) return round5(0.017 + Math.max(0, references - 1) * 0.002);
  if (model.startsWith("flux-2-klein-4b")) return round5(0.015 + Math.max(0, references - 1) * 0.001);
  if (model.startsWith("flux-2-pro")) return round5(0.045 + Math.max(0, references - 1) * 0.015);
  return 0.045; // flux-2-max/flex: Pro ile aynı sınıfta tahmin edilir, ölçüm gelince güncellenir.
}

export const FASHN_DIRECT_TRYON_USD = 0.075;

/**
 * "Kimliği Koru" ve "Profesyonel Yeniden Çekim" artık her koşulda gpt-image-2'ye zorlanıyor
 * (BFL/Azure'a sessiz fallback yok), ölçülmüş liste fiyatı henüz yok — V05 bütçe kapağı için
 * bilinen en yüksek BFL tahmininin (flux-2-pro ~$0.045) üzerinde temkinli bir sabit.
 */
export const GPT_IMAGE_2_ESTIMATED_USD = 0.06;

/** gpt-4.1-mini: 1M input $0.40 / output $1.60 (OpenAI liste fiyatı). */
export function estimateOpenAiCostUsd(estimatedInputTokens: number, estimatedOutputTokens: number): number {
  return round5((estimatedInputTokens / 1_000_000) * 0.40 + (estimatedOutputTokens / 1_000_000) * 1.60);
}

function round5(value: number) {
  return Math.round(value * 100_000) / 100_000;
}
