import { Feather } from '@expo/vector-icons';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import type { Product, Purchase } from 'expo-iap';
import { Component, useEffect, useRef, useState, type ComponentProps, type ErrorInfo, type PropsWithChildren, type ReactNode } from 'react';
import {
  ActivityIndicator, Alert, Animated, Easing, Image, KeyboardAvoidingView,
  Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { appLanguage, formatLocalDate, l } from './localization';
import { palette, radius, shadow, space } from './theme';
import { s } from './legacyStyles';
import { Shell, TopBar, BottomNav, showError } from './legacyUi';
import { Button, Card, EmptyState, Field, ListRow, Option, PlanCard, ProgressBar, ScanLine, SectionGroup, T } from './ui';
import {
  API_URL, AI_PROVIDERS, GOOGLE_SIGN_IN_ENABLED, CREDIT_PRODUCT_IDS, CREDIT_AMOUNTS, ONBOARDING_STEPS, scenes,
  requestJSON, requestSocialCredential,
} from './lib';
import type {
  AuthMode, SocialProvider, CreditHistoryItem, GalleryJob,
} from './lib';

export function LaunchScreen({ onFinished }: { onFinished: () => void }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(.92)).current;
  const exit = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, damping: 15, stiffness: 140, mass: .8, useNativeDriver: true }),
      ]),
      Animated.delay(220),
      Animated.timing(exit, { toValue: 0, duration: 200, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
    ]).start(({ finished }) => { if (finished) onFinished(); });
  }, [exit, onFinished, opacity, scale]);
  return <Animated.View style={[s.launch, { opacity: exit }]}><StatusBar style="dark" /><Animated.View style={[s.launchBrand, { opacity, transform: [{ scale }] }]}><Image source={require('./assets/splash-icon.png')} style={s.launchMark} /><Text style={s.launchWordmark}>Vitrivo</Text><Text style={s.launchTagline}>{l('Yapay zekâ fotoğraf atölyesi', 'AI photography atelier')}</Text></Animated.View></Animated.View>;
}

/**
 * Uygulama genelinde render hatalarını yakalar — beyaz ekran çökmesi yerine
 * kurtarma ekranı gösterir. App Store review sırasında beklenmeyen bir hata
 * uygulamayı tümden kilitlemesin diye kök seviyede sarmalanır.
 */
export class ErrorBoundary extends Component<PropsWithChildren, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Vitrivo render error:', error, info.componentStack);
  }
  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl, gap: space.lg }}>
        <StatusBar style="dark" />
        <View style={{ width: 64, height: 64, borderRadius: radius.lg, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="alert-triangle" size={28} color={palette.accent} />
        </View>
        <T variant="title" center>{l('Bir şeyler ters gitti', 'Something went wrong')}</T>
        <T variant="body" color={palette.inkMuted} center>{l('Beklenmeyen bir hata oluştu. Tekrar deneyin; sorun sürerse uygulamayı kapatıp yeniden açın.', 'An unexpected error occurred. Try again; if it persists, close and reopen the app.')}</T>
        <Button variant="primary" title={l('Tekrar Dene', 'Try Again')} onPress={() => this.setState({ hasError: false })} />
      </SafeAreaView>
    );
  }
}

export function ScreenTransition({ children, direction = 1 }: PropsWithChildren<{ direction?: 1 | -1 }>) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [progress]);
  return <Animated.View style={[s.flex, { opacity: progress, transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [direction * 10, 0] }) }] }]}>{children}</Animated.View>;
}

