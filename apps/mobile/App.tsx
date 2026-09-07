import { Feather } from '@expo/vector-icons';
import { BodoniModa_400Regular, BodoniModa_500Medium, BodoniModa_600SemiBold } from '@expo-google-fonts/bodoni-moda';
import { HankenGrotesk_400Regular, HankenGrotesk_500Medium, HankenGrotesk_600SemiBold, HankenGrotesk_700Bold } from '@expo-google-fonts/hanken-grotesk';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import * as MediaLibrary from 'expo-media-library';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { appLanguage, l } from './localization';
import { fonts, layout, palette, radius, shadow, space } from './theme';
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
import { AdvancedEditorScreen, BatchCatalogScreen, BrandKitScreen, CopyGeneratorScreen, ExportSizesScreen, GuidedCameraScreen } from './featureScreens';
import type {
  Screen, SocialProvider, AuthProfile, PickedImage, QualityReport,
  PerspectivePoint, ProductRenderMode, AngleVariant, Scene, JobStatus, ActiveJob, ProductCategory,
  PackageKind, ScanReport, UploadedScanImage, VisualizationMode, VisualizationSubtype, GalleryJob, PhotoToolIntent, SignupResponse,
} from './lib';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
SplashScreen.setOptions({ duration: 300, fade: true });

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    BodoniModa_400Regular,
    BodoniModa_500Medium,
    BodoniModa_600SemiBold,
    HankenGrotesk_400Regular,
    HankenGrotesk_500Medium,
    HankenGrotesk_600SemiBold,
    HankenGrotesk_700Bold,
  });
  useEffect(() => {
    if (fontsLoaded || fontError) void SplashScreen.hideAsync().catch(() => undefined);
  }, [fontError, fontsLoaded]);
  if (!fontsLoaded && !fontError) return null;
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
  const [resultKeysByUrl, setResultKeysByUrl] = useState<Record<string, string>>({});
  const [showAfter, setShowAfter] = useState(true);
  const [resultView, setResultView] = useState<'compare' | 'after' | 'variants'>('compare');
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
  const [photoToolIntent, setPhotoToolIntent] = useState<PhotoToolIntent>('studio');
  const [visualizationMode, setVisualizationMode] = useState<VisualizationMode>('home');
  const [visualizationSubtype, setVisualizationSubtype] = useState<VisualizationSubtype>('seating');
  const [visualizationItem, setVisualizationItem] = useState<PickedImage>();
  const [visualizationContext, setVisualizationContext] = useState<PickedImage>();
  const [visualizationItemKey, setVisualizationItemKey] = useState<string>();
  const [visualizationContextKey, setVisualizationContextKey] = useState<string>();
  const [resultCaption, setResultCaption] = useState<string>();
  const [resultQualityNotice, setResultQualityNotice] = useState<string>();
  const [resultKind, setResultKind] = useState<'studio' | 'visualization' | 'removal'>('studio');
  const [toolSearch, setToolSearch] = useState('');
  const requiredCredits = photoToolIntent === 'remove_background' || photoToolIntent === 'perspective_correction'
    ? 0
    : packageKind === 'complete_listing' ? 5 : renderMode === 'perspective' ? 3 : 1;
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
    if (screen === 'scene' && image && token && packageKind === 'quick_listing' && photoToolIntent !== 'remove_background' && photoToolIntent !== 'perspective_correction' && !preparedCutoutKey && !checkingCorrection) void prepareCutout();
  }, [screen, image, token, packageKind, photoToolIntent]);

  const transitionDirection = SCREEN_DEPTH[screen] >= SCREEN_DEPTH[previousScreen.current] ? 1 : -1;
  useEffect(() => { previousScreen.current = screen; }, [screen]);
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
        const result = await requestJSON<SignupResponse>('/api/auth/signup', { method: 'POST', body: JSON.stringify({ email, password, accepted_terms: true, language: appLanguage }) });
        // Doğrulama kapalıyken backend hazır bir oturum döndürür — kullanıcıyı
        // gereksiz yere doğrulama ekranına göndermeden doğrudan içeri al.
        if (result.access_token && !result.requires_email_verification) {
          await completeAuthentication(result.access_token, (result.user?.email ?? email).toLowerCase());
          return { requiresVerification: false };
        }
        return { requiresVerification: true, verificationToken: result.verification_token };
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

  async function pickImage(intent: PhotoToolIntent = photoToolIntent) {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.9 });
    if (result.canceled) return;
    acceptImage(result.assets[0], intent);
  }

  async function takePhoto(intent: PhotoToolIntent = photoToolIntent) {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return void Alert.alert(l('Kamera izni gerekli', 'Camera access required'), l('Ürün fotoğrafı çekebilmek için Ayarlar’dan kamera izni vermelisiniz.', 'Allow camera access in Settings to take a product photo.'));
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.9 });
    if (result.canceled) return;
    acceptImage(result.assets[0], intent);
  }

  function chooseImageSource(intent: PhotoToolIntent = photoToolIntent) {
    Alert.alert(l('Ürün fotoğrafı', 'Product photo'), l('Ürünün tamamı kadrajda, ışık önden ve telefon sabit olsun.', 'Keep the full product in frame, light it from the front, and hold the phone steady.'), [
      { text: l('Kamerayla Çek', 'Take Photo'), onPress: () => void takePhoto(intent) },
      { text: l('Galeriden Seç', 'Choose from Library'), onPress: () => void pickImage(intent) },
      { text: l('Vazgeç', 'Cancel'), style: 'cancel' },
    ]);
  }

  function openPhotoTool(intent: PhotoToolIntent, selectedScene?: Scene) {
    setPhotoToolIntent(intent);
    setPackageKind(intent === 'professional_reshoot' ? 'pro_reshoot' : 'quick_listing');
    setResultKind(intent === 'remove_background' ? 'removal' : 'studio');
    if (selectedScene) setScene(selectedScene);
    else if (intent === 'white_background' || intent === 'remove_background' || intent === 'perspective_correction') setScene(scenes[0]);
    if (intent === 'professional_reshoot') {
      setRenderMode('perspective');
      setScene(scenes[2]);
    } else {
      setRenderMode('hybrid');
    }
    withAiConsent(() => chooseImageSource(intent));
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
    setFreeCorrectionSuggested(false); setPackageKind(kind); setPhotoToolIntent(kind === 'pro_reshoot' ? 'professional_reshoot' : 'studio');
    if (kind === 'quick_listing') { setRenderMode('hybrid'); setScene(scenes[0]); }
    else if (kind === 'pro_reshoot') { setRenderMode('perspective'); setScene(scenes[2]); }
    else { setRenderMode('perspective'); setScene(scenes[2]); }
    setResultURL(undefined); setResultURLs([]); setResultLabels([]); setResultObjectKey(undefined); setResultCaption(undefined); setScreen('scene');
  }

  function acceptImage(asset: ImagePicker.ImagePickerAsset, intent: PhotoToolIntent = photoToolIntent) {
    setImage(toPickedImage(asset));
    // Keep the route selected before opening the native camera/library picker.
    // Resetting every selection to quick_listing silently downgraded Professional
    // Reshoot to the cutout + hybrid compositor.
    setPhotoToolIntent(intent);
    setPackageKind(intent === 'professional_reshoot' ? 'pro_reshoot' : 'quick_listing');
    setProfessionalReferenceKeys([]);
    setUploadedObjectKey(undefined); setPreparedCutoutKey(undefined); setFreeCorrectionSuggested(false); setQuality(undefined); setPerspectivePoints([]);
    setResultURL(undefined); setResultURLs([]); setResultLabels([]); setResultObjectKey(undefined); setResultCaption(undefined); setResultQualityNotice(undefined); setCopy('');
    setScreen(intent === 'perspective_correction' ? 'perspective' : 'scene');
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
      if (photoToolIntent === 'remove_background') {
        setStep(1); setBusy(l('Arka plan temizleniyor', 'Removing background'));
        const removal = await requestJSON<{ job_id: string }>('/api/images/remove-bg', { method: 'POST', body: JSON.stringify({ object_key: objectKey }) }, token);
        await saveActiveJob({ stage: 'remove-only', jobId: removal.job_id });
        await showRemovedJob(await waitForJob(removal.job_id, token), token);
        return;
      }
      if (packageKind === 'complete_listing') {
        const completedURLs: string[] = [];
        const completedKeys: string[] = [];
        const packageLabels = [l('Beyaz fon', 'White background'), 'Lifestyle', l('Sıcak sahne', 'Warm scene')];
        const heroReferences = professionalReferenceKeys.slice(0, 3);

        // Paketin üç çıktısı da aynı ürün piksellerinden türetilir. Önce pahalı AI
        // çağrısıyla temiz beyaz fonda tek bir profesyonel ana ürün üretiriz.
        setStep(1); setBusy(l('Profesyonel ana görsel hazırlanıyor (1/3)', 'Creating professional hero image (1/3)'));
        const heroComposition = await requestJSON<{ job_id: string }>('/api/images/compose', {
          method: 'POST',
          body: JSON.stringify({ bg_removed_object_key: objectKey, scene_id: scenes[0].id, mode: 'perspective', reference_object_keys: heroReferences, product_category: category }),
        }, token);
        await saveActiveJob({ stage: 'compose', jobId: heroComposition.job_id, sceneId: scenes[0].id, renderMode: 'perspective', referenceObjectKeys: heroReferences, productCategory: category });
        const hero = await waitForJob(heroComposition.job_id, token);
        if (!hero.final_url || !hero.result_object_key) throw new Error(l('Profesyonel ana görsel alınamadı.', 'Could not retrieve the professional hero image.'));
        const heroURL = hero.final_url.replace('localhost', API_HOST);
        completedURLs.push(heroURL); completedKeys.push(hero.result_object_key); partialPackageURLs.push(heroURL);
        setResultKeysByUrl((current) => ({ ...current, [heroURL]: hero.result_object_key! }));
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
          if (!composed.final_url || !composed.result_object_key) throw new Error(l('Satış paketindeki bir görsel alınamadı. Başarısız işlemin kredisi iade edildi.', 'One image in the sales pack could not be created. The credit for the failed job was refunded.'));
          const outputURL = composed.final_url.replace('localhost', API_HOST);
          completedURLs.push(outputURL); completedKeys.push(composed.result_object_key); partialPackageURLs.push(outputURL);
          setResultKeysByUrl((current) => ({ ...current, [outputURL]: composed.result_object_key! }));
          setResultURLs([...completedURLs]); setResultLabels(packageLabels.slice(0, completedURLs.length));
        }
        setResultURLs(completedURLs); setResultLabels(packageLabels); setResultObjectKey(completedKeys[0]); setResultURL(completedURLs[0]); setCompositionMode('openai'); setResultKind('studio');
        setCredits((await requestJSON<{ balance: number }>('/api/credits', {}, token)).balance);
        setShowAfter(true); setScreen('result'); setActiveJobId(undefined);
        await SecureStore.deleteItemAsync(ACTIVE_JOB_KEY);
        return;
      }
      let cutoutKey = preparedCutoutKey;
      // Professional reshoot sends the original photo(s) to backend risk analysis.
      // Segmenting first could destroy glass edges or critical label details before routing.
      if (!cutoutKey && packageKind === 'pro_reshoot') {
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
      const composition = await requestJSON<{ job_id: string }>('/api/images/compose', { method: 'POST', body: JSON.stringify({ bg_removed_object_key: cutoutKey, scene_id: scene.id, mode: renderMode, reference_object_keys: referenceObjectKeys, product_category: category }) }, token);
      await saveActiveJob({ stage: 'compose', jobId: composition.job_id, sceneId: scene.id, renderMode, referenceObjectKeys, productCategory: category });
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
    if (job.result_object_key) setResultKeysByUrl({ [job.final_url.replace('localhost', API_HOST)]: job.result_object_key });
    setResultCaption(caption);
    setResultQualityNotice(job.quality_notice);
    setResultKind(caption ? 'visualization' : 'studio');
    setCompositionMode(job.processing_mode === 'openai' ? 'openai' : job.processing_mode === 'hybrid' ? 'hybrid' : 'local');
    setCredits((await requestJSON<{ balance: number }>('/api/credits', {}, authToken)).balance);
    setShowAfter(true); setScreen('result'); setActiveJobId(undefined);
    await SecureStore.deleteItemAsync(ACTIVE_JOB_KEY);
  }

  async function showRemovedJob(job: JobStatus, authToken: string) {
    if (!job.bg_removed_url || !job.bg_removed_object_key) throw new Error(l('Şeffaf PNG sonucu alınamadı.', 'Could not retrieve the transparent PNG.'));
    const url = job.bg_removed_url.replace('localhost', API_HOST);
    setResultURL(url); setResultURLs([url]); setResultLabels([l('Şeffaf PNG', 'Transparent PNG')]);
    setResultObjectKey(job.bg_removed_object_key); setResultKeysByUrl({ [url]: job.bg_removed_object_key });
    setResultQualityNotice(job.quality_notice);
    setResultCaption(l('Arka plan kaldırıldı · ücretsiz', 'Background removed · free'));
    setResultKind('removal');
    setCompositionMode('local'); setBasicMode(job.processing_mode === 'local-basic');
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
      const isRemoval = active.stage === 'remove' || active.stage === 'remove-only';
      setScreen('processing'); setStep(isRemoval ? 1 : 2); setBusy(isRemoval ? l('Arka plan temizleniyor', 'Removing background') : isVisualization ? l('Gerçekçi yerleştirme hazırlanıyor', 'Creating a realistic placement') : l('Ürün sahneye yerleştiriliyor', 'Placing product in scene'));
      const current = await waitForJob(active.jobId, authToken);
      if (isVisualization) {
        const option = visualizationOptions.find((item) => item.id === active!.visualizationMode);
        return void await showCompletedJob(current, authToken, option?.title ?? l('Gerçek Hayatta Gör', 'Visualize'));
      }
      if (active.stage === 'compose') return void await showCompletedJob(current, authToken);
      if (active.stage === 'remove-only') return void await showRemovedJob(current, authToken);
      if (!current.bg_removed_object_key) throw new Error(l('Arka plan sonucu alınamadı.', 'Could not retrieve the background removal result.'));
      if (!active.sceneId) throw new Error(l('Sahne seçimi bulunamadı.', 'Scene selection was not found.'));
      setBasicMode(current.processing_mode === 'local-basic'); setStep(2); setBusy(l('Ürün sahneye yerleştiriliyor', 'Placing product in scene'));
      const composition = await requestJSON<{ job_id: string }>('/api/images/compose', { method: 'POST', body: JSON.stringify({ bg_removed_object_key: current.bg_removed_object_key, scene_id: active.sceneId, mode: resumedRenderMode, reference_object_keys: active.referenceObjectKeys ?? [], product_category: active.productCategory ?? 'auto' }) }, authToken);
      await saveActiveJob({ stage: 'compose', jobId: composition.job_id, sceneId: active.sceneId, renderMode: resumedRenderMode, referenceObjectKeys: active.referenceObjectKeys, productCategory: active.productCategory });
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
      setPerspectivePoints([]); setFreeCorrectionSuggested(false); setPhotoToolIntent('studio'); setScreen('scene');
    } catch (error) { showError(error); } finally { setActiveJobId(undefined); setBusy(undefined); }
  }

  async function requestAngleVariant(angle: AngleVariant) {
    if (!token || !resultObjectKey || credits < 1) return;
    setBusy(l('Ek açı üretiliyor…', 'Generating another angle…'));
    try {
      const request = await requestJSON<{ job_id: string }>('/api/images/angle-variant', {
        method: 'POST', body: JSON.stringify({ object_key: resultObjectKey, scene_id: scene.id, angle, reference_object_keys: professionalReferenceKeys.slice(0, 3) }),
      }, token);
      const job = await waitForJob(request.job_id, token);
      if (!job.final_url) throw new Error(l('Ek açı görseli alınamadı. Krediniz iade edildi.', 'The additional angle could not be created. Your credit was refunded.'));
      const url = job.final_url.replace('localhost', API_HOST);
      setResultURLs((current) => [...current, url]);
      setResultLabels((current) => [...current, angleLabels[angle]]);
      if (job.result_object_key) setResultKeysByUrl((current) => ({ ...current, [url]: job.result_object_key! }));
      setResultURL(url); setResultObjectKey(job.result_object_key); setShowAfter(true);
      setCredits((await requestJSON<{ balance: number }>('/api/credits', {}, token)).balance);
    } catch (error) { showError(error); } finally { setActiveJobId(undefined); setBusy(undefined); }
  }

  function confirmRegenerate() {
    if (!image || !token || busy) return;
    const cost = resultKind === 'visualization' ? 3 : resultKind === 'removal' ? 0 : requiredCredits;
    if (credits < cost) return setScreen('credits');
    Alert.alert(
      l('Görsel yeniden üretilecek', 'Regenerate image'),
      l(`Yeni işlem ${cost} kredi kullanır. Mevcut sonuç Galeri’de kalır.`, `The new job uses ${cost} credits. Your current result remains in Gallery.`),
      [
        { text: l('Vazgeç', 'Cancel'), style: 'cancel' },
        { text: l('Yeniden Üret', 'Regenerate'), onPress: () => void (resultKind === 'visualization' ? processVisualization() : processImage()) },
      ]
    );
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

  async function applyEditor(values: { brightness: number; saturation: number; warmth: number; sharpness: number }) {
    if (!token || !resultObjectKey) return;
    setBusy(l('Düzenleme uygulanıyor…', 'Applying adjustments…'));
    try {
      const response = await requestJSON<{ object_key: string; preview_url: string }>('/api/images/adjust', { method: 'POST', body: JSON.stringify({ object_key: resultObjectKey, ...values }) }, token);
      setResultObjectKey(response.object_key); setResultURL(response.preview_url); setResultURLs([response.preview_url]); setResultLabels([l('Düzenlendi', 'Edited')]); setScreen('result');
    } catch (error) { showError(error); } finally { setBusy(undefined); }
  }

  async function exportSizes(presets: ('square_1080' | 'portrait_4_5' | 'story_9_16' | 'marketplace_2000')[]) {
    if (!token || !resultObjectKey) return;
    setBusy(l('Boyutlar hazırlanıyor…', 'Preparing sizes…'));
    try {
      const response = await requestJSON<{ outputs: { preset: string; object_key: string; url: string }[] }>('/api/images/export-sizes', { method: 'POST', body: JSON.stringify({ object_key: resultObjectKey, presets }) }, token);
      setResultURLs(response.outputs.map((output) => output.url)); setResultLabels(response.outputs.map((output) => output.preset));
      setResultKeysByUrl(Object.fromEntries(response.outputs.map((output) => [output.url, output.object_key])));
      setResultURL(response.outputs[0]?.url); setResultObjectKey(response.outputs[0]?.object_key); setScreen('result');
    } catch (error) { showError(error); } finally { setBusy(undefined); }
  }

  async function applyWatermark(text: string, opacity: number, position: string) {
    if (!token || !resultObjectKey) return;
    setBusy(l('Filigran uygulanıyor…', 'Applying watermark…'));
    try {
      const response = await requestJSON<{ object_key: string; preview_url: string }>('/api/images/watermark', { method: 'POST', body: JSON.stringify({ object_key: resultObjectKey, text, opacity, position }) }, token);
      setResultObjectKey(response.object_key); setResultURL(response.preview_url); setResultURLs([response.preview_url]); setResultLabels([l('Filigranlı', 'Watermarked')]); setScreen('result');
    } catch (error) { showError(error); } finally { setBusy(undefined); }
  }

  if (aiConsentPrompt) return <ScreenTransition key="ai-consent" direction={1}><AiDisclosureScreen onAccept={acceptAiConsent} onDecline={declineAiConsent} /></ScreenTransition>;
  if (!token && showAuth) return <ScreenTransition key="auth" direction={1}><AuthScreen busy={Boolean(busy)} onClose={() => setShowAuth(false)} onAuthenticate={authenticate} onSocialAuthenticate={authenticateSocial} onVerifyEmail={verifyEmail} /></ScreenTransition>;
  if (screen === 'processing') return <ScreenTransition key="processing" direction={1}><Processing step={step} message={busy} onCancel={activeJobId ? cancelActiveJob : undefined} onHome={() => setScreen('upload')} imageUri={image?.uri} /></ScreenTransition>;
  if (token && screen === 'credits') return <ScreenTransition key="credits" direction={transitionDirection}><CreditStoreScreen token={token} userId={authProfile.id} credits={credits} onBalance={setCredits} onBack={() => setScreen('account')} /></ScreenTransition>;
  if (token && screen === 'gallery') return <ScreenTransition key="gallery" direction={transitionDirection}><GalleryScreen token={token} credits={credits} onStudio={() => setScreen('upload')} onTools={() => setScreen('tools')} onAccount={() => setScreen('account')} onBuyCredits={() => setScreen('credits')} onOpen={(job: GalleryJob) => { if (!job.final_url || !job.result_object_key) return; setImage(undefined); setResultURL(job.final_url); setResultURLs([job.final_url]); setResultLabels([l('Galeri', 'Gallery')]); setResultObjectKey(job.result_object_key); setResultKeysByUrl({ [job.final_url]: job.result_object_key }); setResultCaption(undefined); setResultQualityNotice(job.quality_notice); setResultKind(job.kind === 'remove_background' ? 'removal' : job.processing_mode?.startsWith('visualize:') ? 'visualization' : 'studio'); setShowAfter(true); setScreen('result'); }} /></ScreenTransition>;
  if (token && screen === 'account') return <ScreenTransition key="account" direction={transitionDirection}><AccountScreen token={token} email={userEmail} credits={credits} busy={Boolean(busy)} hasPassword={authProfile.has_password} providers={authProfile.providers} onStudio={() => setScreen('upload')} onTools={() => setScreen('tools')} onGallery={() => setScreen('gallery')} onBuyCredits={() => setScreen('credits')} onLogout={logout} onDelete={deleteAccount} onDeleteSocial={deleteSocialAccount} /></ScreenTransition>;
  if (token && screen === 'batch') return <ScreenTransition key="batch" direction={transitionDirection}><BatchCatalogScreen token={token} credits={credits} scenes={scenes} onBack={() => setScreen('tools')} onBuyCredits={() => setScreen('credits')} onQueued={(jobIds, balance) => { setCredits(balance); Alert.alert(l('Katalog sıraya alındı', 'Catalog queued'), l(`${jobIds.length} ürün işleniyor. Sonuçları Galeri'de takip edebilirsiniz.`, `${jobIds.length} products are processing. Track them in Gallery.`)); setScreen('gallery'); }} /></ScreenTransition>;
  if (token && screen === 'copy-generator') return <ScreenTransition key="copy-generator" direction={transitionDirection}><CopyGeneratorScreen token={token} onBack={() => setScreen('tools')} /></ScreenTransition>;
  if (screen === 'camera-guide') return <ScreenTransition key="camera-guide" direction={transitionDirection}><GuidedCameraScreen onBack={() => setScreen('tools')} onCaptured={(captured) => { setImage(captured); setUploadedObjectKey(undefined); setPreparedCutoutKey(undefined); setQuality(undefined); setPackageKind('quick_listing'); setScreen('scene'); }} /></ScreenTransition>;
  if (token && screen === 'editor' && resultURL && resultObjectKey) return <ScreenTransition key="editor" direction={transitionDirection}><AdvancedEditorScreen imageUri={resultURL} busy={Boolean(busy)} onBack={() => setScreen('result')} onApply={applyEditor} /></ScreenTransition>;
  if (token && screen === 'export' && resultURL && resultObjectKey) return <ScreenTransition key="export" direction={transitionDirection}><ExportSizesScreen imageUri={resultURL} busy={Boolean(busy)} onBack={() => setScreen('result')} onExport={exportSizes} /></ScreenTransition>;
  if (token && screen === 'brand-kit' && resultURL && resultObjectKey) return <ScreenTransition key="brand-kit" direction={transitionDirection}><BrandKitScreen imageUri={resultURL} busy={Boolean(busy)} onBack={() => setScreen('result')} onApply={applyWatermark} /></ScreenTransition>;
  if (screen === 'tools') {
    const toolRow = (icon: React.ComponentProps<typeof Feather>['name'], title: string, subtitle: string, price: string, onPress: () => void, badge?: string) => !`${title} ${subtitle}`.toLocaleLowerCase().includes(toolSearch.trim().toLocaleLowerCase()) ? null : (
      <Pressable key={title} onPress={onPress} style={({ pressed }) => ({ minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, backgroundColor: palette.surface, borderBottomWidth: 1, borderBottomColor: palette.hairline, opacity: pressed ? 0.78 : 1 })}>
        <View style={{ width: 44, height: 44, borderRadius: radius.pill, backgroundColor: palette.fill, alignItems: 'center', justifyContent: 'center' }}><Feather name={icon} size={20} color={palette.accent} /></View>
        <View style={{ flex: 1 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}><T variant="callout">{title}</T>{badge ? <View style={{ backgroundColor: palette.accent, borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 2 }}><T variant="caption" color="#FFF">{badge}</T></View> : null}</View><T variant="footnote" color={palette.inkMuted}>{subtitle}</T></View>
        <View style={{ backgroundColor: palette.fill, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 5 }}><T variant="caption">{price}</T></View><Feather name="chevron-right" size={18} color={palette.inkFaint} />
      </Pressable>
    );
    return <ScreenTransition key="tools" direction={transitionDirection}><Shell><View style={{ flex: 1 }}>
      <View style={{ height: 64, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: 'rgba(46,16,101,.05)' }}><T variant="headline" color={palette.accent}>Vitrivo</T><Pressable onPress={() => token ? setScreen('credits') : openAuthentication('tools')} style={{ minHeight: 36, backgroundColor: palette.fill, borderRadius: radius.pill, paddingHorizontal: space.md, flexDirection: 'row', alignItems: 'center', gap: 5 }}><Feather name="zap" size={14} color="#5654A8" /><T variant="caption">{credits} {l('KREDİ', 'CREDITS')}</T></Pressable></View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: space.md, paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        <T variant="caption" color={palette.accent}>{l('VITRIVO ATÖLYE', 'VITRIVO ATELIER')}</T><T variant="title" style={{ marginTop: space.xs }}>{l('Yapay Zekâ Araçları', 'AI Tools')}</T>
        <T variant="body" color={palette.inkMuted} style={{ marginTop: space.xs, marginBottom: space.md }}>{l('Satış görselleri ve gerçekçi ürün önizlemeleri için profesyonel araçlar.', 'Professional tools for sales images and realistic product previews.')}</T>
        <View style={{ height: 46, borderRadius: radius.pill, backgroundColor: palette.fill, paddingHorizontal: space.md, flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.md }}><Feather name="search" size={17} color={palette.inkMuted} /><TextInput value={toolSearch} onChangeText={setToolSearch} placeholder={l('Araç veya mod ara…', 'Search tools or modes…')} placeholderTextColor={palette.inkFaint} style={{ flex: 1, color: palette.ink, fontFamily: fonts.sansRegular, fontSize: 14 }} />{toolSearch ? <Pressable onPress={() => setToolSearch('')}><Feather name="x-circle" size={17} color={palette.inkMuted} /></Pressable> : null}</View>
        <T variant="headline" style={{ marginBottom: space.sm }}>{l('Satış Fotoğrafı & Fon', 'Sales Photo & Background')}</T>
        <View style={{ borderRadius: radius.lg, overflow: 'hidden', marginBottom: space.xl, ...shadow.card }}>
          {toolRow('scissors', l('Arka Planı Kaldır', 'Remove Background'), l('Şeffaf PNG çıktısı', 'Transparent PNG output'), l('Ücretsiz', 'Free'), () => openPhotoTool('remove_background'))}
          {toolRow('sun', l('Saf Beyaz Stüdyo Fonu', 'Pure White Studio'), l('Pazar yeri standartlarına hazır', 'Marketplace-ready white background'), l('1 Kredi', '1 Credit'), () => openPhotoTool('white_background'))}
          {toolRow('layers', l('3’lü Satış Görseli', '3-Image Sales Pack'), l('Beyaz fon, lifestyle ve sıcak sahne', 'White, lifestyle and warm scenes'), l('5 Kredi', '5 Credits'), () => withAiConsent(() => { setScanImages([]); setUploadedScanImages([]); setScanReport(undefined); setScreen('scan'); }), l('ÖNERİLEN', 'PICK'))}
          {toolRow('shield', l('Kimliği Koru', 'Preserve Identity'), l('Orijinal ürün piksellerini korur', 'Keeps the original product pixels'), l('1 Kredi', '1 Credit'), () => openPhotoTool('preserve_identity'))}
        </View>

        <T variant="headline" style={{ marginBottom: space.sm }}>{l('Stüdyo & Yeniden Çekim', 'Studio & Reshoot')}</T>
        <View style={{ borderRadius: radius.lg, overflow: 'hidden', marginBottom: space.xl, ...shadow.card }}>
          {toolRow('aperture', l('Profesyonel Yeniden Çekim', 'Professional Reshoot'), l('Açı, perspektif, ışık ve kadrajı yeniler', 'Rebuild angle, lighting and framing'), l('3 Kredi', '3 Credits'), () => openPhotoTool('professional_reshoot'))}
          {toolRow('camera', l('3 Referanslı Ürün Kontrolü', '3-Reference Product Check'), l('Ön, 45° ve detay fotoğrafıyla', 'Front, 45° and detail references'), l('Ücretsiz analiz', 'Free analysis'), () => withAiConsent(() => { setScanImages([]); setUploadedScanImages([]); setScanReport(undefined); setScreen('scan'); }))}
          {toolRow('crop', l('Perspektif Düzeltme', 'Perspective Correction'), l('Kutu ve düz yüzeyleri hizalar', 'Align boxes and flat surfaces'), l('Ücretsiz', 'Free'), () => openPhotoTool('perspective_correction'))}
        </View>

        <T variant="headline" style={{ marginBottom: space.sm }}>{l('Katalog & Marka', 'Catalog & Brand')}</T>
        <View style={{ borderRadius: radius.lg, overflow: 'hidden', marginBottom: space.xl, ...shadow.card }}>
          {toolRow('copy', l('Toplu Katalog', 'Batch Catalog'), l('6 ürüne kadar aynı sahnede sıraya alın', 'Queue up to 6 products in one scene'), l('Ürün başı 1', '1 per item'), () => token ? withAiConsent(() => setScreen('batch')) : openAuthentication('tools'))}
          {toolRow('file-text', l('İlan Metni Üret', 'Generate Listing Copy'), l('Başlık ve satış açıklaması hazırlayın', 'Create a title and sales description'), l('Ücretsiz', 'Free'), () => token ? setScreen('copy-generator') : openAuthentication('tools'))}
          {toolRow('camera', l('Çekim Rehberi', 'Camera Guide'), l('Kadraj çizgileriyle daha doğru fotoğraf çekin', 'Capture better photos with framing guides'), l('Ücretsiz', 'Free'), () => setScreen('camera-guide'))}
          {toolRow('edit-2', l('Editör, Boyut & Filigran', 'Edit, Resize & Watermark'), l('Tamamlanan bir sonucu Galeri’den açın', 'Open a completed result from Gallery'), l('Ücretsiz', 'Free'), () => token ? setScreen('gallery') : openAuthentication('tools'))}
        </View>

        <T variant="headline" style={{ marginBottom: space.sm }}>{l('Gerçek Hayatta Gör', 'Visualize in Real Life')}</T>
        <View style={{ borderRadius: radius.lg, overflow: 'hidden', marginBottom: space.xl, ...shadow.card }}>
          {visualizationOptions.map((option) => toolRow(option.icon, option.title, option.description, l('3 Kredi', '3 Credits'), () => openVisualization(option.id)))}
        </View>
      </ScrollView>
      <BottomNav active="tools" onStudio={() => setScreen('upload')} onTools={() => undefined} onGallery={() => token ? setScreen('gallery') : openAuthentication('tools')} onAccount={() => token ? setScreen('account') : openAuthentication('tools')} credits={credits} guest={!token} />
    </View></Shell></ScreenTransition>;
  }
  if (screen === 'scan') return (
    <ScreenTransition key="scan" direction={transitionDirection}><Shell><View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: layout.screenPadding, paddingBottom: space.xxl }}>
        <ScreenHeader
          title={l('3 Açılı Ürün Analizi & Doku', '3-Angle Product & Texture Scan')}
          subtitle={l('Üç referans, yapay zekânın logo, renk, doku ve oranları uydurmasını engeller.', 'Three references help preserve the real logo, color, texture, and proportions.')}
          onBack={() => setScreen('upload')}
          right={<View style={{ backgroundColor: palette.fill, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 6 }}><T variant="caption">{credits} {l('kredi', 'credits')}</T></View>}
        />
        <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: palette.accentSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6, marginBottom: space.md }}><Feather name="shield" size={13} color={palette.accent} /><T variant="caption" color={palette.accent}>{l('ÇOKLU REFERANS KALİTE KONTROLÜ', 'MULTI-REFERENCE QUALITY CHECK')}</T></View>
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
        <ScreenHeader title={l('3 Açılı Ürün Taraması', '3-Angle Product Scan')} onBack={() => setScreen('scan')} right={<View style={{ backgroundColor: palette.fill, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 6 }}><T variant="caption">{credits} {l('KREDİ', 'CREDITS')}</T></View>} />
        <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: palette.accentSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6, marginBottom: space.md }}><Feather name="shield" size={13} color={palette.accent} /><T variant="caption" color={palette.accent}>{l('ÇOKLU REFERANS KALİTE KONTROLÜ', 'MULTI-REFERENCE QUALITY CHECK')}</T></View>
        <T variant="title">{l('3 Açılı Referans Hazırlığı', '3-Angle Reference Readiness')}</T><T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs, marginBottom: space.md }}>{l('Fotoğraf sayısı ve çekim kalitesi, üretimde kullanılacak referansların yeterliliğini gösterir.', 'Photo count and capture quality indicate whether the references are ready for generation.')}</T>
        <View style={{ gap: space.sm }}>{scanImages.map((item, index) => { const meta = [{ angle: '0°', title: l('Ön Açı', 'Front Angle'), detail: l('Ana oran & cephe profili', 'Main proportions & front profile') }, { angle: '45°', title: l('Çapraz Açı', 'Three-Quarter Angle'), detail: l('Işık kırılımı ve silüet hacmi', 'Light falloff & silhouette volume') }, { angle: '90°', title: l('Detay & Makro', 'Detail & Macro'), detail: l('Etiket, doku ve mikro ayrıntılar', 'Label, texture & micro details') }][index]!; return <Card key={`${item.uri}-${index}`} style={{ padding: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.md }}><Image source={{ uri: item.uri }} style={{ width: 76, height: 76, borderRadius: radius.sm, backgroundColor: palette.fill }} /><View style={{ flex: 1 }}><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><T variant="callout">{meta.title} ({meta.angle})</T><Pressable onPress={() => setScreen('scan')}><T variant="caption" color={palette.accent}>{l('DEĞİŞTİR', 'CHANGE')}</T></Pressable></View><T variant="footnote" color={palette.inkMuted} style={{ marginTop: 3 }}>{meta.detail}</T><View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5 }}><Feather name="check-circle" size={13} color={palette.success} /><T variant="caption" color={palette.success}>%{uploadedScanImages[index]?.quality.score ?? scanReport.quality_score} {l('KALİTE', 'QUALITY')}</T></View></View></Card>; })}</View>
        <Card style={{ marginTop: space.md, marginBottom: space.md }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: space.sm }}><T variant="headline">{l('Referans Hazırlık Raporu', 'Reference Readiness Report')}</T><T variant="caption" color={scanReport.readiness === 'retake' ? palette.danger : palette.success}>%{scanReport.fidelity_score}</T></View>{[{ icon: 'maximize' as const, label: l('Açı Kapsamı', 'Angle Coverage'), value: `%${scanReport.coverage_score}` }, { icon: 'aperture' as const, label: l('Ortalama Fotoğraf Kalitesi', 'Average Photo Quality'), value: `%${scanReport.quality_score}` }, { icon: 'tag' as const, label: l('Üretime Hazırlık', 'Generation Readiness'), value: `%${scanReport.fidelity_score}` }].map((row) => <View key={row.label} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: palette.hairline }}><Feather name={row.icon} size={16} color={palette.accent} /><T variant="footnote" style={{ flex: 1 }}>{row.label}</T><T variant="caption" color={palette.accent}>{row.value}</T></View>)}</Card>
        {scanReport.recommendations.length ? <Card style={{ marginBottom: space.md, backgroundColor: palette.fill }}>{scanReport.recommendations.map((item) => <T key={item} variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs }}>• {item}</T>)}</Card> : null}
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
          title={l('Perspektif Düzeltme', 'Perspective Correction')}
          subtitle={l('Geometrik Hizalama & 3D Düzlemleme', 'Geometric Alignment & 3D Flattening')}
          onBack={() => { setPerspectivePoints([]); setScreen('scene'); }}
          right={<View style={{ backgroundColor: palette.accentSoft, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 6 }}><T variant="caption" color={palette.accent}>{l('0 KREDİ', '0 CREDITS')}</T></View>}
        />
        <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.md }}>{[{ icon: 'package' as const, label: l('Kutu / Ambalaj', 'Box / Package') }, { icon: 'book-open' as const, label: l('Kitap / Dergi', 'Book / Magazine') }, { icon: 'tag' as const, label: l('Etiket / Düzlem', 'Label / Plane') }].map((item, index) => <View key={item.label} style={{ flex: 1, minHeight: 38, borderRadius: radius.pill, backgroundColor: index === 0 ? palette.accent : palette.fill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 5 }}><Feather name={item.icon} size={13} color={index === 0 ? '#FFF' : palette.inkMuted} /><T variant="caption" color={index === 0 ? '#FFF' : palette.inkMuted} center>{item.label}</T></View>)}</View>
        <Button title={l('Tam Kadraj Köşelerini Kullan', 'Use Full-Frame Corners')} icon="maximize" variant="secondary" onPress={() => setPerspectivePoints([{ x: .08, y: .08 }, { x: .92, y: .08 }, { x: .92, y: .92 }, { x: .08, y: .92 }])} style={{ marginBottom: space.md }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm }}><View><T variant="caption" color={palette.accent}>{l('ÖNİZLEME · DÜZLEMSEL', 'PREVIEW · PLANAR')}</T><T variant="footnote" color={palette.inkMuted}>{l('Dörtgenin köşelerini ürün yüzüne hizalayın', 'Align the quadrilateral to the product face')}</T></View><T variant="caption" color={palette.accent}>{perspectivePoints.length}/4</T></View>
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
        <Card style={{ marginTop: space.md, flexDirection: 'row', gap: space.md, backgroundColor: palette.accentSoft, borderColor: 'transparent' }}><Feather name="map-pin" size={18} color={palette.accent} /><View style={{ flex: 1 }}><T variant="headline">{l('Neden Önemli?', 'Why It Matters')}</T><T variant="footnote" color={palette.inkMuted} style={{ marginTop: 3 }}>{l('Düşük perspektif, ürünün oranlarını bozar. Dört köşe hizalama, ön yüzü satış platformlarına uygun biçimde düzleştirir.', 'Perspective distortion changes product proportions. Four-corner alignment flattens the front face for marketplace standards.')}</T></View></Card>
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
  if (screen === 'upload') {
    const quickTools = [
      { icon: 'scissors' as const, title: l('Arka Planı Kaldır', 'Remove Background'), price: l('Ücretsiz', 'Free'), action: () => openPhotoTool('remove_background') },
      { icon: 'sun' as const, title: l('Beyaz Fon Oluştur', 'Create White Background'), price: l('1 Kredi', '1 Credit'), action: () => openPhotoTool('white_background') },
      { icon: 'layers' as const, title: l("3’lü Satış Paketi", '3-Image Sales Pack'), price: l('5 Kredi', '5 Credits'), featured: true, action: () => withAiConsent(() => { setScanImages([]); setUploadedScanImages([]); setScanReport(undefined); setScreen('scan'); }) },
      { icon: 'shield' as const, title: l('Kimliği Koru', 'Preserve Identity'), price: l('1 Kredi', '1 Credit'), action: () => openPhotoTool('preserve_identity') },
      { icon: 'aperture' as const, title: l('Yeniden Çekim', 'Professional Reshoot'), price: l('3 Kredi', '3 Credits'), action: () => openPhotoTool('professional_reshoot') },
      { icon: 'camera' as const, title: l('Ürünü Tara', 'Scan Product'), price: l('5 Kredi', '5 Credits'), action: () => withAiConsent(() => { setScanImages([]); setUploadedScanImages([]); setScanReport(undefined); setScreen('scan'); }) },
      { icon: 'crop' as const, title: l('Perspektif', 'Perspective'), price: l('Ücretsiz', 'Free'), action: () => openPhotoTool('perspective_correction') },
    ];
    return <ScreenTransition key="upload" direction={transitionDirection}><Shell><View style={{ flex: 1 }}>
      <View style={{ height: 64, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: 'rgba(46,16,101,.05)' }}>
        <T variant="headline" color={palette.accent}>Vitrivo</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Pressable onPress={() => token ? setScreen('credits') : openAuthentication('upload')} style={{ minHeight: 36, backgroundColor: palette.fill, borderRadius: radius.pill, paddingHorizontal: space.md, flexDirection: 'row', alignItems: 'center', gap: 5 }}><Feather name="zap" size={14} color="#5654A8" /><T variant="caption" color={palette.ink}>{credits} {l('KREDİ', 'CREDITS')}</T></Pressable>
          <Pressable onPress={() => token ? setScreen('account') : openAuthentication('upload')} style={{ width: 36, height: 36, borderRadius: radius.pill, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center', ...shadow.card }}><Feather name={token ? 'user' : 'log-in'} size={17} color="#FFF" /></Pressable>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: space.md, paddingBottom: 116 }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#5654A8' }} /><T variant="caption" color="#5654A8">{l('ATÖLYE STÜDYO MERKEZİ', 'ATELIER STUDIO HUB')}</T></View>
        <T variant="title" style={{ marginTop: 3 }}>{l('Bugün ne oluşturalım?', 'What shall we create today?')}</T>
        <T variant="body" color={palette.inkMuted} style={{ marginTop: 3, marginBottom: space.md, maxWidth: 330 }}>{l('Ürün fotoğraflarınızı lüks stüdyo ve editoryal satış sahnelerine dönüştürün.', 'Turn product photos into luxury studio and editorial sales scenes.')}</T>

        <View style={{ backgroundColor: palette.surface, borderRadius: radius.lg, padding: space.md, marginBottom: space.xl, borderWidth: 1, borderColor: 'rgba(228,226,220,.8)', ...shadow.card }}>
          <View style={{ width: '100%', height: 224, borderRadius: radius.md, overflow: 'hidden', backgroundColor: palette.fill }}>
            <Image source={require('./assets/scenes/stitch-home-2.jpg')} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
            <View style={{ position: 'absolute', left: space.sm, top: space.sm, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,.9)', paddingHorizontal: space.sm, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', gap: 5 }}><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#4F46E5' }} /><T variant="caption" color={palette.accent}>{l('AI STÜDYO', 'AI STUDIO')}</T></View>
            <View style={{ position: 'absolute', left: space.md, right: space.md, bottom: space.md, backgroundColor: 'rgba(23,0,64,.78)', borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.sm }}><T variant="headline" color="#FFF">{l('Profesyonel Ürün Görseli', 'Professional Product Visual')}</T><T variant="caption" color="rgba(255,255,255,.82)" style={{ marginTop: 2 }}>{l('IŞIK · KADRAJ · SAHNE', 'LIGHT · FRAMING · SCENE')}</T></View>
          </View>
          <T variant="headline" style={{ marginTop: space.md }}>{l('Profesyonel Ürün Görseli Oluştur', 'Create a Professional Product Image')}</T>
          <T variant="footnote" color={palette.inkMuted} style={{ marginTop: 3, marginBottom: space.md }}>{l('Işık, kadraj ve arka plan stüdyo kalitesinde oluşturulsun.', 'Rebuild lighting, framing and background at studio quality.')}</T>
          <Button title={l('Kamerayı Aç · 3 Kredi', 'Open Camera · 3 Credits')} icon="camera" onPress={() => { setPhotoToolIntent('professional_reshoot'); setPackageKind('pro_reshoot'); setRenderMode('perspective'); setScene(scenes[2]); withAiConsent(() => void takePhoto('professional_reshoot')); }} />
          <Button title={l('Galeriden Seç · 3 Kredi', 'Choose from Library · 3 Credits')} icon="image" variant="plain" onPress={() => { setPhotoToolIntent('professional_reshoot'); setPackageKind('pro_reshoot'); setRenderMode('perspective'); setScene(scenes[2]); withAiConsent(() => void pickImage('professional_reshoot')); }} style={{ marginTop: space.sm }} />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm }}><View><T variant="caption" color={palette.inkFaint}>{l('ÜRÜN FOTOĞRAFI', 'PRODUCT PHOTOGRAPHY')}</T><T variant="headline">{l('En sık kullandığınız araçlar', 'Your essential tools')}</T></View><Pressable onPress={() => setScreen('tools')}><T variant="caption" color={palette.accent}>{l('TÜMÜ', 'SEE ALL')}  →</T></Pressable></View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space.sm, marginBottom: space.xl }}>
          {quickTools.map((tool) => <Pressable key={tool.title} onPress={tool.action} style={({ pressed }) => ({ width: tool.featured ? '100%' : '48.3%', minHeight: tool.featured ? 94 : 118, borderRadius: radius.md, backgroundColor: tool.featured ? palette.accentSoft : palette.surface, padding: space.md, justifyContent: 'space-between', borderWidth: 1, borderColor: tool.featured ? '#A7A5FF' : palette.hairline, opacity: pressed ? 0.78 : 1 })}><View style={{ flexDirection: tool.featured ? 'row' : 'column', justifyContent: 'space-between', alignItems: tool.featured ? 'center' : 'stretch', gap: space.md }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, flex: 1 }}><View style={{ width: 38, height: 38, borderRadius: radius.pill, backgroundColor: tool.featured ? palette.accent : palette.fill, alignItems: 'center', justifyContent: 'center' }}><Feather name={tool.icon} size={18} color={tool.featured ? '#FFF' : palette.accent} /></View>{tool.featured ? <View style={{ flex: 1 }}><T variant="callout">{tool.title}</T><T variant="footnote" color={palette.inkMuted}>{l('Beyaz fon, lifestyle ve sıcak sahne', 'White, lifestyle and warm scenes')}</T></View> : null}</View><View style={{ backgroundColor: tool.featured ? palette.surface : palette.fill, borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 4 }}><T variant="caption" color={palette.accent}>{tool.price}</T></View></View>{!tool.featured ? <T variant="callout">{tool.title}</T> : null}</Pressable>)}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm }}><View><T variant="headline">{l('Gerçek Hayatta Gör', 'Visualize in Real Life')}</T><T variant="footnote" color={palette.inkMuted}>{l('Ürünü gerçek mekâna entegre edin', 'Place products into real life')}</T></View><Pressable onPress={() => setScreen('tools')}><T variant="footnote" color={palette.accent}>{l('Tümü', 'All')} ›</T></Pressable></View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space.md, marginBottom: space.xl }}>
          {visualizationOptions.map((option, index) => <Pressable key={option.id} onPress={() => openVisualization(option.id)} style={({ pressed }) => ({ width: '48.3%', borderRadius: radius.md, overflow: 'hidden', backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.hairline, opacity: pressed ? 0.85 : 1 })}><View><Image source={[require('./assets/scenes/stitch-home-3.jpg'), require('./assets/scenes/stitch-home-4.jpg'), require('./assets/scenes/stitch-home-5.jpg'), require('./assets/scenes/stitch-home-6.jpg')][index]} style={{ width: '100%', height: 112 }} resizeMode="cover" /><View style={{ position: 'absolute', top: 8, right: 8, backgroundColor: 'rgba(255,255,255,.9)', borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 3 }}><T variant="caption" color={palette.accent}>3 {l('Kredi', 'Credits')}</T></View></View><View style={{ padding: space.md }}><T variant="callout">{option.title}</T><T variant="caption" color={palette.inkMuted} style={{ marginTop: 3 }}>{option.description}</T></View></Pressable>)}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.sm }}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#5654A8' }} /><T variant="caption" color={palette.inkFaint}>{l('STÜDYO SAHNELERİ', 'STUDIO SCENES')}</T></View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md, paddingBottom: space.sm }}>
          {scenes.map((item) => <Pressable key={item.id} onPress={() => openPhotoTool('studio', item)} style={({ pressed }) => ({ width: 132, opacity: pressed ? 0.82 : 1 })}><Image source={item.image} style={{ width: 132, height: 94, borderRadius: radius.md, backgroundColor: palette.fill }} /><T variant="footnote" style={{ marginTop: space.xs }}>{item.title}</T></Pressable>)}
        </ScrollView>
        <View style={{ marginTop: space.xl, borderRadius: radius.lg, backgroundColor: palette.accentSoft, padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md }}><View style={{ flex: 1 }}><T variant="caption" color={palette.accent}>{l('ATÖLYE REHBERİ', 'ATELIER GUIDE')}</T><T variant="headline" style={{ marginTop: 4 }}>{l('Lüks Takı & Ürün Çekim Rehberi', 'Luxury Product Photo Guide')}</T><T variant="footnote" color={palette.inkMuted} style={{ marginTop: 3 }}>{l('Doğru açı, ışık ve kadrajla daha iyi sonuç alın.', 'Get better results with the right angle, light and framing.')}</T></View><Pressable onPress={() => setScreen('camera-guide')} style={{ minHeight: 40, borderRadius: radius.pill, backgroundColor: palette.accent, paddingHorizontal: space.md, alignItems: 'center', justifyContent: 'center' }}><T variant="caption" color="#FFF">{l('AÇ', 'OPEN')}</T></Pressable></View>
      </ScrollView>
      <BottomNav active="studio" onStudio={() => undefined} onTools={() => setScreen('tools')} onGallery={() => token ? setScreen('gallery') : openAuthentication('upload')} onAccount={() => token ? setScreen('account') : openAuthentication('upload')} credits={credits} guest={!token} />
    </View></Shell></ScreenTransition>;
  }
  if (screen === 'scene') return (
    <ScreenTransition key="scene" direction={transitionDirection}><Shell><View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: layout.screenPadding, paddingBottom: space.xxl }}>
        <ScreenHeader
          title={photoToolIntent === 'remove_background' ? l('Arka Planı Kaldır', 'Remove Background') : packageKind === 'complete_listing' ? l('Tam Satış Paketi', 'Complete Sales Pack') : l('Canlı Çekim', 'Live Creation')}
          subtitle={photoToolIntent === 'remove_background' ? l('Ürün ayrıştırılıp şeffaf PNG olarak hazırlanacak. Bu işlem ücretsizdir.', 'The product will be isolated as a transparent PNG. This action is free.') : packageKind === 'complete_listing' ? l('Beyaz stüdyo, lifestyle ve sıcak ürün sahnesi birlikte üretilecek.', 'A white studio, lifestyle, and warm product scene will be created together.') : l('Ürününüzün hikâyesini anlatan ışığı, sahneyi ve kadrajı seçin.', 'Choose the light, scene and framing that tell your product story.')}
          onBack={() => setScreen(scanReport ? 'package' : 'upload')}
          right={<View style={{ backgroundColor: palette.fill, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6 }}><T variant="caption" color={palette.accent}>{credits} {l('KREDİ', 'CREDITS')}</T></View>}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -space.sm, marginBottom: space.md }}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#5654A8' }} /><T variant="caption" color="#5654A8">{l('ADIM 1 / 2 — STÜDYO HAZIRLIĞI', 'STEP 1 / 2 — STUDIO SETUP')}</T></View>
        {image && (
          <View style={{ marginBottom: space.md, backgroundColor: palette.surface, borderRadius: radius.lg, padding: space.sm, borderWidth: 1, borderColor: palette.hairline, ...shadow.card }}>
            <View style={{ height: 260, borderRadius: radius.md, overflow: 'hidden', backgroundColor: palette.fill }}><Image source={{ uri: image.uri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" /><View style={{ position: 'absolute', left: space.sm, top: space.sm, backgroundColor: 'rgba(255,255,255,.92)', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6 }}><T variant="caption" color={palette.accent}>{l('ÜRÜN VİZÖRÜ', 'PRODUCT VIEWFINDER')}</T></View><View style={{ position: 'absolute', right: space.sm, top: space.sm, backgroundColor: 'rgba(255,255,255,.92)', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 5 }}><Feather name="check-circle" size={13} color={palette.success} /><T variant="caption" color={palette.success}>{l('FOTOĞRAF SEÇİLDİ', 'PHOTO SELECTED')}</T></View><View style={{ position: 'absolute', right: space.sm, bottom: space.sm, backgroundColor: 'rgba(23,0,64,.82)', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6 }}><T variant="caption" color="#FFF">{image.width} × {image.height}</T></View></View>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xs, paddingTop: space.md }}><View style={{ flex: 1 }}><T variant="headline">{image.fileName}</T><T variant="footnote" color={palette.inkMuted}>{quality ? l('Sunucu kalite kontrolü tamamlandı', 'Server quality check completed') : l('Kalite kontrolü işlem sırasında yapılacak', 'Quality will be checked during processing')}</T></View><Pressable onPress={() => chooseImageSource(photoToolIntent)} style={{ minHeight: 40, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: palette.fill, alignItems: 'center', justifyContent: 'center' }}><T variant="caption" color={palette.accent}>{l('DEĞİŞTİR', 'CHANGE')}</T></Pressable></View>
          </View>
        )}
        {image && <Card style={{ marginBottom: space.md }}><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}><Feather name="zap" size={17} color={palette.accent} /><T variant="headline">{l('Fotoğraf Kalite Kontrolü', 'Photo Quality Check')}</T></View><T variant="caption" color={quality?.grade === 'retake' ? palette.danger : palette.success}>{quality ? quality.grade === 'retake' ? l('YENİDEN ÇEK', 'RETAKE') : l('HAZIR', 'READY') : l('BEKLİYOR', 'PENDING')}</T></View><View style={{ flexDirection: 'row', gap: space.sm }}>{[{ icon: 'maximize' as const, label: l('Çözünürlük', 'Resolution'), value: `${image.width}×${image.height}` }, { icon: 'sun' as const, label: l('Işıklandırma', 'Lighting'), value: !quality ? l('Bekliyor', 'Pending') : quality.grade === 'retake' ? l('Kontrol Et', 'Check') : l('Uygun', 'Usable') }, { icon: 'aperture' as const, label: l('En/Boy', 'Aspect'), value: `${(image.width / image.height).toFixed(2)}:1` }].map((metric) => <View key={metric.label} style={{ flex: 1, backgroundColor: palette.fill, borderRadius: radius.md, padding: space.sm, minHeight: 82 }}><Feather name={metric.icon} size={15} color={palette.accent} /><T variant="caption" color={palette.inkMuted} style={{ marginTop: 6 }}>{metric.label}</T><T variant="footnote" style={{ marginTop: 2 }}>{metric.value}</T></View>)}</View></Card>}
        {image && photoToolIntent !== 'remove_background' && (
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
        {photoToolIntent === 'remove_background' ? (
          <Card style={{ marginBottom: space.md, backgroundColor: palette.accentSoft, borderColor: palette.accent }}><T variant="headline">{l('Şeffaf PNG', 'Transparent PNG')}</T><T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs }}>{l('Arka plan kaldırılır; beyaz fon veya yeni sahne eklenmez.', 'The background is removed without adding white or a new scene.')}</T></Card>
        ) : packageKind === 'complete_listing' ? (
          <Card style={{ marginBottom: space.md }}>
            <T variant="headline">{l('3 satış görseli', '3 sales images')}</T>
            <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs }}>✓ {l('Beyaz fon ana ilan görseli', 'Main listing image on white')}</T>
            <T variant="footnote" color={palette.inkMuted}>✓ {l('Aynı ana ürünle lifestyle sahnesi', 'Lifestyle scene with the same hero product')}</T>
            <T variant="footnote" color={palette.inkMuted}>✓ {l('Sıcak masa üstü ürün sahnesi', 'Warm tabletop product scene')}</T>
            <T variant="caption" color={palette.inkFaint} style={{ marginTop: space.sm }}>{l('Arka plan yalnızca bir kez temizlenir; böylece maliyet düşük kalır.', 'The background is removed only once to keep the cost low.')}</T>
          </Card>
        ) : (
          <>
            <T variant="caption" color={palette.inkMuted} style={{ marginBottom: space.sm }}>{l('ÜRÜNE NASIL DAVRANALIM?', 'HOW SHOULD WE HANDLE THE PRODUCT?')}</T>
            {([
              { mode: 'hybrid' as ProductRenderMode, title: l('Kimliği Koru', 'Preserve Identity'), text: l('Gerçek ürün, logo ve dokular aynen kalır. Çoğu ürün için önerilir.', 'Keeps the real product, logo, and textures intact. Recommended for most products.'), price: l('1 KREDİ', '1 CREDIT') },
              { mode: 'perspective' as ProductRenderMode, title: l('Profesyonel Yeniden Çekim', 'Professional Reshoot'), text: l('Perspektif, kadraj, ışık ve mekânı ürün fotoğrafçısı gibi yeniden kurar. Tek fotoğrafta görünmeyen yeni bir yüz oluşturmaz.', 'Rebuilds perspective, framing, lighting, and setting like a product photographer. With one photo, it will not invent a new unseen side.'), price: l('3 KREDİ', '3 CREDITS') },
            ]).map((m) => {
              const on = renderMode === m.mode;
              return (
                <Pressable key={m.mode} onPress={() => { setRenderMode(m.mode); setPackageKind(m.mode === 'perspective' ? 'pro_reshoot' : 'quick_listing'); setPhotoToolIntent(m.mode === 'perspective' ? 'professional_reshoot' : 'preserve_identity'); }} style={{ borderRadius: radius.md, padding: space.lg, marginBottom: space.sm, flexDirection: 'row', alignItems: 'flex-start', gap: space.md, backgroundColor: on ? palette.accentSoft : palette.surface, borderWidth: on ? 1.5 : 1, borderColor: on ? palette.accent : palette.hairline }}>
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
          title={!token ? l('Giriş Yap ve Üret', 'Sign In & Create') : photoToolIntent === 'remove_background' ? l('Ücretsiz Arka Planı Kaldır', 'Remove Background Free') : packageKind === 'complete_listing' ? l('3 Görsellik Paketi Üret', 'Create 3-Image Pack') : l('Devam Et', 'Continue')}
          icon="arrow-right"
          onPress={token ? processImage : () => openAuthentication('scene')}
          disabled={!canProcess}
        />
        <T variant="footnote" color={palette.inkMuted} center style={{ marginTop: space.sm }}>{token ? requiredCredits === 0 ? l(`Ücretsiz işlem · ${credits} krediniz korunur`, `Free action · your ${credits} credits stay untouched`) : l(`${requiredCredits} kredi kullanılacak · ${credits} krediniz var`, `${requiredCredits} credits will be used · You have ${credits}`) : l('Kredileriniz, işlemleriniz ve görselleriniz hesabınıza güvenle bağlanır', 'Your credits, jobs, and images are securely linked to your account')}</T>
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
        <View style={{ flexDirection: 'row', backgroundColor: palette.fill, borderRadius: radius.pill, padding: 4, marginBottom: space.md }}>{([{ id: 'compare', tr: 'Öncesi / Sonrası', en: 'Before / After' }, { id: 'after', tr: 'Tek Sahne', en: 'Final Scene' }, { id: 'variants', tr: '3 Sahne Sonucu', en: '3 Scene Results' }] as const).map((item) => <Pressable key={item.id} onPress={() => setResultView(item.id)} style={{ flex: 1, minHeight: 36, borderRadius: radius.pill, backgroundColor: resultView === item.id ? palette.surface : 'transparent', alignItems: 'center', justifyContent: 'center' }}><T variant="caption" color={resultView === item.id ? palette.accent : palette.inkMuted} center>{l(item.tr, item.en)}</T></Pressable>)}</View>
        {resultView === 'compare' ? <View style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: palette.fill, aspectRatio: .92, flexDirection: 'row', ...shadow.card }}>
          <Pressable onPress={() => setShowAfter(false)} style={{ flex: 1, overflow: 'hidden', backgroundColor: palette.fill }}><RevealImage uri={image?.uri ?? resultURL!} style={{ width: '100%', height: '100%' }} /><View style={{ position: 'absolute', left: 10, top: 10, backgroundColor: 'rgba(23,0,64,.72)', borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 5 }}><T variant="caption" color="#FFF">{l('ÖNCESİ', 'BEFORE')}</T></View></Pressable>
          <Pressable onPress={() => setShowAfter(true)} style={{ flex: 1, overflow: 'hidden', backgroundColor: palette.fill }}><RevealImage uri={resultURL!} style={{ width: '100%', height: '100%' }} /><View style={{ position: 'absolute', right: 10, top: 10, backgroundColor: 'rgba(255,255,255,.92)', borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 5 }}><T variant="caption" color={palette.accent}>{l('SONRASI', 'AFTER')}</T></View></Pressable>
          <View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 2, marginLeft: -1, backgroundColor: '#FFF' }}><View style={{ position: 'absolute', top: '50%', left: -18, marginTop: -18, width: 38, height: 38, borderRadius: 19, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center', ...shadow.card }}><Feather name="chevrons-left" size={16} color={palette.accent} /></View></View>
        </View> : <View style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: palette.fill, aspectRatio: .92, ...shadow.card }}><RevealImage uri={resultURL!} style={{ width: '100%', height: '100%' }} /><View style={{ position: 'absolute', left: 10, top: 10, backgroundColor: 'rgba(255,255,255,.92)', borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 5 }}><T variant="caption" color={palette.accent}>{resultView === 'variants' ? l('STÜDYO VARYASYONU', 'STUDIO VARIATION') : l('STÜDYO SONUCU', 'STUDIO RESULT')}</T></View></View>}

        <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.md }}>{resultURLs.length > 1 ? l('3 satış görseli · aynı ana ürün referansı', '3 sales images · same hero product reference') : resultCaption ?? scene.title}</T>
        {resultQualityNotice ? <View style={{ marginTop: space.sm, alignSelf: 'flex-start', borderRadius: radius.pill, backgroundColor: palette.accentSoft, paddingHorizontal: space.sm, paddingVertical: 6 }}><T variant="caption" color={palette.accent}>{resultQualityNotice}</T></View> : null}

        {resultURLs.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: space.md }}>{resultURLs.map((url) => <Pressable key={url} onPress={() => { setResultURL(url); setResultObjectKey(resultKeysByUrl[url]); setShowAfter(true); }} style={{ borderRadius: radius.sm, borderWidth: 2, borderColor: resultURL === url ? palette.accent : palette.hairline, overflow: 'hidden' }}><Image source={{ uri: url }} style={{ width: 72, height: 72 }} /></Pressable>)}</ScrollView>}

        {basicMode && <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.md }}>{l('Temel silme modu kullanıldı. Düz fonlarda en iyi sonucu verir.', 'Basic removal mode was used. It works best with flat backgrounds.')}</T>}

        <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg }}>
          <ToolTile icon="share-2" label={l('Paylaş', 'Share')} onPress={shareResult} disabled={Boolean(busy)} />
          <ToolTile icon="file-text" label={l('Açıklama', 'Copy')} onPress={() => setCopyOpen((x) => !x)} />
          {image ? <ToolTile icon="refresh-cw" label={l('Yeniden Üret', 'Regenerate')} onPress={confirmRegenerate} disabled={Boolean(busy)} /> : null}
        </View>
        {resultObjectKey ? <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.md }}>
          <ToolTile icon="sliders" label={l('Düzenle', 'Edit')} onPress={() => setScreen('editor')} disabled={Boolean(busy)} />
          <ToolTile icon="maximize" label={l('Boyutlandır', 'Resize')} onPress={() => setScreen('export')} disabled={Boolean(busy)} />
          <ToolTile icon="award" label={l('Filigran', 'Watermark')} onPress={() => setScreen('brand-kit')} disabled={Boolean(busy)} />
        </View> : null}

        {!resultCaption && packageKind !== 'complete_listing' && compositionMode === 'openai' && resultObjectKey && (
          <Card style={{ marginTop: space.md }}>
            <T variant="headline">{l('Farklı açı ekle', 'Add another angle')}</T>
            <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs, marginBottom: space.md }}>{professionalReferenceKeys.length >= 2 ? l('Aynı ürün, aynı sahne — açı yalnızca referansların desteklediği kadar değişir.', 'Same product and scene — the angle changes only as far as the references support it.') : l('Yeni açı için 2–3 referans gerekir. Tek fotoğrafla yalnızca yakın plan oluşturabilirsiniz.', 'A new angle requires 2–3 references. With one photo, only a close-up is available.')}</T>
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              {(['three_quarter_left', 'high_angle', 'close_up'] as AngleVariant[]).map((angle) => (
                <Pressable key={angle} onPress={() => requestAngleVariant(angle)} disabled={Boolean(busy) || credits < 1 || (angle !== 'close_up' && professionalReferenceKeys.length < 2)} style={{ flex: 1, borderRadius: radius.sm, backgroundColor: palette.fill, paddingVertical: space.md, alignItems: 'center', gap: 2, opacity: (Boolean(busy) || credits < 1 || (angle !== 'close_up' && professionalReferenceKeys.length < 2)) ? 0.4 : 1 }}>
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
      <BottomNav active="studio" onStudio={() => setScreen('upload')} onTools={() => setScreen('tools')} onGallery={() => setScreen('gallery')} onAccount={() => setScreen('account')} credits={credits} />
    </KeyboardAvoidingView></Shell></ScreenTransition>
  );
}
