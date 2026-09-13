/**
 * V05: sürümlü, tahmini sağlayıcı fiyat tablosu — PLAN.md "Maliyet notları ve kaynaklar —
 * 2026-09-06" bölümündeki rakamlarla eşleşir (planlama hesabı: çıktı 1024×1024, kaynak başına
 * en fazla 1 MP, standart liste fiyatı; vergi/kur/tekrar dahil değil).
 *
 * Bu, ATOMİK REZERVASYON için üst-sınır tahminidir — sağlayıcının gerçek faturası küçük
 * farklarla değişebilir. `image-service.ts` üretim tamamlandıktan sonra gerçek deneme sayısına
 * göre `Store.settleBudget`/`releaseBudget` ile uzlaştırır.
 */
export const PRICING_VERSION = "2026-09-07";

/**
 * V31: bütün üretken fotoğraf modları gpt-image-2'de birleşti (FLUX/BFL ve Azure MAI
 * kaldırıldı). Ölçülmüş liste fiyatı henüz yok — V05 bütçe kapağı için temkinli bir
 * üst-sınır sabiti kullanılır (bütçeyi olduğundan az göstermemek için yüksek tahmin).
 */
export const GPT_IMAGE_2_ESTIMATED_USD = 0.06;

/**
 * GPT-Image-2 low, 1024x1024 beyaz-fon edit'i. 2026-09-08 gerçek QA çağrısı
 * 1,196 input + 196 output token ile yaklaşık $0.015 tuttu; bütçe rezervasyonu
 * kur/yuvarlama değil sağlayıcı sapmalarını karşılamak için $0.02 üst sınır kullanır.
 */
export const GPT_IMAGE_2_LOW_BACKGROUND_ESTIMATED_USD = 0.02;

/** gpt-4.1-mini: 1M input $0.40 / output $1.60 (OpenAI liste fiyatı). */
export function estimateOpenAiCostUsd(estimatedInputTokens: number, estimatedOutputTokens: number): number {
  return round5((estimatedInputTokens / 1_000_000) * 0.40 + (estimatedOutputTokens / 1_000_000) * 1.60);
}

/**
 * Madde 6: `/api/copy/generate` (CopyService, metin üretimi) tek başına ücretsiz
 * ve kredi düşülmeden çağrılabiliyordu, günlük bütçe rezervasyonu da yoktu —
 * her ücretli görsel üretiminde olduğu gibi burada da atomik rezervasyon
 * kullanılsın diye temkinli bir üst-sınır (800 girdi + 300 çıktı token) tahmini.
 */
export const COPY_GENERATION_ESTIMATED_USD = estimateOpenAiCostUsd(800, 300);

function round5(value: number) {
  return Math.round(value * 100_000) / 100_000;
}
