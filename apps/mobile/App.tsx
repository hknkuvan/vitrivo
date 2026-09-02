import { Manrope_400Regular, Manrope_600SemiBold, Manrope_700Bold } from '@expo-google-fonts/manrope';
import { PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans';
import { Feather } from '@expo/vector-icons';
import { GoogleSigninButton } from '@react-native-google-signin/google-signin';
import { useFonts } from 'expo-font';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import * as MediaLibrary from 'expo-media-library';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState, type ComponentProps, type PropsWithChildren, type ReactNode } from 'react';
import type { Product, Purchase } from 'expo-iap';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { appLanguage, formatLocalDate, l } from './localization';
import { palette, radius, space } from './theme';
import { Button, Field, T } from './ui';
import {
  ActivityIndicator, Alert, Animated, Easing, Image, type ImageSourcePropType, KeyboardAvoidingView,
  Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
SplashScreen.setOptions({ duration: 520, fade: true });

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://vitrivo-api.onrender.com';
const TOKEN_KEY = 'vitrivo.access-token';
const ACTIVE_JOB_KEY = 'vitrivo.active-job';
const API_HOST = API_URL.replace(/^https?:\/\//, '').split(':')[0];
const GOOGLE_SIGN_IN_ENABLED = Boolean(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID && process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
const C = { bg: '#FBFAF8', white: '#FFFFFF', low: '#F3F1ED', high: '#E6E3DD', ink: '#20201E', muted: '#6C6963', line: '#CEC9C1', purple: '#4B4A63', purpleSoft: '#ECEAF0', green: '#1F7A5C', greenSoft: '#E6F1EB' };

type Screen = 'upload' | 'scan' | 'scan-review' | 'package' | 'scene' | 'perspective' | 'processing' | 'result' | 'account' | 'credits' | 'gallery';
const SCREEN_DEPTH: Record<Screen, number> = { upload: 0, scan: 1, 'scan-review': 2, package: 3, scene: 4, perspective: 5, processing: 6, result: 7, gallery: 1, account: 1, credits: 2 };
type AuthMode = 'login' | 'signup' | 'verify' | 'forgot' | 'reset';
type SocialProvider = 'apple' | 'google';
type AuthProfile = { id: string; email: string; has_password: boolean; providers: SocialProvider[] };
type PickedImage = { uri: string; fileName: string; mimeType: string; width: number; height: number };
type QualityIssue = { code: string; severity: 'warning' | 'critical'; message: string };
type QualityReport = { grade: 'good' | 'usable' | 'retake'; score: number; width: number; height: number; brightness: number; contrast: number; blurScore: number; enhanced: boolean; issues: QualityIssue[] };
type PerspectivePoint = { x: number; y: number };
type ProductRenderMode = 'hybrid' | 'perspective';
type AngleVariant = 'three_quarter_left' | 'high_angle' | 'close_up';
type Scene = { id: 'white_studio' | 'wood_table' | 'lifestyle_indoor' | 'outdoor'; title: string; description: string; image: ImageSourcePropType };
type JobStatus = { id: string; status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled'; bg_removed_object_key?: string; final_url?: string; result_object_key?: string; free_correction_suggested?: boolean; processing_mode?: 'fal-birefnet' | 'photoroom' | 'local-basic' | 'hybrid' | 'openai' | 'local'; error?: string };
type ActiveJob = { stage: 'remove' | 'compose'; jobId: string; sceneId: Scene['id']; renderMode?: ProductRenderMode };
type ProductCategory = 'auto' | 'fashion' | 'cosmetics' | 'food' | 'jewelry' | 'home' | 'vehicle' | 'other';
type PackageKind = 'quick_listing' | 'pro_reshoot' | 'complete_listing';
type UploadedScanImage = PickedImage & { objectKey: string; quality: QualityReport };
type ScanReport = { readiness: 'ready' | 'limited' | 'retake'; coverage_score: number; quality_score: number; fidelity_score: number; recommendations: string[]; packages: { id: PackageKind; title: string; credits: number; outputs: string[]; fidelity_mode: string }[] };
type GalleryJob = { id: string; kind: string; status: string; scene_id?: string; final_url?: string; quality_notice?: string; error?: string; credit_cost: number; credit_refunded: boolean; created_at: string };
type CreditHistoryItem = { id: string; product_id: string; transaction_id: string; credits_added: number; created_at: string };
type FeatherIconName = ComponentProps<typeof Feather>['name'];
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function qualityIssueMessage(issue: QualityIssue) {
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

const angleLabels: Record<AngleVariant, string> = { three_quarter_left: l('Sol 3/4 Açı', 'Left 3/4 Angle'), high_angle: l('Üstten Açı', 'High Angle'), close_up: l('Yakın Çekim', 'Close-up') };
const scanRoles = [l('Ön görünüş', 'Front view'), l('45° açı', '45° angle'), l('Logo / detay', 'Logo / detail')];
const categories: { id: ProductCategory; label: string }[] = [{ id: 'auto', label: l('Otomatik', 'Auto') }, { id: 'fashion', label: l('Moda', 'Fashion') }, { id: 'cosmetics', label: l('Kozmetik', 'Cosmetics') }, { id: 'food', label: l('Gıda', 'Food') }, { id: 'jewelry', label: l('Takı', 'Jewelry') }, { id: 'home', label: l('Ev & Yaşam', 'Home & Living') }, { id: 'vehicle', label: l('Araç', 'Vehicle') }, { id: 'other', label: l('Diğer', 'Other') }];
const CREDIT_PRODUCT_IDS = ['com.hakankuvan.vitrivo.credits.10', 'com.hakankuvan.vitrivo.credits.30', 'com.hakankuvan.vitrivo.credits.100'] as const;
const CREDIT_AMOUNTS: Record<(typeof CREDIT_PRODUCT_IDS)[number], number> = {
  'com.hakankuvan.vitrivo.credits.10': 10,
  'com.hakankuvan.vitrivo.credits.30': 30,
  'com.hakankuvan.vitrivo.credits.100': 100,
};

const scenes: Scene[] = [
  { id: 'white_studio', title: l('Beyaz Stüdyo', 'White Studio'), description: l('Ayakkabı ve aksesuarlar için ideal. Saf ve odaklanmış.', 'Ideal for shoes and accessories. Clean and focused.'), image: require('./assets/scenes/white-studio.jpg') },
  { id: 'wood_table', title: l('Ahşap Masa', 'Wood Table'), description: l('Doğal dokular, sıcak ve organik hissiyat.', 'Natural textures with a warm, organic feel.'), image: require('./assets/scenes/wood-table.jpg') },
  { id: 'lifestyle_indoor', title: l('Lifestyle İç Mekân', 'Indoor Lifestyle'), description: l('Günlük yaşam konsepti, rahat ve modern.', 'A relaxed, modern everyday setting.'), image: require('./assets/scenes/lifestyle-indoor.jpg') },
  { id: 'outdoor', title: l('Açık Hava', 'Outdoor'), description: l('Doğal güneş ışığı, enerjik ve ferah.', 'Natural sunlight with a fresh, energetic feel.'), image: require('./assets/scenes/outdoor.jpg') },
];

async function requestJSON<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, { ...options, headers: { Accept: 'application/json', ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? l(`Sunucu hatası (${response.status})`, `Server error (${response.status})`));
  return data as T;
}

async function requestSocialCredential(provider: SocialProvider) {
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

export default function App() {
  return <SafeAreaProvider><VitrivoApp /></SafeAreaProvider>;
}

function VitrivoApp() {
  const [fontsLoaded] = useFonts({ Manrope_400Regular, Manrope_600SemiBold, Manrope_700Bold, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold });
  const incomingAppUrl = Linking.useURL();
  const [screen, setScreen] = useState<Screen>('upload');
  const [launchVisible, setLaunchVisible] = useState(true);
  const previousScreen = useRef<Screen>('upload');
  const [token, setToken] = useState<string | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [authReturnScreen, setAuthReturnScreen] = useState<Screen>('upload');
  const [sessionReady, setSessionReady] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const [authProfile, setAuthProfile] = useState<AuthProfile>({ id: '', email: '', has_password: true, providers: [] });
  const [credits, setCredits] = useState(0);
  const [image, setImage] = useState<PickedImage>();
  const [uploadedObjectKey, setUploadedObjectKey] = useState<string>();
  const [preparedCutoutKey, setPreparedCutoutKey] = useState<string>();
  const [checkingCorrection, setCheckingCorrection] = useState(false);
  const [freeCorrectionSuggested, setFreeCorrectionSuggested] = useState(false);
  const [quality, setQuality] = useState<QualityReport>();
  const [perspectivePoints, setPerspectivePoints] = useState<PerspectivePoint[]>([]);
  const [perspectiveLayout, setPerspectiveLayout] = useState({ width: 0, height: 0 });
  const [scene, setScene] = useState(scenes[0]);
  const [renderMode, setRenderMode] = useState<ProductRenderMode>('hybrid');
  const [resultURL, setResultURL] = useState<string>();
  const [resultURLs, setResultURLs] = useState<string[]>([]);
  const [resultLabels, setResultLabels] = useState<string[]>([]);
  const [resultObjectKey, setResultObjectKey] = useState<string>();
  const [showAfter, setShowAfter] = useState(true);
  const [basicMode, setBasicMode] = useState(false);
  const [compositionMode, setCompositionMode] = useState<'hybrid' | 'openai' | 'local'>('local');
  const [busy, setBusy] = useState<string>();
  const [step, setStep] = useState(0);
  const [activeJobId, setActiveJobId] = useState<string>();
  const [copyOpen, setCopyOpen] = useState(false);
  const [productName, setProductName] = useState('');
  const [features, setFeatures] = useState('');
  const [copy, setCopy] = useState('');
  const [scanImages, setScanImages] = useState<PickedImage[]>([]);
  const [uploadedScanImages, setUploadedScanImages] = useState<UploadedScanImage[]>([]);
  const [scanReport, setScanReport] = useState<ScanReport>();
  const [category, setCategory] = useState<ProductCategory>('auto');
  const [packageKind, setPackageKind] = useState<PackageKind>('quick_listing');
  const requiredCredits = packageKind === 'complete_listing' ? 5 : renderMode === 'perspective' ? 3 : 1;
  const canProcess = useMemo(() => Boolean(image && !busy && (!token || credits >= requiredCredits)), [image, token, credits, requiredCredits, busy]);

  useEffect(() => {
    void (async () => {
      try {
        const savedToken = await SecureStore.getItemAsync(TOKEN_KEY);
        if (!savedToken) return;
        const [user, balance] = await Promise.all([
          requestJSON<AuthProfile>('/api/auth/me', {}, savedToken),
          requestJSON<{ balance: number }>('/api/credits', {}, savedToken),
        ]);
        setToken(savedToken); setUserEmail(user.email); setAuthProfile(user); setCredits(balance.balance);
        void resumeActiveJob(savedToken);
      } catch {
        await SecureStore.deleteItemAsync(TOKEN_KEY);
      } finally {
        setSessionReady(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!token && incomingAppUrl && /(?:verify-email|reset-password)/.test(incomingAppUrl)) {
      setAuthReturnScreen('upload');
      setShowAuth(true);
    }
  }, [incomingAppUrl, token]);

  useEffect(() => {
    if (screen === 'scene' && image && token && !preparedCutoutKey && !checkingCorrection) void prepareCutout();
  }, [screen, image, token]);

  const transitionDirection = SCREEN_DEPTH[screen] >= SCREEN_DEPTH[previousScreen.current] ? 1 : -1;
  useEffect(() => { previousScreen.current = screen; }, [screen]);
  useEffect(() => {
    if (fontsLoaded && sessionReady) void SplashScreen.hideAsync().catch(() => undefined);
  }, [fontsLoaded, sessionReady]);

  if (!fontsLoaded || !sessionReady) return null;
  if (launchVisible) return <LaunchScreen onFinished={() => setLaunchVisible(false)} />;

  async function completeAuthentication(accessToken: string, fallbackEmail?: string) {
    await SecureStore.setItemAsync(TOKEN_KEY, accessToken, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    const [user, balance] = await Promise.all([
      requestJSON<AuthProfile>('/api/auth/me', {}, accessToken),
      requestJSON<{ balance: number }>('/api/credits', {}, accessToken),
    ]);
    setToken(accessToken); setUserEmail(user.email || fallbackEmail || ''); setAuthProfile(user); setCredits(balance.balance); setShowAuth(false); setScreen(authReturnScreen);
  }

  function openAuthentication(returnScreen: Screen = screen) {
    setAuthReturnScreen(returnScreen);
    setShowAuth(true);
  }

  async function authenticate(mode: 'login' | 'signup', email: string, password: string) {
    setBusy(mode === 'signup' ? l('Hesabınız oluşturuluyor…', 'Creating your account…') : l('Giriş yapılıyor…', 'Signing in…'));
    try {
      if (mode === 'signup') {
        const result = await requestJSON<{ verification_token?: string }>('/api/auth/signup', { method: 'POST', body: JSON.stringify({ email, password, accepted_terms: true, language: appLanguage }) });
        return { verificationToken: result.verification_token };
      }
      const auth = await requestJSON<{ access_token: string }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      await completeAuthentication(auth.access_token, email.toLowerCase());
      return {};
    } catch (error) { showError(error); return undefined; } finally { setBusy(undefined); }
  }

  async function authenticateSocial(provider: SocialProvider, identityToken: string, nonce?: string) {
    setBusy(l(`${provider === 'apple' ? 'Apple' : 'Google'} hesabınız doğrulanıyor…`, `Verifying your ${provider === 'apple' ? 'Apple' : 'Google'} account…`));
    try {
      const auth = await requestJSON<{ access_token: string }>('/api/auth/social', { method: 'POST', body: JSON.stringify({ provider, identity_token: identityToken, nonce }) });
      await completeAuthentication(auth.access_token);
    } catch (error) { showError(error); } finally { setBusy(undefined); }
  }

  async function verifyEmail(verificationToken: string) {
    setBusy(l('E-posta doğrulanıyor…', 'Verifying email…'));
    try {
      const auth = await requestJSON<{ access_token: string }>('/api/auth/verify-email', { method: 'POST', body: JSON.stringify({ token: verificationToken }) });
      await completeAuthentication(auth.access_token);
      return true;
    } catch (error) { showError(error); return false; } finally { setBusy(undefined); }
  }

  async function logout() {
    if (token) { try { await requestJSON('/api/auth/logout', { method: 'POST' }, token); } catch { /* Yerel oturumu yine de kapat. */ } }
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setToken(null); setUserEmail(''); setAuthProfile({ id: '', email: '', has_password: true, providers: [] }); setCredits(0); setScreen('upload');
  }

  async function deleteAccount(password: string) {
    if (!token) return;
    setBusy(l('Hesabınız siliniyor…', 'Deleting your account…'));
    try {
      await requestJSON('/api/account', { method: 'DELETE', body: JSON.stringify({ password }) }, token);
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      setToken(null); setUserEmail(''); setAuthProfile({ id: '', email: '', has_password: true, providers: [] }); setCredits(0); setScreen('upload');
      Alert.alert(l('Hesap silindi', 'Account deleted'), l('Hesabınız ve ilişkili veritabanı kayıtlarınız silindi.', 'Your account and related records have been deleted.'));
    } catch (error) { showError(error); } finally { setBusy(undefined); }
  }

  async function deleteSocialAccount(provider: SocialProvider) {
    if (!token) return;
    setBusy(l('Hesabınız doğrulanıyor…', 'Verifying your account…'));
    try {
      const credential = await requestSocialCredential(provider);
      if (!credential) return;
      await requestJSON('/api/account', { method: 'DELETE', body: JSON.stringify({ provider, identity_token: credential.identityToken, nonce: credential.nonce }) }, token);
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      setToken(null); setUserEmail(''); setAuthProfile({ id: '', email: '', has_password: true, providers: [] }); setCredits(0); setScreen('upload');
      Alert.alert(l('Hesap silindi', 'Account deleted'), l('Hesabınız ve ilişkili verileriniz silindi.', 'Your account and related data have been deleted.'));
    } catch (error) { showError(error); } finally { setBusy(undefined); }
  }

  async function pickImage() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.9 });
    if (result.canceled) return;
    acceptImage(result.assets[0]);
  }

  async function takePhoto() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return void Alert.alert(l('Kamera izni gerekli', 'Camera access required'), l('Ürün fotoğrafı çekebilmek için Ayarlar’dan kamera izni vermelisiniz.', 'Allow camera access in Settings to take a product photo.'));
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.9 });
    if (result.canceled) return;
    acceptImage(result.assets[0]);
  }

  function chooseImageSource() {
    Alert.alert(l('Ürün fotoğrafı', 'Product photo'), l('Ürünün tamamı kadrajda, ışık önden ve telefon sabit olsun.', 'Keep the full product in frame, light it from the front, and hold the phone steady.'), [
      { text: l('Kamerayla Çek', 'Take Photo'), onPress: () => void takePhoto() },
      { text: l('Galeriden Seç', 'Choose from Library'), onPress: () => void pickImage() },
      { text: l('Vazgeç', 'Cancel'), style: 'cancel' },
    ]);
  }

  function toPickedImage(asset: ImagePicker.ImagePickerAsset): PickedImage {
    return { uri: asset.uri, fileName: asset.fileName ?? `urun-${Date.now()}.jpg`, mimeType: asset.mimeType ?? 'image/jpeg', width: asset.width, height: asset.height };
  }

  async function pickScanImages() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 3, orderedSelection: true, quality: 0.9 });
    if (result.canceled) return;
    setScanImages(result.assets.slice(0, 3).map(toPickedImage));
    setUploadedScanImages([]); setScanReport(undefined);
  }

  async function takeScanPhoto() {
    if (scanImages.length >= 3) return;
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return void Alert.alert(l('Kamera izni gerekli', 'Camera access required'), l('Ürünü taramak için Ayarlar’dan kamera izni vermelisiniz.', 'Allow camera access in Settings to scan the product.'));
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.9 });
    if (result.canceled) return;
    setScanImages((current) => [...current, toPickedImage(result.assets[0])].slice(0, 3));
    setUploadedScanImages([]); setScanReport(undefined);
  }

  async function uploadPickedImage(item: PickedImage) {
    if (!token) throw new Error(l('Oturum bulunamadı.', 'Session not found.'));
    const form = new FormData();
    form.append('image', { uri: item.uri, name: item.fileName, type: item.mimeType } as unknown as Blob);
    const upload = await requestJSON<{ object_key: string; quality: QualityReport }>('/api/images/upload', { method: 'POST', body: form }, token);
    return { ...item, objectKey: upload.object_key, quality: upload.quality };
  }

  async function analyzeProductScan() {
    if (!token || scanImages.length === 0) return;
    setBusy(l('Ürün referansları inceleniyor…', 'Analyzing product references…'));
    try {
      const uploaded = uploadedScanImages.length === scanImages.length ? uploadedScanImages : await Promise.all(scanImages.map(uploadPickedImage));
      setUploadedScanImages(uploaded);
      const report = await requestJSON<ScanReport>('/api/product-scans/analyze', { method: 'POST', body: JSON.stringify({ object_keys: uploaded.map((item) => item.objectKey), category, language: appLanguage }) }, token);
      setScanReport(report); setScreen('scan-review');
    } catch (error) { showError(error); } finally { setBusy(undefined); }
  }

  function choosePackage(kind: PackageKind) {
    if (!scanImages[0]) return;
    const chosen = scanImages[0];
    const uploaded = uploadedScanImages[0];
    setImage(chosen); setUploadedObjectKey(uploaded?.objectKey); setQuality(uploaded?.quality); setPreparedCutoutKey(undefined);
    setFreeCorrectionSuggested(false); setPackageKind(kind);
    if (kind === 'quick_listing') { setRenderMode('hybrid'); setScene(scenes[0]); }
    else if (kind === 'pro_reshoot') { setRenderMode('perspective'); setScene(scenes[2]); }
    else { setRenderMode('perspective'); setScene(scenes[2]); }
    setResultURL(undefined); setResultURLs([]); setResultLabels([]); setResultObjectKey(undefined); setScreen('scene');
  }

  function acceptImage(asset: ImagePicker.ImagePickerAsset) {
    setImage(toPickedImage(asset));
    setPackageKind('quick_listing');
    setUploadedObjectKey(undefined); setPreparedCutoutKey(undefined); setFreeCorrectionSuggested(false); setQuality(undefined); setPerspectivePoints([]);
    setResultURL(undefined); setResultURLs([]); setResultLabels([]); setResultObjectKey(undefined); setCopy(''); setScreen('scene');
  }

  async function ensureUploaded() {
    if (!image || !token) throw new Error(l('Önce bir ürün fotoğrafı seçin.', 'Choose a product photo first.'));
    if (uploadedObjectKey) return { objectKey: uploadedObjectKey, quality };
    const form = new FormData();
    form.append('image', { uri: image.uri, name: image.fileName, type: image.mimeType } as unknown as Blob);
    const upload = await requestJSON<{ object_key: string; quality: QualityReport }>('/api/images/upload', { method: 'POST', body: form }, token);
    setUploadedObjectKey(upload.object_key); setQuality(upload.quality);
    return { objectKey: upload.object_key, quality: upload.quality };
  }

  /** Arka planı erkenden temizleyip önbelleğe alır; düz yüzey tespit edilirse ücretsiz düzeltme önerisini yakalar. */
  async function prepareCutout() {
    if (!image || !token || preparedCutoutKey) return;
    setCheckingCorrection(true);
    try {
      const upload = await ensureUploaded();
      const removal = await requestJSON<{ job_id: string }>('/api/images/remove-bg', { method: 'POST', body: JSON.stringify({ object_key: upload.objectKey }) }, token);
      const removed = await waitForJob(removal.job_id, token);
      if (!removed.bg_removed_object_key) return;
      setPreparedCutoutKey(removed.bg_removed_object_key);
      setBasicMode(removed.processing_mode === 'local-basic');
      setFreeCorrectionSuggested(Boolean(removed.free_correction_suggested));
    } catch {
      /* Ön hazırlık başarısız oldu; Devam Et'e basıldığında processImage tekrar dener. */
    } finally {
      setActiveJobId(undefined); setCheckingCorrection(false);
    }
  }

  async function processImage() {
    if (!image || !token) return;
    const partialPackageURLs: string[] = [];
    setScreen('processing'); setStep(0); setBusy(l('Fotoğraf yükleniyor', 'Uploading photo'));
    try {
      const upload = await ensureUploaded();
      const objectKey = upload.objectKey;
      const uploadQuality = upload.quality;
      if (uploadQuality?.grade === 'retake' && !(await confirmLowQuality(uploadQuality))) {
        setScreen('scene'); return;
      }
      let cutoutKey = preparedCutoutKey;
      if (!cutoutKey) {
        setStep(1); setBusy(l('Arka plan temizleniyor', 'Removing background'));
        const removal = await requestJSON<{ job_id: string }>('/api/images/remove-bg', { method: 'POST', body: JSON.stringify({ object_key: objectKey }) }, token);
        await saveActiveJob({ stage: 'remove', jobId: removal.job_id, sceneId: scene.id, renderMode });
        const removed = await waitForJob(removal.job_id, token);
        if (!removed.bg_removed_object_key) throw new Error(l('Arka plan sonucu alınamadı.', 'Could not retrieve the background removal result.'));
        cutoutKey = removed.bg_removed_object_key;
        setBasicMode(removed.processing_mode === 'local-basic');
      }
      setStep(2); setBusy(l('Ürün sahneye yerleştiriliyor', 'Placing product in scene'));
      if (packageKind === 'complete_listing') {
        const outputs: { scene: Scene; mode: ProductRenderMode }[] = [
          { scene: scenes[0], mode: 'hybrid' },
          { scene: scenes[2], mode: 'perspective' },
          { scene: scenes[1], mode: 'hybrid' },
        ];
        const completedURLs: string[] = [];
        for (let index = 0; index < outputs.length; index += 1) {
          const output = outputs[index];
          setBusy(l(`Satış paketi hazırlanıyor (${index + 1}/${outputs.length})`, `Preparing sales pack (${index + 1}/${outputs.length})`));
          const composition = await requestJSON<{ job_id: string }>('/api/images/compose', { method: 'POST', body: JSON.stringify({ bg_removed_object_key: cutoutKey, scene_id: output.scene.id, mode: output.mode }) }, token);
          await saveActiveJob({ stage: 'compose', jobId: composition.job_id, sceneId: output.scene.id, renderMode: output.mode });
          const composed = await waitForJob(composition.job_id, token);
          if (!composed.final_url) throw new Error(l('Satış paketindeki bir görsel alınamadı. Başarısız işlemin kredisi iade edildi.', 'One image in the sales pack could not be created. The credit for the failed job was refunded.'));
          completedURLs.push(composed.final_url.replace('localhost', API_HOST));
          partialPackageURLs.push(composed.final_url.replace('localhost', API_HOST));
          setResultURLs([...completedURLs]);
          setResultLabels([l('Beyaz fon', 'White background'), 'Lifestyle', l('Sıcak sahne', 'Warm scene')].slice(0, completedURLs.length));
        }
        setResultURLs(completedURLs); setResultLabels([l('Beyaz fon', 'White background'), 'Lifestyle', l('Sıcak sahne', 'Warm scene')]); setResultObjectKey(undefined); setResultURL(completedURLs[0]); setCompositionMode('openai');
        setCredits((await requestJSON<{ balance: number }>('/api/credits', {}, token)).balance);
        setShowAfter(true); setScreen('result'); setActiveJobId(undefined);
        await SecureStore.deleteItemAsync(ACTIVE_JOB_KEY);
        return;
      }
      const composition = await requestJSON<{ job_id: string }>('/api/images/compose', { method: 'POST', body: JSON.stringify({ bg_removed_object_key: cutoutKey, scene_id: scene.id, mode: renderMode }) }, token);
      await saveActiveJob({ stage: 'compose', jobId: composition.job_id, sceneId: scene.id, renderMode });
      const composed = await waitForJob(composition.job_id, token);
      await showCompletedJob(composed, token);
    } catch (error) {
      if (partialPackageURLs.length > 0) {
        setResultURLs(partialPackageURLs); setResultURL(partialPackageURLs[0]); setResultObjectKey(undefined); setCompositionMode('openai'); setShowAfter(true); setScreen('result');
        setCredits((await requestJSON<{ balance: number }>('/api/credits', {}, token).catch(() => ({ balance: credits }))).balance);
        Alert.alert(l('Paket kısmen hazırlandı', 'Pack partially completed'), l(`${partialPackageURLs.length} görsel hazır. Başarısız olan işlem için kredi iade edildi; hazır görselleri kaydedebilirsiniz.`, `${partialPackageURLs.length} images are ready. The failed job was refunded; you can save the completed images.`));
      } else {
        setScreen('scene'); showError(error);
      }
    } finally { setBusy(undefined); }
  }

  async function waitForJob(jobId: string, authToken: string) {
    setActiveJobId(jobId);
    for (let attempt = 0; attempt < 180; attempt += 1) {
      const job = await requestJSON<JobStatus>(`/api/images/${jobId}`, {}, authToken);
      if (job.status === 'completed') return job;
      if (job.status === 'failed') throw new Error(job.error ?? l('Yapay zekâ işlemi başarısız oldu. Krediniz iade edildi.', 'The AI job failed. Your credit was refunded.'));
      if (job.status === 'cancelled') throw new Error(l('İşlem iptal edildi. Harcanan kredi iade edildi.', 'The job was cancelled and the credit was refunded.'));
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
    throw new Error(l('İşlem beklenenden uzun sürdü. Uygulamayı yeniden açtığınızda devam edecek.', 'The job is taking longer than expected and will continue when you reopen the app.'));
  }

  async function saveActiveJob(active: ActiveJob) {
    setActiveJobId(active.jobId);
    await SecureStore.setItemAsync(ACTIVE_JOB_KEY, JSON.stringify(active));
  }

  async function showCompletedJob(job: JobStatus, authToken: string) {
    if (!job.final_url) throw new Error(l('Üretilen görsel bağlantısı alınamadı.', 'Could not retrieve the generated image.'));
    setStep(3); setBusy(l('Gölge ve ışık ayarlanıyor', 'Adjusting shadows and lighting'));
    setResultURL(job.final_url.replace('localhost', API_HOST));
    setResultURLs([job.final_url.replace('localhost', API_HOST)]);
    setResultLabels([l('Ana Görsel', 'Main Image')]); setResultObjectKey(job.result_object_key);
    setCompositionMode(job.processing_mode === 'openai' ? 'openai' : job.processing_mode === 'hybrid' ? 'hybrid' : 'local');
    setCredits((await requestJSON<{ balance: number }>('/api/credits', {}, authToken)).balance);
    setShowAfter(true); setScreen('result'); setActiveJobId(undefined);
    await SecureStore.deleteItemAsync(ACTIVE_JOB_KEY);
  }

  async function resumeActiveJob(authToken: string) {
    const raw = await SecureStore.getItemAsync(ACTIVE_JOB_KEY);
    if (!raw) return;
    try {
      const active = JSON.parse(raw) as ActiveJob;
      const resumedRenderMode = active.renderMode ?? 'hybrid';
      setRenderMode(resumedRenderMode);
      setScene(scenes.find((item) => item.id === active.sceneId) ?? scenes[0]);
      setScreen('processing'); setStep(active.stage === 'remove' ? 1 : 2); setBusy(active.stage === 'remove' ? l('Arka plan temizleniyor', 'Removing background') : l('Ürün sahneye yerleştiriliyor', 'Placing product in scene'));
      const current = await waitForJob(active.jobId, authToken);
      if (active.stage === 'compose') return void await showCompletedJob(current, authToken);
      if (!current.bg_removed_object_key) throw new Error(l('Arka plan sonucu alınamadı.', 'Could not retrieve the background removal result.'));
      setBasicMode(current.processing_mode === 'local-basic'); setStep(2); setBusy(l('Ürün sahneye yerleştiriliyor', 'Placing product in scene'));
      const composition = await requestJSON<{ job_id: string }>('/api/images/compose', { method: 'POST', body: JSON.stringify({ bg_removed_object_key: current.bg_removed_object_key, scene_id: active.sceneId, mode: resumedRenderMode }) }, authToken);
      await saveActiveJob({ stage: 'compose', jobId: composition.job_id, sceneId: active.sceneId, renderMode: resumedRenderMode });
      await showCompletedJob(await waitForJob(composition.job_id, authToken), authToken);
    } catch (error) {
      await SecureStore.deleteItemAsync(ACTIVE_JOB_KEY); setActiveJobId(undefined); setScreen('scene'); showError(error);
    } finally { setBusy(undefined); }
  }

  async function cancelActiveJob() {
    if (!token || !activeJobId) return;
    try {
      const result = await requestJSON<{ balance: number }>(`/api/images/${activeJobId}/cancel`, { method: 'POST' }, token);
      setCredits(result.balance); await SecureStore.deleteItemAsync(ACTIVE_JOB_KEY); setActiveJobId(undefined); setBusy(undefined); setScreen('scene');
    } catch (error) { showError(error); }
  }

  function confirmLowQuality(report: QualityReport) {
    return new Promise<boolean>((resolve) => Alert.alert(
      l('Fotoğrafı yeniden çekmenizi öneriyoruz', 'We recommend retaking the photo'),
      report.issues.map((issue) => `• ${qualityIssueMessage(issue)}`).join('\n'),
      [
        { text: l('Fotoğrafı Değiştir', 'Change Photo'), style: 'cancel', onPress: () => resolve(false) },
        { text: l('Yine de Devam Et', 'Continue Anyway'), onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ));
  }

  function addPerspectivePoint(x: number, y: number) {
    if (!perspectiveLayout.width || !perspectiveLayout.height || perspectivePoints.length >= 4) return;
    setPerspectivePoints((points) => [...points, {
      x: Math.max(0, Math.min(1, x / perspectiveLayout.width)),
      y: Math.max(0, Math.min(1, y / perspectiveLayout.height)),
    }]);
  }

  async function applyPerspectiveCorrection() {
    if (!image || !token || perspectivePoints.length !== 4) return;
    setBusy(l('Perspektif düzeltiliyor…', 'Correcting perspective…'));
    try {
      let cutoutKey = preparedCutoutKey;
      if (!cutoutKey) {
        const upload = await ensureUploaded();
        setBusy(l('Önce arka plan temizleniyor…', 'Removing background first…'));
        const removal = await requestJSON<{ job_id: string }>('/api/images/remove-bg', { method: 'POST', body: JSON.stringify({ object_key: upload.objectKey }) }, token);
        const removed = await waitForJob(removal.job_id, token);
        if (!removed.bg_removed_object_key) throw new Error(l('Arka plan sonucu alınamadı.', 'Could not retrieve the background removal result.'));
        cutoutKey = removed.bg_removed_object_key;
        setBasicMode(removed.processing_mode === 'local-basic');
      }
      setBusy(l('Perspektif düzeltiliyor…', 'Correcting perspective…'));
      const corrected = await requestJSON<{ object_key: string; preview_url: string; width: number; height: number; quality: QualityReport }>('/api/images/fix-perspective', {
        method: 'POST', body: JSON.stringify({ object_key: cutoutKey, corners: perspectivePoints }),
      }, token);
      setUploadedObjectKey(corrected.object_key); setPreparedCutoutKey(corrected.object_key); setQuality(corrected.quality); setActiveJobId(undefined);
      setImage({ uri: corrected.preview_url.replace('localhost', API_HOST), fileName: 'perspective-corrected.png', mimeType: 'image/png', width: corrected.width, height: corrected.height });
      setPerspectivePoints([]); setFreeCorrectionSuggested(false); setScreen('scene');
    } catch (error) { showError(error); } finally { setActiveJobId(undefined); setBusy(undefined); }
  }

  async function requestAngleVariant(angle: AngleVariant) {
    if (!token || !resultObjectKey || credits < 1) return;
    setBusy(l('Ek açı üretiliyor…', 'Generating another angle…'));
    try {
      const request = await requestJSON<{ job_id: string }>('/api/images/angle-variant', {
        method: 'POST', body: JSON.stringify({ object_key: resultObjectKey, scene_id: scene.id, angle }),
      }, token);
      const job = await waitForJob(request.job_id, token);
      if (!job.final_url) throw new Error(l('Ek açı görseli alınamadı. Krediniz iade edildi.', 'The additional angle could not be created. Your credit was refunded.'));
      const url = job.final_url.replace('localhost', API_HOST);
      setResultURLs((current) => [...current, url]);
      setResultLabels((current) => [...current, angleLabels[angle]]);
      setResultURL(url); setShowAfter(true);
      setCredits((await requestJSON<{ balance: number }>('/api/credits', {}, token)).balance);
    } catch (error) { showError(error); } finally { setActiveJobId(undefined); setBusy(undefined); }
  }

  async function generateCopy() {
    if (!token || !productName.trim()) return;
    setBusy(l('Türkçe açıklama yazılıyor…', 'Writing English product copy…'));
    try {
      const response = await requestJSON<{ text: string }>('/api/copy/generate', { method: 'POST', body: JSON.stringify({ product_name: productName.trim(), features: features.split(',').map((x) => x.trim()).filter(Boolean), language: appLanguage }) }, token);
      setCopy(response.text);
    } catch (error) { showError(error); } finally { setBusy(undefined); }
  }

  async function cacheResult() {
    if (!resultURL || !FileSystem.cacheDirectory) throw new Error(l('Görsel indirilemedi.', 'The image could not be downloaded.'));
    return (await FileSystem.downloadAsync(resultURL, `${FileSystem.cacheDirectory}vitrivo-${Date.now()}.png`)).uri;
  }
  async function downloadResult() {
    setBusy(l('Görsel kaydediliyor…', 'Saving image…'));
    try {
      const permission = await MediaLibrary.requestPermissionsAsync(true);
      if (!permission.granted) throw new Error(l('Fotoğraflara kaydetme izni verilmedi.', 'Photo library permission was not granted.'));
      await MediaLibrary.saveToLibraryAsync(await cacheResult());
      Alert.alert(l('Kaydedildi', 'Saved'), l('Görsel Fotoğraflar uygulamasına kaydedildi.', 'The image was saved to Photos.'));
    } catch (error) { showError(error); } finally { setBusy(undefined); }
  }
  async function shareResult() {
    setBusy(l('Paylaşım hazırlanıyor…', 'Preparing to share…'));
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error(l('Bu cihazda paylaşım kullanılamıyor.', 'Sharing is not available on this device.'));
      await Sharing.shareAsync(await cacheResult(), { mimeType: 'image/png', dialogTitle: l('Ürün görselini paylaş', 'Share product image') });
    } catch (error) { showError(error); } finally { setBusy(undefined); }
  }

  if (!token && showAuth) return <ScreenTransition key="auth" direction={1}><AuthScreen busy={Boolean(busy)} onClose={() => setShowAuth(false)} onAuthenticate={authenticate} onSocialAuthenticate={authenticateSocial} onVerifyEmail={verifyEmail} /></ScreenTransition>;
  if (screen === 'processing') return <ScreenTransition key="processing" direction={1}><Processing step={step} message={busy} onCancel={activeJobId ? cancelActiveJob : undefined} /></ScreenTransition>;
  if (token && screen === 'credits') return <ScreenTransition key="credits" direction={transitionDirection}><CreditStoreScreen token={token} userId={authProfile.id} credits={credits} onBalance={setCredits} onBack={() => setScreen('account')} /></ScreenTransition>;
  if (token && screen === 'gallery') return <ScreenTransition key="gallery" direction={transitionDirection}><GalleryScreen token={token} credits={credits} onStudio={() => setScreen('upload')} onAccount={() => setScreen('account')} /></ScreenTransition>;
  if (token && screen === 'account') return <ScreenTransition key="account" direction={transitionDirection}><AccountScreen token={token} email={userEmail} credits={credits} busy={Boolean(busy)} hasPassword={authProfile.has_password} providers={authProfile.providers} onStudio={() => setScreen('upload')} onGallery={() => setScreen('gallery')} onBuyCredits={() => setScreen('credits')} onLogout={logout} onDelete={deleteAccount} onDeleteSocial={deleteSocialAccount} /></ScreenTransition>;
  if (screen === 'scan') return (
    <ScreenTransition key="scan" direction={transitionDirection}><Shell><View style={s.flex}><TopBar title={l('Ürünü Tara', 'Scan Product')} onBack={() => setScreen('upload')} credits={credits} />
      <ScrollView contentContainerStyle={s.scanPage}>
        <Text style={s.headlineNoPad}>{l('Ürünü bir kez gösterin,\ntüm satış paketini hazırlayalım.', 'Show us the product once,\nget a complete sales pack.')}</Text>
        <Text style={s.scanLead}>{l('Üç referans, yapay zekânın logo, renk, doku ve oranları uydurmasını engeller.', 'Three references help preserve the real logo, color, texture, and proportions.')}</Text>
        <View style={s.scanSlots}>{scanRoles.map((role, index) => <Pressable key={role} onPress={index === scanImages.length ? takeScanPhoto : undefined} style={[s.scanSlot, scanImages[index] && s.scanSlotFilled]}>
          {scanImages[index] ? <Image source={{ uri: scanImages[index].uri }} style={s.scanSlotImage} /> : <><Text style={s.scanSlotNumber}>{index + 1}</Text><Text style={s.scanSlotTitle}>{role}</Text><Text style={s.scanSlotHint}>{index === scanImages.length ? l('Çekmek için dokun', 'Tap to capture') : l('Sırayla ekleyin', 'Add in order')}</Text></>}
          {scanImages[index] && <View style={s.scanRoleBadge}><Text style={s.scanRoleText}>{role}</Text></View>}
        </Pressable>)}</View>
        <View style={s.scanActions}><Outline title={l('Galeriden 1–3 Fotoğraf', 'Choose 1–3 Photos')} onPress={pickScanImages} disabled={Boolean(busy)} /><Outline title={l('Kamerayla Ekle', 'Add with Camera')} onPress={takeScanPhoto} disabled={scanImages.length >= 3 || Boolean(busy)} /></View>
        {scanImages.length > 0 && <Pressable onPress={() => { setScanImages([]); setUploadedScanImages([]); setScanReport(undefined); }}><Text style={s.clearScan}>{l('Fotoğrafları temizle', 'Clear photos')}</Text></Pressable>}
        <Text style={s.sectionLabel}>{l('ÜRÜN KATEGORİSİ', 'PRODUCT CATEGORY')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.categoryRow}>{categories.map((item) => <Pressable key={item.id} onPress={() => setCategory(item.id)} style={[s.categoryChip, category === item.id && s.categoryChipActive]}><Text style={[s.categoryText, category === item.id && s.categoryTextActive]}>{item.label}</Text></Pressable>)}</ScrollView>
        <View style={s.fidelityNote}><View style={s.fidelityIconWrap}><Feather name="shield" size={19} color={C.purple} /></View><View style={s.grow}><Text style={s.fidelityTitle}>{l('Ürün Kimliği Kilidi', 'Product Identity Lock')}</Text><Text style={s.fidelityText}>{l('Çıktılar kaynak fotoğraflarla karşılaştırılır. Renk, logo ve temel biçim korunmadan paket hazır sayılmaz.', 'Outputs are checked against your source photos. The pack is not considered ready unless color, logo, and core shape are preserved.')}</Text></View></View>
      </ScrollView>
      <View style={s.sticky}><Primary title={busy ?? (!token ? l('Giriş Yap ve Analiz Et  →', 'Sign In & Analyze  →') : l(`Taramayı Analiz Et (${scanImages.length}/3)  →`, `Analyze Scan (${scanImages.length}/3)  →`))} onPress={token ? analyzeProductScan : () => openAuthentication('scan')} disabled={scanImages.length === 0 || Boolean(busy)} purple /><Text style={s.hint}>{token ? l('Analiz ücretsizdir · AI görsel kredisi harcanmaz', 'Analysis is free · No AI image credits used') : l('Fotoğraflarınızı seçin; analizden önce hesabınızı bağlayın', 'Choose your photos and sign in before analysis')}</Text></View>
    </View></Shell></ScreenTransition>
  );
  if (screen === 'scan-review' && scanReport) return (
    <ScreenTransition key="scan-review" direction={transitionDirection}><Shell><View style={s.flex}><TopBar title={l('Tarama Raporu', 'Scan Report')} onBack={() => setScreen('scan')} credits={credits} />
      <ScrollView contentContainerStyle={s.scanPage}>
        <View style={[s.scoreHero, scanReport.readiness === 'retake' && s.scoreHeroBad]}><Text style={s.scoreEyebrow}>{l('ÜRÜN KİMLİĞİ GÜVENİ', 'PRODUCT IDENTITY CONFIDENCE')}</Text><Text style={s.scoreNumber}>%{scanReport.fidelity_score}</Text><Text style={s.scoreStatus}>{scanReport.readiness === 'ready' ? l('Üretime hazır', 'Ready to create') : scanReport.readiness === 'limited' ? l('Sınırlı referans', 'Limited references') : l('Yeniden çekim öneriliyor', 'Retake recommended')}</Text></View>
        <View style={s.metricRow}><Metric label={l('Açı kapsamı', 'Angle coverage')} value={`%${scanReport.coverage_score}`} /><Metric label={l('Fotoğraf kalitesi', 'Photo quality')} value={`%${scanReport.quality_score}`} /></View>
        <View style={s.reportCard}><Text style={s.reportTitle}>{l('Üretimden önce öneriler', 'Recommendations before creation')}</Text>{scanReport.recommendations.map((item) => <Text key={item} style={s.reportText}>• {item}</Text>)}</View>
        <View style={s.scanThumbs}>{scanImages.map((item, index) => <View key={`${item.uri}-${index}`} style={s.scanThumbWrap}><Image source={{ uri: item.uri }} style={s.scanThumb} /><Text style={s.scanThumbLabel}>{scanRoles[index]}</Text><Text style={s.scanThumbScore}>%{uploadedScanImages[index]?.quality.score ?? 0}</Text></View>)}</View>
      </ScrollView>
      <View style={s.sticky}><Primary title={l('Satış Paketini Seç  →', 'Choose Sales Pack  →')} onPress={() => setScreen('package')} disabled={scanReport.readiness === 'retake'} purple /><Text style={s.hint}>{scanReport.readiness === 'retake' ? l('Önce sorunlu fotoğrafı değiştirin', 'Replace the problematic photo first') : l('Referanslar yalnızca sizin hesabınızdan erişilebilir', 'Only your account can access these references')}</Text></View>
    </View></Shell></ScreenTransition>
  );
  if (screen === 'package' && scanReport) return (
    <ScreenTransition key="package" direction={transitionDirection}><Shell><View style={s.flex}><TopBar title={l('Satış Paketi', 'Sales Pack')} onBack={() => setScreen('scan-review')} credits={credits} />
      <ScrollView contentContainerStyle={s.packagePage}>
        <Text style={s.headlineNoPad}>{l('Tek görsel değil,\nsatışa hazır içerik seçin.', 'Choose sales-ready content,\nnot just one image.')}</Text><Text style={s.scanLead}>{l('İhtiyacınız kadar üretin; kullanılmayan AI çağrısına ödeme yapmayın.', 'Create only what you need and never pay for unused AI calls.')}</Text>
        {scanReport.packages.map((item, index) => <StaggerItem key={item.id} index={index}><Pressable onPress={() => choosePackage(item.id)} style={[s.packageCard, index === 2 && s.packageFeatured]}>
          <View style={s.packageHeader}><View><Text style={s.packageTitle}>{item.title}</Text><Text style={s.packageMode}>{item.fidelity_mode === 'pixel_locked' ? l('Piksel kilitli ürün', 'Pixel-locked product') : l('Çoklu referans koruması', 'Multi-reference protection')}</Text></View><View style={s.creditBubble}><Text style={s.creditBubbleText}>{item.credits} {l('KREDİ', 'CREDITS')}</Text></View></View>
          {item.outputs.map((output) => <Text key={output} style={s.packageOutput}>✓ {output}</Text>)}
          {item.id === 'complete_listing' && <Text style={s.packageSaving}>{l('3 ayrı satış görseli · tek arka plan temizleme', '3 sales images · one background removal')}</Text>}
        </Pressable></StaggerItem>)}
      </ScrollView>
    </View></Shell></ScreenTransition>
  );
  if (screen === 'perspective' && image) return (
    <ScreenTransition key="perspective" direction={transitionDirection}><Shell><View style={s.flex}><TopBar title={l('Perspektif Düzelt', 'Fix Perspective')} onBack={() => { setPerspectivePoints([]); setScreen('scene'); }} />
      <ScrollView contentContainerStyle={s.perspectivePage}>
        <Text style={s.headlineNoPad}>{l('Ön yüzün 4 köşesine dokunun', 'Tap the 4 corners of the front face')}</Text>
        <Text style={s.perspectiveHelp}>{l('Sırayla sol üst, sağ üst, sağ alt ve sol alt köşeyi seçin. Bu özellik kutu, kitap, tablo ve telefon gibi düz yüzeylerde çalışır.', 'Select top-left, top-right, bottom-right, then bottom-left. This works with flat surfaces such as boxes, books, frames, and phones.')}</Text>
        <Pressable
          style={[s.perspectiveImageWrap, { aspectRatio: image.width / image.height }]}
          onLayout={(event) => setPerspectiveLayout({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}
          onPress={(event) => addPerspectivePoint(event.nativeEvent.locationX, event.nativeEvent.locationY)}
        >
          <Image source={{ uri: image.uri }} style={s.perspectiveImage} resizeMode="stretch" />
          {perspectivePoints.map((point, index) => <View key={`${point.x}-${point.y}`} pointerEvents="none" style={[s.cornerPoint, { left: `${point.x * 100}%`, top: `${point.y * 100}%` }]}><Text style={s.cornerPointText}>{index + 1}</Text></View>)}
        </Pressable>
        <Text style={s.pointProgress}>{perspectivePoints.length}/4 {l('köşe seçildi', 'corners selected')}</Text>
        <View style={s.perspectiveActions}><Outline title={l('Son Noktayı Geri Al', 'Undo Last Point')} onPress={() => setPerspectivePoints((points) => points.slice(0, -1))} disabled={perspectivePoints.length === 0 || Boolean(busy)} /><Outline title={l('Temizle', 'Clear')} onPress={() => setPerspectivePoints([])} disabled={perspectivePoints.length === 0 || Boolean(busy)} /></View>
        <Primary title={busy ?? (!token ? l('Giriş Yap ve Ücretsiz Düzelt  →', 'Sign In & Fix Free  →') : l('Ücretsiz Düzelt  →', 'Fix for Free  →'))} onPress={token ? applyPerspectiveCorrection : () => openAuthentication('perspective')} disabled={perspectivePoints.length !== 4 || Boolean(busy)} purple />
        <Text style={s.hint}>{token ? l('Kredi kullanılmaz · Görünmeyen ürün yüzleri yeniden oluşturulmaz', 'No credits used · Hidden product faces are not recreated') : l('Düzeltme ücretsizdir; sonucu hesabınıza bağlamak için giriş gerekir', 'Correction is free; sign in to save it to your account')}</Text>
      </ScrollView>
    </View></Shell></ScreenTransition>
  );
  if (screen === 'upload') return (
    <ScreenTransition key="upload" direction={transitionDirection}><Shell><TopBar credits={token ? credits : undefined} onCredits={token ? () => setScreen('credits') : undefined} right={!token ? l('GİRİŞ', 'SIGN IN') : undefined} onRight={!token ? () => openAuthentication('upload') : undefined} />
      <ScrollView contentContainerStyle={s.page}>
        <StaggerItem><Text style={s.display}>{l('Fotoğraf değil,\nsatış paketi üretin.', 'Create a sales pack,\nnot just a photo.')}</Text><Text style={s.lead}>{l('Ürününüzü 3 açıdan gösterin; kimliğini koruyarak stüdyo çekimi, lifestyle görseli ve ilan içeriği hazırlayalım.', 'Show your product from 3 angles and create studio shots, lifestyle images, and listing copy while preserving its identity.')}</Text></StaggerItem>
        <StaggerItem index={1}><Pressable style={({ pressed }) => [s.scanHero, pressed && s.pressed]} onPress={() => { setScanImages([]); setUploadedScanImages([]); setScanReport(undefined); setScreen('scan'); }}>
          <View style={s.scanHeroTop}><View style={s.heroIcon}><Feather name="camera" size={22} color="#FFFFFF" /></View><View style={s.newBadge}><Text style={s.newBadgeText}>{l('ÖNERİLEN', 'RECOMMENDED')}</Text></View></View>
          <View><Text style={s.scanHeroEyebrow}>{l('ÇOKLU REFERANS', 'MULTI-REFERENCE')}</Text><Text style={s.scanHeroTitle}>{l('Ürünü Tara', 'Scan Product')}</Text>
          <Text style={s.scanHeroText}>{l('Ön, açı ve detay fotoğraflarıyla ürünün gerçek kimliğini koruyan bir satış seti oluşturun.', 'Use front, angle, and detail photos to create a sales set that preserves the real product identity.')}</Text></View>
          <View style={s.scanHeroFooter}><View style={s.heroStepRow}><HeroStep number="01" label={l('Ön', 'Front')} /><HeroStep number="02" label={l('Açı', 'Angle')} /><HeroStep number="03" label={l('Detay', 'Detail')} /></View><View style={s.heroArrowButton}><Feather name="arrow-up-right" size={19} color="#FFFFFF" /></View></View>
        </Pressable></StaggerItem>
        <StaggerItem index={2}><Pressable style={s.singlePhoto} onPress={chooseImageSource}><View style={s.singlePhotoIcon}><Feather name="image" size={18} color={C.purple} /></View><View style={s.grow}><Text style={s.singlePhotoTitle}>{l('Tek fotoğrafla hızlı düzenle', 'Quick Edit with One Photo')}</Text><Text style={s.singlePhotoText}>{l('Arka plan silme veya tek sahne için', 'For background removal or a single scene')}</Text></View><Feather name="chevron-right" size={20} color={C.muted} /></Pressable></StaggerItem>
      </ScrollView><BottomNav active="studio" onStudio={() => setScreen('upload')} onGallery={() => token ? setScreen('gallery') : openAuthentication('upload')} onAccount={() => token ? setScreen('account') : openAuthentication('upload')} credits={credits} guest={!token} />
    </Shell></ScreenTransition>
  );
  if (screen === 'scene') return (
    <ScreenTransition key="scene" direction={transitionDirection}><Shell><View style={s.flex}><TopBar title={l('Sahne Seç', 'Choose Scene')} onBack={() => setScreen(scanReport ? 'package' : 'upload')} />
      <ScrollView contentContainerStyle={s.scenePage}>
        <Text style={s.headline}>{packageKind === 'complete_listing' ? l('Tam Satış Paketi', 'Complete Sales Pack') : l('Kusursuz Sahneyi Seçin', 'Choose the Perfect Scene')}</Text><Text style={s.subhead}>{packageKind === 'complete_listing' ? l('Beyaz stüdyo, lifestyle ve sıcak ürün sahnesi birlikte üretilecek.', 'A white studio, lifestyle, and warm product scene will be created together.') : l('Ürününüzün hikayesini en iyi anlatan ortamı belirleyin.', 'Choose the setting that tells your product story best.')}</Text>
        {image && <View style={s.productStrip}><Image source={{ uri: image.uri }} style={s.thumb} /><View style={s.grow}><Text style={s.meta}>{l('SEÇİLEN ÜRÜN', 'SELECTED PRODUCT')}</Text><Text numberOfLines={1} style={s.filename}>{image.fileName}</Text><Text style={s.resolution}>{image.width} × {image.height} px</Text></View><Pressable onPress={chooseImageSource}><Text style={s.change}>{l('Değiştir', 'Change')}</Text></Pressable></View>}
        {image && <Pressable style={s.perspectiveAction} onPress={() => { setPerspectivePoints([]); setScreen('perspective'); }}><View style={s.perspectiveActionIcon}><Feather name="crop" size={18} color={C.purple} /></View><View style={s.grow}><Text style={s.perspectiveActionTitle}>{l('Perspektifi Düzelt', 'Fix Perspective')}</Text><Text style={s.perspectiveActionText}>{l('Kutu, kitap ve düz yüzeylerde ücretsiz geometrik düzeltme', 'Free geometric correction for boxes, books, and flat surfaces')}</Text></View><Feather name="chevron-right" size={19} color={C.purple} /></Pressable>}
        {checkingCorrection && <Text style={s.hint}>{l('Görsel hazırlanıyor…', 'Preparing image…')}</Text>}
        {freeCorrectionSuggested && <View style={s.freeTipCard}><Text style={s.freeTipTitle}>{l('Ücretsiz düzeltme yeterli olabilir', 'Free correction may be enough')}</Text><Text style={s.freeTipText}>{l('Bu görsel düz bir yüzey gibi görünüyor. 3 kredi harcamadan önce ücretsiz açı düzeltmeyi deneyin.', 'This looks like a flat surface. Try free angle correction before spending 3 credits.')}</Text><Pressable onPress={() => { setPerspectivePoints([]); setScreen('perspective'); }}><Text style={s.freeTipAction}>{l('Ücretsiz Dene  →', 'Try Free  →')}</Text></Pressable></View>}
        {image && Math.min(image.width, image.height) < 768 && !quality && <Text style={s.warning}>{l('Bu fotoğrafın çözünürlüğü düşük. Logo ve küçük ürün detayları yumuşayabilir.', 'This photo has low resolution. Logos and small product details may appear soft.')}</Text>}
        {quality && quality.issues.length > 0 && <View style={quality.grade === 'retake' ? s.qualityBad : s.qualityWarn}><Text style={s.qualityTitle}>{quality.grade === 'retake' ? l('Fotoğrafı yeniden çekmeniz önerilir', 'We recommend retaking the photo') : l('Fotoğraf kullanılabilir', 'Photo is usable')}</Text>{quality.issues.map((issue) => <Text key={issue.code} style={s.qualityText}>• {qualityIssueMessage(issue)}</Text>)}</View>}
        {packageKind === 'complete_listing' ? <View style={s.completeSummary}><Text style={s.completeSummaryTitle}>{l('3 satış görseli', '3 sales images')}</Text><Text style={s.completeSummaryText}>✓ {l('Beyaz fon ana ilan görseli', 'Main listing image on white')}</Text><Text style={s.completeSummaryText}>✓ {l('AI destekli profesyonel lifestyle açı', 'AI-assisted professional lifestyle angle')}</Text><Text style={s.completeSummaryText}>✓ {l('Sıcak masa üstü ürün sahnesi', 'Warm tabletop product scene')}</Text><Text style={s.completeSummaryNote}>{l('Arka plan yalnızca bir kez temizlenir; böylece maliyet düşük kalır.', 'The background is removed only once to keep the cost low.')}</Text></View> : <>
        <View style={s.renderModes}>
          <Text style={s.renderModeHeading}>{l('ÜRÜNE NASIL DAVRANALIM?', 'HOW SHOULD WE HANDLE THE PRODUCT?')}</Text>
          <Pressable onPress={() => setRenderMode('hybrid')} style={[s.renderModeCard, renderMode === 'hybrid' && s.renderModeSelected]}><View style={s.grow}><Text style={s.renderModeTitle}>{l('Kimliği Koru', 'Preserve Identity')}</Text><Text style={s.renderModeText}>{l('Gerçek ürün, logo ve dokular aynen kalır. Çoğu ürün için önerilir.', 'Keeps the real product, logo, and textures intact. Recommended for most products.')}</Text></View><Text style={s.renderModePrice}>1 {l('KREDİ', 'CREDIT')}</Text></Pressable>
          <Pressable onPress={() => setRenderMode('perspective')} style={[s.renderModeCard, renderMode === 'perspective' && s.renderModeSelected]}><View style={s.grow}><Text style={s.renderModeTitle}>{l('Profesyonel Yeniden Çekim', 'Professional Reshoot')}</Text><Text style={s.renderModeText}>{l('Açı, perspektif, kadraj, ışık ve mekânı ürün fotoğrafçısı gibi yeniden kurar. Tek fotoğrafta görünmeyen ayrıntıları tahmin edebilir.', 'Rebuilds angle, perspective, framing, lighting, and setting like a product photographer. It may infer details not visible in one photo.')}</Text></View><Text style={s.renderModePrice}>3 {l('KREDİ', 'CREDITS')}</Text></Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.carousel}>
          {scenes.map((item) => <SceneCard key={item.id} item={item} selected={scene.id === item.id} onPress={() => setScene(item)} />)}
        </ScrollView>
        </>}
      </ScrollView>
      <View style={s.sticky}><Primary title={!token ? l('Giriş Yap ve Üret  →', 'Sign In & Create  →') : packageKind === 'complete_listing' ? l('3 Görsellik Paketi Üret  →', 'Create 3-Image Pack  →') : l('Devam Et  →', 'Continue  →')} onPress={token ? processImage : () => openAuthentication('scene')} disabled={!canProcess} /><Text style={s.hint}>{token ? l(`${requiredCredits} kredi kullanılacak · ${credits} krediniz var`, `${requiredCredits} credits will be used · You have ${credits}`) : l('Kredileriniz, işlemleriniz ve görselleriniz hesabınıza güvenle bağlanır', 'Your credits, jobs, and images are securely linked to your account')}</Text></View>
    </View></Shell></ScreenTransition>
  );
  return (
    <ScreenTransition key="result" direction={transitionDirection}><Shell><KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar title={l('Sonuç', 'Result')} onBack={() => setScreen('scene')} right={`${credits} ${l('KREDİ', 'CREDITS')}`} />
      <ScrollView contentContainerStyle={s.resultScroll} keyboardShouldPersistTaps="handled">
        <View style={s.resultFrame}>{(showAfter ? resultURL : image?.uri) && <RevealImage uri={(showAfter ? resultURL : image?.uri)!} style={s.resultImage} />}
          <View style={s.toggle}><Toggle label={l('Önce', 'Before')} active={!showAfter} onPress={() => setShowAfter(false)} /><Toggle label={l('Sonra', 'After')} active={showAfter} onPress={() => setShowAfter(true)} /></View>
        </View>
        {resultURLs.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.resultGallery}>{resultURLs.map((url, index) => <Pressable key={url} onPress={() => { setResultURL(url); setShowAfter(true); }} style={[s.resultGalleryItem, resultURL === url && s.resultGallerySelected]}><Image source={{ uri: url }} style={s.resultGalleryImage} /><Text style={s.resultGalleryLabel}>{resultLabels[index] ?? ''}</Text></Pressable>)}</ScrollView>}
        <StaggerItem index={1}><View style={s.resultPanel}><View style={s.resultHeading}><View><Text style={s.headlineNoPad}>{resultURLs.length > 1 ? l('Satış Paketiniz Hazır', 'Your Sales Pack Is Ready') : l('Görseliniz Hazır', 'Your Image Is Ready')}</Text><Text style={s.resultMeta}>{resultURLs.length > 1 ? l('3 satış görseli · kimlik kontrollü · 5 kredi', '3 sales images · identity checked · 5 credits') : `${scene.title} · ${compositionMode === 'openai' ? l('Profesyonel yeniden çekim', 'Professional reshoot') : compositionMode === 'hybrid' ? l('Kimliği koruyan hibrit', 'Identity-preserving hybrid') : l('Hızlı sahne', 'Quick scene')} · ${compositionMode === 'openai' ? 3 : 1} ${l('kredi', 'credits')}`}</Text></View><View style={s.ready}><Text style={s.readyText}>{l('HAZIR ✓', 'READY ✓')}</Text></View></View>
          {basicMode && <Text style={s.warning}>{l('Temel silme modu kullanıldı. Düz ve tek renkli fonlarda en iyi sonucu verir.', 'Basic removal mode was used. It works best with flat, solid-color backgrounds.')}</Text>}
          {quality && quality.issues.length > 0 && <Text style={s.warning}>{quality.issues.map(qualityIssueMessage).join(' ')}</Text>}
          <View style={s.actions}><Outline title={l('İndir', 'Download')} icon="download" onPress={downloadResult} disabled={Boolean(busy)} /><Outline title={l('Paylaş', 'Share')} icon="share-2" onPress={shareResult} disabled={Boolean(busy)} /></View>
          {packageKind !== 'complete_listing' && compositionMode === 'openai' && resultObjectKey && (
            <View style={s.angleCard}>
              <Text style={s.angleTitle}>{l('Farklı Açı Ekle', 'Add Another Angle')}</Text>
              <Text style={s.angleText}>{l('Aynı ürün, aynı sahne — yalnızca kamera açısı değişir. Görünmeyen taraflar icat edilmez.', 'Same product, same scene — only the camera angle changes. Hidden sides are not invented.')}</Text>
              <View style={s.angleRow}>
                {(['three_quarter_left', 'high_angle', 'close_up'] as AngleVariant[]).map((angle) => (
                  <Pressable key={angle} onPress={() => requestAngleVariant(angle)} disabled={Boolean(busy) || credits < 1} style={[s.angleChip, (Boolean(busy) || credits < 1) && s.disabled]}>
                    <Text style={s.angleChipText}>{angleLabels[angle]}</Text>
                    <Text style={s.angleChipPrice}>1 {l('KREDİ', 'CREDIT')}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
          <Pressable style={s.aiButton} onPress={() => setCopyOpen((x) => !x)}><Text style={s.aiText}>{l('Satış Açıklaması Oluştur', 'Create Sales Description')}</Text></Pressable>
          {copyOpen && <StaggerItem><View style={s.copyForm}><Text style={s.meta}>{l('ÜRÜN ADI', 'PRODUCT NAME')}</Text><TextInput value={productName} onChangeText={setProductName} placeholder={l('Örn. El Yapımı Keten Çanta', 'e.g. Handmade Linen Bag')} placeholderTextColor="#929398" style={s.input} /><Text style={s.meta}>{l('ÖZELLİKLER', 'FEATURES')}</Text><TextInput value={features} onChangeText={setFeatures} placeholder={l('keten, fermuarlı, el yapımı', 'linen, zippered, handmade')} placeholderTextColor="#929398" style={s.input} /><Primary title={busy ?? l('Türkçe Metin Üret', 'Generate English Copy')} onPress={generateCopy} disabled={!productName.trim() || Boolean(busy)} purple />{copy ? <Text selectable style={s.copy}>{copy}</Text> : null}</View></StaggerItem>}
        </View></StaggerItem>
      </ScrollView><BottomNav active="studio" onStudio={() => setScreen('upload')} onGallery={() => setScreen('gallery')} onAccount={() => setScreen('account')} credits={credits} />
    </KeyboardAvoidingView></Shell></ScreenTransition>
  );
}

function LaunchScreen({ onFinished }: { onFinished: () => void }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(.92)).current;
  const exit = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, damping: 15, stiffness: 120, mass: .8, useNativeDriver: true }),
      ]),
      Animated.delay(520),
      Animated.timing(exit, { toValue: 0, duration: 300, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
    ]).start(({ finished }) => { if (finished) onFinished(); });
  }, [exit, onFinished, opacity, scale]);
  return <Animated.View style={[s.launch, { opacity: exit }]}><StatusBar style="light" /><Animated.View style={[s.launchBrand, { opacity, transform: [{ scale }] }]}><Image source={require('./assets/splash-icon.png')} style={s.launchMark} /><Text style={s.launchWordmark}>VITRIVO</Text><Text style={s.launchTagline}>{l('Satışa hazır ürün görselleri', 'Sales-ready product images')}</Text></Animated.View></Animated.View>;
}

