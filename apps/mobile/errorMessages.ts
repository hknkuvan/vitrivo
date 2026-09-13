import { l } from './localization';

const messages: Record<string, [string, string]> = {
  INVALID_REQUEST: ['Gönderilen bilgiler geçersiz. Alanları kontrol edip tekrar deneyin.', 'The submitted information is invalid. Check the fields and try again.'],
  UNAUTHORIZED: ['Oturumunuz sona erdi. Lütfen yeniden giriş yapın.', 'Your session has expired. Please sign in again.'],
  EMAIL_NOT_VERIFIED: ['Devam etmek için e-posta adresinizi doğrulayın.', 'Verify your email address to continue.'],
  INSUFFICIENT_CREDITS: ['Bu işlem için yeterli krediniz yok.', 'You do not have enough credits for this job.'],
  RATE_LIMITED: ['Çok fazla istek gönderildi. Lütfen biraz bekleyip tekrar deneyin.', 'Too many requests were sent. Please wait a moment and try again.'],
  DAILY_AI_LIMIT: ['Bugünkü üretim sınırına ulaşıldı. Daha sonra tekrar deneyin.', 'Today’s generation limit has been reached. Please try again later.'],
  AI_CAPACITY_REACHED: ['Görsel üretim kapasitesi şu anda dolu. Lütfen daha sonra tekrar deneyin.', 'Image generation capacity is currently full. Please try again later.'],
  AI_BUDGET_EXCEEDED: ['Görsel üretim hizmeti geçici olarak kullanılamıyor.', 'Image generation is temporarily unavailable.'],
  IDEMPOTENT_IN_PROGRESS: ['Aynı işlem zaten hazırlanıyor.', 'The same job is already being prepared.'],
  ANGLE_REFERENCES_REQUIRED: ['Bu açı için ürünün farklı açılardan en az iki fotoğrafı gerekir.', 'This angle requires at least two photos of the same product from different views.'],
  INVALID_PERSPECTIVE_POINTS: ['Perspektif noktaları geçersiz. Seçimi yeniden yapın.', 'The perspective points are invalid. Please select them again.'],
  PROFESSIONAL_DISABLED: ['Profesyonel çekim şu anda geçici olarak kullanılamıyor.', 'Professional reshoot is temporarily unavailable.'],
  IMAGE_PROVIDER_NOT_CONFIGURED: ['Görsel üretim hizmeti şu anda kullanılamıyor.', 'Image generation is currently unavailable.'],
  IMAGE_PROVIDER_AUTH_FAILED: ['Görsel üretim hizmetine bağlanılamadı. Lütfen daha sonra tekrar deneyin.', 'Could not connect to the image service. Please try again later.'],
  IMAGE_PROVIDER_QUOTA_EXCEEDED: ['Görsel üretim hizmetinin kullanım sınırına ulaşıldı.', 'The image service usage limit has been reached.'],
  IMAGE_PROVIDER_FAILED: ['Görsel üretim hizmeti geçici olarak yanıt vermiyor.', 'The image service is temporarily unavailable.'],
  VISUALIZATION_PROVIDER_NOT_CONFIGURED: ['Bu önizleme modu şu anda kullanılamıyor.', 'This preview mode is currently unavailable.'],
  BACKGROUND_PROVIDER_NOT_CONFIGURED: ['Şeffaf arka plan hizmeti şu anda kullanılamıyor.', 'Transparent background removal is currently unavailable.'],
  BACKGROUND_PROVIDER_AUTH_FAILED: ['Arka plan hizmetine bağlanılamadı. Lütfen daha sonra tekrar deneyin.', 'Could not connect to the background service. Please try again later.'],
  BACKGROUND_PROVIDER_QUOTA_EXCEEDED: ['Arka plan hizmetinin kullanım sınırına ulaşıldı.', 'The background service usage limit has been reached.'],
  BACKGROUND_PROVIDER_UNAVAILABLE: ['Arka plan hizmeti geçici olarak yanıt vermiyor.', 'The background service is temporarily unavailable.'],
  BACKGROUND_REMOVAL_FAILED: ['Arka plan güvenilir biçimde ayrılamadı. Daha net bir fotoğraf deneyin.', 'The background could not be removed reliably. Try a clearer photo.'],
  IDENTITY_VALIDATION_FAILED: ['Sonuç ürünü yeterince koruyamadı. Görsel gösterilmedi ve kredi iade edildi.', 'The result did not preserve the product well enough. It was hidden and your credit was refunded.'],
  IMAGE_JOB_FAILED: ['Görsel hazırlanamadı. Kullanılan kredi otomatik iade edildi.', 'The image could not be prepared. The used credit was automatically refunded.'],
  SALES_PACK_HERO_FAILED: ['Satış paketinin ana görseli hazırlanamadı. Krediniz otomatik iade edildi.', 'The sales pack hero image could not be prepared. Your credits were automatically refunded.'],
  UNEXPECTED_SERVER_ERROR: ['Beklenmeyen bir sunucu hatası oluştu. Lütfen tekrar deneyin.', 'An unexpected server error occurred. Please try again.'],
  SOCIAL_EMAIL_REQUIRED: ['Giriş sağlayıcısından e-posta adresi alınamadı.', 'The sign-in provider did not return an email address.'],
  SOCIAL_REAUTH_REQUIRED: ['Devam etmek için hesabınızla yeniden doğrulama yapın.', 'Verify with your account again to continue.'],
  // Madde 3: aşağıdaki kodlar sunucuda safeApiError() ile TR-sabit/redakte metne
  // eşleniyor (bkz. apps/api/src/app.ts), bu yüzden gerçek TR/EN ayrımı yalnız
  // burada, code üzerinden yapılabilir. Önceden bu kodlar map'te yoktu ve jenerik
  // "İşlem tamamlanamadı" mesajına düşüyordu.
  INVALID_PROVIDER_OUTPUT: ['Arka plan servisi geçerli bir görsel döndürmedi. Lütfen tekrar deneyin.', 'The background service did not return a valid image. Please try again.'],
  BACKGROUND_PROVIDER_LOW_RESOLUTION: ['Arka plan servisi düşük çözünürlüklü bir önizleme döndürdü. Lütfen tekrar deneyin.', 'The background service returned a low-resolution preview. Please try again.'],
  COMPLEX_BACKGROUND_REQUIRES_PROVIDER: ['Bu fotoğrafın arka planı karmaşık görünüyor ve yüksek kaliteli arka plan AI modeli şu anda kullanılamıyor.', "This photo's background looks complex and the high-quality background AI is currently unavailable."],
  SUBJECT_NOT_FOUND: ['Fotoğrafta arka plandan ayrılabilen bir ürün bulunamadı. Daha kontrastlı bir fotoğraf deneyin.', 'No separable product was found in the photo. Try a photo with more contrast against the background.'],
  CUTOUT_SUBJECT_NOT_FOUND: ['Fotoğrafta net bir ürün bulunamadı. Ürünü tam kadraja alan, kontrastlı bir fotoğraf deneyin.', 'No clear product was found in the photo. Use a contrasting photo with the product fully in frame.'],
  CUTOUT_BACKGROUND_NOT_REMOVED: ['Arka plan bu fotoğraftan güvenli biçimde ayrılamadı. Ürünün etrafında biraz boşluk bırakan bir fotoğraf deneyin.', 'The background could not be safely removed from this photo. Try a photo with a little space around the product.'],
  CUTOUT_MASK_FRAGMENTED: ['Ürün maskesi parçalı çıktı; ince sap veya kenar detayları kaybolmuş olabilir. Daha net, iyi aydınlatılmış bir fotoğraf deneyin.', 'The product mask came out fragmented; thin straps or edge details may be missing. Try a clearer, well-lit photo.'],
  INVALID_CONTEXT_ASPECT_RATIO: ['Yerleştirme fotoğrafının en-boy oranı çok uzun. Daha kare bir kadraj deneyin.', 'The placement photo aspect ratio is too elongated. Try a more square framing.'],
  PROFESSIONAL_RESHOOT_PROVIDER_NOT_CONFIGURED: ['Profesyonel Yeniden Çekim şu anda kullanılamıyor.', 'Professional Reshoot is currently unavailable.'],
  CLOTHING_TRYON_PROVIDER_NOT_CONFIGURED: ['Kıyafet deneme (beta) şu anda kullanılamıyor.', 'Clothing try-on (beta) is currently unavailable.'],
  PLACEMENT_PROVIDER_NOT_CONFIGURED: ['Bu yerleştirme önizlemesi şu anda kullanılamıyor.', 'This placement preview is currently unavailable.'],
  IMAGE_PROVIDER_UNAVAILABLE: ['Görsel üretim hizmetine ulaşılamadı. Lütfen tekrar deneyin.', 'Could not reach the image generation service. Please try again.'],
  INVALID_IMAGE_PROVIDER_OUTPUT: ['Görsel sağlayıcısı geçerli bir görsel döndürmedi. Lütfen tekrar deneyin.', 'The image provider did not return a valid image. Please try again.'],
  SOCIAL_IDENTITY_INVALID: ['Oturum bilginiz doğrulanamadı. Lütfen tekrar giriş yapın.', 'Your sign-in could not be verified. Please sign in again.'],
  SOCIAL_IDENTITY_LINK_FAILED: ['Sosyal hesap bağlantısı tamamlanamadı. Lütfen tekrar deneyin.', 'The social account link could not be completed. Please try again.'],
  SOCIAL_NONCE_MISMATCH: ['Oturum doğrulaması eşleşmedi. Lütfen tekrar giriş yapın.', 'The sign-in verification did not match. Please sign in again.'],
  APPLE_AUTH_NOT_CONFIGURED: ['Apple ile giriş şu anda kullanılamıyor.', 'Sign in with Apple is currently unavailable.'],
  GOOGLE_AUTH_NOT_CONFIGURED: ['Google ile giriş şu anda kullanılamıyor.', 'Sign in with Google is currently unavailable.'],
  IAP_NOT_CONFIGURED: ['Satın alma servisi şu anda kullanılamıyor.', 'The purchase service is currently unavailable.'],
  INVALID_APPLE_TRANSACTION: ['Apple satın alma bilgisi doğrulanamadı.', 'The Apple purchase could not be verified.'],
  UNKNOWN_IAP_PRODUCT: ['Bilinmeyen bir kredi paketi seçildi.', 'An unknown credit package was selected.'],
  REVOKED_APPLE_TRANSACTION: ['Bu satın alma Apple tarafından iade edilmiş.', 'This purchase was refunded by Apple.'],
  IAP_ACCOUNT_MISMATCH: ['Bu satın alma başka bir hesaba ait.', 'This purchase belongs to a different account.'],
  INVALID_APPLE_NOTIFICATION: ['Apple bildirimi doğrulanamadı.', 'The Apple notification could not be verified.'],
};