export function StaggerItem({ children, index = 0, style }: PropsWithChildren<{ index?: number; style?: ComponentProps<typeof Animated.View>['style'] }>) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 360, delay: 70 * index, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [index, progress]);
  return <Animated.View style={[style, { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>{children}</Animated.View>;
}

export function RevealImage({ uri, style }: { uri: string; style: ComponentProps<typeof Image>['style'] }) {
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => { opacity.setValue(0); }, [opacity, uri]);
  return <Animated.Image source={{ uri }} style={[style, { opacity }]} onLoad={() => Animated.timing(opacity, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start()} />;
}

/**
 * Üçüncü taraf yapay zekâ veri paylaşımı açıklaması — App Store Review Guideline 5.1.2(i).
 * İlk fotoğraf yüklemesinden önce gösterilir; sağlayıcıları adıyla belirtir ve açık onay ister.
 */
export function AiDisclosureScreen({ onAccept, onDecline }: { onAccept: () => void; onDecline: () => void }) {
  return <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }}><StatusBar style="dark" />
    <ScrollView contentContainerStyle={{ paddingHorizontal: space.xl, paddingTop: space.xl, paddingBottom: space.xxl }}>
      <View style={{ width: 52, height: 52, borderRadius: radius.md, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: space.lg }}>
        <Feather name="shield" size={24} color={palette.accent} />
      </View>
      <T variant="display">{l('Görselleriniz nasıl işlenir', 'How your images are processed')}</T>
      <T variant="body" color={palette.inkMuted} style={{ marginTop: space.sm }}>
        {l(
          'Seçtiğiniz ürün, mekân ve isteğe bağlı kişi veya vücut bölgesi fotoğrafları; arka plan temizleme, sahne ve gerçekçi yerleştirme önizlemesi oluşturma için sunucularımız üzerinden aşağıdaki üçüncü taraf yapay zekâ servislerine gönderilir:',
          'The product, location, and optional person or body-area photos you select are sent through our servers to the following third-party AI services for background removal, scene generation, and realistic placement previews:',
        )}
      </T>
      <View style={{ marginTop: space.md, marginBottom: space.lg, gap: space.sm }}>
        {AI_PROVIDERS.map((provider) => (
          <View key={provider} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Feather name="check-circle" size={16} color={palette.accent} />
            <T variant="callout">{provider}</T>
          </View>
        ))}
      </View>
      <T variant="footnote" color={palette.inkMuted}>
        {l(
          'Yalnızca seçtiğiniz fotoğraflar ve ürün bilgileri paylaşılır. Adınız, e-postanız veya ödeme bilgileriniz bu servislere gönderilmez. Fotoğraflar bu sağlayıcılar tarafından model eğitimi için kullanılmaz.',
          'Only the photos and product details you provide are shared. Your name, email, or payment details are never sent to these services. Photos are not used by these providers to train models.',
        )}
      </T>
      <Text onPress={() => void Linking.openURL(`${API_URL}/privacy`)} style={{ color: palette.accent, fontWeight: '700', marginTop: space.md, fontSize: 14 }}>
        {l('Gizlilik Politikası', 'Privacy Policy')}
      </Text>
    </ScrollView>
    <View style={{ paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.lg, gap: space.sm }}>
      <Button variant="primary" title={l('Kabul Ediyorum ve Devam Et', 'I Agree & Continue')} onPress={onAccept} />
      <Button variant="plain" title={l('Vazgeç', 'Not Now')} onPress={onDecline} />
    </View>
  </SafeAreaView>;
}

/**
 * Photoroom tarzı ilk açılış anketi + "bir fotoğraftan başla" adımı.
 * Yalnızca ilk kez gösterilir; yanıtlar cihazda tutulur, backend'e gönderilmez.
 */