function ScreenTransition({ children, direction = 1 }: PropsWithChildren<{ direction?: 1 | -1 }>) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [progress]);
  return <Animated.View style={[s.flex, { opacity: progress, transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [direction * 18, 0] }) }] }]}>{children}</Animated.View>;
}

function StaggerItem({ children, index = 0, style }: PropsWithChildren<{ index?: number; style?: ComponentProps<typeof Animated.View>['style'] }>) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 360, delay: 70 * index, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [index, progress]);
  return <Animated.View style={[style, { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>{children}</Animated.View>;
}

function RevealImage({ uri, style }: { uri: string; style: ComponentProps<typeof Image>['style'] }) {
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => { opacity.setValue(0); }, [opacity, uri]);
  return <Animated.Image source={{ uri }} style={[style, { opacity }]} onLoad={() => Animated.timing(opacity, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start()} />;
}

function AuthScreen({ busy, onClose, onAuthenticate, onSocialAuthenticate, onVerifyEmail }: {
  busy: boolean;
  onClose: () => void;
  onAuthenticate: (mode: 'login' | 'signup', email: string, password: string) => Promise<{ verificationToken?: string } | undefined>;
  onSocialAuthenticate: (provider: SocialProvider, identityToken: string, nonce?: string) => Promise<void>;
  onVerifyEmail: (token: string) => Promise<boolean>;
}) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordAgain, setPasswordAgain] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [verificationToken, setVerificationToken] = useState('');
  const [appleAvailable, setAppleAvailable] = useState(false);
  const incomingUrl = Linking.useURL();
  const panel = useRef(new Animated.Value(0)).current;

  useEffect(() => { void AppleAuthentication.isAvailableAsync().then(setAppleAvailable).catch(() => setAppleAvailable(false)); }, []);
  useEffect(() => { Animated.spring(panel, { toValue: 1, damping: 18, stiffness: 145, mass: .8, useNativeDriver: true }).start(); }, [panel]);
  useEffect(() => {
    if (!incomingUrl) return;
    const parsed = Linking.parse(incomingUrl);
    const tokenValue = parsed.queryParams?.token;
    const linkToken = Array.isArray(tokenValue) ? tokenValue[0] : tokenValue;
    if (!linkToken) return;
    const destination = `${parsed.hostname ?? ''}/${parsed.path ?? ''}`;
    if (destination.includes('verify-email')) { setVerificationToken(linkToken); setMode('verify'); }
    if (destination.includes('reset-password')) { setResetToken(linkToken); setMode('reset'); }
  }, [incomingUrl]);

  async function submit() {
    if (mode === 'login') return void await onAuthenticate(mode, email.trim(), password);
    if (mode === 'signup') {
      if (password !== passwordAgain) return void Alert.alert(l('Şifreler eşleşmiyor', 'Passwords do not match'), l('İki şifre alanını aynı girin.', 'Enter the same password in both fields.'));
      const result = await onAuthenticate(mode, email.trim(), password);
      if (result) { setVerificationToken(result.verificationToken ?? ''); setMode('verify'); }
      return;
    }
    if (mode === 'verify') {
      if (!verificationToken) return void Alert.alert(l('E-postanızı kontrol edin', 'Check your email'), l('Doğrulama bağlantısını bu iPhone’da açın.', 'Open the verification link on this iPhone.'));
      await onVerifyEmail(verificationToken);
      return;
    }
    if (mode === 'forgot') {
      try {
        const result = await requestJSON<{ message: string; reset_token?: string }>('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email: email.trim(), language: appLanguage }) });
        if (result.reset_token) { setResetToken(result.reset_token); setMode('reset'); }
        else { Alert.alert(l('E-postanızı kontrol edin', 'Check your email'), l(result.message, 'If this email is registered, a password reset link has been sent.')); setMode('login'); }
      } catch (error) { showError(error); }
      return;
    }
    try {
      await requestJSON('/api/auth/reset-password', { method: 'POST', body: JSON.stringify({ token: resetToken, password }) });
      Alert.alert(l('Şifre yenilendi', 'Password updated'), l('Yeni şifrenizle giriş yapabilirsiniz.', 'You can now sign in with your new password.')); setPassword(''); setMode('login');
    } catch (error) { showError(error); }
  }

  async function signInWithProvider(provider: SocialProvider) {
    try {
      const credential = await requestSocialCredential(provider);
      if (credential) await onSocialAuthenticate(provider, credential.identityToken, credential.nonce);
    } catch (error) {
      if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return;
      showError(error);
    }
  }

  async function resendVerification() {
    try {
      const result = await requestJSON<{ message: string; verification_token?: string }>('/api/auth/resend-verification', { method: 'POST', body: JSON.stringify({ email: email.trim(), language: appLanguage }) });
      if (result.verification_token) setVerificationToken(result.verification_token);
      Alert.alert(l('Bağlantı gönderildi', 'Link sent'), l(result.message, 'If the email is awaiting verification, a new link has been sent.'));
    } catch (error) { showError(error); }
  }

  const title = mode === 'signup' ? l('Hesap oluştur', 'Create account') : mode === 'verify' ? l('E-postanızı doğrulayın', 'Verify your email') : mode === 'forgot' ? l('Şifremi unuttum', 'Forgot password') : mode === 'reset' ? l('Yeni şifre belirle', 'Set a new password') : l('Tekrar hoş geldiniz', 'Welcome back');
  const passwordStrong = password.length >= 10 && /\p{L}/u.test(password) && /\d/.test(password);
  const isEntry = mode === 'login' || mode === 'signup';
  const subtitle = mode === 'verify' ? l(`${email || 'E-posta adresinize'} gönderdiğimiz bağlantıyı açın.`, `Open the link we sent to ${email || 'your email address'}.`) : mode === 'forgot' ? l('Şifre yenileme bağlantısı için e-posta adresinizi yazın.', 'Enter your email address to receive a password reset link.') : mode === 'reset' ? l('En az 10 karakter, bir harf ve bir rakam içeren yeni şifrenizi belirleyin.', 'Choose a password with at least 10 characters, one letter, and one number.') : l('Ürün fotoğraflarınızı profesyonel sahnelere dönüştürün.', 'Turn product photos into professional scenes.');
  const submitTitle = busy ? l('Lütfen bekleyin…', 'Please wait…') : mode === 'signup' ? l('Hesap Oluştur', 'Create Account') : mode === 'verify' ? l('Doğrulamayı Tamamla', 'Complete Verification') : mode === 'forgot' ? l('Bağlantı Gönder', 'Send Link') : mode === 'reset' ? l('Şifreyi Yenile', 'Reset Password') : l('Giriş Yap', 'Sign In');
  const submitDisabled = busy || ((mode === 'login' || mode === 'signup' || mode === 'forgot') && !email.trim()) || ((mode === 'signup' || mode === 'reset') && !passwordStrong) || (mode === 'login' && !password) || (mode === 'signup' && (!termsAccepted || password !== passwordAgain));
  const showPasswordToggle = (
    <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={8}><T variant="footnote" color={palette.accent}>{showPassword ? l('Gizle', 'Hide') : l('Göster', 'Show')}</T></Pressable>
  );
  return <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }}><StatusBar style="dark" /><Animated.View style={[{ flex: 1 }, { opacity: panel, transform: [{ translateY: panel.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }] }]}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: space.xxxl, justifyContent: 'center' }} keyboardShouldPersistTaps="handled">
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.xxl }}>
      <View style={{ width: 44, height: 44, borderRadius: radius.md, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#FFF', fontWeight: '800', fontSize: 20 }}>V</Text></View>
      {isEntry && <Pressable accessibilityRole="button" accessibilityLabel={l('Kapat', 'Close')} onPress={onClose} hitSlop={10}><Feather name="x" size={22} color={palette.inkMuted} /></Pressable>}
    </View>
    <T variant="display">{title}</T>
    <T variant="body" color={palette.inkMuted} style={{ marginTop: space.sm, marginBottom: space.xl }}>{subtitle}</T>

    {isEntry && <View style={{ gap: space.md, marginBottom: space.lg }}>
      {GOOGLE_SIGN_IN_ENABLED && Platform.OS !== 'web' && (
        <Button variant="black" icon="chrome" title={l('Google ile Devam Et', 'Continue with Google')} onPress={() => void signInWithProvider('google')} disabled={busy} />
      )}
      {appleAvailable && <AppleAuthentication.AppleAuthenticationButton buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE} buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK} cornerRadius={radius.lg} style={{ width: '100%', height: 54 }} onPress={() => void signInWithProvider('apple')} />}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginVertical: space.xs }}>
        <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: palette.hairline }} />
        <T variant="caption" color={palette.inkFaint}>{l('VEYA', 'OR')}</T>
        <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: palette.hairline }} />
      </View>
    </View>}

    {mode !== 'reset' && mode !== 'verify' && (
      <Field label={l('E-posta', 'Email')} autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} placeholder={l('ornek@eposta.com', 'name@example.com')} />
    )}
    {mode !== 'forgot' && mode !== 'verify' && (
      <Field label={l('Şifre', 'Password')} secureTextEntry={!showPassword} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChangeText={setPassword} placeholder={l('En az 10 karakter', 'At least 10 characters')} right={showPasswordToggle} />
    )}
    {mode === 'signup' && <>
      <Field label={l('Şifreyi tekrar yazın', 'Confirm password')} secureTextEntry={!showPassword} autoComplete="new-password" value={passwordAgain} onChangeText={setPasswordAgain} placeholder={l('Şifrenizi tekrar yazın', 'Enter your password again')} />
      <T variant="footnote" color={passwordStrong ? palette.success : palette.inkMuted} style={{ marginTop: -space.xs, marginBottom: space.md }}>{passwordStrong ? l('Güçlü parola koşulları tamam', 'Strong password requirements met') : l('10+ karakter · en az 1 harf · en az 1 rakam', '10+ characters · at least 1 letter · at least 1 number')}</T>
      <Pressable onPress={() => setTermsAccepted((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.lg }}>
        <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: termsAccepted ? palette.accent : palette.hairline, backgroundColor: termsAccepted ? palette.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {termsAccepted && <Feather name="check" size={14} color="#FFF" />}
        </View>
        <Text style={[{ flex: 1 }, { color: palette.inkMuted, fontSize: 13, lineHeight: 18 }]}>
          <Text onPress={() => void Linking.openURL(`${API_URL}/terms`)} style={{ color: palette.accent, fontWeight: '700' }}>{l('Kullanım Koşulları', 'Terms of Use')}</Text>
          {l(' ve ', ' and ')}
          <Text onPress={() => void Linking.openURL(`${API_URL}/privacy`)} style={{ color: palette.accent, fontWeight: '700' }}>{l('Gizlilik Politikası', 'Privacy Policy')}</Text>
          {l('’nı kabul ediyorum.', '.')}
        </Text>
      </Pressable>
    </>}

    <Button variant="primary" title={submitTitle} onPress={submit} disabled={submitDisabled} loading={busy && !isEntry} />

    <View style={{ marginTop: space.lg, gap: space.sm, alignItems: 'center' }}>
      {mode === 'verify' && <Pressable onPress={resendVerification}><T variant="footnote" color={palette.accent}>{l('Doğrulama bağlantısını tekrar gönder', 'Resend verification link')}</T></Pressable>}
      {mode === 'login' && <Pressable onPress={() => setMode('forgot')}><T variant="footnote" color={palette.accent}>{l('Şifremi unuttum', 'Forgot password')}</T></Pressable>}
      {isEntry && <Pressable onPress={() => setMode(mode === 'login' ? 'signup' : 'login')}><T variant="footnote" color={palette.accent}>{mode === 'login' ? l('Hesabınız yok mu? Kayıt olun', "Don't have an account? Sign up") : l('Zaten hesabınız var mı? Giriş yapın', 'Already have an account? Sign in')}</T></Pressable>}
      {(mode === 'forgot' || mode === 'reset' || mode === 'verify') && <Pressable onPress={() => setMode('login')}><T variant="footnote" color={palette.accent}>{l('Giriş ekranına dön', 'Back to sign in')}</T></Pressable>}
    </View>
  </ScrollView></KeyboardAvoidingView></Animated.View></SafeAreaView>;
}

