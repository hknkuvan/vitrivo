/**
 * Q08: Q01–Q07 için sürümlü QA manifesti.
 *
 * KİŞİSEL / İZİNLİ GÖRSELLER GİT'E KONMAZ. Gerçek örnekler `apps/api/qa/samples/`
 * altına konur (`.gitignore`'da). Varsayılan QA yalnız sentetik fixture kullanır ve
 * ücretsizdir. Gerçek API koşusu: `npm run qa:suite -- --live --max-usd=<N>` (Hakan
 * onaylı USD üst limiti); bu komut anahtarlar ve onay olmadan başlamaz.
 *
 * Genel açılış eşiği (MODE_GATES = "on"): kör insan kabulü ≥ %90 ve gösterilen ağır
 * kimlik hatası = 0. Eşiği geçmeyen mod "beta"/"off" kalır.
 */
export const QA_MANIFEST_VERSION = "2026-09-08-q1";

export type QaModeSpec = {
  id: string;
  label: string;
  covers: string;
  scored: string[];
  contractChecks: string[];
  requiresLiveSamples: boolean;
  humanAcceptThreshold: number;
  recommendedGate: "on" | "beta" | "off";
};

export const QA_MODES: QaModeSpec[] = [
  {
    id: "background_white",
    label: "Beyaz Fon (Arka Planı Kaldır)",
    covers: "Q01",
    scored: ["arka plan saf #FFFFFF", "opak PNG", "ürün ölçek/konum korunması"],
    contractChecks: ["ai-white → gpt-image-2 low + background=opaque", "segmentasyon sağlayıcısı çağrılmaz"],
    requiresLiveSamples: true,
    humanAcceptThreshold: 0.9,
    recommendedGate: "on"
  },
  {
    id: "background_transparent",
    label: "Gerçek Şeffaf Arka Plan",
    covers: "Q01",
    scored: ["gerçek alfa", "maske kenarı", "ince sap/askı/parça korunması"],
    contractChecks: ["yalnız remove.bg/PhotoRoom", "sağlayıcı yoksa 503, kredi düşmez", "402/401/timeout → açık hata"],
    requiresLiveSamples: true,
    humanAcceptThreshold: 0.9,
    recommendedGate: "on"
  },
  {
    id: "input_gate",
    label: "Ortak giriş kalite + hedef-bölge kapısı",
    covers: "Q02",
    scored: ["kötü foto reddi", "yanlış yüzey/organ reddi", "kesik kadraj reddi"],
    contractChecks: ["reddedilen girdide sağlayıcı çağrısı 0 + kredi hareketi yok", "moda özel hata kodları"],
    requiresLiveSamples: false,
    humanAcceptThreshold: 0.9,
    recommendedGate: "on"
  },
  {
    id: "identity_preserved",
    label: "Kimliği Koru",
    covers: "Q03",
    scored: ["ürün pikselleri kaynakla aynı (OCR/logo/renk/geometri)", "zemin teması + gölge", "ikinci nesne yok"],
    contractChecks: ["üretken çağrıya ürün pikseli girmez", "kesim başarısız → hata/iade, generative fallback yok"],
    requiresLiveSamples: true,
    humanAcceptThreshold: 0.9,
    recommendedGate: "on"
  },
  {
    id: "professional_reshoot",
    label: "Profesyonel Yeniden Çekim",
    covers: "Q04",
    scored: ["logo/OCR", "siluet/parça sayısı", "renk", "malzeme", "perspektif"],
    contractChecks: ["tek/yakın-kopya referans → açı kilitli", "cam/logo kritik → Kimliği Koru'ya rota", "en fazla 2 ücretli üretim, sonra iade"],
    requiresLiveSamples: true,
    humanAcceptThreshold: 0.9,
    recommendedGate: "on"
  },
  {
    id: "clothing_try_on",
    label: "Kıyafet Deneme",
    covers: "Q05",
    scored: ["yüz/vücut/poz koruması", "kıyafet kesim/desen/logo", "anatomi (el/bacak)"],
    contractChecks: ["çoklu kişi / kişi yok / yanlış giysi tipi ücretli çağrıdan önce ret", "kişi=context / kıyafet=item", "Beta etiketi"],
    requiresLiveSamples: true,
    humanAcceptThreshold: 0.9,
    recommendedGate: "beta"
  },
  {
    id: "placement_jewelry",
    label: "Takı Deneme",
    covers: "Q06",
    scored: ["organ/anatomi", "parça/taş sayısı", "metal", "ölçek"],
    contractChecks: ["ankraj/organ prompt'a taşınır", "ölçü yoksa kesin sığma iddiası yok", "ankraj bölgesi dışı piksel-aynı"],
    requiresLiveSamples: true,
    humanAcceptThreshold: 0.9,
    recommendedGate: "on"
  },
  {
    id: "placement_home",
    label: "Ev & Yaşam",
    covers: "Q06",
    scored: ["ürün geometrisi", "ölçek", "düzlem/zemin uyumu", "çakışma yok"],
    contractChecks: ["zemin/duvar/masa tipi doğrulanır", "yüzer/kesişen yerleşim yasak", "oda piksel-aynı"],
    requiresLiveSamples: true,
    humanAcceptThreshold: 0.9,
    recommendedGate: "on"
  },
  {
    id: "placement_vehicle",
    label: "Araç",
    covers: "Q06",
    scored: ["gövde/model", "jant/far", "renk/trim", "lastik teması"],
    contractChecks: ["sürülebilir zemin doğrulanır", "kaynakta görünen yön korunur (yeni taraf uydurulmaz)"],
    requiresLiveSamples: true,
    humanAcceptThreshold: 0.9,
    recommendedGate: "on"
  },
  {
    id: "sales_pack",
    label: "Üçlü Satış Paketi",
    covers: "Q07",
    scored: ["3 çıktıda ürün tutarlılığı", "her aşamanın moda özel kabulü"],
    contractChecks: ["crash/restart sonrası tamamlanan aşama yeniden üretilmez", "çift kredi/yetim nesne yok", "kısmi teslim → deterministik kısmi iade (tek ledger)"],
    requiresLiveSamples: true,
    humanAcceptThreshold: 0.9,
    recommendedGate: "on"
  }
];