export function OnboardingScreen({ onComplete }: { onComplete: (answers: Record<string, string>, startWithPhoto: boolean) => void }) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const total = ONBOARDING_STEPS.length + 1;
  const isPhotoStep = step === ONBOARDING_STEPS.length;
  const current = ONBOARDING_STEPS[step];

  function choose(option: string) {
    setAnswers((prev) => ({ ...prev, [current!.key]: option }));
    setStep((s) => s + 1);
  }

  return <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }}><StatusBar style="dark" />
    <View style={{ flex: 1, paddingHorizontal: space.xl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40, marginTop: space.sm }}>
        {step > 0 ? (
          <Pressable onPress={() => setStep((s) => s - 1)} hitSlop={10} accessibilityRole="button" accessibilityLabel={l('Geri', 'Back')}>
            <Feather name="chevron-left" size={24} color={palette.ink} />
          </Pressable>
        ) : <View style={{ width: 24 }} />}
      </View>
      <ProgressBar value={(step + 1) / total} />

      {isPhotoStep ? (
        <View style={{ flex: 1 }}>
          <T variant="display">{l('Bir fotoğraftan başla', 'Start from a photo')}</T>
          <T variant="body" color={palette.inkMuted} style={{ marginTop: space.sm }}>
            {l('Ürün fotoğrafınızın arka planını saniyeler içinde temizleyin.', 'Clean up your product photo background in seconds.')}
          </T>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md }}>
            <View style={{ width: 132, height: 132, borderRadius: radius.lg, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Feather name="image" size={44} color={palette.accent} />
            </View>
          </View>
          <View style={{ gap: space.sm, paddingBottom: space.xl }}>
            <Button variant="primary" icon="camera" title={l('Bir fotoğraf seç', 'Choose a photo')} onPress={() => onComplete(answers, true)} />
            <Button variant="plain" title={l('Şimdilik geç', 'Skip for now')} onPress={() => onComplete(answers, false)} />
          </View>
        </View>
      ) : current ? (
        <ScrollView contentContainerStyle={{ paddingBottom: space.xxl }} showsVerticalScrollIndicator={false}>
          <T variant="display" style={{ marginTop: space.lg, marginBottom: space.xl }}>{current.question}</T>
          <View style={{ gap: space.sm }}>
            {current.options.map((option) => (
              <Option key={option} label={option} selected={answers[current.key] === option} onPress={() => choose(option)} />
            ))}
          </View>
        </ScrollView>
      ) : null}
    </View>
  </SafeAreaView>;
}