function AccountScreen({ token, email, credits, busy, hasPassword, providers, onStudio, onGallery, onBuyCredits, onLogout, onDelete, onDeleteSocial }: {
  token: string;
  email: string;
  credits: number;
  busy: boolean;
  hasPassword: boolean;
  providers: SocialProvider[];
  onStudio: () => void;
  onGallery: () => void;
  onBuyCredits: () => void;
  onLogout: () => void;
  onDelete: (password: string) => void;
  onDeleteSocial: (provider: SocialProvider) => void;
}) {
  const [password, setPassword] = useState('');
  const [creditHistory, setCreditHistory] = useState<CreditHistoryItem[]>([]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  useEffect(() => { void requestJSON<{ transactions: CreditHistoryItem[] }>('/api/credits/history', {}, token).then((data) => setCreditHistory(data.transactions)).catch(() => undefined); }, [token, credits]);
  function confirmPasswordDelete() {
    Alert.alert(l('Hesabı kalıcı olarak sil', 'Permanently delete account'), l('Hesabınız ve ilişkili kayıtlarınız geri alınamayacak şekilde silinecek.', 'Your account and related records will be permanently deleted.'), [
      { text: l('Vazgeç', 'Cancel'), style: 'cancel' },
      { text: l('Hesabı Sil', 'Delete Account'), style: 'destructive', onPress: () => onDelete(password) },
    ]);
  }
  function confirmSocialDelete(provider: SocialProvider) {
    const providerName = provider === 'apple' ? 'Apple' : 'Google';
    Alert.alert(l('Hesabı kalıcı olarak sil', 'Permanently delete account'), l(`Önce ${providerName} hesabınızla kimliğinizi tekrar doğrulayacağız. Tüm verileriniz kalıcı olarak silinecek.`, `We will first verify your identity with ${providerName}. All your data will be permanently deleted.`), [
      { text: l('Vazgeç', 'Cancel'), style: 'cancel' },
      { text: l(`${providerName} ile Doğrula ve Sil`, `Verify with ${providerName} & Delete`), style: 'destructive', onPress: () => onDeleteSocial(provider) },
    ]);
  }
  return <Shell><View style={s.flex}><TopBar title={l('Hesabım', 'My Account')} /><ScrollView contentContainerStyle={s.accountPage} keyboardShouldPersistTaps="handled">
    <View style={s.accountHero}>
      <View style={s.accountHeroTop}><View style={s.accountAvatar}><Feather name="user" size={21} color={C.purple} /></View><View style={s.grow}><Text style={s.accountEyebrow}>{l('VITRIVO HESABI', 'VITRIVO ACCOUNT')}</Text><Text numberOfLines={1} style={s.accountHeroEmail}>{email}</Text></View></View>
      <View style={s.accountBalanceRow}><View><Text style={s.accountBalanceLabel}>{l('KULLANILABİLİR BAKİYE', 'AVAILABLE BALANCE')}</Text><View style={s.accountBalanceValue}><Text style={s.accountCredits}>{credits}</Text><Text style={s.accountCreditUnit}>{l('kredi', 'credits')}</Text></View></View><Pressable accessibilityRole="button" onPress={onBuyCredits} style={({ pressed }) => [s.accountBuyButton, pressed && s.pressed]}><Feather name="plus" size={17} color={C.purple} /><Text style={s.accountBuyText}>{l('Kredi Al', 'Buy Credits')}</Text></Pressable></View>
    </View>

    <View><Text style={s.accountSectionLabel}>{l('KREDİLER', 'CREDITS')}</Text><View style={s.historyCard}><View style={s.historyHeader}><Text style={s.historyTitle}>{l('Kredi hareketleri', 'Credit activity')}</Text><Feather name="activity" size={17} color={C.muted} /></View>{creditHistory.length === 0 ? <View style={s.historyEmptyRow}><View style={s.emptySmallIcon}><Feather name="credit-card" size={18} color={C.muted} /></View><View style={s.grow}><Text style={s.historyEmptyTitle}>{l('Henüz hareket yok', 'No activity yet')}</Text><Text style={s.historyEmpty}>{l('Satın aldığınız krediler burada görünecek.', 'Credits you purchase will appear here.')}</Text></View></View> : creditHistory.slice(0, 10).map((item) => <View key={item.id} style={s.historyRow}><View><Text style={s.historyProduct}>{l(`${item.credits_added} kredi satın alındı`, `${item.credits_added} credits purchased`)}</Text><Text style={s.historyDate}>{formatLocalDate(item.created_at)}</Text></View><View style={s.historyAmountPill}><Text style={s.historyAmount}>+{item.credits_added}</Text></View></View>)}</View></View>

    <View><Text style={s.accountSectionLabel}>{l('HESAP VE DESTEK', 'ACCOUNT & SUPPORT')}</Text><View style={s.accountMenu}>
      <AccountMenuRow icon="shield" title={l('Gizlilik Politikası', 'Privacy Policy')} onPress={() => void Linking.openURL(`${API_URL}/privacy`)} />
      <AccountMenuRow icon="file-text" title={l('Kullanım Koşulları', 'Terms of Use')} onPress={() => void Linking.openURL(`${API_URL}/terms`)} />
      <AccountMenuRow icon="help-circle" title={l('Yardım ve Destek', 'Help & Support')} onPress={() => void Linking.openURL(`${API_URL}/support`)} />
      <AccountMenuRow icon="log-out" title={l('Çıkış Yap', 'Sign Out')} onPress={onLogout} disabled={busy} />
      <AccountMenuRow icon="trash-2" title={l('Hesabı ve verileri sil', 'Delete account and data')} onPress={() => setDeleteOpen((open) => !open)} destructive last />
    </View></View>

    {deleteOpen && <View style={s.dangerCard}><View style={s.dangerHeading}><View style={s.dangerIcon}><Feather name="alert-triangle" size={17} color="#A12626" /></View><View style={s.grow}><Text style={s.dangerTitle}>{l('Kalıcı hesap silme', 'Permanent account deletion')}</Text><Text style={s.dangerText}>{l('Bu işlem geri alınamaz ve tüm verilerinizi siler.', 'This cannot be undone and removes all your data.')}</Text></View></View>
      {hasPassword ? <><TextInput secureTextEntry value={password} onChangeText={setPassword} placeholder={l('Mevcut şifreniz', 'Current password')} placeholderTextColor="#929398" style={s.deleteInput} /><Pressable disabled={password.length < 10 || busy} onPress={confirmPasswordDelete} style={[s.deleteButton, (password.length < 10 || busy) && s.disabled]}><Text style={s.deleteText}>{l('Hesabı Kalıcı Olarak Sil', 'Permanently Delete Account')}</Text></Pressable></> : <><Text style={s.dangerProviderText}>{l('Hesabınızı oluşturduğunuz sağlayıcıyla tekrar doğrulayın.', 'Verify again with the provider used to create your account.')}</Text>{providers.map((provider) => <Pressable key={provider} disabled={busy} onPress={() => confirmSocialDelete(provider)} style={[s.deleteButton, busy && s.disabled]}><Text style={s.deleteText}>{l(`${provider === 'apple' ? 'Apple' : 'Google'} ile Doğrula ve Sil`, `Verify with ${provider === 'apple' ? 'Apple' : 'Google'} & Delete`)}</Text></Pressable>)}</>}
    </View>}
  </ScrollView><BottomNav active="account" onStudio={onStudio} onGallery={onGallery} onAccount={() => undefined} credits={credits} /></View></Shell>;
}

function GalleryScreen({ token, credits, onStudio, onAccount }: { token: string; credits: number; onStudio: () => void; onAccount: () => void }) {
  const [jobs, setJobs] = useState<GalleryJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  useEffect(() => { void requestJSON<{ jobs: GalleryJob[] }>('/api/images', {}, token).then((data) => setJobs(data.jobs)).catch((reason) => setError(reason instanceof Error ? reason.message : l('Geçmiş alınamadı.', 'Could not load history.'))).finally(() => setLoading(false)); }, [token]);
  const completed = jobs.filter((job) => job.status === 'completed' && job.final_url);
  return <Shell><View style={s.flex}><TopBar title={l('Galeri', 'Gallery')} credits={credits} /><ScrollView contentContainerStyle={s.galleryPage}>
    <Text style={s.headlineNoPad}>{l('Ürün görselleriniz', 'Your product images')}</Text><Text style={s.storeLead}>{l('Sonuçlar yalnızca hesabınızla açılan süreli bağlantılar üzerinden gösterilir.', 'Results are shown through temporary links accessible only from your account.')}</Text>
    {loading && <ActivityIndicator color={C.purple} />}{error && <Text style={s.warning}>{error}</Text>}
    {!loading && completed.length === 0 && <View style={s.emptyGallery}><View style={s.emptyGalleryIcon}><Feather name="image" size={28} color={C.purple} /></View><Text style={s.emptyGalleryTitle}>{l('İlk ürününüzü hazırlayın', 'Create your first product image')}</Text><Text style={s.emptyGalleryText}>{l('Oluşturduğunuz profesyonel ürün görselleri burada güvenle saklanır.', 'Your professional product images are stored securely here.')}</Text><View style={s.emptyAction}><Primary title={l('Stüdyoya Git', 'Go to Studio')} onPress={onStudio} purple /></View></View>}
    <View style={s.galleryGrid}>{completed.map((job, index) => <StaggerItem key={job.id} index={index % 6} style={s.galleryMotionItem}><View style={[s.galleryCard, s.galleryCardMotion]}><RevealImage uri={job.final_url!} style={s.galleryImage} /><View style={s.galleryCopy}><Text style={s.galleryTitle}>{job.scene_id ? scenes.find((item) => item.id === job.scene_id)?.title ?? l('Ürün Görseli', 'Product Image') : l('Ürün Görseli', 'Product Image')}</Text><Text style={s.galleryMeta}>{formatLocalDate(job.created_at)} · {job.credit_cost} {l('kredi', 'credits')}</Text></View></View></StaggerItem>)}</View>
  </ScrollView><BottomNav active="gallery" onStudio={onStudio} onGallery={() => undefined} onAccount={onAccount} credits={credits} /></View></Shell>;
}

function CreditStoreScreen({ token, userId, credits, onBalance, onBack }: { token: string; userId: string; credits: number; onBalance: (balance: number) => void; onBack: () => void }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState<string>();
  const [storeError, setStoreError] = useState<string>();
  const [iap, setIap] = useState<typeof import('expo-iap')>();

  async function verifyAndFinish(module: typeof import('expo-iap'), purchase: Purchase) {
    if (!purchase.purchaseToken) throw new Error(l('Apple satın alma imzası alınamadı.', 'Could not retrieve the Apple purchase signature.'));
    const result = await requestJSON<{ balance: number; credited: boolean; credits_added: number }>('/api/iap/verify', {
      method: 'POST', body: JSON.stringify({ signed_transaction_info: purchase.purchaseToken }),
    }, token);
    await module.finishTransaction({ purchase, isConsumable: true });
    onBalance(result.balance);
    Alert.alert(result.credited ? l('Krediler eklendi', 'Credits added') : l('Satın alma zaten işlendi', 'Purchase already processed'), result.credited ? l(`${result.credits_added} kredi hesabınıza eklendi.`, `${result.credits_added} credits were added to your account.`) : l('Bu Apple işlemi daha önce hesabınıza eklenmiş.', 'This Apple transaction was already added to your account.'));
  }

  useEffect(() => {
    let mounted = true;
    let updateSubscription: { remove: () => void } | undefined;
    let errorSubscription: { remove: () => void } | undefined;
    let module: typeof import('expo-iap') | undefined;
    void (async () => {
      try {
        module = await import('expo-iap');
        await module.initConnection();
        updateSubscription = module.purchaseUpdatedListener((purchase) => {
          void verifyAndFinish(module!, purchase).catch(showError).finally(() => setPurchasing(undefined));
        });
        errorSubscription = module.purchaseErrorListener((error) => {
          setPurchasing(undefined);
          if (error.code !== 'user-cancelled') showError(new Error(error.message));
        });
        const loaded = await module.fetchProducts({ skus: [...CREDIT_PRODUCT_IDS], type: 'in-app' });
        if (mounted) { setIap(module); setProducts(loaded as Product[]); }
      } catch (error) {
        if (mounted) setStoreError(error instanceof Error ? error.message : l('App Store bağlantısı kurulamadı.', 'Could not connect to the App Store.'));
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
      updateSubscription?.remove();
      errorSubscription?.remove();
      if (module) void module.endConnection();
    };
  }, [token, userId]);

  async function buy(productId: string) {
    if (!iap || !userId) return;
    setPurchasing(productId);
    try {
      await iap.requestPurchase({ request: { apple: { sku: productId, quantity: 1, appAccountToken: userId }, google: { skus: [productId] } }, type: 'in-app' });
    } catch (error) {
      setPurchasing(undefined);
      showError(error);
    }
  }

  async function restore() {
    if (!iap) return;
    setPurchasing('restore');
    try {
      const purchases = await iap.getAvailablePurchases({ alsoPublishToEventListenerIOS: false });
      const matching = purchases.filter((purchase) => CREDIT_PRODUCT_IDS.includes(purchase.productId as (typeof CREDIT_PRODUCT_IDS)[number]));
      for (const purchase of matching) await verifyAndFinish(iap, purchase);
      if (matching.length === 0) Alert.alert(l('Tamamlandı', 'Completed'), l('Bekleyen veya tamamlanmamış bir kredi satın alımı bulunamadı.', 'No pending or unfinished credit purchases were found.'));
    } catch (error) { showError(error); } finally { setPurchasing(undefined); }
  }

  return <Shell><TopBar title={l('Kredi Mağazası', 'Credit Store')} onBack={onBack} credits={credits} /><ScrollView contentContainerStyle={s.storePage}>
    <Text style={s.headlineNoPad}>{l('İhtiyacınız kadar kredi alın.', 'Buy only the credits you need.')}</Text><Text style={s.storeLead}>{l('Tek seferlik satın alımdır. Abonelik veya otomatik yenileme yoktur.', 'One-time purchase. No subscription or automatic renewal.')}</Text>
    {loading && <ActivityIndicator color={C.purple} />}
    {storeError && <View style={s.qualityWarn}><Text style={s.qualityTitle}>{l('App Store bağlantısı hazır değil', 'App Store connection is not ready')}</Text><Text style={s.qualityText}>{storeError}</Text><Text style={s.qualityText}>{l('Satın alma Expo Go’da çalışmaz; development build veya TestFlight gerekir.', 'Purchases do not work in Expo Go; use a development build or TestFlight.')}</Text></View>}
    {CREDIT_PRODUCT_IDS.map((productId, index) => {
      const product = products.find((item) => item.id === productId);
      const amount = CREDIT_AMOUNTS[productId];
      return <StaggerItem key={productId} index={index}><View style={[s.storeCard, amount === 100 && s.storeCardFeatured]}><View style={s.storeIcon}><Feather name={amount === 100 ? 'award' : 'zap'} size={19} color={C.purple} /></View><View style={s.grow}><View style={s.storeTitleRow}><Text style={s.storeCredits}>{amount} {l('Kredi', 'Credits')}</Text>{amount === 100 && <Text style={s.bestValue}>{l('EN AVANTAJLI', 'BEST VALUE')}</Text>}</View><Text style={s.storeDescription}>{amount === 10 ? l('Başlangıç paketi', 'Starter pack') : amount === 30 ? l('Düzenli satıcılar için', 'For regular sellers') : l('Yüksek hacimli mağazalar için', 'For high-volume stores')}</Text></View><Pressable disabled={!product || Boolean(purchasing)} onPress={() => void buy(productId)} style={[s.storeBuy, (!product || Boolean(purchasing)) && s.disabled]}><Text style={s.storeBuyText}>{purchasing === productId ? l('İşleniyor…', 'Processing…') : product?.displayPrice ?? l('Yakında', 'Coming soon')}</Text></Pressable></View></StaggerItem>;
    })}
    <Outline title={purchasing === 'restore' ? l('Kontrol ediliyor…', 'Checking…') : l('Satın Alımları Geri Yükle', 'Restore Purchases')} onPress={() => void restore()} disabled={!iap || Boolean(purchasing)} />
    <Text style={s.storeFootnote}>{l('Fiyatlar Apple kimliğinizin App Store ülkesine göre yerel para biriminde gösterilir. Krediler tüketilebilir uygulama içi satın alımlardır; aynı işlem iki kez kredi vermez.', 'Prices are shown in the local currency of your Apple ID storefront. Credits are consumable in-app purchases; the same transaction never grants credits twice.')}</Text>
  </ScrollView></Shell>;
}

function Processing({ step, message, onCancel }: { step: number; message?: string; onCancel?: () => void }) {
  const steps = [l('Fotoğraf yükleniyor', 'Uploading photo'), l('Arka plan temizleniyor', 'Removing background'), l('Ürün sahneye yerleştiriliyor', 'Placing product in scene'), l('Gölge ve ışık ayarlanıyor', 'Adjusting shadows and lighting')];
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start(); return () => loop.stop();
  }, [pulse]);
  return <SafeAreaView style={s.processing}><StatusBar style="dark" /><Animated.View style={[s.orb, { transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.055] }) }] }]}><ActivityIndicator size="large" color={C.purple} /></Animated.View><Text style={s.processingTitle}>{l('Görsel işleniyor', 'Processing image')}</Text><View style={s.steps}>{steps.map((x, i) => <ProcessingStep key={x} label={i === step ? message ?? x : x} state={i < step ? 'done' : i === step ? 'active' : 'waiting'} />)}</View><Text style={s.processingNote}>{l('Uygulamayı kapatsanız bile işlem sunucuda devam eder.', 'The job continues on the server even if you close the app.')}</Text>{onCancel && <Pressable onPress={onCancel} style={s.cancelJob}><Text style={s.cancelJobText}>{l('İşlemi İptal Et', 'Cancel Job')}</Text></Pressable>}</SafeAreaView>;
}

