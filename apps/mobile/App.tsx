import { Manrope_400Regular, Manrope_600SemiBold, Manrope_700Bold } from '@expo-google-fonts/manrope';
import { PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans';
import { useFonts } from 'expo-font';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import {
  ActivityIndicator, Alert, Image, type ImageSourcePropType, KeyboardAvoidingView,
  Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://vitrivo-api.onrender.com';
const TOKEN_KEY = 'vitrivo.access-token';
const ACTIVE_JOB_KEY = 'vitrivo.active-job';
const API_HOST = API_URL.replace(/^https?:\/\//, '').split(':')[0];
const C = { bg: '#FCF8F8', white: '#FFFFFF', low: '#F6F3F2', high: '#EBE7E7', ink: '#1A1C1E', muted: '#65676B', line: '#C5C6CA', purple: '#712AE2', purpleSoft: '#EADDFF', green: '#009768', greenSoft: '#D9FBE9' };

type Screen = 'upload' | 'scene' | 'processing' | 'result' | 'account';
type AuthMode = 'login' | 'signup' | 'forgot' | 'reset';
type PickedImage = { uri: string; fileName: string; mimeType: string };
type Scene = { id: 'white_studio' | 'wood_table' | 'lifestyle_indoor' | 'outdoor'; title: string; description: string; image: ImageSourcePropType };
type JobStatus = { id: string; status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled'; bg_removed_object_key?: string; final_url?: string; processing_mode?: 'photoroom' | 'local-basic' | 'hybrid' | 'openai' | 'local'; error?: string };
type ActiveJob = { stage: 'remove' | 'compose'; jobId: string; sceneId: Scene['id'] };

const scenes: Scene[] = [
  { id: 'white_studio', title: 'Beyaz Stüdyo', description: 'Ayakkabı ve aksesuarlar için ideal. Saf ve odaklanmış.', image: require('./assets/scenes/white-studio.jpg') },
  { id: 'wood_table', title: 'Ahşap Masa', description: 'Doğal dokular, sıcak ve organik hissiyat.', image: require('./assets/scenes/wood-table.jpg') },
  { id: 'lifestyle_indoor', title: 'Lifestyle İç Mekân', description: 'Günlük yaşam konsepti, rahat ve modern.', image: require('./assets/scenes/lifestyle-indoor.jpg') },
  { id: 'outdoor', title: 'Açık Hava', description: 'Doğal güneş ışığı, enerjik ve ferah.', image: require('./assets/scenes/outdoor.jpg') },
];

async function requestJSON<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, { ...options, headers: { Accept: 'application/json', ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? `Sunucu hatası (${response.status})`);
  return data as T;
}

export default function App() {
  const [fontsLoaded] = useFonts({ Manrope_400Regular, Manrope_600SemiBold, Manrope_700Bold, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold });
  const [screen, setScreen] = useState<Screen>('upload');
  const [token, setToken] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const [credits, setCredits] = useState(0);
  const [image, setImage] = useState<PickedImage>();
  const [scene, setScene] = useState(scenes[0]);
  const [resultURL, setResultURL] = useState<string>();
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
  const canProcess = useMemo(() => Boolean(image && token && credits > 0 && !busy), [image, token, credits, busy]);

  useEffect(() => {
    void (async () => {
      try {
        const savedToken = await SecureStore.getItemAsync(TOKEN_KEY);
        if (!savedToken) return;
        const [user, balance] = await Promise.all([
          requestJSON<{ email: string }>('/api/auth/me', {}, savedToken),
          requestJSON<{ balance: number }>('/api/credits', {}, savedToken),
        ]);
        setToken(savedToken); setUserEmail(user.email); setCredits(balance.balance);
        void resumeActiveJob(savedToken);
      } catch {
        await SecureStore.deleteItemAsync(TOKEN_KEY);
      } finally {
        setSessionReady(true);
      }
    })();
  }, []);

  if (!fontsLoaded || !sessionReady) return <SafeAreaView style={s.center}><ActivityIndicator color={C.purple} /></SafeAreaView>;

  async function authenticate(mode: 'login' | 'signup', email: string, password: string) {
    setBusy(mode === 'signup' ? 'Hesabınız oluşturuluyor…' : 'Giriş yapılıyor…');
    try {
      const auth = await requestJSON<{ access_token: string }>(`/api/auth/${mode}`, { method: 'POST', body: JSON.stringify({ email, password }) });
      await SecureStore.setItemAsync(TOKEN_KEY, auth.access_token, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
      let balance = 0;
      if (mode === 'signup') {
        try { balance = (await requestJSON<{ balance: number }>('/api/dev/credits', { method: 'POST', body: JSON.stringify({ amount: 100 }) }, auth.access_token)).balance; } catch { /* Üretimde promosyon sunucu tarafından yönetilir. */ }
      }
      if (mode === 'login' || balance === 0) balance = (await requestJSON<{ balance: number }>('/api/credits', {}, auth.access_token)).balance;
      setToken(auth.access_token); setUserEmail(email.toLowerCase()); setCredits(balance); setScreen('upload');
    } catch (error) { showError(error); } finally { setBusy(undefined); }
  }

  async function logout() {
    if (token) { try { await requestJSON('/api/auth/logout', { method: 'POST' }, token); } catch { /* Yerel oturumu yine de kapat. */ } }
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setToken(null); setUserEmail(''); setCredits(0); setScreen('upload');
  }

  async function deleteAccount(password: string) {
    if (!token) return;
    setBusy('Hesabınız siliniyor…');
    try {
      await requestJSON('/api/account', { method: 'DELETE', body: JSON.stringify({ password }) }, token);
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      setToken(null); setUserEmail(''); setCredits(0); setScreen('upload');
      Alert.alert('Hesap silindi', 'Hesabınız ve ilişkili veritabanı kayıtlarınız silindi.');
    } catch (error) { showError(error); } finally { setBusy(undefined); }
  }

  async function pickImage() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.9 });
    if (result.canceled) return;
    const asset = result.assets[0];
    setImage({ uri: asset.uri, fileName: asset.fileName ?? 'urun.jpg', mimeType: asset.mimeType ?? 'image/jpeg' });
    setResultURL(undefined); setCopy(''); setScreen('scene');
  }

  async function processImage() {
    if (!image || !token) return;
    setScreen('processing'); setStep(0); setBusy('Fotoğraf yükleniyor');
    try {
      const form = new FormData();
      form.append('image', { uri: image.uri, name: image.fileName, type: image.mimeType } as unknown as Blob);
      const upload = await requestJSON<{ object_key: string }>('/api/images/upload', { method: 'POST', body: form }, token);
      setStep(1); setBusy('Arka plan temizleniyor');
      const removal = await requestJSON<{ job_id: string }>('/api/images/remove-bg', { method: 'POST', body: JSON.stringify({ object_key: upload.object_key }) }, token);
      await saveActiveJob({ stage: 'remove', jobId: removal.job_id, sceneId: scene.id });
      const removed = await waitForJob(removal.job_id, token);
      if (!removed.bg_removed_object_key) throw new Error('Arka plan sonucu alınamadı.');
      setBasicMode(removed.processing_mode === 'local-basic'); setStep(2); setBusy('Ürün sahneye yerleştiriliyor');
      const composition = await requestJSON<{ job_id: string }>('/api/images/compose', { method: 'POST', body: JSON.stringify({ bg_removed_object_key: removed.bg_removed_object_key, scene_id: scene.id, mode: 'hybrid' }) }, token);
      await saveActiveJob({ stage: 'compose', jobId: composition.job_id, sceneId: scene.id });
      const composed = await waitForJob(composition.job_id, token);
      await showCompletedJob(composed, token);
    } catch (error) { setScreen('scene'); showError(error); } finally { setBusy(undefined); }
  }

  async function waitForJob(jobId: string, authToken: string) {
    setActiveJobId(jobId);
    for (let attempt = 0; attempt < 180; attempt += 1) {
      const job = await requestJSON<JobStatus>(`/api/images/${jobId}`, {}, authToken);
      if (job.status === 'completed') return job;
      if (job.status === 'failed') throw new Error(job.error ?? 'Yapay zekâ işlemi başarısız oldu. Krediniz iade edildi.');
      if (job.status === 'cancelled') throw new Error('İşlem iptal edildi. Harcanan kredi iade edildi.');
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
    throw new Error('İşlem beklenenden uzun sürdü. Uygulamayı yeniden açtığınızda devam edecek.');
  }

  async function saveActiveJob(active: ActiveJob) {
    setActiveJobId(active.jobId);
    await SecureStore.setItemAsync(ACTIVE_JOB_KEY, JSON.stringify(active));
  }

  async function showCompletedJob(job: JobStatus, authToken: string) {
    if (!job.final_url) throw new Error('Üretilen görsel bağlantısı alınamadı.');
    setStep(3); setBusy('Gölge ve ışık ayarlanıyor');
    setResultURL(job.final_url.replace('localhost', API_HOST));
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
      setScene(scenes.find((item) => item.id === active.sceneId) ?? scenes[0]);
      setScreen('processing'); setStep(active.stage === 'remove' ? 1 : 2); setBusy(active.stage === 'remove' ? 'Arka plan temizleniyor' : 'Ürün sahneye yerleştiriliyor');
      const current = await waitForJob(active.jobId, authToken);
      if (active.stage === 'compose') return void await showCompletedJob(current, authToken);
      if (!current.bg_removed_object_key) throw new Error('Arka plan sonucu alınamadı.');
      setBasicMode(current.processing_mode === 'local-basic'); setStep(2); setBusy('Ürün sahneye yerleştiriliyor');
      const composition = await requestJSON<{ job_id: string }>('/api/images/compose', { method: 'POST', body: JSON.stringify({ bg_removed_object_key: current.bg_removed_object_key, scene_id: active.sceneId, mode: 'hybrid' }) }, authToken);
      await saveActiveJob({ stage: 'compose', jobId: composition.job_id, sceneId: active.sceneId });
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

  async function generateCopy() {
    if (!token || !productName.trim()) return;
    setBusy('Türkçe açıklama yazılıyor…');
    try {
      const response = await requestJSON<{ text: string }>('/api/copy/generate', { method: 'POST', body: JSON.stringify({ product_name: productName.trim(), features: features.split(',').map((x) => x.trim()).filter(Boolean) }) }, token);
      setCopy(response.text);
    } catch (error) { showError(error); } finally { setBusy(undefined); }
  }

  async function cacheResult() {
    if (!resultURL || !FileSystem.cacheDirectory) throw new Error('Görsel indirilemedi.');
    return (await FileSystem.downloadAsync(resultURL, `${FileSystem.cacheDirectory}vitrivo-${Date.now()}.png`)).uri;
  }
  async function downloadResult() {
    setBusy('Görsel kaydediliyor…');
    try {
      const permission = await MediaLibrary.requestPermissionsAsync(true);
      if (!permission.granted) throw new Error('Fotoğraflara kaydetme izni verilmedi.');
      await MediaLibrary.saveToLibraryAsync(await cacheResult());
      Alert.alert('Kaydedildi', 'Görsel Fotoğraflar uygulamasına kaydedildi.');
    } catch (error) { showError(error); } finally { setBusy(undefined); }
  }
  async function shareResult() {
    setBusy('Paylaşım hazırlanıyor…');
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error('Bu cihazda paylaşım kullanılamıyor.');
      await Sharing.shareAsync(await cacheResult(), { mimeType: 'image/png', dialogTitle: 'Ürün görselini paylaş' });
    } catch (error) { showError(error); } finally { setBusy(undefined); }
  }

  if (!token) return <AuthScreen busy={Boolean(busy)} onAuthenticate={authenticate} />;
  if (screen === 'processing') return <Processing step={step} message={busy} onCancel={activeJobId ? cancelActiveJob : undefined} />;
  if (screen === 'account') return <AccountScreen email={userEmail} credits={credits} busy={Boolean(busy)} onBack={() => setScreen('upload')} onLogout={logout} onDelete={deleteAccount} />;
  if (screen === 'upload') return (
    <Shell><TopBar title="Yeni Ürün" credits={credits} />
      <ScrollView contentContainerStyle={s.page}>
        <Text style={s.display}>Ürününüzü{`\n`}öne çıkarın.</Text>
        <Text style={s.lead}>Tek bir fotoğraf yükleyin; arka planı temizleyip satışa hazır bir sahne oluşturalım.</Text>
        <Pressable style={({ pressed }) => [s.upload, pressed && s.pressed]} onPress={pickImage}>
          <View style={s.uploadMark}><Text style={s.uploadPlus}>＋</Text></View>
          <Text style={s.uploadTitle}>Ürün fotoğrafı seçin</Text>
          <Text style={s.uploadText}>Düz bir fonda, net ve kare çekilmiş fotoğraflar en iyi sonucu verir.</Text>
          <View style={s.smallPill}><Text style={s.smallPillText}>Galeriyi Aç  →</Text></View>
        </Pressable>
        <View style={s.featureRow}><Feature icon="✦" text="Arka plan silme" /><Feature icon="▦" text="4 premium sahne" /><Feature icon="Aa" text="Satış metni" /></View>
      </ScrollView><BottomNav onStudio={() => setScreen('upload')} onAccount={() => setScreen('account')} credits={credits} />
    </Shell>
  );
  if (screen === 'scene') return (
    <Shell><View style={s.flex}><TopBar title="Sahne Seç" onBack={() => setScreen('upload')} />
      <ScrollView contentContainerStyle={s.scenePage}>
        <Text style={s.headline}>Kusursuz Sahneyi Seçin</Text><Text style={s.subhead}>Ürününüzün hikayesini en iyi anlatan ortamı belirleyin.</Text>
        {image && <View style={s.productStrip}><Image source={{ uri: image.uri }} style={s.thumb} /><View style={s.grow}><Text style={s.meta}>SEÇİLEN ÜRÜN</Text><Text numberOfLines={1} style={s.filename}>{image.fileName}</Text></View><Pressable onPress={pickImage}><Text style={s.change}>Değiştir</Text></Pressable></View>}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.carousel}>
          {scenes.map((item) => <SceneCard key={item.id} item={item} selected={scene.id === item.id} onPress={() => setScene(item)} />)}
        </ScrollView>
      </ScrollView>
      <View style={s.sticky}><Primary title="Devam Et  →" onPress={processImage} disabled={!canProcess} /><Text style={s.hint}>1 kredi kullanılacak · {credits} krediniz var</Text></View>
    </View></Shell>
  );
  return (
    <Shell><KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar title="Sonuç" onBack={() => setScreen('scene')} right={`${credits} KREDİ`} />
      <ScrollView contentContainerStyle={s.resultScroll} keyboardShouldPersistTaps="handled">
        <View style={s.resultFrame}>{(showAfter ? resultURL : image?.uri) && <Image source={{ uri: showAfter ? resultURL : image?.uri }} style={s.resultImage} />}
          <View style={s.toggle}><Toggle label="Önce" active={!showAfter} onPress={() => setShowAfter(false)} /><Toggle label="Sonra" active={showAfter} onPress={() => setShowAfter(true)} /></View>
        </View>
        <View style={s.resultPanel}><View style={s.resultHeading}><View><Text style={s.headlineNoPad}>Görseliniz Hazır</Text><Text style={s.resultMeta}>✦ {scene.title} · {compositionMode === 'openai' ? 'Perspektif AI' : compositionMode === 'hybrid' ? 'Hibrit stüdyo' : 'Hızlı sahne'} · 1 kredi</Text></View><View style={s.ready}><Text style={s.readyText}>HAZIR ✓</Text></View></View>
          {basicMode && <Text style={s.warning}>Temel silme modu kullanıldı. Düz ve tek renkli fonlarda en iyi sonucu verir.</Text>}
          <View style={s.actions}><Outline title="↓  İndir" onPress={downloadResult} disabled={Boolean(busy)} /><Outline title="↗  Paylaş" onPress={shareResult} disabled={Boolean(busy)} /></View>
          <Pressable style={s.aiButton} onPress={() => setCopyOpen((x) => !x)}><Text style={s.aiText}>✦  Satış Açıklaması Oluştur</Text></Pressable>
          {copyOpen && <View style={s.copyForm}><Text style={s.meta}>ÜRÜN ADI</Text><TextInput value={productName} onChangeText={setProductName} placeholder="Örn. El Yapımı Keten Çanta" placeholderTextColor="#929398" style={s.input} /><Text style={s.meta}>ÖZELLİKLER</Text><TextInput value={features} onChangeText={setFeatures} placeholder="keten, fermuarlı, el yapımı" placeholderTextColor="#929398" style={s.input} /><Primary title={busy ?? 'Türkçe Metin Üret'} onPress={generateCopy} disabled={!productName.trim() || Boolean(busy)} purple />{copy ? <Text selectable style={s.copy}>{copy}</Text> : null}</View>}
        </View>
      </ScrollView><BottomNav onStudio={() => setScreen('upload')} onAccount={() => setScreen('account')} credits={credits} />
    </KeyboardAvoidingView></Shell>
  );
}

function AuthScreen({ busy, onAuthenticate }: { busy: boolean; onAuthenticate: (mode: 'login' | 'signup', email: string, password: string) => Promise<void> }) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');

  async function submit() {
    if (mode === 'login' || mode === 'signup') return onAuthenticate(mode, email.trim(), password);
    if (mode === 'forgot') {
      try {
        const result = await requestJSON<{ message: string; reset_token?: string }>('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email: email.trim() }) });
        if (result.reset_token) { setResetToken(result.reset_token); setMode('reset'); }
        else { Alert.alert('E-postanızı kontrol edin', result.message); setMode('login'); }
      } catch (error) { showError(error); }
      return;
    }
    try {
      await requestJSON('/api/auth/reset-password', { method: 'POST', body: JSON.stringify({ token: resetToken, password }) });
      Alert.alert('Şifre yenilendi', 'Yeni şifrenizle giriş yapabilirsiniz.'); setPassword(''); setMode('login');
    } catch (error) { showError(error); }
  }

  const title = mode === 'signup' ? 'Hesap oluştur' : mode === 'forgot' ? 'Şifremi unuttum' : mode === 'reset' ? 'Yeni şifre belirle' : 'Tekrar hoş geldiniz';
  return <SafeAreaView style={s.safe}><StatusBar style="dark" /><KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={s.authPage} keyboardShouldPersistTaps="handled">
    <View style={s.brand}><Text style={s.brandStar}>✦</Text><Text style={s.brandText}>VITRIVO</Text></View>
    <Image source={require('./assets/scenes/white-studio.jpg')} style={s.authHero} />
    <Text style={s.authTitle}>{title}</Text>
    <Text style={s.welcomeBody}>{mode === 'forgot' ? 'Şifre yenileme bağlantısını gönderebilmemiz için e-posta adresinizi yazın.' : mode === 'reset' ? 'En az 8 karakterden oluşan yeni şifrenizi belirleyin.' : 'Ürün fotoğraflarınızı profesyonel sahnelere dönüştürün.'}</Text>
    {mode !== 'reset' && <><Text style={s.meta}>E-POSTA</Text><TextInput autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} placeholder="ornek@eposta.com" placeholderTextColor="#929398" style={s.authInput} /></>}
    {mode !== 'forgot' && <><Text style={s.meta}>ŞİFRE</Text><TextInput secureTextEntry autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChangeText={setPassword} placeholder="En az 8 karakter" placeholderTextColor="#929398" style={s.authInput} /></>}
    <Primary title={busy ? 'Lütfen bekleyin…' : mode === 'signup' ? 'Hesap Oluştur' : mode === 'forgot' ? 'Bağlantı Gönder' : mode === 'reset' ? 'Şifreyi Yenile' : 'Giriş Yap'} onPress={submit} disabled={busy || (mode !== 'reset' && !email.trim()) || (mode !== 'forgot' && password.length < 8)} />
    {mode === 'login' && <Pressable onPress={() => setMode('forgot')}><Text style={s.authLink}>Şifremi unuttum</Text></Pressable>}
    {(mode === 'login' || mode === 'signup') && <Pressable onPress={() => setMode(mode === 'login' ? 'signup' : 'login')}><Text style={s.authLink}>{mode === 'login' ? 'Hesabınız yok mu? Kayıt olun' : 'Zaten hesabınız var mı? Giriş yapın'}</Text></Pressable>}
    {(mode === 'forgot' || mode === 'reset') && <Pressable onPress={() => setMode('login')}><Text style={s.authLink}>Giriş ekranına dön</Text></Pressable>}
  </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}

function AccountScreen({ email, credits, busy, onBack, onLogout, onDelete }: { email: string; credits: number; busy: boolean; onBack: () => void; onLogout: () => void; onDelete: (password: string) => void }) {
  const [password, setPassword] = useState('');
  function confirmDelete() {
    Alert.alert('Hesabı kalıcı olarak sil', 'Hesabınız ve ilişkili kayıtlarınız geri alınamayacak şekilde silinecek.', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Hesabı Sil', style: 'destructive', onPress: () => onDelete(password) },
    ]);
  }
  return <Shell><TopBar title="Hesabım" onBack={onBack} /><ScrollView contentContainerStyle={s.accountPage} keyboardShouldPersistTaps="handled">
    <View style={s.accountCard}><Text style={s.meta}>E-POSTA</Text><Text style={s.accountEmail}>{email}</Text><Text style={s.meta}>KREDİ BAKİYESİ</Text><Text style={s.accountCredits}>✦ {credits}</Text></View>
    <Outline title="Çıkış Yap" onPress={onLogout} disabled={busy} />
    <View style={s.dangerCard}><Text style={s.dangerTitle}>Hesabı ve verileri sil</Text><Text style={s.dangerText}>Devam etmek için mevcut şifrenizi yazın.</Text><TextInput secureTextEntry value={password} onChangeText={setPassword} placeholder="Mevcut şifreniz" placeholderTextColor="#929398" style={s.authInput} /><Pressable disabled={password.length < 8 || busy} onPress={confirmDelete} style={[s.deleteButton, (password.length < 8 || busy) && s.disabled]}><Text style={s.deleteText}>Hesabı Kalıcı Olarak Sil</Text></Pressable></View>
  </ScrollView></Shell>;
}

