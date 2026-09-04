import { Feather } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import * as MediaLibrary from 'expo-media-library';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { appLanguage, l } from './localization';
import { layout, palette, radius, shadow, space } from './theme';
import { C, s } from './legacyStyles';
import { Shell, BottomNav, showError } from './legacyUi';
import { Button, Card, Field, IconButton, ScreenHeader, T, ToolTile } from './ui';
import {
  API_URL, API_HOST, TOKEN_KEY, ACTIVE_JOB_KEY, AI_CONSENT_KEY, ONBOARDING_KEY, GOOGLE_SIGN_IN_ENABLED, SCREEN_DEPTH,
  qualityIssueMessage, angleLabels, scanRoles, categories, visualizationOptions, CREDIT_PRODUCT_IDS, CREDIT_AMOUNTS, scenes,
  requestJSON, requestSocialCredential,
} from './lib';
import {
  LaunchScreen, ScreenTransition, StaggerItem, RevealImage, OnboardingScreen, ErrorBoundary,
  AuthScreen, AccountScreen, GalleryScreen, CreditStoreScreen, Processing, AiDisclosureScreen,
} from './screens';
import type {
  Screen, SocialProvider, AuthProfile, PickedImage, QualityReport,
  PerspectivePoint, ProductRenderMode, AngleVariant, Scene, JobStatus, ActiveJob, ProductCategory,
  PackageKind, ScanReport, UploadedScanImage, VisualizationMode, VisualizationSubtype,
} from './lib';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
SplashScreen.setOptions({ duration: 300, fade: true });

export default function App() {
  return <SafeAreaProvider><ErrorBoundary><VitrivoApp /></ErrorBoundary></SafeAreaProvider>;
}