export function AuthScreen({ busy, onClose, onAuthenticate, onSocialAuthenticate, onVerifyEmail }: {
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

export function AccountScreen({ token, email, credits, busy, hasPassword, providers, onStudio, onTools, onGallery, onBuyCredits, onLogout, onDelete, onDeleteSocial }: {
  token: string;
  email: string;
  credits: number;
  busy: boolean;
  hasPassword: boolean;
  providers: SocialProvider[];
  onStudio: () => void;
  onTools: () => void;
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
  return <Shell><View style={s.flex}><TopBar credits={credits} onCredits={onBuyCredits} /><ScrollView contentContainerStyle={{ paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
    <View style={{ alignItems: 'center', marginBottom: space.xl }}>
      <View style={{ width: 82, height: 82, borderRadius: radius.pill, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: palette.surface, ...shadow.card }}><T variant="display" color={palette.accent}>{email.trim()[0]?.toUpperCase() ?? 'V'}</T></View>
      <T variant="title" style={{ marginTop: space.md }}>{email.split('@')[0] || l('Vitrivo Üyesi', 'Vitrivo Member')}</T>
      <T variant="footnote" color={palette.inkMuted} style={{ marginTop: 2 }}>{email}</T>
    </View>

    <Card style={{ marginBottom: space.xl, backgroundColor: palette.surface, padding: space.xl }}>
      <T variant="caption" color={palette.accent}>{l('MEVCUT KREDİ BAKİYESİ', 'CURRENT CREDIT BALANCE')}</T>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: space.xs }}><T variant="display">{credits}</T><T variant="body" color={palette.inkMuted}> {l('Kredi', 'Credits')}</T></View>
      <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs, marginBottom: space.md }}>{l('Kredileriniz süresizdir ve yalnızca üretim yaptığınızda kullanılır.', 'Credits never expire and are only used when you create.')}</T>
      <Button variant="primary" icon="plus-circle" title={l('Kredi Satın Al', 'Buy Credits')} onPress={onBuyCredits} />
    </Card>

    <SectionGroup header={l('Hesap ve Güvenlik', 'Account & Security')}>
      <ListRow icon="mail" label={l('E-posta ve giriş yöntemleri', 'Email & sign-in methods')} value={providers.map((p) => p === 'apple' ? 'Apple' : 'Google').join(' · ') || l('E-posta', 'Email')} last />
    </SectionGroup>

    <SectionGroup header={l('Kredi hareketleri', 'Credit activity')}>
      {creditHistory.length === 0 ? (
        <ListRow icon="clock" label={l('Henüz hareket yok', 'No activity yet')} last />
      ) : creditHistory.slice(0, 10).map((item, i, arr) => (
        <ListRow key={item.id} icon="plus-circle" label={l(`${item.credits_added} kredi satın alındı`, `${item.credits_added} credits purchased`)} value={formatLocalDate(item.created_at)} last={i === arr.length - 1} />
      ))}
    </SectionGroup>

    <SectionGroup header={l('Destek', 'Support')}>
      <ListRow icon="shield" label={l('Gizlilik Politikası', 'Privacy Policy')} onPress={() => void Linking.openURL(`${API_URL}/privacy`)} />
      <ListRow icon="file-text" label={l('Kullanım Koşulları', 'Terms of Use')} onPress={() => void Linking.openURL(`${API_URL}/terms`)} />
      <ListRow icon="help-circle" label={l('Yardım ve Destek', 'Help & Support')} onPress={() => void Linking.openURL(`${API_URL}/support`)} last />
    </SectionGroup>

    <SectionGroup>
      <ListRow icon="log-out" label={l('Çıkış Yap', 'Sign Out')} onPress={busy ? undefined : onLogout} last />
    </SectionGroup>

    <SectionGroup>
      <ListRow icon="trash-2" label={l('Hesabı ve verileri sil', 'Delete account and data')} danger onPress={() => setDeleteOpen((open) => !open)} last />
    </SectionGroup>

    {deleteOpen && <Card style={{ borderColor: palette.danger }}>
      <T variant="headline" color={palette.danger}>{l('Kalıcı hesap silme', 'Permanent account deletion')}</T>
      <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs, marginBottom: space.md }}>{l('Bu işlem geri alınamaz ve tüm verilerinizi siler.', 'This cannot be undone and removes all your data.')}</T>
      {hasPassword ? <>
        <Field secureTextEntry value={password} onChangeText={setPassword} placeholder={l('Mevcut şifreniz', 'Current password')} />
        <Button variant="danger" title={l('Hesabı Kalıcı Olarak Sil', 'Permanently Delete Account')} onPress={confirmPasswordDelete} disabled={password.length < 10 || busy} />
      </> : <>
        <T variant="footnote" color={palette.inkMuted} style={{ marginBottom: space.sm }}>{l('Hesabınızı oluşturduğunuz sağlayıcıyla tekrar doğrulayın.', 'Verify again with the provider used to create your account.')}</T>
        {providers.map((provider) => <Button key={provider} variant="danger" title={l(`${provider === 'apple' ? 'Apple' : 'Google'} ile Doğrula ve Sil`, `Verify with ${provider === 'apple' ? 'Apple' : 'Google'} & Delete`)} onPress={() => confirmSocialDelete(provider)} disabled={busy} style={{ marginBottom: space.sm }} />)}
      </>}
    </Card>}
  </ScrollView><BottomNav active="account" onStudio={onStudio} onTools={onTools} onGallery={onGallery} onAccount={() => undefined} credits={credits} /></View></Shell>;
}