function Processing({ step, message, onCancel }: { step: number; message?: string; onCancel?: () => void }) {
  const steps = ['Fotoğraf yükleniyor', 'Arka plan temizleniyor', 'Ürün sahneye yerleştiriliyor', 'Gölge ve ışık ayarlanıyor'];
  return <SafeAreaView style={s.processing}><StatusBar style="dark" /><View style={s.orb}><ActivityIndicator size="large" color={C.purple} /><Text style={s.orbStar}>✦</Text></View><Text style={s.processingTitle}>Görsel İşleniyor...</Text><View style={s.steps}>{steps.map((x, i) => <View key={x} style={[s.step, i > step && s.faded]}><View style={[s.dot, i < step && s.done, i === step && s.activeDot]}><Text style={[s.dotText, i <= step && s.whiteText]}>{i < step ? '✓' : i === step ? '✦' : '·'}</Text></View><Text style={[s.stepText, i === step && s.bold]}>{i === step ? message ?? x : x}</Text></View>)}</View><Text style={s.processingNote}>Uygulamayı kapatsanız bile işlem sunucuda devam eder.</Text>{onCancel && <Pressable onPress={onCancel} style={s.cancelJob}><Text style={s.cancelJobText}>İşlemi İptal Et</Text></Pressable>}</SafeAreaView>;
}