function VitrivoApp() {
  const incomingAppUrl = Linking.useURL();
  const [screen, setScreen] = useState<Screen>('upload');
  const [launchVisible, setLaunchVisible] = useState(true);
  const previousScreen = useRef<Screen>('upload');
  const [token, setToken] = useState<string | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [authReturnScreen, setAuthReturnScreen] = useState<Screen>('upload');
  const [aiConsent, setAiConsent] = useState(false);
  const [onboardingDone, setOnboardingDone] = useState<boolean | null>(null);
  const [aiConsentPrompt, setAiConsentPrompt] = useState(false);
  const pendingAiAction = useRef<(() => void) | null>(null);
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
  const [professionalReferenceKeys, setProfessionalReferenceKeys] = useState<string[]>([]);
  const [scanReport, setScanReport] = useState<ScanReport>();
  const [category, setCategory] = useState<ProductCategory>('auto');
  const [packageKind, setPackageKind] = useState<PackageKind>('quick_listing');
  const [visualizationMode, setVisualizationMode] = useState<VisualizationMode>('home');
  const [visualizationSubtype, setVisualizationSubtype] = useState<VisualizationSubtype>('seating');
  const [visualizationItem, setVisualizationItem] = useState<PickedImage>();
  const [visualizationContext, setVisualizationContext] = useState<PickedImage>();
  const [visualizationItemKey, setVisualizationItemKey] = useState<string>();
  const [visualizationContextKey, setVisualizationContextKey] = useState<string>();
  const [resultCaption, setResultCaption] = useState<string>();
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
      }
    })();
  }, []);

  useEffect(() => {
    void SecureStore.getItemAsync(AI_CONSENT_KEY).then((value) => setAiConsent(value === '1')).catch(() => undefined);
  }, []);

  useEffect(() => {
    void SecureStore.getItemAsync(ONBOARDING_KEY).then((value) => setOnboardingDone(value === '1')).catch(() => setOnboardingDone(true));
  }, []);

  async function completeOnboarding(_answers: Record<string, string>, startWithPhoto: boolean) {
    try { await SecureStore.setItemAsync(ONBOARDING_KEY, '1'); } catch { /* yerel olarak yine de devam et */ }
    setOnboardingDone(true);
    if (startWithPhoto) withAiConsent(chooseImageSource);
  }

  useEffect(() => {
    if (!token && incomingAppUrl && /(?:verify-email|reset-password)/.test(incomingAppUrl)) {
      setAuthReturnScreen('upload');
      setShowAuth(true);
    }
  }, [incomingAppUrl, token]);

  useEffect(() => {
    if (screen === 'scene' && image && token && packageKind === 'quick_listing' && !preparedCutoutKey && !checkingCorrection) void prepareCutout();
  }, [screen, image, token, packageKind]);

  const transitionDirection = SCREEN_DEPTH[screen] >= SCREEN_DEPTH[previousScreen.current] ? 1 : -1;
  useEffect(() => { previousScreen.current = screen; }, [screen]);
  useEffect(() => { void SplashScreen.hideAsync().catch(() => undefined); }, []);
  // Render (Free) sunucusu boştayken uykuya dalıyor; açılış animasyonu boyunca
  // sıcak tut ki kullanıcının ilk gerçek isteği cold start'a denk gelmesin.
  useEffect(() => { void fetch(`${API_URL}/health`).catch(() => undefined); }, []);

  if (launchVisible || onboardingDone === null) return <LaunchScreen onFinished={() => setLaunchVisible(false)} />;
  if (!onboardingDone) return <ScreenTransition key="onboarding" direction={1}><OnboardingScreen onComplete={completeOnboarding} /></ScreenTransition>;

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

  /** İlk kez üçüncü taraf AI'ya görsel gönderecek her akış bundan geçer (App Store 5.1.2(i)). */
  function withAiConsent(action: () => void) {
    if (aiConsent) return void action();
    pendingAiAction.current = action;
    setAiConsentPrompt(true);
  }

  async function acceptAiConsent() {
    try { await SecureStore.setItemAsync(AI_CONSENT_KEY, '1'); } catch { /* Yerel olarak yine de devam et. */ }
    setAiConsent(true);
    setAiConsentPrompt(false);
    const action = pendingAiAction.current;
    pendingAiAction.current = null;
    action?.();
  }

  function declineAiConsent() {
    pendingAiAction.current = null;
    setAiConsentPrompt(false);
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

  function openVisualization(mode: VisualizationMode) {
    withAiConsent(() => {
      const option = visualizationOptions.find((item) => item.id === mode)!;
      setVisualizationMode(mode);
      setVisualizationSubtype(option.subtypes[0]!.id);
      setVisualizationItem(undefined); setVisualizationContext(undefined);
      setVisualizationItemKey(undefined); setVisualizationContextKey(undefined);
      setResultCaption(undefined);
      setScreen('visualize');
    });
  }

  async function chooseVisualizationImage(target: 'item' | 'context', camera: boolean) {
    if (camera) {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return void Alert.alert(l('Kamera izni gerekli', 'Camera access required'), l('Fotoğraf çekebilmek için Ayarlar’dan kamera izni vermelisiniz.', 'Allow camera access in Settings to take a photo.'));
    }
    const result = camera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.9 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.9 });
    if (result.canceled) return;
    const picked = toPickedImage(result.assets[0]);
    if (target === 'item') { setVisualizationItem(picked); setVisualizationItemKey(undefined); }
    else { setVisualizationContext(picked); setVisualizationContextKey(undefined); }
  }

  function promptVisualizationImage(target: 'item' | 'context') {
    const option = visualizationOptions.find((item) => item.id === visualizationMode)!;
    Alert.alert(target === 'item' ? option.itemLabel : option.contextLabel, target === 'context' ? option.contextHint : l('Ürünün tamamını, detaylarını ve gerçek rengini net gösterin.', 'Clearly show the full item, its details, and true color.'), [
      { text: l('Kamerayla Çek', 'Take Photo'), onPress: () => void chooseVisualizationImage(target, true) },
      { text: l('Galeriden Seç', 'Choose from Library'), onPress: () => void chooseVisualizationImage(target, false) },
      { text: l('Vazgeç', 'Cancel'), style: 'cancel' },
    ]);
  }

  async function processVisualization() {
    if (!visualizationItem || !visualizationContext) return;
    if (!token) return openAuthentication('visualize');
    if (credits < 3) return setScreen('credits');
    const option = visualizationOptions.find((item) => item.id === visualizationMode)!;
    setBusy(l('Fotoğraflar hazırlanıyor…', 'Preparing photos…'));
    try {
      let itemKey = visualizationItemKey;
      if (!itemKey) {
        const uploaded = await uploadPickedImage(visualizationItem);
        if (uploaded.quality.grade === 'retake' && !(await confirmLowQuality(uploaded.quality))) return;
        itemKey = uploaded.objectKey; setVisualizationItemKey(itemKey);
      }
      let contextKey = visualizationContextKey;
      if (!contextKey) {
        const uploaded = await uploadPickedImage(visualizationContext);
        if (uploaded.quality.grade === 'retake' && !(await confirmLowQuality(uploaded.quality))) return;
        contextKey = uploaded.objectKey; setVisualizationContextKey(contextKey);
      }
      setScreen('processing'); setStep(2); setBusy(l('Gerçekçi yerleştirme hazırlanıyor', 'Creating a realistic placement'));
      setImage(visualizationContext);
      const request = await requestJSON<{ job_id: string; balance: number }>('/api/images/visualize', {
        method: 'POST',
        body: JSON.stringify({ mode: visualizationMode, subtype: visualizationSubtype, item_object_key: itemKey, context_object_key: contextKey }),
      }, token);
      setCredits(request.balance);
      await saveActiveJob({ stage: 'visualize', jobId: request.job_id, visualizationMode, visualizationSubtype });
      const job = await waitForJob(request.job_id, token);
      await showCompletedJob(job, token, option.title);
    } catch (error) {
      setScreen('visualize'); showError(error);
    } finally { setBusy(undefined); }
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
      // Fotoğraflar tek tek yüklenir: 3 tam çözünürlük görseli aynı anda işlemek
      // sunucudaki düşük bellekli örneği (Render free tier) taşırıp 502'ye yol açıyordu.
      let uploaded = uploadedScanImages;
      if (uploaded.length !== scanImages.length) {
        uploaded = [];
        for (const item of scanImages) uploaded.push(await uploadPickedImage(item));
      }
      setUploadedScanImages(uploaded);
      const report = await requestJSON<ScanReport>('/api/product-scans/analyze', { method: 'POST', body: JSON.stringify({ object_keys: uploaded.map((item) => item.objectKey), category, language: appLanguage }) }, token);
      setScanReport(report); setScreen('scan-review');
    } catch (error) { showError(error); } finally { setBusy(undefined); }
  }

  function choosePackage(kind: PackageKind) {
    if (!scanImages[0]) return;
    const chosen = scanImages[0];
    const uploaded = uploadedScanImages[0];
    setProfessionalReferenceKeys(uploadedScanImages.map((item) => item.objectKey).slice(0, 3));
    setImage(chosen); setUploadedObjectKey(uploaded?.objectKey); setQuality(uploaded?.quality); setPreparedCutoutKey(undefined);
    setFreeCorrectionSuggested(false); setPackageKind(kind);
    if (kind === 'quick_listing') { setRenderMode('hybrid'); setScene(scenes[0]); }
    else if (kind === 'pro_reshoot') { setRenderMode('perspective'); setScene(scenes[2]); }
    else { setRenderMode('perspective'); setScene(scenes[2]); }
    setResultURL(undefined); setResultURLs([]); setResultLabels([]); setResultObjectKey(undefined); setResultCaption(undefined); setScreen('scene');
  }

  function acceptImage(asset: ImagePicker.ImagePickerAsset) {
    setImage(toPickedImage(asset));
    setPackageKind('quick_listing');
    setProfessionalReferenceKeys([]);
    setUploadedObjectKey(undefined); setPreparedCutoutKey(undefined); setFreeCorrectionSuggested(false); setQuality(undefined); setPerspectivePoints([]);
    setResultURL(undefined); setResultURLs([]); setResultLabels([]); setResultObjectKey(undefined); setResultCaption(undefined); setCopy(''); setScreen('scene');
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
      const referenceObjectKeys = renderMode === 'perspective' ? professionalReferenceKeys.slice(0, 3) : [];
      const uploadQuality = upload.quality;
      if (uploadQuality?.grade === 'retake' && !(await confirmLowQuality(uploadQuality))) {
        setScreen('scene'); return;
      }
      if (packageKind === 'complete_listing') {
        const completedURLs: string[] = [];
        const packageLabels = [l('Beyaz fon', 'White background'), 'Lifestyle', l('Sıcak sahne', 'Warm scene')];
        const heroReferences = professionalReferenceKeys.slice(0, 3);

        // Paketin üç çıktısı da aynı ürün piksellerinden türetilir. Önce pahalı AI
        // çağrısıyla temiz beyaz fonda tek bir profesyonel ana ürün üretiriz.
        setStep(1); setBusy(l('Profesyonel ana görsel hazırlanıyor (1/3)', 'Creating professional hero image (1/3)'));
        const heroComposition = await requestJSON<{ job_id: string }>('/api/images/compose', {
          method: 'POST',
          body: JSON.stringify({ bg_removed_object_key: objectKey, scene_id: scenes[0].id, mode: 'perspective', reference_object_keys: heroReferences }),
        }, token);
        await saveActiveJob({ stage: 'compose', jobId: heroComposition.job_id, sceneId: scenes[0].id, renderMode: 'perspective', referenceObjectKeys: heroReferences });
        const hero = await waitForJob(heroComposition.job_id, token);
        if (!hero.final_url || !hero.result_object_key) throw new Error(l('Profesyonel ana görsel alınamadı.', 'Could not retrieve the professional hero image.'));
        const heroURL = hero.final_url.replace('localhost', API_HOST);
        completedURLs.push(heroURL); partialPackageURLs.push(heroURL);
        setResultURLs([...completedURLs]); setResultLabels(packageLabels.slice(0, 1));

        // Ana görselin fonu kontrollü olarak saf beyaz üretildiği için ücretsiz,
        // deterministik kesim güvenlidir ve ürün kimliğini yeniden üretmez.
        setStep(2); setBusy(l('Ana ürün güvenli biçimde ayrılıyor', 'Isolating the hero product'));
        const removal = await requestJSON<{ job_id: string }>('/api/images/remove-bg', {
          method: 'POST', body: JSON.stringify({ object_key: hero.result_object_key, mode_hint: 'known-white' }),
        }, token);
        await saveActiveJob({ stage: 'remove', jobId: removal.job_id, sceneId: scenes[0].id, renderMode: 'hybrid', referenceObjectKeys: [] });
        const removed = await waitForJob(removal.job_id, token);
        if (!removed.bg_removed_object_key) throw new Error(l('Ana ürün fondan ayrılamadı.', 'Could not isolate the hero product.'));

        // Kalan iki sahne aynı kesilmiş ana ürünü kullanır; böylece üç sonuçta
        // ürün şekli, logo ve detaylar birbirinden sapmaz.
        const derivedScenes = [scenes[2], scenes[1]];
        for (let index = 0; index < derivedScenes.length; index += 1) {
          const outputScene = derivedScenes[index]!;
          setBusy(l(`Satış paketi hazırlanıyor (${index + 2}/3)`, `Preparing sales pack (${index + 2}/3)`));
          const composition = await requestJSON<{ job_id: string }>('/api/images/compose', {
            method: 'POST',
            body: JSON.stringify({ bg_removed_object_key: removed.bg_removed_object_key, scene_id: outputScene.id, mode: 'hybrid', reference_object_keys: [] }),
          }, token);
          await saveActiveJob({ stage: 'compose', jobId: composition.job_id, sceneId: outputScene.id, renderMode: 'hybrid', referenceObjectKeys: [] });
          const composed = await waitForJob(composition.job_id, token);
          if (!composed.final_url) throw new Error(l('Satış paketindeki bir görsel alınamadı. Başarısız işlemin kredisi iade edildi.', 'One image in the sales pack could not be created. The credit for the failed job was refunded.'));
          const outputURL = composed.final_url.replace('localhost', API_HOST);
          completedURLs.push(outputURL); partialPackageURLs.push(outputURL);
          setResultURLs([...completedURLs]); setResultLabels(packageLabels.slice(0, completedURLs.length));
        }
        setResultURLs(completedURLs); setResultLabels(packageLabels); setResultObjectKey(undefined); setResultURL(completedURLs[0]); setCompositionMode('openai');
        setCredits((await requestJSON<{ balance: number }>('/api/credits', {}, token)).balance);
        setShowAfter(true); setScreen('result'); setActiveJobId(undefined);
        await SecureStore.deleteItemAsync(ACTIVE_JOB_KEY);
        return;
      }
      let cutoutKey = preparedCutoutKey;
      // A professional reshoot can use the original multi-angle references directly;
      // skipping segmentation makes this path faster and preserves fine product detail.
      if (!cutoutKey && packageKind === 'pro_reshoot' && referenceObjectKeys.length > 0) {
        cutoutKey = objectKey;
      } else if (!cutoutKey) {
        setStep(1); setBusy(l('Arka plan temizleniyor', 'Removing background'));
        const removal = await requestJSON<{ job_id: string }>('/api/images/remove-bg', { method: 'POST', body: JSON.stringify({ object_key: objectKey }) }, token);
        await saveActiveJob({ stage: 'remove', jobId: removal.job_id, sceneId: scene.id, renderMode, referenceObjectKeys });
        const removed = await waitForJob(removal.job_id, token);
        if (!removed.bg_removed_object_key) throw new Error(l('Arka plan sonucu alınamadı.', 'Could not retrieve the background removal result.'));
        cutoutKey = removed.bg_removed_object_key;
        setBasicMode(removed.processing_mode === 'local-basic');
      }
      setStep(2); setBusy(l('Ürün sahneye yerleştiriliyor', 'Placing product in scene'));
      const composition = await requestJSON<{ job_id: string }>('/api/images/compose', { method: 'POST', body: JSON.stringify({ bg_removed_object_key: cutoutKey, scene_id: scene.id, mode: renderMode, reference_object_keys: referenceObjectKeys }) }, token);
      await saveActiveJob({ stage: 'compose', jobId: composition.job_id, sceneId: scene.id, renderMode, referenceObjectKeys });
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

  async function showCompletedJob(job: JobStatus, authToken: string, caption?: string) {
    if (!job.final_url) throw new Error(l('Üretilen görsel bağlantısı alınamadı.', 'Could not retrieve the generated image.'));
    setStep(3); setBusy(l('Gölge ve ışık ayarlanıyor', 'Adjusting shadows and lighting'));
    if (caption && job.context_url) setImage({ uri: job.context_url.replace('localhost', API_HOST), fileName: 'visualization-context.jpg', mimeType: 'image/jpeg', width: 1024, height: 1024 });
    setResultURL(job.final_url.replace('localhost', API_HOST));
    setResultURLs([job.final_url.replace('localhost', API_HOST)]);
    setResultLabels([l('Ana Görsel', 'Main Image')]); setResultObjectKey(job.result_object_key);
    setResultCaption(caption);
    setCompositionMode(job.processing_mode === 'openai' ? 'openai' : job.processing_mode === 'hybrid' ? 'hybrid' : 'local');
    setCredits((await requestJSON<{ balance: number }>('/api/credits', {}, authToken)).balance);
    setShowAfter(true); setScreen('result'); setActiveJobId(undefined);
    await SecureStore.deleteItemAsync(ACTIVE_JOB_KEY);
  }

  async function resumeActiveJob(authToken: string) {
    const raw = await SecureStore.getItemAsync(ACTIVE_JOB_KEY);
    if (!raw) return;
    let active: ActiveJob | undefined;
    try {
      active = JSON.parse(raw) as ActiveJob;
      const resumedRenderMode = active.renderMode ?? 'hybrid';
      setRenderMode(resumedRenderMode);
      if (active.sceneId) setScene(scenes.find((item) => item.id === active!.sceneId) ?? scenes[0]);
      const isVisualization = active.stage === 'visualize';
      setScreen('processing'); setStep(active.stage === 'remove' ? 1 : 2); setBusy(active.stage === 'remove' ? l('Arka plan temizleniyor', 'Removing background') : isVisualization ? l('Gerçekçi yerleştirme hazırlanıyor', 'Creating a realistic placement') : l('Ürün sahneye yerleştiriliyor', 'Placing product in scene'));
      const current = await waitForJob(active.jobId, authToken);
      if (isVisualization) {
        const option = visualizationOptions.find((item) => item.id === active!.visualizationMode);
        return void await showCompletedJob(current, authToken, option?.title ?? l('Gerçek Hayatta Gör', 'Visualize'));
      }
      if (active.stage === 'compose') return void await showCompletedJob(current, authToken);
      if (!current.bg_removed_object_key) throw new Error(l('Arka plan sonucu alınamadı.', 'Could not retrieve the background removal result.'));
      if (!active.sceneId) throw new Error(l('Sahne seçimi bulunamadı.', 'Scene selection was not found.'));
      setBasicMode(current.processing_mode === 'local-basic'); setStep(2); setBusy(l('Ürün sahneye yerleştiriliyor', 'Placing product in scene'));
      const composition = await requestJSON<{ job_id: string }>('/api/images/compose', { method: 'POST', body: JSON.stringify({ bg_removed_object_key: current.bg_removed_object_key, scene_id: active.sceneId, mode: resumedRenderMode, reference_object_keys: active.referenceObjectKeys ?? [] }) }, authToken);
      await saveActiveJob({ stage: 'compose', jobId: composition.job_id, sceneId: active.sceneId, renderMode: resumedRenderMode, referenceObjectKeys: active.referenceObjectKeys });
      await showCompletedJob(await waitForJob(composition.job_id, authToken), authToken);
    } catch (error) {
      await SecureStore.deleteItemAsync(ACTIVE_JOB_KEY); setActiveJobId(undefined); setScreen(active?.stage === 'visualize' ? 'visualize' : 'scene'); showError(error);
    } finally { setBusy(undefined); }
  }

  async function cancelActiveJob() {
    if (!token || !activeJobId) return;
    try {
      const result = await requestJSON<{ balance: number }>(`/api/images/${activeJobId}/cancel`, { method: 'POST' }, token);
      const saved = await SecureStore.getItemAsync(ACTIVE_JOB_KEY);
      const returnScreen = saved && (JSON.parse(saved) as ActiveJob).stage === 'visualize' ? 'visualize' : 'scene';
      setCredits(result.balance); await SecureStore.deleteItemAsync(ACTIVE_JOB_KEY); setActiveJobId(undefined); setBusy(undefined); setScreen(returnScreen);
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

  if (aiConsentPrompt) return <ScreenTransition key="ai-consent" direction={1}><AiDisclosureScreen onAccept={acceptAiConsent} onDecline={declineAiConsent} /></ScreenTransition>;
  if (!token && showAuth) return <ScreenTransition key="auth" direction={1}><AuthScreen busy={Boolean(busy)} onClose={() => setShowAuth(false)} onAuthenticate={authenticate} onSocialAuthenticate={authenticateSocial} onVerifyEmail={verifyEmail} /></ScreenTransition>;
  if (screen === 'processing') return <ScreenTransition key="processing" direction={1}><Processing step={step} message={busy} onCancel={activeJobId ? cancelActiveJob : undefined} imageUri={image?.uri} /></ScreenTransition>;
  if (token && screen === 'credits') return <ScreenTransition key="credits" direction={transitionDirection}><CreditStoreScreen token={token} userId={authProfile.id} credits={credits} onBalance={setCredits} onBack={() => setScreen('account')} /></ScreenTransition>;
  if (token && screen === 'gallery') return <ScreenTransition key="gallery" direction={transitionDirection}><GalleryScreen token={token} credits={credits} onStudio={() => setScreen('upload')} onAccount={() => setScreen('account')} /></ScreenTransition>;
  if (token && screen === 'account') return <ScreenTransition key="account" direction={transitionDirection}><AccountScreen token={token} email={userEmail} credits={credits} busy={Boolean(busy)} hasPassword={authProfile.has_password} providers={authProfile.providers} onStudio={() => setScreen('upload')} onGallery={() => setScreen('gallery')} onBuyCredits={() => setScreen('credits')} onLogout={logout} onDelete={deleteAccount} onDeleteSocial={deleteSocialAccount} /></ScreenTransition>;
  if (screen === 'scan') return (
    <ScreenTransition key="scan" direction={transitionDirection}><Shell><View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: layout.screenPadding, paddingBottom: space.xxl }}>
        <ScreenHeader
          title={l('Ürünü Tara', 'Scan Product')}
          subtitle={l('Üç referans, yapay zekânın logo, renk, doku ve oranları uydurmasını engeller.', 'Three references help preserve the real logo, color, texture, and proportions.')}
          onBack={() => setScreen('upload')}
          right={<View style={{ backgroundColor: palette.fill, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 6 }}><T variant="caption">{credits} {l('kredi', 'credits')}</T></View>}
        />
        <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.md }}>
          {scanRoles.map((role, index) => {
            const img = scanImages[index];
            const isNext = index === scanImages.length;
            return (
              <Pressable key={role} onPress={isNext ? takeScanPhoto : undefined} style={{ flex: 1, aspectRatio: 0.8, borderRadius: radius.md, overflow: 'hidden', backgroundColor: palette.fill, borderWidth: img ? 0 : 1, borderColor: palette.hairline, alignItems: 'center', justifyContent: 'center', padding: space.sm }}>
                {img ? <Image source={{ uri: img.uri }} style={{ position: 'absolute', width: '100%', height: '100%' }} /> : (
                  <>
                    <T variant="title" color={palette.inkFaint}>{index + 1}</T>
                    <T variant="caption" color={palette.inkMuted} center style={{ marginTop: space.xs }}>{role}</T>
                    <T variant="caption" color={palette.inkFaint} center style={{ marginTop: 2 }}>{isNext ? l('Çekmek için dokun', 'Tap to capture') : l('Sırayla ekleyin', 'Add in order')}</T>
                  </>
                )}
                {img && <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(10,10,10,0.6)', paddingVertical: 3 }}><T variant="caption" color="#FFF" center>{role}</T></View>}
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.md }}>
          <Button title={l('Galeriden 1–3', 'Choose 1–3')} variant="secondary" onPress={pickScanImages} disabled={Boolean(busy)} style={{ flex: 1 }} />
          <Button title={l('Kamera', 'Camera')} variant="secondary" onPress={takeScanPhoto} disabled={scanImages.length >= 3 || Boolean(busy)} style={{ flex: 1 }} />
        </View>
        {scanImages.length > 0 && <Pressable onPress={() => { setScanImages([]); setUploadedScanImages([]); setScanReport(undefined); }} style={{ marginBottom: space.md }}><T variant="footnote" color={palette.danger}>{l('Fotoğrafları temizle', 'Clear photos')}</T></Pressable>}
        <T variant="caption" color={palette.inkMuted} style={{ marginBottom: space.sm }}>{l('ÜRÜN KATEGORİSİ', 'PRODUCT CATEGORY')}</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingBottom: space.md }}>
          {categories.map((item) => {
            const on = category === item.id;
            return <Pressable key={item.id} onPress={() => setCategory(item.id)} style={{ borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: space.sm, backgroundColor: on ? palette.ink : palette.fill }}><T variant="footnote" color={on ? palette.onAccent : palette.inkMuted}>{item.label}</T></Pressable>;
          })}
        </ScrollView>
        <Card style={{ flexDirection: 'row', gap: space.md, marginTop: space.sm }}>
          <Feather name="shield" size={19} color={palette.accent} />
          <View style={{ flex: 1 }}>
            <T variant="headline">{l('Ürün Kimliği Kilidi', 'Product Identity Lock')}</T>
            <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs }}>{l('Çıktılar kaynak fotoğraflarla karşılaştırılır. Renk, logo ve temel biçim korunmadan paket hazır sayılmaz.', 'Outputs are checked against your source photos. The pack is not considered ready unless color, logo, and core shape are preserved.')}</T>
          </View>
        </Card>
      </ScrollView>
      <View style={{ paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: space.lg }}>
        <Button
          title={busy ?? (!token ? l('Giriş Yap ve Analiz Et', 'Sign In & Analyze') : l(`Taramayı Analiz Et (${scanImages.length}/3)`, `Analyze Scan (${scanImages.length}/3)`))}
          icon="arrow-right"
          onPress={token ? analyzeProductScan : () => openAuthentication('scan')}
          disabled={scanImages.length === 0 || Boolean(busy)}
        />
        <T variant="footnote" color={palette.inkMuted} center style={{ marginTop: space.sm }}>{token ? l('Analiz ücretsizdir · AI görsel kredisi harcanmaz', 'Analysis is free · No AI image credits used') : l('Fotoğraflarınızı seçin; analizden önce hesabınızı bağlayın', 'Choose your photos and sign in before analysis')}</T>
      </View>
    </View></Shell></ScreenTransition>
  );
  if (screen === 'scan-review' && scanReport) return (
    <ScreenTransition key="scan-review" direction={transitionDirection}><Shell><View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: layout.screenPadding, paddingBottom: space.xxl }}>
        <ScreenHeader title={l('Tarama Raporu', 'Scan Report')} onBack={() => setScreen('scan')} />
        <Card style={{ alignItems: 'center', marginBottom: space.md, borderColor: scanReport.readiness === 'retake' ? palette.danger : palette.hairline }}>
          <T variant="caption" color={palette.inkMuted}>{l('ÜRÜN KİMLİĞİ GÜVENİ', 'PRODUCT IDENTITY CONFIDENCE')}</T>
          <T variant="display" style={{ marginVertical: space.xs }}>%{scanReport.fidelity_score}</T>
          <T variant="footnote" color={scanReport.readiness === 'retake' ? palette.danger : palette.inkMuted}>{scanReport.readiness === 'ready' ? l('Üretime hazır', 'Ready to create') : scanReport.readiness === 'limited' ? l('Sınırlı referans', 'Limited references') : l('Yeniden çekim öneriliyor', 'Retake recommended')}</T>
        </Card>
        <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.md }}>
          {[
            { label: l('Açı kapsamı', 'Angle coverage'), value: `%${scanReport.coverage_score}` },
            { label: l('Fotoğraf kalitesi', 'Photo quality'), value: `%${scanReport.quality_score}` },
          ].map((m) => (
            <Card key={m.label} style={{ flex: 1, alignItems: 'center' }}>
              <T variant="title">{m.value}</T>
              <T variant="caption" color={palette.inkMuted} center style={{ marginTop: space.xs }}>{m.label}</T>
            </Card>
          ))}
        </View>
        <Card style={{ marginBottom: space.md }}>
          <T variant="headline">{l('Üretimden önce öneriler', 'Recommendations before creation')}</T>
          {scanReport.recommendations.map((item) => <T key={item} variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs }}>• {item}</T>)}
        </Card>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {scanImages.map((item, index) => (
            <View key={`${item.uri}-${index}`} style={{ flex: 1, alignItems: 'center' }}>
              <Image source={{ uri: item.uri }} style={{ width: '100%', aspectRatio: 1, borderRadius: radius.sm }} />
              <T variant="caption" color={palette.inkMuted} style={{ marginTop: space.xs }}>{scanRoles[index]}</T>
              <T variant="caption" color={palette.inkFaint}>%{uploadedScanImages[index]?.quality.score ?? 0}</T>
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: space.lg }}>
        <Button title={l('Satış Paketini Seç', 'Choose Sales Pack')} icon="arrow-right" onPress={() => setScreen('package')} disabled={scanReport.readiness === 'retake'} />
        <T variant="footnote" color={palette.inkMuted} center style={{ marginTop: space.sm }}>{scanReport.readiness === 'retake' ? l('Önce sorunlu fotoğrafı değiştirin', 'Replace the problematic photo first') : l('Referanslar yalnızca sizin hesabınızdan erişilebilir', 'Only your account can access these references')}</T>
      </View>
    </View></Shell></ScreenTransition>
  );
  if (screen === 'package' && scanReport) return (
    <ScreenTransition key="package" direction={transitionDirection}><Shell><View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: layout.screenPadding, paddingBottom: space.xxl }}>
        <ScreenHeader
          title={l('Satış Paketi', 'Sales Pack')}
          subtitle={l('İhtiyacınız kadar üretin; kullanılmayan AI çağrısına ödeme yapmayın.', 'Create only what you need and never pay for unused AI calls.')}
          onBack={() => setScreen('scan-review')}
        />
        {scanReport.packages.map((item, index) => (
          <StaggerItem key={item.id} index={index}>
            <Card onPress={() => choosePackage(item.id)} style={{ marginBottom: space.md, borderColor: index === 2 ? palette.accent : palette.hairline, borderWidth: index === 2 ? 1.5 : 1 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space.md }}>
                <View style={{ flex: 1 }}>
                  <T variant="headline">{item.title}</T>
                  <T variant="footnote" color={palette.inkMuted} style={{ marginTop: 2 }}>{item.fidelity_mode === 'pixel_locked' ? l('Piksel kilitli ürün', 'Pixel-locked product') : l('Çoklu referans koruması', 'Multi-reference protection')}</T>
                </View>
                <View style={{ backgroundColor: palette.accentSoft, borderRadius: radius.sm, paddingHorizontal: space.sm, paddingVertical: 3 }}><T variant="caption" color={palette.accent}>{item.credits} {l('KREDİ', 'CREDITS')}</T></View>
              </View>
              {item.outputs.map((output) => <T key={output} variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs }}>✓ {output}</T>)}
              {item.id === 'complete_listing' && <T variant="caption" color={palette.inkFaint} style={{ marginTop: space.sm }}>{l('3 ayrı satış görseli · tek arka plan temizleme', '3 sales images · one background removal')}</T>}
            </Card>
          </StaggerItem>
        ))}
      </ScrollView>
    </View></Shell></ScreenTransition>
  );
  if (screen === 'perspective' && image) return (
    <ScreenTransition key="perspective" direction={transitionDirection}><Shell><View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: layout.screenPadding, paddingBottom: space.xxl }}>
        <ScreenHeader
          title={l('Ön yüzün 4 köşesine dokunun', 'Tap the 4 corners of the front face')}
          subtitle={l('Sırayla sol üst, sağ üst, sağ alt ve sol alt köşeyi seçin. Bu özellik kutu, kitap, tablo ve telefon gibi düz yüzeylerde çalışır.', 'Select top-left, top-right, bottom-right, then bottom-left. This works with flat surfaces such as boxes, books, frames, and phones.')}
          onBack={() => { setPerspectivePoints([]); setScreen('scene'); }}
        />
        <Pressable
          style={{ width: '100%', aspectRatio: image.width / image.height, borderRadius: radius.md, overflow: 'hidden', backgroundColor: palette.fill }}
          onLayout={(event) => setPerspectiveLayout({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}
          onPress={(event) => addPerspectivePoint(event.nativeEvent.locationX, event.nativeEvent.locationY)}
        >
          <Image source={{ uri: image.uri }} style={{ width: '100%', height: '100%' }} resizeMode="stretch" />
          {perspectivePoints.map((point, index) => (
            <View key={`${point.x}-${point.y}`} pointerEvents="none" style={{ position: 'absolute', left: `${point.x * 100}%`, top: `${point.y * 100}%`, width: 26, height: 26, marginLeft: -13, marginTop: -13, borderRadius: radius.pill, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFF' }}>
              <T variant="caption" color="#FFF">{index + 1}</T>
            </View>
          ))}
        </Pressable>
        <T variant="footnote" color={palette.inkMuted} center style={{ marginTop: space.sm }}>{perspectivePoints.length}/4 {l('köşe seçildi', 'corners selected')}</T>
        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
          <Button title={l('Geri Al', 'Undo')} variant="secondary" onPress={() => setPerspectivePoints((points) => points.slice(0, -1))} disabled={perspectivePoints.length === 0 || Boolean(busy)} style={{ flex: 1 }} />
          <Button title={l('Temizle', 'Clear')} variant="secondary" onPress={() => setPerspectivePoints([])} disabled={perspectivePoints.length === 0 || Boolean(busy)} style={{ flex: 1 }} />
        </View>
        <Button
          title={busy ?? (!token ? l('Giriş Yap ve Ücretsiz Düzelt', 'Sign In & Fix Free') : l('Ücretsiz Düzelt', 'Fix for Free'))}
          icon="arrow-right"
          onPress={token ? applyPerspectiveCorrection : () => openAuthentication('perspective')}
          disabled={perspectivePoints.length !== 4 || Boolean(busy)}
          style={{ marginTop: space.md }}
        />
        <T variant="footnote" color={palette.inkMuted} center style={{ marginTop: space.sm }}>{token ? l('Kredi kullanılmaz · Görünmeyen ürün yüzleri yeniden oluşturulmaz', 'No credits used · Hidden product faces are not recreated') : l('Düzeltme ücretsizdir; sonucu hesabınıza bağlamak için giriş gerekir', 'Correction is free; sign in to save it to your account')}</T>
      </ScrollView>
    </View></Shell></ScreenTransition>
  );
  if (screen === 'visualize') {
    const option = visualizationOptions.find((item) => item.id === visualizationMode)!;
    const imageSlot = (target: 'item' | 'context', selected: PickedImage | undefined) => {
      const label = target === 'item' ? option.itemLabel : option.contextLabel;
      return (
        <Pressable
          onPress={() => promptVisualizationImage(target)}
          style={({ pressed }) => ({ flex: 1, minHeight: 190, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: palette.fill, borderWidth: 1, borderColor: selected ? palette.accent : palette.hairline, opacity: pressed ? 0.88 : 1 })}
        >
          {selected ? <Image source={{ uri: selected.uri }} style={{ position: 'absolute', width: '100%', height: '100%' }} /> : null}
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.md, backgroundColor: selected ? 'rgba(0,0,0,0.36)' : 'transparent' }}>
            <View style={{ width: 42, height: 42, borderRadius: radius.pill, backgroundColor: selected ? 'rgba(255,255,255,0.2)' : palette.surface, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm }}>
              <Feather name={selected ? 'check' : target === 'item' ? 'package' : 'camera'} size={20} color={selected ? '#FFF' : palette.accent} />
            </View>
            <T variant="headline" color={selected ? '#FFF' : palette.ink} center>{label}</T>
            <T variant="caption" color={selected ? 'rgba(255,255,255,0.85)' : palette.inkMuted} center style={{ marginTop: space.xs }}>{selected ? l('Değiştirmek için dokun', 'Tap to change') : l('Fotoğraf ekle', 'Add photo')}</T>
          </View>
        </Pressable>
      );
    };
    return (
      <ScreenTransition key="visualize" direction={transitionDirection}><Shell><View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: layout.screenPadding, paddingBottom: 150 }}>
          <ScreenHeader title={option.title} subtitle={option.description} onBack={() => setScreen('upload')} right={<Pressable onPress={() => token ? setScreen('credits') : openAuthentication('visualize')} style={{ backgroundColor: palette.fill, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 8 }}><T variant="caption">{credits} {l('kredi', 'credits')}</T></Pressable>} />
          <T variant="caption" color={palette.inkMuted} style={{ marginBottom: space.sm }}>{l('ÜRÜN TÜRÜ', 'ITEM TYPE')}</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingBottom: space.lg }}>
            {option.subtypes.map((subtype) => {
              const selected = visualizationSubtype === subtype.id;
              return <Pressable key={subtype.id} onPress={() => setVisualizationSubtype(subtype.id)} style={{ borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: space.sm, backgroundColor: selected ? palette.ink : palette.fill }}><T variant="footnote" color={selected ? palette.onAccent : palette.inkMuted}>{subtype.label}</T></Pressable>;
            })}
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: space.md }}>{imageSlot('item', visualizationItem)}{imageSlot('context', visualizationContext)}</View>
          <Card style={{ marginTop: space.lg, flexDirection: 'row', gap: space.md, backgroundColor: palette.accentSoft, borderColor: 'transparent' }}>
            <Feather name="camera" size={19} color={palette.accent} />
            <View style={{ flex: 1 }}><T variant="headline">{l('Daha gerçekçi sonuç için', 'For a more realistic result')}</T><T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs }}>{option.contextHint} {l('Ürünü de tek başına, kesilmeden ve gölgesiz gösterin.', 'Also show the item alone, uncropped, and without harsh shadows.')}</T></View>
          </Card>
          {(visualizationMode === 'clothing' || visualizationMode === 'jewelry') && <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.md }}>{l('Bu özellik görsel bir önizlemedir; gerçek beden, ölçü ve uyum farklı olabilir. Kişisel fotoğrafınız yalnızca seçtiğiniz işlemi üretmek için kullanılır.', 'This is a visual preview; actual size, measurements, and fit may differ. Your personal photo is used only to create the requested result.')}</T>}
          {visualizationMode === 'home' && <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.md }}>{l('Ölçü referansı bulunmadığında ürün ölçeği yaklaşık gösterilir.', 'Item scale is approximate when no measurement reference is visible.')}</T>}
        </ScrollView>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: space.xl, backgroundColor: palette.bg }}>
          <Button title={busy ?? (!token ? l('Giriş Yap ve Oluştur', 'Sign In & Create') : l('Gerçekçi Önizleme Oluştur · 3 Kredi', 'Create Realistic Preview · 3 Credits'))} icon="arrow-right" onPress={processVisualization} disabled={!visualizationItem || !visualizationContext || Boolean(busy)} loading={Boolean(busy)} />
        </View>
      </View></Shell></ScreenTransition>
    );
  }
  if (screen === 'upload') return (
    <ScreenTransition key="upload" direction={transitionDirection}><Shell>
      <View style={{ backgroundColor: palette.warmTop, paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable
            onPress={() => token ? setScreen('account') : openAuthentication('upload')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: palette.surface, borderRadius: radius.pill, paddingLeft: 4, paddingRight: space.md, paddingVertical: 4, ...shadow.card }}
          >
            <View style={{ width: 30, height: 30, borderRadius: radius.pill, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>{(userEmail.trim()[0] ?? 'V').toUpperCase()}</Text>
            </View>
            <Text style={{ fontSize: 13, fontWeight: '700', color: palette.ink }} numberOfLines={1}>
              {token ? (userEmail.split('@')[0] || l('Hesabım', 'Account')) : l('Giriş Yap', 'Sign In')}
            </Text>
          </Pressable>
          {token
            ? <Pressable onPress={() => setScreen('credits')} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: palette.surface, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 8, ...shadow.card }}><Feather name="plus-circle" size={14} color={palette.accent} /><Text style={{ fontSize: 13, fontWeight: '700', color: palette.ink }}>{credits}</Text></Pressable>
            : null}
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: 120 }}>
        <T variant="display">{l('Ne oluşturalım?', 'What are we making?')}</T>
        <T variant="body" color={palette.inkMuted} style={{ marginTop: space.sm, marginBottom: space.xl }}>{l('Ürün fotoğrafından profesyonel satış görseli.', 'Professional listing images from a product photo.')}</T>

        <T variant="caption" color={palette.inkMuted} style={{ marginBottom: space.sm }}>{l('GERÇEK HAYATTA GÖR', 'VISUALIZE IN REAL LIFE')}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginBottom: space.xl }}>
          {visualizationOptions.map((option) => (
            <Pressable key={option.id} onPress={() => openVisualization(option.id)} style={({ pressed }) => ({ width: '47.5%', minHeight: 150, borderRadius: radius.lg, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.hairline, padding: space.lg, justifyContent: 'space-between', opacity: pressed ? 0.86 : 1, ...shadow.card })}>
              <View style={{ width: 38, height: 38, borderRadius: radius.sm, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Feather name={option.icon} size={19} color={palette.accent} /></View>
              <View style={{ marginTop: space.lg }}><T variant="headline">{option.title}</T><T variant="caption" color={palette.inkMuted} style={{ marginTop: 3 }}>{option.description}</T></View>
            </Pressable>
          ))}
        </View>

        <Pressable
          onPress={() => withAiConsent(() => { setScanImages([]); setUploadedScanImages([]); setScanReport(undefined); setScreen('scan'); })}
          style={({ pressed }) => ({ borderRadius: radius.lg, overflow: 'hidden', marginBottom: space.md, opacity: pressed ? 0.92 : 1, ...shadow.card })}
        >
          <Image source={scenes[0].image} style={{ position: 'absolute', width: '100%', height: '100%' }} />
          <View style={{ backgroundColor: 'rgba(10,10,10,0.62)', padding: space.lg, minHeight: 168, justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ width: 40, height: 40, borderRadius: radius.sm, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}><Feather name="camera" size={20} color="#FFF" /></View>
              <View style={{ backgroundColor: palette.accent, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 3 }}><Text style={{ color: '#FFF', fontSize: 10, fontWeight: '700', letterSpacing: 0.5 }}>{l('ÖNERİLEN', 'RECOMMENDED')}</Text></View>
            </View>
            <View>
              <T variant="title" color="#FFF">{l('Ürünü Tara', 'Scan Product')}</T>
              <T variant="footnote" color="rgba(255,255,255,0.82)" style={{ marginTop: space.xs }}>{l('Ön + açı + detay fotoğrafıyla kimliği korunan tam satış seti.', 'Front + angle + detail photos for a full identity-preserving set.')}</T>
            </View>
          </View>
        </Pressable>

        <Pressable
          onPress={() => withAiConsent(chooseImageSource)}
          style={({ pressed }) => ({ borderRadius: radius.lg, overflow: 'hidden', marginBottom: space.xl, opacity: pressed ? 0.92 : 1, ...shadow.card })}
        >
          <Image source={scenes[1].image} style={{ position: 'absolute', width: '100%', height: '100%' }} />
          <View style={{ backgroundColor: 'rgba(10,10,10,0.55)', padding: space.lg, minHeight: 132, justifyContent: 'flex-end' }}>
            <View style={{ width: 40, height: 40, borderRadius: radius.sm, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center', marginBottom: space.sm }}><Feather name="image" size={18} color="#FFF" /></View>
            <T variant="headline" color="#FFF">{l('Tek fotoğrafla düzenle', 'Edit with one photo')}</T>
            <T variant="footnote" color="rgba(255,255,255,0.82)" style={{ marginTop: 2 }}>{l('Arka plan silme veya tek sahne', 'Background removal or a single scene')}</T>
          </View>
        </Pressable>

        <T variant="caption" color={palette.inkMuted} style={{ marginBottom: space.sm }}>{l('SAHNELER', 'SCENES')}</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md, paddingBottom: space.sm }}>
          {scenes.map((item) => (
            <Pressable key={item.id} onPress={() => { setScene(item); withAiConsent(chooseImageSource); }} style={({ pressed }) => ({ width: 128, opacity: pressed ? 0.9 : 1 })}>
              <Image source={item.image} style={{ width: 128, height: 96, borderRadius: radius.md, backgroundColor: palette.fill }} />
              <T variant="footnote" style={{ marginTop: space.xs }}>{item.title}</T>
            </Pressable>
          ))}
        </ScrollView>
      </ScrollView><BottomNav active="studio" onStudio={() => setScreen('upload')} onGallery={() => token ? setScreen('gallery') : openAuthentication('upload')} onAccount={() => token ? setScreen('account') : openAuthentication('upload')} credits={credits} guest={!token} />
    </Shell></ScreenTransition>
  );
  if (screen === 'scene') return (
    <ScreenTransition key="scene" direction={transitionDirection}><Shell><View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: layout.screenPadding, paddingBottom: space.xxl }}>
        <ScreenHeader
          title={packageKind === 'complete_listing' ? l('Tam Satış Paketi', 'Complete Sales Pack') : l('Kusursuz Sahneyi Seçin', 'Choose the Perfect Scene')}
          subtitle={packageKind === 'complete_listing' ? l('Beyaz stüdyo, lifestyle ve sıcak ürün sahnesi birlikte üretilecek.', 'A white studio, lifestyle, and warm product scene will be created together.') : l('Ürününüzün hikayesini en iyi anlatan ortamı belirleyin.', 'Choose the setting that tells your product story best.')}
          onBack={() => setScreen(scanReport ? 'package' : 'upload')}
        />
        {image && (
          <Card style={{ marginBottom: space.md, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Image source={{ uri: image.uri }} style={{ width: 52, height: 52, borderRadius: radius.sm }} />
            <View style={{ flex: 1 }}>
              <T variant="caption" color={palette.inkMuted}>{l('SEÇİLEN ÜRÜN', 'SELECTED PRODUCT')}</T>
              <T variant="footnote" style={{ marginTop: 2 }}>{image.fileName}</T>
              <T variant="caption" color={palette.inkFaint}>{image.width} × {image.height} px</T>
            </View>
            <Pressable onPress={chooseImageSource}><T variant="footnote" color={palette.accent}>{l('Değiştir', 'Change')}</T></Pressable>
          </Card>
        )}
        {image && (
          <Card onPress={() => { setPerspectivePoints([]); setScreen('perspective'); }} style={{ marginBottom: space.md, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Feather name="crop" size={18} color={palette.accent} />
            <View style={{ flex: 1 }}>
              <T variant="headline">{l('Perspektifi Düzelt', 'Fix Perspective')}</T>
              <T variant="footnote" color={palette.inkMuted} style={{ marginTop: 2 }}>{l('Kutu, kitap ve düz yüzeylerde ücretsiz geometrik düzeltme', 'Free geometric correction for boxes, books, and flat surfaces')}</T>
            </View>
            <Feather name="chevron-right" size={18} color={palette.inkFaint} />
          </Card>
        )}
        {checkingCorrection && <T variant="footnote" color={palette.inkMuted} style={{ marginBottom: space.md }}>{l('Görsel hazırlanıyor…', 'Preparing image…')}</T>}
        {freeCorrectionSuggested && (
          <Card style={{ marginBottom: space.md, backgroundColor: palette.accentSoft, borderColor: palette.accent }}>
            <T variant="headline" color={palette.accentInk}>{l('Ücretsiz düzeltme yeterli olabilir', 'Free correction may be enough')}</T>
            <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs }}>{l('Bu görsel düz bir yüzey gibi görünüyor. 3 kredi harcamadan önce ücretsiz açı düzeltmeyi deneyin.', 'This looks like a flat surface. Try free angle correction before spending 3 credits.')}</T>
            <Pressable onPress={() => { setPerspectivePoints([]); setScreen('perspective'); }} style={{ marginTop: space.sm }}><T variant="footnote" color={palette.accent}>{l('Ücretsiz Dene  →', 'Try Free  →')}</T></Pressable>
          </Card>
        )}
        {image && Math.min(image.width, image.height) < 768 && !quality && (
          <Card style={{ marginBottom: space.md, backgroundColor: palette.accentSoft, borderColor: palette.accent }}>
            <T variant="footnote" color={palette.inkMuted}>{l('Bu fotoğrafın çözünürlüğü düşük. Logo ve küçük ürün detayları yumuşayabilir.', 'This photo has low resolution. Logos and small product details may appear soft.')}</T>
          </Card>
        )}
        {quality && quality.issues.length > 0 && (
          <Card style={{ marginBottom: space.md, borderColor: quality.grade === 'retake' ? palette.danger : palette.accent }}>
            <T variant="headline" color={quality.grade === 'retake' ? palette.danger : palette.ink}>{quality.grade === 'retake' ? l('Fotoğrafı yeniden çekmeniz önerilir', 'We recommend retaking the photo') : l('Fotoğraf kullanılabilir', 'Photo is usable')}</T>
            {quality.issues.map((issue) => <T key={issue.code} variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs }}>• {qualityIssueMessage(issue)}</T>)}
          </Card>
        )}
        {packageKind === 'complete_listing' ? (
          <Card style={{ marginBottom: space.md }}>
            <T variant="headline">{l('3 satış görseli', '3 sales images')}</T>
            <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs }}>✓ {l('Beyaz fon ana ilan görseli', 'Main listing image on white')}</T>
            <T variant="footnote" color={palette.inkMuted}>✓ {l('AI destekli profesyonel lifestyle açı', 'AI-assisted professional lifestyle angle')}</T>
            <T variant="footnote" color={palette.inkMuted}>✓ {l('Sıcak masa üstü ürün sahnesi', 'Warm tabletop product scene')}</T>
            <T variant="caption" color={palette.inkFaint} style={{ marginTop: space.sm }}>{l('Arka plan yalnızca bir kez temizlenir; böylece maliyet düşük kalır.', 'The background is removed only once to keep the cost low.')}</T>
          </Card>
        ) : (
          <>
            <T variant="caption" color={palette.inkMuted} style={{ marginBottom: space.sm }}>{l('ÜRÜNE NASIL DAVRANALIM?', 'HOW SHOULD WE HANDLE THE PRODUCT?')}</T>
            {([
              { mode: 'hybrid' as ProductRenderMode, title: l('Kimliği Koru', 'Preserve Identity'), text: l('Gerçek ürün, logo ve dokular aynen kalır. Çoğu ürün için önerilir.', 'Keeps the real product, logo, and textures intact. Recommended for most products.'), price: l('1 KREDİ', '1 CREDIT') },
              { mode: 'perspective' as ProductRenderMode, title: l('Profesyonel Yeniden Çekim', 'Professional Reshoot'), text: l('Açı, perspektif, kadraj, ışık ve mekânı ürün fotoğrafçısı gibi yeniden kurar. Tek fotoğrafta görünmeyen ayrıntıları tahmin edebilir.', 'Rebuilds angle, perspective, framing, lighting, and setting like a product photographer. It may infer details not visible in one photo.'), price: l('3 KREDİ', '3 CREDITS') },
            ]).map((m) => {
              const on = renderMode === m.mode;
              return (
                <Pressable key={m.mode} onPress={() => setRenderMode(m.mode)} style={{ borderRadius: radius.md, padding: space.lg, marginBottom: space.sm, flexDirection: 'row', alignItems: 'flex-start', gap: space.md, backgroundColor: on ? palette.accentSoft : palette.surface, borderWidth: on ? 1.5 : 1, borderColor: on ? palette.accent : palette.hairline }}>
                  <Feather name={on ? 'check-circle' : 'circle'} size={20} color={on ? palette.accent : palette.inkFaint} style={{ marginTop: 2 }} />
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
                      <T variant="headline" style={{ flex: 1 }}>{m.title}</T>
                      <T variant="caption" color={palette.accent}>{m.price}</T>
                    </View>
                    <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs }}>{m.text}</T>
                  </View>
                </Pressable>
              );
            })}
            <T variant="caption" color={palette.inkMuted} style={{ marginTop: space.md, marginBottom: space.sm }}>{l('SAHNE', 'SCENE')}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
              {scenes.map((item) => {
                const on = scene.id === item.id;
                return (
                  <Pressable key={item.id} onPress={() => setScene(item)} style={{ width: '47%' }}>
                    <View style={{ borderRadius: radius.lg, overflow: 'hidden', borderWidth: 2, borderColor: on ? palette.accent : 'transparent', ...shadow.card }}>
                      <Image source={item.image} style={{ width: '100%', height: 150, backgroundColor: palette.fill }} />
                      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10,10,10,0.55)', paddingHorizontal: space.md, paddingVertical: space.sm }}>
                        <T variant="footnote" color="#FFF" style={{ fontWeight: '700' }}>{item.title}</T>
                      </View>
                      {on && (
                        <View style={{ position: 'absolute', top: space.sm, right: space.sm, width: 24, height: 24, borderRadius: radius.pill, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center' }}>
                          <Feather name="check" size={14} color="#FFF" />
                        </View>
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>
      <View style={{ paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: space.lg }}>
        <Button
          title={!token ? l('Giriş Yap ve Üret', 'Sign In & Create') : packageKind === 'complete_listing' ? l('3 Görsellik Paketi Üret', 'Create 3-Image Pack') : l('Devam Et', 'Continue')}
          icon="arrow-right"
          onPress={token ? processImage : () => openAuthentication('scene')}
          disabled={!canProcess}
        />
        <T variant="footnote" color={palette.inkMuted} center style={{ marginTop: space.sm }}>{token ? l(`${requiredCredits} kredi kullanılacak · ${credits} krediniz var`, `${requiredCredits} credits will be used · You have ${credits}`) : l('Kredileriniz, işlemleriniz ve görselleriniz hesabınıza güvenle bağlanır', 'Your credits, jobs, and images are securely linked to your account')}</T>
      </View>
    </View></Shell></ScreenTransition>
  );
  return (
    <ScreenTransition key="result" direction={transitionDirection}><Shell><KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: space.sm }}>
        <IconButton icon="x" onPress={() => setScreen('upload')} accessibilityLabel={l('Kapat', 'Close')} />
        <T variant="headline">{resultURLs.length > 1 ? l('Satış paketiniz', 'Your sales pack') : l('Görseliniz hazır', 'Your image')}</T>
        <IconButton icon="share-2" onPress={shareResult} accessibilityLabel={l('Paylaş', 'Share')} />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: space.xl }} keyboardShouldPersistTaps="handled">
        <View style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: palette.fill, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', ...shadow.card }}>
          {(showAfter ? resultURL : image?.uri) && <RevealImage uri={(showAfter ? resultURL : image?.uri)!} style={{ width: '100%', height: '100%' }} />}
          <View style={{ position: 'absolute', bottom: space.md, alignSelf: 'center', flexDirection: 'row', backgroundColor: 'rgba(10,10,10,0.6)', borderRadius: radius.pill, padding: 3 }}>
            {(['before', 'after'] as const).map((k) => {
              const on = (k === 'after') === showAfter;
              return <Pressable key={k} onPress={() => setShowAfter(k === 'after')} style={{ paddingHorizontal: space.lg, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: on ? '#FFF' : 'transparent' }}><Text style={{ fontSize: 12, fontWeight: '700', color: on ? palette.ink : '#FFF' }}>{k === 'before' ? l('Önce', 'Before') : l('Sonra', 'After')}</Text></Pressable>;
            })}
          </View>
        </View>

        <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.md }}>{resultURLs.length > 1 ? l('3 satış görseli · kimlik kontrollü', '3 sales images · identity checked') : resultCaption ?? scene.title}</T>

        {resultURLs.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: space.md }}>{resultURLs.map((url) => <Pressable key={url} onPress={() => { setResultURL(url); setShowAfter(true); }} style={{ borderRadius: radius.sm, borderWidth: 2, borderColor: resultURL === url ? palette.accent : palette.hairline, overflow: 'hidden' }}><Image source={{ uri: url }} style={{ width: 72, height: 72 }} /></Pressable>)}</ScrollView>}

        {basicMode && <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.md }}>{l('Temel silme modu kullanıldı. Düz fonlarda en iyi sonucu verir.', 'Basic removal mode was used. It works best with flat backgrounds.')}</T>}

        <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg }}>
          <ToolTile icon="share-2" label={l('Paylaş', 'Share')} onPress={shareResult} disabled={Boolean(busy)} />
          <ToolTile icon="file-text" label={l('Açıklama', 'Copy')} onPress={() => setCopyOpen((x) => !x)} />
        </View>

        {!resultCaption && packageKind !== 'complete_listing' && compositionMode === 'openai' && resultObjectKey && (
          <Card style={{ marginTop: space.md }}>
            <T variant="headline">{l('Farklı açı ekle', 'Add another angle')}</T>
            <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs, marginBottom: space.md }}>{l('Aynı ürün, aynı sahne — yalnızca kamera açısı değişir.', 'Same product, same scene — only the camera angle changes.')}</T>
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              {(['three_quarter_left', 'high_angle', 'close_up'] as AngleVariant[]).map((angle) => (
                <Pressable key={angle} onPress={() => requestAngleVariant(angle)} disabled={Boolean(busy) || credits < 1} style={{ flex: 1, borderRadius: radius.sm, backgroundColor: palette.fill, paddingVertical: space.md, alignItems: 'center', gap: 2, opacity: (Boolean(busy) || credits < 1) ? 0.4 : 1 }}>
                  <Text style={{ fontSize: 11, fontWeight: '600', color: palette.ink, textAlign: 'center' }}>{angleLabels[angle]}</Text>
                  <Text style={{ fontSize: 10, color: palette.inkMuted }}>1 {l('kredi', 'credit')}</Text>
                </Pressable>
              ))}
            </View>
          </Card>
        )}

        {copyOpen && <Card style={{ marginTop: space.md }}>
          <Field label={l('Ürün adı', 'Product name')} value={productName} onChangeText={setProductName} placeholder={l('Örn. El Yapımı Keten Çanta', 'e.g. Handmade Linen Bag')} />
          <Field label={l('Özellikler', 'Features')} value={features} onChangeText={setFeatures} placeholder={l('keten, fermuarlı, el yapımı', 'linen, zippered, handmade')} />
          <Button variant="primary" title={busy ?? l('Metin Üret', 'Generate Copy')} onPress={generateCopy} disabled={!productName.trim() || Boolean(busy)} />
          {copy ? <T variant="body" style={{ marginTop: space.md }}>{copy}</T> : null}
        </Card>}
      </ScrollView>
      <View style={{ paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.lg }}>
        <Button title={busy ? l('Lütfen bekleyin…', 'Please wait…') : l('Kaydet', 'Save')} icon="download" onPress={downloadResult} disabled={Boolean(busy)} />
      </View>
      <BottomNav active="studio" onStudio={() => setScreen('upload')} onGallery={() => setScreen('gallery')} onAccount={() => setScreen('account')} credits={credits} />
    </KeyboardAvoidingView></Shell></ScreenTransition>
  );
}