export class VitrivoApiError extends Error {
  constructor(readonly code: string, readonly status: number, fallback?: string, isLocalized?: boolean) {
    // Madde 3: `isLocalized` yalnız sunucunun `pick(language, tr, en)` ile istek dilinde
    // seçtiği InputGateError metinleri için true gelir (bkz. app.ts `localized: true`).
    // Diğer tüm yollarda sunucu güvenlik gereği TR-sabit/redakte metin döner
    // (`safeApiError()`), bu yüzden fallback'e güvenmek yanlış olur — code tabanlı
    // yerelleştirme kullanılır.
    super(isLocalized && fallback ? fallback : localizeErrorCode(code, fallback));
    this.name = 'VitrivoApiError';
  }
}

export function localizeErrorCode(code?: string, _legacyFallback?: string) {
  if (code?.startsWith('INPUT_QUALITY_')) return l('Fotoğraf kalite kontrolünden geçmedi. Daha net ve iyi aydınlatılmış bir fotoğraf kullanın.', 'The photo did not pass the quality check. Use a clearer, well-lit photo.');
  if (code?.startsWith('INPUT_')) return l('Seçilen moda uygun bir fotoğraf yükleyin ve hedef alanı kontrol edin.', 'Upload a photo suitable for this mode and check the target area.');
  if (code?.startsWith('SCENE_')) return l('Sahne şu anda hazırlanamadı. Lütfen tekrar deneyin.', 'The scene could not be prepared right now. Please try again.');
  const pair = code ? messages[code] : undefined;
  if (pair) return l(pair[0], pair[1]);
  // Madde 3: app.ts modeGate reddinde `${mode.toUpperCase()}_DISABLED` biçiminde
  // dinamik kod üretiyor (örn. CLOTHING_TRYON_DISABLED) — tek tek eklemek yerine
  // jenerik ama anlamlı bir mesajla yakala.
  if (code?.endsWith('_DISABLED')) return l('Bu özellik şu anda geçici olarak kapalı. Lütfen daha sonra tekrar deneyin.', 'This feature is temporarily turned off. Please try again later.');
  return l('İşlem tamamlanamadı. Lütfen tekrar deneyin.', 'The operation could not be completed. Please try again.');
}