function Shell({ children }: PropsWithChildren) { return <SafeAreaView style={s.safe}><StatusBar style="dark" />{children}</SafeAreaView>; }
function TopBar({ title, onBack, credits, right }: { title: string; onBack?: () => void; credits?: number; right?: string }) { return <View style={s.topbar}><View style={s.side}>{onBack ? <Pressable style={s.back} onPress={onBack}><Text style={s.arrow}>←</Text><Text style={s.backText}>Geri</Text></Pressable> : <Text style={s.topBrand}>VITRIVO</Text>}</View><Text style={s.topTitle}>{title}</Text><View style={[s.side, s.sideRight]}>{credits !== undefined && <View style={s.credit}><Text style={s.creditText}>✦ {credits}</Text></View>}{right && <Text style={s.rightText}>{right}</Text>}</View></View>; }
function SceneCard({ item, selected, onPress }: { item: Scene; selected: boolean; onPress: () => void }) { return <Pressable onPress={onPress} style={[s.card, selected && s.cardSelected]}><View><Image source={item.image} style={s.cardImage} />{selected && <View style={s.check}><Text style={s.checkText}>✓</Text></View>}</View><View style={s.cardCopy}><Text style={s.cardTitle}>{item.title}</Text><Text style={s.cardDesc}>{item.description}</Text></View></Pressable>; }
function Primary({ title, onPress, disabled, purple }: { title: string; onPress: () => void; disabled?: boolean; purple?: boolean }) { return <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [s.primary, purple && s.primaryPurple, disabled && s.disabled, pressed && s.pressed]}><Text style={s.primaryText}>{title}</Text></Pressable>; }
function Outline({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) { return <Pressable onPress={onPress} disabled={disabled} style={[s.outline, disabled && s.disabled]}><Text style={s.outlineText}>{title}</Text></Pressable>; }
function Toggle({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) { return <Pressable onPress={onPress} style={[s.toggleButton, active && s.toggleActive]}><Text style={[s.toggleText, active && s.whiteText]}>{label}</Text></Pressable>; }
function Feature({ icon, text }: { icon: string; text: string }) { return <View style={s.feature}><Text style={s.featureIcon}>{icon}</Text><Text style={s.featureText}>{text}</Text></View>; }
function BottomNav({ onStudio, onAccount, credits }: { onStudio: () => void; onAccount: () => void; credits: number }) { return <View style={s.bottom}><Pressable style={s.navActive} onPress={onStudio}><Text style={s.navIconActive}>✦</Text><Text style={s.navTextActive}>Stüdyo</Text></Pressable><Pressable style={s.nav} onPress={() => Alert.alert('Galeri', 'Kaydettiğiniz görseller iPhone Fotoğraflar uygulamasındadır.')}><Text style={s.navIcon}>▦</Text><Text style={s.navText}>Galeri</Text></Pressable><Pressable style={s.nav} onPress={onAccount}><Text style={s.navIcon}>○</Text><Text style={s.navText}>Hesabım · {credits}</Text></Pressable></View>; }
function showError(error: unknown) { Alert.alert('Bir sorun oluştu', error instanceof Error ? error.message : 'İşlem tamamlanamadı.'); }

const s = StyleSheet.create({
  flex: { flex: 1 }, grow: { flex: 1 }, safe: { flex: 1, backgroundColor: C.white }, center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: C.bg }, pressed: { opacity: .86, transform: [{ scale: .99 }] }, disabled: { opacity: .42 }, faded: { opacity: .35 }, bold: { fontFamily: 'Manrope_700Bold' }, whiteText: { color: '#FFF' },
  topbar: { minHeight: 58, paddingHorizontal: 20, backgroundColor: C.bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.high }, side: { width: 105 }, sideRight: { alignItems: 'flex-end' }, topTitle: { position: 'absolute', left: 120, right: 120, textAlign: 'center', fontFamily: 'PlusJakartaSans_700Bold', fontSize: 22, color: C.ink }, topBrand: { fontFamily: 'Manrope_700Bold', fontSize: 10, letterSpacing: 1.2 }, back: { flexDirection: 'row', alignItems: 'center', gap: 6 }, arrow: { fontSize: 28, lineHeight: 28 }, backText: { fontFamily: 'Manrope_600SemiBold', fontSize: 14 }, credit: { backgroundColor: C.purpleSoft, borderRadius: 99, paddingVertical: 7, paddingHorizontal: 11 }, creditText: { fontFamily: 'Manrope_700Bold', color: C.purple, fontSize: 12 }, rightText: { fontFamily: 'Manrope_700Bold', fontSize: 9, color: C.muted, letterSpacing: .8 },
  page: { paddingHorizontal: 20, paddingTop: 38, paddingBottom: 130 }, display: { fontFamily: 'PlusJakartaSans_700Bold', color: C.ink, fontSize: 36, lineHeight: 43, letterSpacing: -1 }, lead: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 15, lineHeight: 24, marginTop: 12, marginBottom: 25 }, upload: { minHeight: 300, backgroundColor: C.low, borderWidth: 1, borderStyle: 'dashed', borderColor: C.line, borderRadius: 28, alignItems: 'center', justifyContent: 'center', padding: 26 }, uploadMark: { width: 64, height: 64, borderRadius: 22, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }, uploadPlus: { color: '#FFF', fontSize: 34 }, uploadTitle: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 20, marginTop: 18 }, uploadText: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 8 }, smallPill: { backgroundColor: C.white, borderWidth: 1, borderColor: C.high, borderRadius: 99, paddingHorizontal: 20, paddingVertical: 11, marginTop: 20 }, smallPillText: { fontFamily: 'Manrope_700Bold', fontSize: 12 }, featureRow: { flexDirection: 'row', gap: 9, marginTop: 14 }, feature: { flex: 1, minHeight: 75, borderRadius: 17, backgroundColor: C.white, borderWidth: 1, borderColor: C.high, alignItems: 'center', justifyContent: 'center' }, featureIcon: { color: C.purple, fontFamily: 'Manrope_700Bold', fontSize: 17 }, featureText: { color: C.muted, fontFamily: 'Manrope_600SemiBold', fontSize: 9, marginTop: 4 },
  scenePage: { paddingTop: 34, paddingBottom: 20, gap: 20 }, headline: { paddingHorizontal: 20, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 24, color: C.ink }, headlineNoPad: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 23, color: C.ink }, subhead: { paddingHorizontal: 20, fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 14, marginTop: -13 }, productStrip: { marginHorizontal: 20, flexDirection: 'row', alignItems: 'center', padding: 8, borderRadius: 16, backgroundColor: C.low, gap: 10 }, thumb: { width: 48, height: 48, borderRadius: 11 }, meta: { fontFamily: 'Manrope_700Bold', color: C.muted, fontSize: 8, letterSpacing: 1 }, filename: { fontFamily: 'Manrope_600SemiBold', fontSize: 12, marginTop: 2 }, change: { fontFamily: 'Manrope_700Bold', color: C.purple, fontSize: 11, padding: 8 }, carousel: { paddingHorizontal: 20, gap: 16, paddingBottom: 5 }, card: { width: 290, borderRadius: 17, overflow: 'hidden', borderWidth: 1, borderColor: C.high, backgroundColor: C.white }, cardSelected: { borderWidth: 2, borderColor: C.purple }, cardImage: { width: '100%', height: 205 }, check: { position: 'absolute', top: 12, right: 12, width: 30, height: 30, borderRadius: 15, backgroundColor: C.purple, borderWidth: 2, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center' }, checkText: { color: '#FFF', fontFamily: 'Manrope_700Bold' }, cardCopy: { padding: 17 }, cardTitle: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 18 }, cardDesc: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 12, lineHeight: 18, marginTop: 5 }, sticky: { paddingHorizontal: 20, paddingTop: 13, paddingBottom: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: C.high }, hint: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 10, textAlign: 'center', marginTop: 8 }, primary: { minHeight: 56, backgroundColor: C.ink, borderRadius: 99, alignItems: 'center', justifyContent: 'center' }, primaryPurple: { backgroundColor: C.purple }, primaryText: { color: '#FFF', fontFamily: 'Manrope_700Bold', fontSize: 14 },
  processing: { flex: 1, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 }, orb: { width: 132, height: 132, borderRadius: 66, borderWidth: 4, borderColor: C.purpleSoft, alignItems: 'center', justifyContent: 'center' }, orbStar: { position: 'absolute', color: C.purple, fontSize: 31 }, processingTitle: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 25, marginTop: 32 }, steps: { width: '100%', maxWidth: 360, gap: 17, marginTop: 30 }, step: { flexDirection: 'row', alignItems: 'center', gap: 12 }, dot: { width: 27, height: 27, borderRadius: 14, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }, done: { backgroundColor: C.green, borderColor: C.green }, activeDot: { backgroundColor: C.purple, borderColor: C.purple }, dotText: { fontFamily: 'Manrope_700Bold', color: C.muted }, stepText: { fontFamily: 'Manrope_400Regular', fontSize: 13 }, processingNote: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 12, lineHeight: 19, textAlign: 'center', marginTop: 32 }, cancelJob: { marginTop: 22, paddingHorizontal: 18, paddingVertical: 11 }, cancelJobText: { color: '#A12626', fontFamily: 'Manrope_700Bold', fontSize: 12 },
  resultScroll: { paddingBottom: 120 }, resultFrame: { width: '100%', aspectRatio: 1, backgroundColor: C.low }, resultImage: { width: '100%', height: '100%' }, toggle: { position: 'absolute', bottom: 15, left: '50%', marginLeft: -84, width: 168, borderRadius: 99, padding: 4, backgroundColor: 'rgba(255,255,255,.92)', flexDirection: 'row' }, toggleButton: { flex: 1, borderRadius: 99, paddingVertical: 8, alignItems: 'center' }, toggleActive: { backgroundColor: C.ink }, toggleText: { fontFamily: 'Manrope_700Bold', color: C.muted, fontSize: 10 }, resultPanel: { marginTop: -18, borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: C.white, padding: 20, gap: 15 }, resultHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, resultMeta: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 11, marginTop: 6 }, ready: { backgroundColor: C.greenSoft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99 }, readyText: { fontFamily: 'Manrope_700Bold', color: C.green, fontSize: 9 }, warning: { fontFamily: 'Manrope_400Regular', color: '#8A6326', backgroundColor: '#FFF2D8', padding: 12, borderRadius: 14, fontSize: 11 }, actions: { flexDirection: 'row', gap: 12 }, outline: { flex: 1, minHeight: 48, borderRadius: 99, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }, outlineText: { fontFamily: 'Manrope_700Bold', fontSize: 12 }, aiButton: { minHeight: 55, borderRadius: 99, backgroundColor: C.purple, alignItems: 'center', justifyContent: 'center' }, aiText: { fontFamily: 'Manrope_700Bold', color: '#FFF', fontSize: 13 }, copyForm: { backgroundColor: C.low, borderRadius: 22, padding: 16, gap: 9 }, input: { minHeight: 48, borderRadius: 15, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, paddingHorizontal: 14, fontFamily: 'Manrope_400Regular' }, copy: { fontFamily: 'Manrope_400Regular', fontSize: 13, lineHeight: 21, backgroundColor: C.white, borderRadius: 14, padding: 14 },
  authPage: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 30, paddingBottom: 44, backgroundColor: C.bg, justifyContent: 'center' }, authHero: { width: '100%', height: 170, borderRadius: 26, marginBottom: 24 }, authTitle: { fontFamily: 'PlusJakartaSans_700Bold', color: C.ink, fontSize: 30, lineHeight: 37 }, authInput: { minHeight: 52, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, paddingHorizontal: 15, fontFamily: 'Manrope_400Regular', marginTop: 7, marginBottom: 14 }, authLink: { color: C.purple, fontFamily: 'Manrope_700Bold', textAlign: 'center', paddingVertical: 13, fontSize: 12 },
  accountPage: { padding: 20, paddingBottom: 50, gap: 20 }, accountCard: { backgroundColor: C.low, borderRadius: 24, padding: 20, gap: 8 }, accountEmail: { fontFamily: 'Manrope_600SemiBold', fontSize: 16, marginBottom: 17 }, accountCredits: { fontFamily: 'PlusJakartaSans_700Bold', color: C.purple, fontSize: 31 }, dangerCard: { marginTop: 15, backgroundColor: '#FFF2F1', borderRadius: 24, padding: 20 }, dangerTitle: { fontFamily: 'PlusJakartaSans_700Bold', color: '#A12626', fontSize: 19 }, dangerText: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 12, lineHeight: 19, marginTop: 7, marginBottom: 8 }, deleteButton: { minHeight: 50, borderRadius: 99, backgroundColor: '#B3261E', alignItems: 'center', justifyContent: 'center' }, deleteText: { color: '#FFF', fontFamily: 'Manrope_700Bold', fontSize: 12 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, minHeight: 76, paddingHorizontal: 28, paddingTop: 7, paddingBottom: Platform.OS === 'ios' ? 12 : 7, backgroundColor: C.bg, borderTopWidth: StyleSheet.hairlineWidth, borderColor: C.high, flexDirection: 'row', justifyContent: 'space-around' }, nav: { minWidth: 72, alignItems: 'center', justifyContent: 'center' }, navActive: { minWidth: 72, alignItems: 'center', justifyContent: 'center', backgroundColor: C.purpleSoft, borderRadius: 22 }, navIcon: { fontFamily: 'Manrope_700Bold', color: C.muted, fontSize: 18 }, navText: { fontFamily: 'Manrope_700Bold', color: C.muted, fontSize: 9 }, navIconActive: { fontFamily: 'Manrope_700Bold', color: C.purple, fontSize: 18 }, navTextActive: { fontFamily: 'Manrope_700Bold', color: C.purple, fontSize: 9 },
  welcome: { flex: 1, backgroundColor: C.bg, paddingHorizontal: 24, justifyContent: 'center' }, brand: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 22 }, brandStar: { color: C.purple, fontSize: 20 }, brandText: { fontFamily: 'Manrope_700Bold', letterSpacing: 1.6, fontSize: 12 }, heroImageWrap: { height: 255, borderRadius: 30, overflow: 'hidden' }, heroImage: { width: '100%', height: '100%' }, floatPill: { position: 'absolute', left: 14, bottom: 14, backgroundColor: 'rgba(255,255,255,.92)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99 }, floatText: { fontFamily: 'Manrope_700Bold', fontSize: 10, color: C.purple }, welcomeTitle: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 31, lineHeight: 38, letterSpacing: -.8, marginTop: 27 }, welcomeBody: { fontFamily: 'Manrope_400Regular', color: C.muted, fontSize: 14, lineHeight: 22, marginTop: 10, marginBottom: 23 },
});