function ProcessingStep({ label, state }: { label: string; state: 'done' | 'active' | 'waiting' }) {
  const progress = useRef(new Animated.Value(state === 'waiting' ? 0 : 1)).current;
  useEffect(() => { Animated.spring(progress, { toValue: state === 'waiting' ? 0 : 1, damping: 16, stiffness: 150, useNativeDriver: true }).start(); }, [progress, state]);
  return <Animated.View style={[s.step, state === 'waiting' && s.faded, { transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 5] }) }] }]}><View style={[s.dot, state === 'done' && s.done, state === 'active' && s.activeDot]}><Text style={[s.dotText, state !== 'waiting' && s.whiteText]}>{state === 'done' ? '✓' : state === 'active' ? '•' : '·'}</Text></View><Text style={[s.stepText, state === 'active' && s.bold]}>{label}</Text></Animated.View>;
}

function Shell({ children }: PropsWithChildren) { return <SafeAreaView edges={['top', 'left', 'right']} style={s.safe}><StatusBar style="dark" />{children}</SafeAreaView>; }
function TopBar({ title, onBack, credits, onCredits, right, onRight }: { title?: string; onBack?: () => void; credits?: number; onCredits?: () => void; right?: string; onRight?: () => void }) { return <View style={s.topbar}><View style={s.side}>{onBack ? <Pressable style={s.back} onPress={onBack}><Text style={s.arrow}>←</Text><Text style={s.backText}>{l('Geri', 'Back')}</Text></Pressable> : <Text style={s.topBrand}>VITRIVO</Text>}</View>{title && <Text style={s.topTitle}>{title}</Text>}<View style={[s.side, s.sideRight]}>{credits !== undefined && (onCredits ? <Pressable accessibilityRole="button" accessibilityLabel={l(`${credits} kredi, kredi mağazasını aç`, `${credits} credits, open credit store`)} onPress={onCredits} style={({ pressed }) => [s.credit, pressed && s.pressed]}><Text style={s.creditText}>{credits} {l('kredi', 'credits')}</Text><Feather name="plus-circle" size={13} color={C.purple} /></Pressable> : <View style={s.credit}><Text style={s.creditText}>{credits} {l('kredi', 'credits')}</Text></View>)}{right && (onRight ? <Pressable onPress={onRight} style={s.topAction}><Text style={s.rightText}>{right}</Text></Pressable> : <Text style={s.rightText}>{right}</Text>)}</View></View>; }
function SceneCard({ item, selected, onPress }: { item: Scene; selected: boolean; onPress: () => void }) { const scale = useRef(new Animated.Value(1)).current; useEffect(() => { Animated.spring(scale, { toValue: selected ? 1.018 : 1, damping: 17, stiffness: 180, useNativeDriver: true }).start(); }, [scale, selected]); return <Animated.View style={{ transform: [{ scale }] }}><Pressable onPress={onPress} style={[s.card, selected && s.cardSelected]}><View><Image source={item.image} style={s.cardImage} />{selected && <View style={s.check}><Text style={s.checkText}>✓</Text></View>}</View><View style={s.cardCopy}><Text style={s.cardTitle}>{item.title}</Text><Text style={s.cardDesc}>{item.description}</Text></View></Pressable></Animated.View>; }
function Primary({ title, onPress, disabled, purple }: { title: string; onPress: () => void; disabled?: boolean; purple?: boolean }) { const scale = useRef(new Animated.Value(1)).current; const release = () => Animated.spring(scale, { toValue: 1, damping: 14, stiffness: 260, useNativeDriver: true }).start(); return <AnimatedPressable onPress={onPress} disabled={disabled} onPressIn={() => Animated.spring(scale, { toValue: .975, damping: 18, stiffness: 300, useNativeDriver: true }).start()} onPressOut={release} style={[s.primary, purple && s.primaryPurple, disabled && s.disabled, { transform: [{ scale }] }]}><Text style={s.primaryText}>{title}</Text></AnimatedPressable>; }
function Outline({ title, icon, onPress, disabled }: { title: string; icon?: FeatherIconName; onPress: () => void; disabled?: boolean }) { const scale = useRef(new Animated.Value(1)).current; const release = () => Animated.spring(scale, { toValue: 1, damping: 14, stiffness: 260, useNativeDriver: true }).start(); return <AnimatedPressable onPress={onPress} disabled={disabled} onPressIn={() => Animated.spring(scale, { toValue: .975, damping: 18, stiffness: 300, useNativeDriver: true }).start()} onPressOut={release} style={[s.outline, disabled && s.disabled, { transform: [{ scale }] }]}>{icon && <Feather name={icon} size={16} color={C.ink} />}<Text style={s.outlineText}>{title}</Text></AnimatedPressable>; }
function Toggle({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) { return <Pressable onPress={onPress} style={[s.toggleButton, active && s.toggleActive]}><Text style={[s.toggleText, active && s.whiteText]}>{label}</Text></Pressable>; }
function HeroStep({ number, label }: { number: string; label: string }) { return <View style={s.heroStep}><Text style={s.heroStepNumber}>{number}</Text><Text style={s.heroStepLabel}>{label}</Text></View>; }
function Metric({ label, value }: { label: string; value: string }) { return <View style={s.metric}><Text style={s.metricValue}>{value}</Text><Text style={s.metricLabel}>{label}</Text></View>; }
function AccountMenuRow({ icon, title, onPress, disabled, destructive = false, last = false }: { icon: FeatherIconName; title: string; onPress: () => void; disabled?: boolean; destructive?: boolean; last?: boolean }) { return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [s.accountMenuRow, last && s.accountMenuRowLast, pressed && s.accountMenuPressed, disabled && s.disabled]}><View style={[s.accountMenuIcon, destructive && s.accountMenuIconDanger]}><Feather name={icon} size={17} color={destructive ? '#A12626' : C.purple} /></View><Text style={[s.accountMenuTitle, destructive && s.accountMenuTitleDanger]}>{title}</Text><Feather name="chevron-right" size={18} color={destructive ? '#A12626' : C.line} /></Pressable>; }
function BottomNav({ active, onStudio, onGallery, onAccount, credits, guest = false }: { active: 'studio' | 'gallery' | 'account'; onStudio: () => void; onGallery: () => void; onAccount: () => void; credits: number; guest?: boolean }) { const insets = useSafeAreaInsets(); return <View style={[s.bottom, { paddingBottom: Math.max(insets.bottom, 8), minHeight: 64 + Math.max(insets.bottom, 8) }]}><BottomNavItem icon="camera" label={l('Stüdyo', 'Studio')} selected={active === 'studio'} onPress={onStudio} /><BottomNavItem icon="grid" label={l('Galeri', 'Gallery')} selected={active === 'gallery'} onPress={onGallery} /><BottomNavItem icon="user" label={guest ? l('Giriş Yap', 'Sign In') : l(`Hesabım · ${credits}`, `Account · ${credits}`)} selected={active === 'account'} onPress={onAccount} /></View>; }
function BottomNavItem({ icon, label, selected, onPress }: { icon: FeatherIconName; label: string; selected: boolean; onPress: () => void }) { const active = useRef(new Animated.Value(selected ? 1 : 0)).current; useEffect(() => { Animated.spring(active, { toValue: selected ? 1 : 0, damping: 16, stiffness: 180, useNativeDriver: true }).start(); }, [active, selected]); return <Pressable accessibilityRole="button" accessibilityState={{ selected }} style={s.nav} onPress={onPress}><View style={s.navIconWrap}><Animated.View style={[s.navIndicator, { opacity: active, transform: [{ scale: active.interpolate({ inputRange: [0, 1], outputRange: [.72, 1] }) }] }]} /><Animated.View style={{ transform: [{ translateY: active.interpolate({ inputRange: [0, 1], outputRange: [0, -1] }) }] }}><Feather name={icon} size={20} color={selected ? C.purple : C.muted} /></Animated.View></View><Text style={selected ? s.navTextActive : s.navText}>{label}</Text></Pressable>; }
function showError(error: unknown) { Alert.alert(l('Bir sorun oluştu', 'Something went wrong'), error instanceof Error ? error.message : l('İşlem tamamlanamadı.', 'The operation could not be completed.')); }

