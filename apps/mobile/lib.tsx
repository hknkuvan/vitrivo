import { Feather } from '@expo/vector-icons';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import * as Notifications from 'expo-notifications';
import { type ComponentProps } from 'react';
import { Animated, Pressable, type ImageSourcePropType } from 'react-native';
import { appLanguage, l } from './localization';
import { VitrivoApiError } from './errorMessages';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://vitrivo-api-production.up.railway.app';
export const TOKEN_KEY = 'vitrivo.access-token';
export const ACTIVE_JOB_KEY = 'vitrivo.active-job';
export const AI_CONSENT_KEY = 'vitrivo.ai-consent-v1';
export const ONBOARDING_KEY = 'vitrivo.onboarding-v1';
export const PUSH_TOKEN_KEY = 'vitrivo.push-token';

/** Photoroom tarzı ilk açılış anketi — yanıtlar yalnızca cihazda tutulur. */
export const getOnboardingSteps = (): { key: string; question: string; options: string[] }[] => [
  {
    key: 'source',
    question: l('Vitrivo’yu nereden duydunuz?', 'Where did you hear about Vitrivo?'),
    options: [
      l('Kulaktan kulağa', 'Word of mouth'),
      l('ChatGPT (veya YZ araçları)', 'ChatGPT (or AI tools)'),
      l('Biri benimle bir bağlantı paylaştı', 'Someone shared a link with me'),
      l('App Store', 'App Store'),
      l('Google araması', 'Google search'),
      l('Sosyal medya', 'Social media'),
    ],
  },
  {
    key: 'selling',
    question: l('Çevrim içi olarak fiziksel ürün satıyor musunuz?', 'Do you sell physical products online?'),
    options: [
      l('Evet, bu benim ana işim', 'Yes, it is my main business'),
      l('Evet, ara sıra ek iş olarak', 'Yes, occasionally as a side gig'),
      l('Hayır, çevrim içi ürün satmıyorum', 'No, I don’t sell online'),
    ],
  },
];
/** Görsellerin işlenmek üzere paylaşıldığı üçüncü taraf servisler (App Store 5.1.2(i) açıklaması). */
export const AI_PROVIDERS = ['OpenAI', 'remove.bg', 'Photoroom'] as const;
export const API_HOST = API_URL.replace(/^https?:\/\//, '').split(':')[0];
export const GOOGLE_SIGN_IN_ENABLED = Boolean(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID && process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
/** Resend domain doğrulanana kadar sunucu 503 döner; buton o zamana dek gizli. `EXPO_PUBLIC_PASSWORD_RESET_ENABLED=false` ile kapatılır. */
export const PASSWORD_RESET_ENABLED = process.env.EXPO_PUBLIC_PASSWORD_RESET_ENABLED !== 'false';


export type Screen = 'upload' | 'tools' | 'visualize' | 'scan' | 'scan-review' | 'package' | 'scene' | 'processing' | 'result' | 'account' | 'credits' | 'gallery' | 'batch' | 'camera-guide';
export const SCREEN_DEPTH: Record<Screen, number> = { upload: 0, tools: 1, visualize: 2, scan: 2, 'scan-review': 3, package: 4, scene: 5, processing: 7, result: 8, gallery: 1, account: 1, credits: 2, batch: 2, 'camera-guide': 2 };
export type AuthMode = 'login' | 'signup' | 'verify' | 'forgot' | 'reset';
export type SocialProvider = 'apple' | 'google';
export type AuthProfile = { id: string; email: string; has_password: boolean; providers: SocialProvider[] };
/** `/api/auth/signup` yanıtı. Doğrulama kapalıyken backend hazır bir oturum (`access_token`) döndürür. */
export type SignupResponse = { user?: { id: string; email: string; created_at?: string }; requires_email_verification: boolean; access_token?: string; token_type?: string; verification_token?: string };
export type PickedImage = { uri: string; fileName: string; mimeType: string; width: number; height: number };
export type QualityIssue = { code: string; severity: 'warning' | 'critical'; message: string };
export type QualityReport = { grade: 'good' | 'usable' | 'retake'; score: number; width: number; height: number; brightness: number; contrast: number; blurScore: number; enhanced: boolean; issues: QualityIssue[] };
export type PerspectivePoint = { x: number; y: number };
export type ProductRenderMode = 'background_white' | 'perspective';
export type PhotoToolIntent = 'studio' | 'remove_background' | 'white_background' | 'professional_reshoot';
export type AngleVariant = 'three_quarter_left' | 'high_angle' | 'close_up';
export type VisualizationMode = 'clothing' | 'jewelry' | 'home' | 'vehicle';
export type VisualizationSubtype = 'top' | 'bottom' | 'dress' | 'outerwear' | 'earring' | 'necklace' | 'bracelet' | 'ring' | 'seating' | 'table' | 'lighting' | 'rug' | 'wall_art' | 'decor' | 'car' | 'motorcycle' | 'bicycle' | 'other';
export type VisualizationOption = { id: VisualizationMode; title: string; description: string; icon: FeatherIconName; itemLabel: string; contextLabel: string; contextHint: string; subtypes: { id: VisualizationSubtype; label: string }[] };
export type Scene = { id: 'white_studio' | 'wood_table' | 'lifestyle_indoor' | 'outdoor'; title: string; description: string; image: ImageSourcePropType };
export type PackStageProgress = { key: 'hero' | 'scene_lifestyle' | 'scene_warm'; status: 'pending' | 'in_progress' | 'completed' | 'failed'; attempts: number; url?: string };
export type JobStatus = { id: string; status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled'; bg_removed_object_key?: string; bg_removed_url?: string; final_url?: string; thumbnail_url?: string; context_url?: string; result_object_key?: string; free_correction_suggested?: boolean; processing_mode?: string; quality_notice?: string; error?: string; error_code?: string; stages?: PackStageProgress[] };
export type ActiveJob = { stage: 'remove' | 'remove-only' | 'compose' | 'visualize' | 'sales-pack'; jobId: string; sceneId?: Scene['id']; renderMode?: ProductRenderMode; referenceObjectKeys?: string[]; productCategory?: ProductCategory; visualizationMode?: VisualizationMode; visualizationSubtype?: VisualizationSubtype };
export type ProductCategory = 'auto' | 'fashion' | 'cosmetics' | 'food' | 'jewelry' | 'home' | 'vehicle' | 'other';
export type PackageKind = 'quick_listing' | 'pro_reshoot' | 'complete_listing';
export type UploadedScanImage = PickedImage & { objectKey: string; quality: QualityReport };
export type ScanReport = { readiness: 'ready' | 'limited' | 'retake'; coverage_score: number; quality_score: number; fidelity_score: number; recommendations: string[]; packages: { id: PackageKind; title: string; credits: number; outputs: string[]; fidelity_mode: string }[] };
export type GalleryJob = { id: string; kind: string; status: string; scene_id?: string; final_url?: string; thumbnail_url?: string; result_object_key?: string; processing_mode?: string; quality_notice?: string; error?: string; error_code?: string; credit_cost: number; credit_refunded: boolean; created_at: string };
// V10: bağımsız kredi defteri kayıt türleri.
export type CreditHistoryItem = { id: string; type: 'purchase' | 'welcome' | 'admin_grant' | 'spend' | 'refund' | 'apple_refund'; amount: number; balance_after?: number | null; reference?: string | null; note?: string | null; created_at: string };
export type FeatherIconName = ComponentProps<typeof Feather>['name'];
export const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const DEFAULT_REQUEST_TIMEOUT_MS = 45_000;
const UPLOAD_REQUEST_TIMEOUT_MS = 120_000;
const MAX_UPLOAD_EDGE_PX = 2048;

/** Prepare camera/library images locally before sending them over the network. */
export async function prepareImageForUpload(image: PickedImage): Promise<PickedImage> {
  const context = ImageManipulator.manipulate(image.uri);
  const longestEdge = Math.max(image.width, image.height);
  if (longestEdge > MAX_UPLOAD_EDGE_PX) {
    if (image.width >= image.height) context.resize({ width: MAX_UPLOAD_EDGE_PX, height: null });
    else context.resize({ width: null, height: MAX_UPLOAD_EDGE_PX });
  }
  const rendered = await context.renderAsync();
  const preserveAlpha = image.mimeType.toLowerCase() === 'image/png';
  const saved = await rendered.saveAsync({
    format: preserveAlpha ? SaveFormat.PNG : SaveFormat.JPEG,
    compress: preserveAlpha ? 1 : 0.92,
  });
  const baseName = image.fileName.replace(/\.[^.]+$/, '') || `vitrivo-${Date.now()}`;
  return {
    uri: saved.uri,
    fileName: `${baseName}.${preserveAlpha ? 'png' : 'jpg'}`,
    mimeType: preserveAlpha ? 'image/png' : 'image/jpeg',
    width: saved.width,
    height: saved.height,
  };
}

export function qualityIssueMessage(issue: QualityIssue) {
  if (appLanguage === 'tr') return issue.message;
  const messages: Record<QualityIssue['code'], string> = {
    VERY_LOW_RESOLUTION: 'Photo resolution is very low. Move closer and use at least 768 px.',
    LOW_RESOLUTION: 'Photo resolution is low; small text and product details may look soft.',
    TOO_DARK: issue.severity === 'critical' ? 'The photo is too dark. Retake it with stronger front lighting.' : 'The photo is dark; product color and texture may not look accurate.',
    TOO_BRIGHT: issue.severity === 'critical' ? 'The photo is overexposed and product details are lost. Reduce exposure and retake it.' : 'The photo is too bright; details in light-colored products may be lost.',
    BLURRY: issue.severity === 'critical' ? 'The photo is noticeably blurry. Hold the phone steady, tap the product to focus, and retake it.' : 'The photo is slightly blurry; logos and fine details may be distorted.',
    LOW_CONTRAST: 'The product does not stand out from the background. Try a simpler background with a contrasting color.',
  };
  return messages[issue.code] ?? issue.message;
}

export const getAngleLabels = (): Record<AngleVariant, string> => ({ three_quarter_left: l('Sol 3/4 Açı', 'Left 3/4 Angle'), high_angle: l('Üstten Açı', 'High Angle'), close_up: l('Yakın Çekim', 'Close-up') });
export const getScanRoles = () => [l('Ön görünüş', 'Front view'), l('45° açı', '45° angle'), l('Logo / detay', 'Logo / detail')];
export const getCategories = (): { id: ProductCategory; label: string }[] => [{ id: 'auto', label: l('Otomatik', 'Auto') }, { id: 'fashion', label: l('Moda', 'Fashion') }, { id: 'cosmetics', label: l('Kozmetik', 'Cosmetics') }, { id: 'food', label: l('Gıda', 'Food') }, { id: 'jewelry', label: l('Takı', 'Jewelry') }, { id: 'home', label: l('Ev & Yaşam', 'Home & Living') }, { id: 'vehicle', label: l('Araç', 'Vehicle') }, { id: 'other', label: l('Diğer', 'Other') }];
/**
 * Q06: alt-türden türetilen yerleştirme hedefi. Serbest sürüklemeli seçici gelene kadar
 * geleneksel/güvenli varsayılanlar — backend bunu doğrular ve prompt'a taşır.
 */
export function placementTargetFor(mode: VisualizationMode, subtype: VisualizationSubtype) {
  if (mode === 'jewelry') {
    const anchorY = subtype === 'earring' ? 0.34 : subtype === 'necklace' ? 0.46 : subtype === 'ring' ? 0.62 : subtype === 'bracelet' ? 0.6 : 0.5;
    const body_part = subtype === 'earring' ? 'ear' : subtype === 'necklace' ? 'neck' : subtype === 'bracelet' ? 'wrist' : subtype === 'ring' ? 'finger' : undefined;
    return { region: { x: 0.32, y: Math.max(0, anchorY - 0.18), width: 0.36, height: 0.36 }, surface: 'body', anchor: { x: 0.5, y: anchorY }, ...(body_part ? { body_part } : {}) };
  }
  if (mode === 'home') {
    const surface = subtype === 'wall_art' ? 'wall' : subtype === 'table' || subtype === 'decor' || subtype === 'lighting' ? 'table' : 'floor';
    return { region: { x: 0.24, y: 0.36, width: 0.52, height: 0.5 }, surface };
  }
  if (mode === 'vehicle') {
    return { region: { x: 0.18, y: 0.4, width: 0.64, height: 0.5 }, surface: 'ground' };
  }
  return { region: { x: 0.28, y: 0.24, width: 0.44, height: 0.6 }, surface: 'body' };
}

export const getVisualizationOptions = (): VisualizationOption[] => [
  { id: 'clothing', icon: 'user', title: l('Kıyafet Deneme', 'Clothing Try-On'), description: l('Kıyafeti kendi fotoğrafınızda AI ile önizleyin (beta) — beden/ölçü garantisi değildir.', 'AI preview of a garment on your own photo (beta) — not a size or fit guarantee.'), itemLabel: l('Kıyafet fotoğrafı', 'Garment photo'), contextLabel: l('Kendi fotoğrafınız', 'Your photo'), contextHint: l('Tek kişi, doğal poz ve tercihen 2:3 tam boy/üç çeyrek fotoğraf kullanın; kollar ve giyilecek bölge kapanmasın. Kıyafeti temiz fonda, önü net ve askısız çekin.', 'Use one person in a natural 2:3 full-body or three-quarter photo; keep arms and the target area visible. Photograph the garment front-on, without a hanger, against a clean background.'), subtypes: [{ id: 'top', label: l('Üst', 'Top') }, { id: 'bottom', label: l('Alt', 'Bottom') }, { id: 'dress', label: l('Elbise', 'Dress') }, { id: 'outerwear', label: l('Dış giyim', 'Outerwear') }] },
  { id: 'jewelry', icon: 'circle', title: l('Takı Deneme', 'Jewelry Try-On'), description: l('Takıyı doğru ölçü ve bölgede üzerinizde görün.', 'Preview jewelry on the correct body area.'), itemLabel: l('Takı fotoğrafı', 'Jewelry photo'), contextLabel: l('Takılacak bölge', 'Target body area'), contextHint: l('Kulak, boyun, bilek veya el yakın ve net görünsün.', 'Show the ear, neck, wrist, or hand clearly and close-up.'), subtypes: [{ id: 'earring', label: l('Küpe', 'Earring') }, { id: 'necklace', label: l('Kolye', 'Necklace') }, { id: 'bracelet', label: l('Bileklik', 'Bracelet') }, { id: 'ring', label: l('Yüzük', 'Ring') }] },
  { id: 'home', icon: 'home', title: l('Ev & Yaşam', 'Home & Living'), description: l('Mobilya ve aksesuarı gerçek odanızda görün.', 'Place furniture and decor in your real room.'), itemLabel: l('Ürün fotoğrafı', 'Item photo'), contextLabel: l('Oda / yer fotoğrafı', 'Room / space photo'), contextHint: l('Yerleştirilecek boş alanı geniş açıyla ve iyi ışıkta çekin.', 'Photograph the available space in good light with a wide view.'), subtypes: [{ id: 'seating', label: l('Koltuk / sandalye', 'Seating') }, { id: 'table', label: l('Masa', 'Table') }, { id: 'lighting', label: l('Aydınlatma', 'Lighting') }, { id: 'rug', label: l('Halı', 'Rug') }, { id: 'wall_art', label: l('Duvar ürünü', 'Wall art') }, { id: 'decor', label: l('Aksesuar', 'Decor') }] },
  { id: 'vehicle', icon: 'truck', title: l('Araç', 'Vehicle'), description: l('Aracınızı seçtiğiniz gerçek mekâna yerleştirin.', 'Place your vehicle in a real destination.'), itemLabel: l('Araç fotoğrafı', 'Vehicle photo'), contextLabel: l('Mekân fotoğrafı', 'Destination photo'), contextHint: l('Aracın duracağı zemin ve çevre tamamen görünür olsun.', 'Keep the road or ground and surrounding scene fully visible.'), subtypes: [{ id: 'car', label: l('Otomobil', 'Car') }, { id: 'motorcycle', label: l('Motosiklet', 'Motorcycle') }, { id: 'bicycle', label: l('Bisiklet', 'Bicycle') }, { id: 'other', label: l('Diğer', 'Other') }] },
];
export const CREDIT_PRODUCT_IDS = ['com.hakankuvan.vitrivo.credits.10', 'com.hakankuvan.vitrivo.credits.30', 'com.hakankuvan.vitrivo.credits.100'] as const;
export const CREDIT_AMOUNTS: Record<(typeof CREDIT_PRODUCT_IDS)[number], number> = {
  'com.hakankuvan.vitrivo.credits.10': 10,
  'com.hakankuvan.vitrivo.credits.30': 30,
  'com.hakankuvan.vitrivo.credits.100': 100,
};

export const getScenes = (): Scene[] => [
  { id: 'white_studio', title: l('Beyaz Stüdyo', 'White Studio'), description: l('Ayakkabı ve aksesuarlar için ideal. Saf ve odaklanmış.', 'Ideal for shoes and accessories. Clean and focused.'), image: require('./assets/scenes/white-studio.jpg') },
  { id: 'wood_table', title: l('Ahşap Masa', 'Wood Table'), description: l('Doğal dokular, sıcak ve organik hissiyat.', 'Natural textures with a warm, organic feel.'), image: require('./assets/scenes/wood-table.jpg') },
  { id: 'lifestyle_indoor', title: l('Lifestyle İç Mekân', 'Indoor Lifestyle'), description: l('Günlük yaşam konsepti, rahat ve modern.', 'A relaxed, modern everyday setting.'), image: require('./assets/scenes/lifestyle-indoor.jpg') },
  { id: 'outdoor', title: l('Açık Hava', 'Outdoor'), description: l('Doğal güneş ışığı, enerjik ve ferah.', 'Natural sunlight with a fresh, energetic feel.'), image: require('./assets/scenes/outdoor.jpg') },
];

/**
 * V04: aynı içerikten kararlı bir idempotency anahtarı üretir. Aynı üretim isteği
 * (ağ kopması sonrası tekrar deneme, çift dokunma) aynı anahtarı taşır; sunucu
 * ikinci kez kredi düşmez, tek iş oluşturur. 2 gün sonra sunucuda temizlenir.
 */
export function contentKey(prefix: string, parts: (string | number | undefined)[]): string {
  const raw = parts.map((p) => String(p ?? '')).join('|');
  let hash = 5381;
  for (let i = 0; i < raw.length; i += 1) hash = ((hash << 5) + hash + raw.charCodeAt(i)) >>> 0;
  return `${prefix}-${hash.toString(36)}-${raw.length.toString(36)}`;
}

export async function requestJSON<T>(path: string, options: RequestInit = {}, token?: string, timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { ...options, signal: controller.signal, headers: { Accept: 'application/json', ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } });
  } catch {
    if (controller.signal.aborted) throw new Error(l('Sunucu şu an yanıt vermiyor. Sunucu uykudan uyanıyor olabilir; birkaç saniye sonra tekrar deneyin.', 'The server is taking too long to respond. It may be waking from sleep — please try again in a few seconds.'));
    throw new Error(l('Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.', 'Could not reach the server. Check your connection and try again.'));
  } finally {
    clearTimeout(timer);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new VitrivoApiError(data.error_code ?? data.code ?? `HTTP_${response.status}`, response.status, data.error, data.localized === true);
  return data as T;
}

export async function uploadImage<T>(image: PickedImage, token: string): Promise<T> {
  const prepared = await prepareImageForUpload(image);
  const ticket = await requestJSON<{ object_key: string; upload_url: string }>(
    '/api/images/upload-ticket',
    { method: 'POST', body: JSON.stringify({ file_name: prepared.fileName, content_type: prepared.mimeType }) },
    token,
  );
  const uploaded = await FileSystem.uploadAsync(ticket.upload_url, prepared.uri, {
    httpMethod: 'PUT',
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    headers: { 'Content-Type': prepared.mimeType },
  });
  if (uploaded.status < 200 || uploaded.status >= 300) {
    throw new Error(l('Fotoğraf güvenli depolamaya yüklenemedi. Tekrar deneyin.', 'The photo could not be uploaded to secure storage. Please try again.'));
  }
  return requestJSON<T>(
    '/api/images/upload-complete',
    { method: 'POST', body: JSON.stringify({ object_key: ticket.object_key, file_name: prepared.fileName }) },
    token,
    UPLOAD_REQUEST_TIMEOUT_MS,
  );
}

/**
 * Madde 7: bildirim izni ister, Expo push token'ını alır ve kullanıcı+cihaz
 * bazında backend'e kaydeder. Hata fırlatmaz — bildirim başarısızlığı akışı
 * bozmaz. İzin verilmediyse `undefined` döner.
 */
export async function registerForPushNotifications(authToken: string): Promise<string | undefined> {
  try {
    const current = await Notifications.getPermissionsAsync();
    let granted = current.granted || current.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
    if (!granted && current.canAskAgain) {
      const requested = await Notifications.requestPermissionsAsync();
      granted = requested.granted || requested.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
    }
    if (!granted) return undefined;
    const pushToken = (await Notifications.getExpoPushTokenAsync()).data;
    await requestJSON('/api/push/register', {
      method: 'POST',
      body: JSON.stringify({ token: pushToken, platform: 'ios', language: appLanguage }),
    }, authToken);
    return pushToken;
  } catch (error) {
    console.warn('Push bildirim kaydı yapılamadı:', error);
    return undefined;
  }
}

/** Çıkış / hesap silmede cihazın push token'ını sunucudan kaldırır. Sessiz. */
export async function unregisterPushNotifications(authToken: string, pushToken: string) {
  try {
    await requestJSON('/api/push/register', { method: 'DELETE', body: JSON.stringify({ token: pushToken }) }, authToken);
  } catch { /* sessiz — oturum zaten kapanıyor */ }
}

export async function requestSocialCredential(provider: SocialProvider) {
  if (provider === 'apple') {
    const nonce = Crypto.randomUUID();
    const credential = await AppleAuthentication.signInAsync({ nonce, requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL, AppleAuthentication.AppleAuthenticationScope.FULL_NAME] });
    if (!credential.identityToken) throw new Error(l('Apple kimlik bilgisi alınamadı.', 'Could not retrieve Apple credentials.'));
    return { identityToken: credential.identityToken, nonce };
  }
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  if (!webClientId || !iosClientId) throw new Error(l('Google Cloud OAuth Client ID değerleri henüz eklenmedi.', 'Google Cloud OAuth Client IDs have not been configured yet.'));
  const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
  GoogleSignin.configure({ webClientId, iosClientId, offlineAccess: false });
  const response = await GoogleSignin.signIn();
  if (response.type !== 'success' || !response.data.idToken) return undefined;
  return { identityToken: response.data.idToken };
}