export function GalleryScreen({ token, credits, onStudio, onTools, onAccount, onOpen }: { token: string; credits: number; onStudio: () => void; onTools: () => void; onAccount: () => void; onOpen: (job: GalleryJob) => void }) {
  const [jobs, setJobs] = useState<GalleryJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  useEffect(() => {
    let mounted = true;
    const load = () => requestJSON<{ jobs: GalleryJob[] }>('/api/images', {}, token).then((data) => { if (mounted) { setJobs(data.jobs); setError(undefined); } }).catch((reason) => { if (mounted) setError(reason instanceof Error ? reason.message : l('Geçmiş alınamadı.', 'Could not load history.')); }).finally(() => { if (mounted) setLoading(false); });
    void load();
    const timer = setInterval(() => void load(), 5_000);
    return () => { mounted = false; clearInterval(timer); };
  }, [token]);
  const completed = jobs.filter((job) => job.status === 'completed' && job.final_url);
  const activeJobs = jobs.filter((job) => job.status === 'pending' || job.status === 'processing');
  const failedJobs = jobs.filter((job) => job.status === 'failed' || job.status === 'cancelled').slice(0, 3);
  return <Shell><View style={s.flex}><TopBar credits={credits} /><ScrollView contentContainerStyle={{ paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: 120 }}>
    <T variant="caption" color={palette.accent}>{l('ATÖLYE ARŞİVİ', 'ATELIER ARCHIVE')}</T>
    <T variant="display" style={{ marginTop: space.xs }}>{l('Galeri & Çekimlerim', 'Gallery & Creations')}</T>
    <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.sm, marginBottom: space.lg }}>{l('Tamamlanan ve devam eden çalışmalarınız burada saklanır.', 'Your completed and active creations are kept here.')}</T>
    {loading && <ActivityIndicator color={palette.accent} />}
    {error && <T variant="footnote" color={palette.danger}>{error}</T>}
    {activeJobs.map((job) => <Card key={job.id} style={{ marginBottom: space.md }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}><View style={{ width: 48, height: 48, borderRadius: radius.pill, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={palette.accent} /></View><View style={{ flex: 1 }}><T variant="caption" color={palette.accent}>{l('İŞLENİYOR', 'PROCESSING')}</T><T variant="headline" style={{ marginTop: 2 }}>{l('Stüdyo sahnesi oluşturuluyor', 'Creating studio scene')}</T><T variant="footnote" color={palette.inkMuted}>{l('Tamamlandığında burada görünecek.', 'It will appear here when complete.')}</T></View></View></Card>)}
    {failedJobs.map((job) => <Card key={job.id} style={{ marginBottom: space.md }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}><View style={{ width: 48, height: 48, borderRadius: radius.pill, backgroundColor: palette.fill, alignItems: 'center', justifyContent: 'center' }}><Feather name={job.status === 'cancelled' ? 'x' : 'alert-circle'} size={20} color={palette.inkMuted} /></View><View style={{ flex: 1 }}><T variant="caption" color={palette.inkMuted}>{job.status === 'cancelled' ? l('İPTAL EDİLDİ', 'CANCELLED') : l('TAMAMLANAMADI', 'FAILED')}</T><T variant="footnote" color={palette.inkMuted}>{job.credit_refunded ? l('Kullanılan kredi otomatik iade edildi.', 'The used credit was automatically refunded.') : job.error ?? l('Bu işlem kredi kullanmadı.', 'This job did not use credit.')}</T></View></View></Card>)}
    {!loading && completed.length === 0 && <EmptyState icon="image" title={l('İlk görselinizi oluşturun', 'Create your first image')} message={l('Profesyonel ürün görselleriniz burada görünecek.', 'Your professional product images will appear here.')} action={{ label: l('Stüdyoya Git', 'Go to Studio'), onPress: onStudio }} />}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
      {completed.map((job, index) => (
        <StaggerItem key={job.id} index={index % 6} style={{ width: '47.5%' }}>
          <Pressable onPress={() => onOpen(job)} style={{ borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: palette.hairline }}>
            <RevealImage uri={job.final_url!} style={{ width: '100%', aspectRatio: 1, backgroundColor: palette.fill }} />
            <View style={{ padding: space.sm }}>
              <T variant="caption" color={palette.ink}>{galleryJobTitle(job)}</T>
              <T variant="caption" color={palette.inkFaint}>{formatLocalDate(job.created_at)}</T>
            </View>
          </Pressable>
        </StaggerItem>
      ))}
    </View>
  </ScrollView><BottomNav active="gallery" onStudio={onStudio} onTools={onTools} onGallery={() => undefined} onAccount={onAccount} credits={credits} /></View></Shell>;
}

function galleryJobTitle(job: GalleryJob) {
  if (job.processing_mode === 'adjust') return l('Düzenlenmiş Görsel', 'Edited Image');
  if (job.processing_mode === 'watermark') return l('Filigranlı Görsel', 'Watermarked Image');
  if (job.processing_mode?.startsWith('export:')) return l('Boyutlandırılmış Görsel', 'Resized Image');
  return scenes.find((item) => item.id === job.scene_id)?.title ?? l('Ürün Görseli', 'Product Image');
}

export function CreditStoreScreen({ token, userId, credits, onBalance, onBack }: { token: string; userId: string; credits: number; onBalance: (balance: number) => void; onBack: () => void }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState<string>();
  const [storeError, setStoreError] = useState<string>();
  const [iap, setIap] = useState<typeof import('expo-iap')>();
  const [selectedProduct, setSelectedProduct] = useState<string>(CREDIT_PRODUCT_IDS[2]);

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

  return <Shell><TopBar title={l('Kredi Mağazası', 'Credit Store')} onBack={onBack} /><ScrollView contentContainerStyle={{ paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: 40 }}>
    <View style={{ alignSelf: 'center', backgroundColor: palette.accentSoft, borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: space.sm, marginBottom: space.md }}><T variant="caption" color={palette.accent}>✦ {l(`MEVCUT BAKİYE: ${credits} KREDİ`, `CURRENT BALANCE: ${credits} CREDITS`)}</T></View>
    <T variant="display" center>{l('Atölyenizi güçlendirin', 'Power your atelier')}</T>
    <T variant="body" color={palette.inkMuted} center style={{ marginTop: space.sm, marginBottom: space.lg }}>{l('Abonelik ve gizli taahhüt yok. Kredilerinizin kullanım süresi dolmaz.', 'No subscription or hidden commitment. Your credits never expire.')}</T>
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space.sm, marginBottom: space.xl }}><View style={{ backgroundColor: palette.surface, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 6 }}><T variant="caption">∞ {l('Süresiz', 'Never expires')}</T></View><View style={{ backgroundColor: palette.surface, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 6 }}><T variant="caption">▣ {l('Tek ödeme', 'One-time')}</T></View></View>
    {loading && <ActivityIndicator color={palette.accent} />}
    {storeError && <Card style={{ borderColor: palette.danger, marginBottom: space.lg }}>
      <T variant="headline" color={palette.danger}>{l('App Store bağlantısı hazır değil', 'App Store connection is not ready')}</T>
      <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs }}>{storeError}</T>
    </Card>}
    {CREDIT_PRODUCT_IDS.map((productId) => {
      const product = products.find((item) => item.id === productId);
      const amount = CREDIT_AMOUNTS[productId];
      const price = product?.displayPrice ?? l('Yakında', 'Coming soon');
      return <PlanCard
        key={productId}
        title={l(`${amount} Kredi`, `${amount} Credits`)}
        price={price}
        unit={amount === 10 ? l('Başlangıç paketi', 'Starter pack') : amount === 30 ? l('Düzenli satıcılar için', 'For regular sellers') : l('Yüksek hacimli mağazalar için', 'For high-volume stores')}
        badge={amount === 100 ? l('EN AVANTAJLI', 'BEST VALUE') : undefined}
        selected={selectedProduct === productId}
        onPress={() => setSelectedProduct(productId)}
      />;
    })}
    <Button
      variant="primary"
      title={purchasing === selectedProduct ? l('İşleniyor…', 'Processing…') : l('Satın Al', 'Purchase')}
      onPress={() => void buy(selectedProduct)}
      disabled={!products.find((p) => p.id === selectedProduct) || Boolean(purchasing)}
      style={{ marginTop: space.md }}
    />
    <Card style={{ marginTop: space.xl, backgroundColor: palette.fill, borderColor: 'transparent' }}><T variant="headline">{l('Kredi kullanım rehberi', 'Credit guide')}</T><T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.sm }}>{l('Arka plan veya beyaz fon: 1 kredi', 'Background or white studio: 1 credit')}</T><T variant="footnote" color={palette.inkMuted}>{l('Profesyonel yeniden çekim: 3 kredi', 'Professional reshoot: 3 credits')}</T><T variant="footnote" color={palette.inkMuted}>{l('3 görsellik satış paketi: 5 kredi', '3-image sales pack: 5 credits')}</T></Card>
    <Button
      variant="plain"
      title={purchasing === 'restore' ? l('Kontrol ediliyor…', 'Checking…') : l('Satın Alımları Geri Yükle', 'Restore Purchases')}
      onPress={() => void restore()}
      disabled={!iap || Boolean(purchasing)}
      style={{ marginTop: space.sm }}
    />
    <T variant="footnote" color={palette.inkFaint} center style={{ marginTop: space.lg }}>{l('Fiyatlar Apple kimliğinizin App Store ülkesine göre gösterilir. Krediler tüketilebilir uygulama içi satın alımlardır.', 'Prices are shown for your Apple ID storefront. Credits are consumable in-app purchases.')}</T>
  </ScrollView></Shell>;
}