const s = StyleSheet.create({
  flex: { flex: 1 }, grow: { flex: 1 }, safe: { flex: 1, backgroundColor: C.white }, center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: C.bg }, pressed: { opacity: .86, transform: [{ scale: .99 }] }, disabled: { opacity: .42 }, faded: { opacity: .35 }, bold: { fontFamily: 'Manrope_700Bold' }, whiteText: { color: '#FFF' },
  launch: { flex: 1, backgroundColor: '#7C3AED', alignItems: 'center', justifyContent: 'center' }, launchBrand: { alignItems: 'center' }, launchMark: { width: 190, height: 190, marginBottom: -16 }, launchWordmark: { color: '#FFFFFF', fontFamily: 'Manrope_700Bold', fontSize: 18, letterSpacing: 5 }, launchTagline: { color: 'rgba(255,255,255,.72)', fontFamily: 'Manrope_600SemiBold', fontSize: 10, letterSpacing: .5, marginTop: 9 },
  topbar: { minHeight: 58, paddingHorizontal: 20, backgroundColor: C.bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.high }, side: { width: 105 }, sideRight: { alignItems: 'flex-end' }, topTitle: { position: 'absolute', left: 120, right: 120, textAlign: 'center', fontFamily: 'PlusJakartaSans_700Bold', fontSize: 17, color: C.ink }, topBrand: { fontFamily: 'Manrope_700Bold', fontSize: 10, letterSpacing: 1.2 }, back: { flexDirection: 'row', alignItems: 'center', gap: 6 }, arrow: { fontSize: 25, lineHeight: 25 }, backText: { fontFamily: 'Manrope_600SemiBold', fontSize: 13 }, credit: { backgroundColor: C.purpleSoft, borderRadius: 99, paddingVertical: 7, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 5 }, creditText: { fontFamily: 'Manrope_700Bold', color: C.purple, fontSize: 11 }, topAction: { borderWidth: 1, borderColor: C.high, backgroundColor: C.white, borderRadius: 99, paddingHorizontal: 11, paddingVertical: 7 }, rightText: { fontFamily: 'Manrope_700Bold', fontSize: 9, color: C.purple, letterSpacing: .8 },
  captureGuide: { marginTop: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.high, borderRadius: 20, padding: 16, gap: 7 }, captureGuideTitle: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 14, color: C.ink, marginBottom: 2 }, captureGuideText: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 12, lineHeight: 18 },
  perspectivePage: { padding: 20, paddingBottom: 50, gap: 16 }, perspectiveHelp: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 13, lineHeight: 20 }, perspectiveImageWrap: { width: '100%', overflow: 'hidden', borderRadius: 18, backgroundColor: C.low, borderWidth: 1, borderColor: C.high }, perspectiveImage: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' }, cornerPoint: { position: 'absolute', width: 32, height: 32, marginLeft: -16, marginTop: -16, borderRadius: 16, backgroundColor: C.purple, borderWidth: 3, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center' }, cornerPointText: { color: '#FFF', fontFamily: 'Manrope_700Bold', fontSize: 12 }, pointProgress: { fontFamily: 'Manrope_700Bold', color: C.purple, textAlign: 'center', fontSize: 12 }, perspectiveActions: { flexDirection: 'row', gap: 10 }, perspectiveAction: { marginHorizontal: 20, borderRadius: 16, borderWidth: 1, borderColor: C.high, backgroundColor: C.white, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 11 }, perspectiveActionIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.purpleSoft, alignItems: 'center', justifyContent: 'center' }, perspectiveActionTitle: { color: C.ink, fontFamily: 'Manrope_700Bold', fontSize: 13 }, perspectiveActionText: { color: C.muted, fontFamily: 'Manrope_400Regular', fontSize: 10, marginTop: 3 },
  freeTipCard: { marginHorizontal: 20, borderRadius: 17, borderWidth: 1, borderColor: C.green, backgroundColor: C.greenSoft, padding: 14, gap: 4 }, freeTipTitle: { color: C.green, fontFamily: 'Manrope_700Bold', fontSize: 13 }, freeTipText: { color: C.muted, fontFamily: 'Manrope_400Regular', fontSize: 11, lineHeight: 16 }, freeTipAction: { color: C.green, fontFamily: 'Manrope_700Bold', fontSize: 12, marginTop: 6 },
  angleCard: { backgroundColor: C.low, borderRadius: 20, padding: 15, gap: 9 }, angleTitle: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 14 }, angleText: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 10, lineHeight: 15 }, angleRow: { flexDirection: 'row', gap: 8 }, angleChip: { flex: 1, borderRadius: 14, borderWidth: 1, borderColor: C.high, backgroundColor: C.white, paddingVertical: 10, alignItems: 'center', gap: 3 }, angleChipText: { fontFamily: 'Manrope_600SemiBold', fontSize: 10, color: C.ink, textAlign: 'center' }, angleChipPrice: { fontFamily: 'Manrope_700Bold', fontSize: 8, color: C.purple },
  page: { paddingHorizontal: 20, paddingTop: 28, paddingBottom: 120 }, display: { fontFamily: 'PlusJakartaSans_700Bold', color: C.ink, fontSize: 28, lineHeight: 35, letterSpacing: -.6 }, lead: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 14, lineHeight: 21, marginTop: 9, marginBottom: 20 }, upload: { minHeight: 300, backgroundColor: C.low, borderWidth: 1, borderStyle: 'dashed', borderColor: C.line, borderRadius: 20, alignItems: 'center', justifyContent: 'center', padding: 26 }, uploadMark: { width: 64, height: 64, borderRadius: 18, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }, uploadPlus: { color: '#FFF', fontSize: 34 }, uploadTitle: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 20, marginTop: 18 }, uploadText: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 8 }, smallPill: { backgroundColor: C.white, borderWidth: 1, borderColor: C.high, borderRadius: 99, paddingHorizontal: 20, paddingVertical: 11, marginTop: 20 }, smallPillText: { fontFamily: 'Manrope_700Bold', fontSize: 12 },
  scanHero: { minHeight: 286, borderRadius: 20, backgroundColor: '#292927', padding: 21, justifyContent: 'space-between' }, scanHeroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, heroIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#3A3936', borderWidth: 1, borderColor: '#4A4945', alignItems: 'center', justifyContent: 'center' }, newBadge: { borderWidth: 1, borderColor: '#5A5853', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 6 }, newBadgeText: { color: '#DAD6CF', fontFamily: 'Manrope_700Bold', fontSize: 8, letterSpacing: 1 }, scanHeroEyebrow: { color: '#AAA7A0', fontFamily: 'Manrope_700Bold', fontSize: 8, letterSpacing: 1.3, marginTop: 18 }, scanHeroTitle: { color: '#FFF', fontFamily: 'PlusJakartaSans_700Bold', fontSize: 24, marginTop: 5 }, scanHeroText: { color: '#C7C4BE', fontFamily: 'Manrope_400Regular', fontSize: 12, lineHeight: 19, marginTop: 7, maxWidth: 300 }, scanHeroFooter: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 20 }, heroStepRow: { flexDirection: 'row', gap: 15 }, heroStep: { gap: 2 }, heroStepNumber: { color: '#8F8C86', fontFamily: 'Manrope_700Bold', fontSize: 8 }, heroStepLabel: { color: '#FFFFFF', fontFamily: 'Manrope_600SemiBold', fontSize: 10 }, heroArrowButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.purple, alignItems: 'center', justifyContent: 'center' }, singlePhoto: { marginTop: 12, backgroundColor: C.white, borderWidth: 1, borderColor: C.high, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }, singlePhotoIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.purpleSoft, alignItems: 'center', justifyContent: 'center' }, singlePhotoTitle: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 }, singlePhotoText: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 10, marginTop: 3 }, singlePhotoArrow: { color: C.purple, fontSize: 23 },
  scanPage: { padding: 20, paddingBottom: 120, gap: 16 }, scanLead: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 13, lineHeight: 21, marginTop: -7 }, scanSlots: { flexDirection: 'row', gap: 9 }, scanSlot: { flex: 1, aspectRatio: .72, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: C.line, backgroundColor: C.low, alignItems: 'center', justifyContent: 'center', padding: 7, overflow: 'hidden' }, scanSlotFilled: { borderStyle: 'solid', borderColor: C.purple }, scanSlotImage: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' }, scanSlotNumber: { width: 28, height: 28, borderRadius: 14, backgroundColor: C.purpleSoft, color: C.purple, textAlign: 'center', textAlignVertical: 'center', fontFamily: 'Manrope_700Bold', fontSize: 11 }, scanSlotTitle: { fontFamily: 'Manrope_700Bold', fontSize: 10, textAlign: 'center', marginTop: 8 }, scanSlotHint: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 8, textAlign: 'center', marginTop: 3 }, scanRoleBadge: { position: 'absolute', left: 5, right: 5, bottom: 5, paddingVertical: 5, borderRadius: 99, backgroundColor: 'rgba(26,28,30,.78)' }, scanRoleText: { color: '#FFF', textAlign: 'center', fontFamily: 'Manrope_700Bold', fontSize: 8 }, scanActions: { flexDirection: 'row', gap: 9 }, clearScan: { color: '#A12626', fontFamily: 'Manrope_700Bold', fontSize: 10, textAlign: 'center' }, sectionLabel: { fontFamily: 'Manrope_700Bold', color: C.muted, fontSize: 9, letterSpacing: 1, marginTop: 5 }, categoryRow: { gap: 7 }, categoryChip: { borderRadius: 99, borderWidth: 1, borderColor: C.high, backgroundColor: C.white, paddingHorizontal: 13, paddingVertical: 9 }, categoryChipActive: { backgroundColor: C.ink, borderColor: C.ink }, categoryText: { color: C.muted, fontFamily: 'Manrope_600SemiBold', fontSize: 10 }, categoryTextActive: { color: '#FFF' }, fidelityNote: { flexDirection: 'row', gap: 12, backgroundColor: C.purpleSoft, borderRadius: 16, padding: 15 }, fidelityIconWrap: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' }, fidelityTitle: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 }, fidelityText: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 10, lineHeight: 16, marginTop: 3 },
  scoreHero: { minHeight: 195, borderRadius: 28, backgroundColor: '#E2F8ED', alignItems: 'center', justifyContent: 'center' }, scoreHeroBad: { backgroundColor: '#FFF0EF' }, scoreEyebrow: { color: C.green, fontFamily: 'Manrope_700Bold', fontSize: 9, letterSpacing: 1.2 }, scoreNumber: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 56, color: C.ink, marginVertical: 5 }, scoreStatus: { fontFamily: 'Manrope_600SemiBold', color: C.muted, fontSize: 11 }, metricRow: { flexDirection: 'row', gap: 10 }, metric: { flex: 1, backgroundColor: C.white, borderWidth: 1, borderColor: C.high, borderRadius: 18, padding: 16 }, metricValue: { fontFamily: 'PlusJakartaSans_700Bold', color: C.purple, fontSize: 24 }, metricLabel: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 10, marginTop: 3 }, reportCard: { backgroundColor: C.low, borderRadius: 20, padding: 16, gap: 7 }, reportTitle: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 14 }, reportText: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 11, lineHeight: 17 }, scanThumbs: { flexDirection: 'row', gap: 9 }, scanThumbWrap: { flex: 1 }, scanThumb: { width: '100%', aspectRatio: 1, borderRadius: 14 }, scanThumbLabel: { fontFamily: 'Manrope_700Bold', fontSize: 9, marginTop: 6 }, scanThumbScore: { fontFamily: 'Manrope_400Regular', color: C.green, fontSize: 9 },
  packagePage: { padding: 20, paddingBottom: 50, gap: 13 }, packageCard: { backgroundColor: C.white, borderRadius: 22, borderWidth: 1, borderColor: C.high, padding: 18, gap: 8 }, packageFeatured: { borderWidth: 2, borderColor: C.purple, backgroundColor: '#FBF8FF' }, packageHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 5 }, packageTitle: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 17 }, packageMode: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 9, marginTop: 3 }, creditBubble: { backgroundColor: C.purpleSoft, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 6 }, creditBubbleText: { color: C.purple, fontFamily: 'Manrope_700Bold', fontSize: 8 }, packageOutput: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 11, lineHeight: 17 }, packageSaving: { color: C.green, fontFamily: 'Manrope_700Bold', fontSize: 9, marginTop: 4 }, completeSummary: { marginHorizontal: 20, backgroundColor: C.purpleSoft, borderRadius: 22, padding: 18, gap: 8 }, completeSummaryTitle: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 17 }, completeSummaryText: { fontFamily: 'Manrope_400Regular', fontSize: 11 }, completeSummaryNote: { color: C.purple, fontFamily: 'Manrope_700Bold', fontSize: 9, lineHeight: 15, marginTop: 5 },
  resolution: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 9, marginTop: 2 }, qualityWarn: { marginHorizontal: 20, padding: 14, borderRadius: 16, backgroundColor: '#FFF2D8', gap: 5 }, qualityBad: { marginHorizontal: 20, padding: 14, borderRadius: 16, backgroundColor: '#FFF0EF', gap: 5 }, qualityTitle: { fontFamily: 'Manrope_700Bold', color: C.ink, fontSize: 12 }, qualityText: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 11, lineHeight: 17 },
  renderModes: { marginHorizontal: 20, gap: 9 }, renderModeHeading: { fontFamily: 'Manrope_700Bold', color: C.muted, fontSize: 9, letterSpacing: 1 }, renderModeCard: { minHeight: 82, borderRadius: 17, borderWidth: 1, borderColor: C.high, backgroundColor: C.white, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }, renderModeSelected: { borderWidth: 2, borderColor: C.purple, backgroundColor: C.purpleSoft }, renderModeTitle: { fontFamily: 'PlusJakartaSans_600SemiBold', color: C.ink, fontSize: 14 }, renderModeText: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 10, lineHeight: 15, marginTop: 3 }, renderModePrice: { fontFamily: 'Manrope_700Bold', color: C.purple, fontSize: 9 },
  scenePage: { paddingTop: 34, paddingBottom: 20, gap: 20 }, headline: { paddingHorizontal: 20, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 24, color: C.ink }, headlineNoPad: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 23, color: C.ink }, subhead: { paddingHorizontal: 20, fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 14, marginTop: -13 }, productStrip: { marginHorizontal: 20, flexDirection: 'row', alignItems: 'center', padding: 8, borderRadius: 16, backgroundColor: C.low, gap: 10 }, thumb: { width: 48, height: 48, borderRadius: 11 }, meta: { fontFamily: 'Manrope_700Bold', color: C.muted, fontSize: 8, letterSpacing: 1 }, filename: { fontFamily: 'Manrope_600SemiBold', fontSize: 12, marginTop: 2 }, change: { fontFamily: 'Manrope_700Bold', color: C.purple, fontSize: 11, padding: 8 }, carousel: { paddingHorizontal: 20, gap: 16, paddingBottom: 5 }, card: { width: 290, borderRadius: 17, overflow: 'hidden', borderWidth: 1, borderColor: C.high, backgroundColor: C.white }, cardSelected: { borderWidth: 2, borderColor: C.purple }, cardImage: { width: '100%', height: 205 }, check: { position: 'absolute', top: 12, right: 12, width: 30, height: 30, borderRadius: 15, backgroundColor: C.purple, borderWidth: 2, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center' }, checkText: { color: '#FFF', fontFamily: 'Manrope_700Bold' }, cardCopy: { padding: 17 }, cardTitle: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 18 }, cardDesc: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 12, lineHeight: 18, marginTop: 5 }, sticky: { paddingHorizontal: 20, paddingTop: 13, paddingBottom: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: C.high }, hint: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 10, textAlign: 'center', marginTop: 8 }, primary: { minHeight: 52, backgroundColor: C.ink, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, primaryPurple: { backgroundColor: C.purple }, primaryText: { color: '#FFF', fontFamily: 'Manrope_700Bold', fontSize: 14 },
  processing: { flex: 1, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 }, orb: { width: 132, height: 132, borderRadius: 66, borderWidth: 4, borderColor: C.purpleSoft, alignItems: 'center', justifyContent: 'center' }, orbStar: { position: 'absolute', color: C.purple, fontSize: 31 }, processingTitle: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 25, marginTop: 32 }, steps: { width: '100%', maxWidth: 360, gap: 17, marginTop: 30 }, step: { flexDirection: 'row', alignItems: 'center', gap: 12 }, dot: { width: 27, height: 27, borderRadius: 14, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }, done: { backgroundColor: C.green, borderColor: C.green }, activeDot: { backgroundColor: C.purple, borderColor: C.purple }, dotText: { fontFamily: 'Manrope_700Bold', color: C.muted }, stepText: { fontFamily: 'Manrope_400Regular', fontSize: 13 }, processingNote: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 12, lineHeight: 19, textAlign: 'center', marginTop: 32 }, cancelJob: { marginTop: 22, paddingHorizontal: 18, paddingVertical: 11 }, cancelJobText: { color: '#A12626', fontFamily: 'Manrope_700Bold', fontSize: 12 },
  resultScroll: { paddingBottom: 120 }, resultFrame: { width: '100%', aspectRatio: 1, backgroundColor: C.low }, resultImage: { width: '100%', height: '100%' }, resultGallery: { paddingHorizontal: 16, paddingVertical: 13, gap: 9, backgroundColor: C.bg }, resultGalleryItem: { width: 92, borderRadius: 13, borderWidth: 1, borderColor: C.high, padding: 4, backgroundColor: C.white }, resultGallerySelected: { borderWidth: 2, borderColor: C.purple }, resultGalleryImage: { width: '100%', aspectRatio: 1, borderRadius: 9 }, resultGalleryLabel: { fontFamily: 'Manrope_700Bold', color: C.muted, fontSize: 8, textAlign: 'center', paddingVertical: 5 }, toggle: { position: 'absolute', bottom: 15, left: '50%', marginLeft: -84, width: 168, borderRadius: 99, padding: 4, backgroundColor: 'rgba(255,255,255,.92)', flexDirection: 'row' }, toggleButton: { flex: 1, borderRadius: 99, paddingVertical: 8, alignItems: 'center' }, toggleActive: { backgroundColor: C.ink }, toggleText: { fontFamily: 'Manrope_700Bold', color: C.muted, fontSize: 10 }, resultPanel: { marginTop: -16, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: C.white, padding: 20, gap: 15 }, resultHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, resultMeta: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 11, marginTop: 6 }, ready: { backgroundColor: C.greenSoft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99 }, readyText: { fontFamily: 'Manrope_700Bold', color: C.green, fontSize: 9 }, warning: { fontFamily: 'Manrope_400Regular', color: '#8A6326', backgroundColor: '#FFF2D8', padding: 12, borderRadius: 14, fontSize: 11 }, actions: { flexDirection: 'row', gap: 12 }, outline: { flex: 1, minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: C.line, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }, outlineText: { fontFamily: 'Manrope_700Bold', fontSize: 12 }, aiButton: { minHeight: 52, borderRadius: 13, backgroundColor: C.purple, alignItems: 'center', justifyContent: 'center' }, aiText: { fontFamily: 'Manrope_700Bold', color: '#FFF', fontSize: 13 }, copyForm: { backgroundColor: C.low, borderRadius: 18, padding: 16, gap: 9 }, input: { minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, paddingHorizontal: 14, fontFamily: 'Manrope_400Regular' }, copy: { fontFamily: 'Manrope_400Regular', fontSize: 13, lineHeight: 21, backgroundColor: C.white, borderRadius: 14, padding: 14 },
  authPage: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 44, backgroundColor: C.bg, justifyContent: 'center' }, authBrandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, authBrand: { marginBottom: 18 }, authClose: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: C.high, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', marginBottom: 18 }, authHero: { width: '100%', height: 170, borderRadius: 26, marginBottom: 24 }, authTitle: { fontFamily: 'PlusJakartaSans_700Bold', color: C.ink, fontSize: 25, lineHeight: 32 }, authInput: { minHeight: 52, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, paddingHorizontal: 15, fontFamily: 'Manrope_400Regular', marginTop: 7, marginBottom: 14 }, authLink: { color: C.purple, fontFamily: 'Manrope_700Bold', textAlign: 'center', paddingVertical: 13, fontSize: 12 }, socialStack: { gap: 10, marginBottom: 13 }, appleButton: { width: '100%', height: 52 }, googleButton: { width: '100%', height: 52 }, authDivider: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 5 }, dividerLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: C.line }, dividerText: { color: C.muted, fontFamily: 'Manrope_700Bold', fontSize: 8, letterSpacing: 1 }, passwordLabel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, showPassword: { color: C.purple, fontFamily: 'Manrope_700Bold', fontSize: 10 }, passwordRule: { color: C.muted, fontFamily: 'Manrope_400Regular', fontSize: 10, marginTop: -8, marginBottom: 13 }, passwordRuleGood: { color: C.green, fontFamily: 'Manrope_700Bold' }, termsRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 16 }, checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' }, checkboxActive: { backgroundColor: C.purple, borderColor: C.purple }, checkboxText: { color: '#FFF', fontFamily: 'Manrope_700Bold', fontSize: 12 }, termsText: { flex: 1, color: C.muted, fontFamily: 'Manrope_400Regular', fontSize: 10, lineHeight: 15 }, termsLink: { color: C.purple, fontFamily: 'Manrope_700Bold', textDecorationLine: 'underline' },
  accountPage: { padding: 20, paddingBottom: 128, gap: 24, backgroundColor: C.bg }, accountHero: { borderRadius: 24, backgroundColor: C.purple, padding: 18, gap: 22 }, accountHeroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 }, accountAvatar: { width: 46, height: 46, borderRadius: 15, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' }, accountEyebrow: { color: 'rgba(255,255,255,.62)', fontFamily: 'Manrope_700Bold', fontSize: 8, letterSpacing: 1.1 }, accountHeroEmail: { color: C.white, fontFamily: 'Manrope_600SemiBold', fontSize: 13, marginTop: 4 }, accountBalanceRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }, accountBalanceLabel: { color: 'rgba(255,255,255,.62)', fontFamily: 'Manrope_700Bold', fontSize: 8, letterSpacing: .9 }, accountBalanceValue: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 2 }, accountCredits: { fontFamily: 'PlusJakartaSans_700Bold', color: C.white, fontSize: 34 }, accountCreditUnit: { color: 'rgba(255,255,255,.78)', fontFamily: 'Manrope_600SemiBold', fontSize: 11 }, accountBuyButton: { minHeight: 42, borderRadius: 13, backgroundColor: C.white, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 }, accountBuyText: { color: C.purple, fontFamily: 'Manrope_700Bold', fontSize: 11 }, accountSectionLabel: { color: C.muted, fontFamily: 'Manrope_700Bold', fontSize: 9, letterSpacing: 1.1, marginLeft: 4, marginBottom: 9 }, accountMenu: { overflow: 'hidden', borderRadius: 19, borderWidth: 1, borderColor: C.high, backgroundColor: C.white }, accountMenuRow: { minHeight: 58, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.high }, accountMenuRowLast: { borderBottomWidth: 0 }, accountMenuPressed: { backgroundColor: C.low }, accountMenuIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: C.purpleSoft, alignItems: 'center', justifyContent: 'center', marginRight: 11 }, accountMenuIconDanger: { backgroundColor: '#FFF0EF' }, accountMenuTitle: { flex: 1, color: C.ink, fontFamily: 'Manrope_600SemiBold', fontSize: 12 }, accountMenuTitleDanger: { color: '#A12626' }, dangerCard: { marginTop: -8, backgroundColor: '#FFF7F6', borderWidth: 1, borderColor: '#F2D2CF', borderRadius: 19, padding: 16, gap: 12 }, dangerHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 }, dangerIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#FFE7E4', alignItems: 'center', justifyContent: 'center' }, dangerTitle: { fontFamily: 'PlusJakartaSans_700Bold', color: '#A12626', fontSize: 14 }, dangerText: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 10, lineHeight: 16, marginTop: 3 }, dangerProviderText: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 11, lineHeight: 17 }, deleteInput: { minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: '#E2B9B5', backgroundColor: C.white, paddingHorizontal: 14, fontFamily: 'Manrope_400Regular' }, deleteButton: { minHeight: 48, borderRadius: 13, backgroundColor: '#9E2B22', alignItems: 'center', justifyContent: 'center' }, deleteText: { color: '#FFF', fontFamily: 'Manrope_700Bold', fontSize: 11 },
  historyCard: { backgroundColor: C.white, borderWidth: 1, borderColor: C.high, borderRadius: 19, paddingHorizontal: 16, paddingVertical: 14, gap: 4 }, historyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 7 }, historyTitle: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 14, color: C.ink }, historyEmptyRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 10 }, emptySmallIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.low, alignItems: 'center', justifyContent: 'center' }, historyEmptyTitle: { fontFamily: 'Manrope_700Bold', color: C.ink, fontSize: 11 }, historyEmpty: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 10, lineHeight: 16, marginTop: 2 }, historyRow: { minHeight: 54, borderTopWidth: StyleSheet.hairlineWidth, borderColor: C.high, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, historyProduct: { fontFamily: 'Manrope_600SemiBold', fontSize: 11 }, historyDate: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 9, marginTop: 2 }, historyAmountPill: { minWidth: 40, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 99, backgroundColor: C.greenSoft, alignItems: 'center' }, historyAmount: { fontFamily: 'PlusJakartaSans_700Bold', color: C.green, fontSize: 12 },
  galleryPage: { padding: 20, paddingBottom: 120, gap: 16 }, galleryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, galleryMotionItem: { width: '48%' }, galleryCard: { width: '48%', backgroundColor: C.white, borderWidth: 1, borderColor: C.high, borderRadius: 16, overflow: 'hidden' }, galleryCardMotion: { width: '100%' }, galleryImage: { width: '100%', aspectRatio: 1, backgroundColor: C.low }, galleryCopy: { padding: 11 }, galleryTitle: { fontFamily: 'Manrope_700Bold', fontSize: 11 }, galleryMeta: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 8, marginTop: 3 }, emptyGallery: { minHeight: 285, backgroundColor: C.white, borderWidth: 1, borderColor: C.high, borderRadius: 18, padding: 28, alignItems: 'center', justifyContent: 'center' }, emptyGalleryIcon: { width: 58, height: 58, borderRadius: 18, backgroundColor: C.purpleSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 16 }, emptyGalleryTitle: { fontFamily: 'PlusJakartaSans_700Bold', color: C.ink, fontSize: 18 }, emptyGalleryText: { maxWidth: 260, fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 12, lineHeight: 19, textAlign: 'center', marginTop: 7 }, emptyAction: { width: '100%', marginTop: 20 },
  storePage: { padding: 20, paddingBottom: 60, gap: 14 }, storeLead: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 13, lineHeight: 20, marginTop: -6, marginBottom: 4 }, storeCard: { backgroundColor: C.white, borderWidth: 1, borderColor: C.high, borderRadius: 17, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 11 }, storeCardFeatured: { borderColor: C.purple, backgroundColor: '#FAF9FC' }, storeIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: C.purpleSoft, alignItems: 'center', justifyContent: 'center' }, storeTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 }, storeCredits: { fontFamily: 'PlusJakartaSans_700Bold', color: C.ink, fontSize: 17 }, bestValue: { color: C.purple, fontFamily: 'Manrope_700Bold', fontSize: 6, letterSpacing: .7 }, storeDescription: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 9, marginTop: 3 }, storeBuy: { minWidth: 84, minHeight: 42, borderRadius: 12, backgroundColor: C.purple, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }, storeBuyText: { color: '#FFF', fontFamily: 'Manrope_700Bold', fontSize: 10 }, storeFootnote: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 10, lineHeight: 16, textAlign: 'center' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 7, backgroundColor: C.bg, borderTopWidth: StyleSheet.hairlineWidth, borderColor: C.high, flexDirection: 'row' }, nav: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 }, navIconWrap: { width: 38, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, navIconWrapActive: { backgroundColor: C.purpleSoft }, navIndicator: { ...StyleSheet.absoluteFillObject, borderRadius: 10, backgroundColor: C.purpleSoft }, navText: { fontFamily: 'Manrope_600SemiBold', color: C.muted, fontSize: 9, marginTop: 2 }, navTextActive: { fontFamily: 'Manrope_700Bold', color: C.purple, fontSize: 9, marginTop: 2 },
  welcome: { flex: 1, backgroundColor: C.bg, paddingHorizontal: 24, justifyContent: 'center' }, brand: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 22 }, brandStar: { color: C.purple, fontSize: 20 }, brandText: { fontFamily: 'Manrope_700Bold', letterSpacing: 1.6, fontSize: 12 }, heroImageWrap: { height: 255, borderRadius: 30, overflow: 'hidden' }, heroImage: { width: '100%', height: '100%' }, floatPill: { position: 'absolute', left: 14, bottom: 14, backgroundColor: 'rgba(255,255,255,.92)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99 }, floatText: { fontFamily: 'Manrope_700Bold', fontSize: 10, color: C.purple }, welcomeTitle: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 26, lineHeight: 33, letterSpacing: -.4, marginTop: 24 }, welcomeBody: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 14, lineHeight: 22, marginTop: 10, marginBottom: 23 },
});
