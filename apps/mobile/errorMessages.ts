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
};

export class VitrivoApiError extends Error {
  constructor(readonly code: string, readonly status: number, fallback?: string) {
    super(localizeErrorCode(code, fallback));
    this.name = 'VitrivoApiError';
  }
}

export function localizeErrorCode(code?: string, _legacyFallback?: string) {
  if (code?.startsWith('INPUT_QUALITY_')) return l('Fotoğraf kalite kontrolünden geçmedi. Daha net ve iyi aydınlatılmış bir fotoğraf kullanın.', 'The photo did not pass the quality check. Use a clearer, well-lit photo.');
  if (code?.startsWith('INPUT_')) return l('Seçilen moda uygun bir fotoğraf yükleyin ve hedef alanı kontrol edin.', 'Upload a photo suitable for this mode and check the target area.');
  if (code?.startsWith('SCENE_')) return l('Sahne şu anda hazırlanamadı. Lütfen tekrar deneyin.', 'The scene could not be prepared right now. Please try again.');
  const pair = code ? messages[code] : undefined;
  return pair ? l(pair[0], pair[1]) : l('İşlem tamamlanamadı. Lütfen tekrar deneyin.', 'The operation could not be completed. Please try again.');
}