export function Processing({ step, message, onCancel, imageUri }: { step: number; message?: string; onCancel?: () => void; imageUri?: string }) {
  const steps = [l('Fotoğraf yükleniyor…', 'Uploading photo…'), l('Arka plan temizleniyor…', 'Removing background…'), l('Ürün sahneye yerleştiriliyor…', 'Placing product in scene…'), l('Gölge ve ışık ayarlanıyor…', 'Adjusting shadows and lighting…')];
  const label = message ?? steps[Math.min(step, steps.length - 1)];
  return <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }}><StatusBar style="dark" />
    <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: space.xl, paddingTop: space.xl, paddingBottom: space.xxl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.lg }}><T variant="caption" color={palette.accent}>{l('ATÖLYE İŞLEMİ', 'ATELIER PROCESS')}</T><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: palette.success }} /><T variant="caption">{l('BULUT MOTORU AKTİF', 'CLOUD ENGINE ACTIVE')}</T></View></View>
      <Card style={{ alignItems: 'center', padding: space.lg, marginBottom: space.lg }}>
      <View style={{ width: '100%', aspectRatio: 1, maxHeight: 310, borderRadius: radius.md, backgroundColor: palette.fill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        {imageUri ? <Image source={{ uri: imageUri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <ActivityIndicator size="large" color={palette.accent} />}
        <ScanLine height={300} />
      </View>
      <T variant="title" center style={{ marginTop: space.lg }}>{label}</T>
      <T variant="footnote" color={palette.inkMuted} center style={{ marginTop: space.xs }}>{l('Doğal gölgeler, doku derinliği ve ortam ışığı hesaplanıyor.', 'Calculating natural shadows, texture depth and ambient light.')}</T>
      </Card>

      <Card style={{ marginBottom: space.lg }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: space.md }}><T variant="callout">{l('Stüdyo Aşamaları', 'Studio Stages')}</T><T variant="caption" color={palette.accent}>{l(`Adım ${Math.min(step + 1, 4)} / 4`, `Step ${Math.min(step + 1, 4)} / 4`)}</T></View>
        {steps.map((item, index) => <View key={item} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, opacity: index > step ? .45 : 1 }}><View style={{ width: 28, height: 28, borderRadius: radius.pill, backgroundColor: index <= step ? palette.accent : palette.fill, alignItems: 'center', justifyContent: 'center' }}>{index < step ? <Feather name="check" size={15} color="#FFF" /> : <T variant="caption" color={index === step ? '#FFF' : palette.inkMuted}>{index + 1}</T>}</View><T variant="footnote" color={index === step ? palette.ink : palette.inkMuted} style={{ flex: 1 }}>{item}</T>{index === step ? <ActivityIndicator size="small" color={palette.accent} /> : null}</View>)}
      </Card>

      <Card style={{ flexDirection: 'row', gap: space.md, backgroundColor: palette.accentSoft, borderColor: 'transparent', marginBottom: space.lg }}><Feather name="bell" size={20} color={palette.accent} /><View style={{ flex: 1 }}><T variant="headline">{l('Uygulamayı kapatabilirsiniz', 'You can close the app')}</T><T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.xs }}>{l('İşlem sunucuda devam eder ve tamamlandığında Galeri’nizde görünür. Başarısız olursa kredi otomatik iade edilir.', 'Processing continues on the server and appears in Gallery when complete. Credits are automatically refunded if it fails.')}</T></View></Card>
      {onCancel && <Pressable onPress={onCancel} hitSlop={8} style={{ alignSelf: 'center', padding: space.md }}><T variant="footnote" color={palette.danger}>{l('İşlemi İptal Et', 'Cancel Job')}</T></Pressable>}
    </ScrollView>
  </SafeAreaView>;
}
