import { Feather } from '@expo/vector-icons';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Application from 'expo-application';
import * as Linking from 'expo-linking';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import type { Product, Purchase } from 'expo-iap';
import { Component, useCallback, useEffect, useRef, useState, type ComponentProps, type ComponentType, type ErrorInfo, type PropsWithChildren, type ReactNode } from 'react';
import {
  ActivityIndicator, Alert, Animated, Easing, FlatList, Image, KeyboardAvoidingView,
  Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { appLanguage, formatLocalDate, l, setAppLanguage } from './localization';
import { fonts, palette, radius, shadow, space } from './theme';
import { s } from './legacyStyles';
import { Shell, TopBar, BottomNav, showError } from './legacyUi';
import { Button, Card, EmptyState, Field, ListRow, Option, PlanCard, ProgressBar, ScanLine, SectionGroup, T } from './ui';
import {
  API_URL, AI_PROVIDERS, PASSWORD_RESET_ENABLED, GOOGLE_SIGN_IN_ENABLED, CREDIT_PRODUCT_IDS, CREDIT_AMOUNTS, getScenes,
  requestJSON, requestSocialCredential,
} from './lib';
import type {
  AuthMode, SocialProvider, CreditHistoryItem, GalleryJob,
} from './lib';
import { accountDisplayName, isPrivateRelayEmail } from './authFlow';
import { localizeErrorCode } from './errorMessages';

// Resmî Google butonu native bir bileşendir. Expo Go'da native modül bulunmadığı
// için require başarısız olabilir; o durumda buton gizlenir ve akış yalnızca
// development/TestFlight build'de doğrulanır (bkz. AGENTS.md).
let GoogleSigninButton: (ComponentType<Record<string, unknown>> & { Size: { Wide: number }; Color: { Light: number; Dark: number } }) | null = null;
try {
  GoogleSigninButton = require('@react-native-google-signin/google-signin').GoogleSigninButton;
} catch {
  GoogleSigninButton = null;
}

export function LaunchScreen({ onFinished }: { onFinished: () => void }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(.94)).current;
  const exit = useRef(new Animated.Value(1)).current;
  const ringRotation = useRef(new Animated.Value(0)).current;
  const loadingProgress = useRef(new Animated.Value(.24)).current;
  useEffect(() => {
    const spin = Animated.loop(Animated.timing(ringRotation, {
      toValue: 1, duration: 1800, easing: Easing.linear, useNativeDriver: true,
    }));
    spin.start();
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 440, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, damping: 16, stiffness: 115, mass: .8, useNativeDriver: true }),
      Animated.timing(loadingProgress, { toValue: 1, duration: 2500, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
    ]).start();
    Animated.sequence([
      Animated.delay(2650),
      Animated.timing(exit, { toValue: 0, duration: 320, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
    ]).start(({ finished }) => { if (finished) onFinished(); });
    return () => spin.stop();
  }, [exit, loadingProgress, onFinished, opacity, ringRotation, scale]);

  const spin = ringRotation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const progressWidth = loadingProgress.interpolate({ inputRange: [0, 1], outputRange: ['24%', '100%'] });

  return <Animated.View style={[s.launch, { opacity: exit }]}>
    <StatusBar style="dark" />
    <SafeAreaView style={{ flex: 1, width: '100%' }} edges={['top', 'bottom']}>
      <Animated.View style={[s.launchCanvas, { opacity, transform: [{ scale }] }]}>
        <View pointerEvents="none" style={s.launchGlowTop} />
        <View pointerEvents="none" style={s.launchGlowBottom} />

        <View style={s.launchHeader}>
          <View style={s.launchLivePill}>
            <View style={s.launchLiveDot} />
            <Text style={s.launchMicroLabel}>{l('STÜDYO AI CANLI', 'STUDIO AI LIVE')}</Text>
          </View>
          <View style={s.launchSparklePill}><Text style={s.launchSparkle}>✣</Text></View>
        </View>

        <View style={s.launchMain}>
          <View style={s.launchMarkArea}>
            <View style={s.launchRingBase} />
            <Animated.View style={[s.launchRingProgress, { transform: [{ rotate: spin }] }]} />
            <View style={s.launchMarkInner}>
              <Text style={s.launchMarkLetter}>V</Text>
            </View>
            <View style={s.launchCalibrationPill}>
              <Text style={s.launchCalibrationText}>{l('KALİBRE EDİLİYOR', 'CALIBRATING')}</Text>
            </View>
          </View>

          <Text style={s.launchWordmark}>Vitrivo</Text>
          <Text style={s.launchTagline}>{l('ATÖLYE YAPAY ZEKÂ MOTORU V4.2', 'ATELIER AI ENGINE V4.2')}</Text>

          <View style={s.launchSampleCard}>
            <View style={s.launchSampleFrame}>
              <Image source={require('./assets/scenes/stitch-splash-sample.jpg')} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
              <LinearGradient colors={['rgba(23,0,64,0)', 'rgba(23,0,64,.72)']} locations={[0, 1]} style={s.launchImageShade} />
              <View style={s.launchSampleMeta}>
                <Text style={s.launchSampleLabel}>{l('ÖRNEK KARE: CÔTE D’AZUR', 'SAMPLE FRAME: CÔTE D’AZUR')}</Text>
                <Text style={s.launchRenderedLabel}>{l('Stüdyoya hazır çıktı', 'Studio-ready output')}</Text>
              </View>
            </View>
            <Text style={s.launchDescription}>{l('Akıllı Ürün Fotoğrafçılığı & Fotorealistik Stüdyo Sahneleme', 'Intelligent Product Photography & Photorealistic Studio Staging')}</Text>
          </View>
        </View>

        <View style={s.launchFooter}>
          <View style={s.launchVersionRow}>
            <View style={s.launchVersionDot} />
            <Text style={s.launchVersionText}>{l('Sürüm 2.4.0 (104) · Sanat Direktörlüğü Seviyesinde AI', 'Version 2.4.0 (104) · Art Direction Grade AI')}</Text>
            <View style={s.launchVersionDot} />
          </View>
          <View style={s.launchLoadingTrack}><Animated.View style={[s.launchLoadingFill, { width: progressWidth }]} /></View>
        </View>
      </Animated.View>
    </SafeAreaView>
  </Animated.View>;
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
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg, paddingHorizontal: space.xl, paddingTop: space.xxl }}>
        <StatusBar style="dark" />
        <T variant="headline">{l('Ağ Kesintisi & Kredi Koruma', 'Connection & Credit Protection')}</T>
        <View style={{ alignItems: 'center', marginTop: 72 }}><View style={{ width: 82, height: 82, borderRadius: 41, backgroundColor: palette.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 8, borderColor: palette.fill, ...shadow.card }}><Feather name="cloud-off" size={31} color={palette.accent} /><View style={{ position: 'absolute', right: -1, bottom: 2, width: 24, height: 24, borderRadius: 12, backgroundColor: palette.surface, alignItems: 'center', justifyContent: 'center' }}><Feather name="shield" size={13} color={palette.accent} /></View></View><T variant="title" center style={{ marginTop: space.xl }}>{l('Bağlantı Bekleniyor — Krediniz Güvende', 'Waiting for Connection — Your Credit Is Safe')}</T><T variant="body" color={palette.inkMuted} center style={{ marginTop: space.sm }}>{l('İşlem tamamlanmadıysa kredi otomatik korunur. Bağlantıyı yenileyip güvenle devam edebilirsiniz.', 'If the job did not finish, your credit remains protected. Reconnect and continue safely.')}</T></View>
        <Card style={{ marginTop: space.xl, backgroundColor: palette.surface }}><View style={{ flexDirection: 'row', gap: space.md }}><Feather name="shield" size={18} color={palette.accent} /><View style={{ flex: 1 }}><T variant="caption" color={palette.accent}>{l('KREDİ KORUMASI AKTİF', 'CREDIT PROTECTION ACTIVE')}</T><T variant="footnote" color={palette.inkMuted} style={{ marginTop: 3 }}>{l('Başarısız işler için kullanılan kredi sunucu tarafından otomatik iade edilir.', 'Credits used by failed jobs are automatically refunded by the server.')}</T></View></View></Card>
        <Button variant="primary" icon="refresh-cw" title={l('Bağlantıyı Yeniden Dene', 'Retry Connection')} onPress={() => this.setState({ hasError: false })} style={{ marginTop: space.xl }} />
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
    <View style={{ height: 56, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Pressable onPress={onDecline} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Feather name="x" size={22} color={palette.ink} /></Pressable><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#5654A8' }} /><T variant="caption" color={palette.accent}>{l('AI VERİ & GÜVENLİK', 'AI DATA & SAFETY')}</T></View><View style={{ width: 44 }} /></View>
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: space.sm, paddingBottom: 132 }} showsVerticalScrollIndicator={false}>
      <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: space.md }}><Feather name="shield" size={25} color={palette.accent} /></View>
      <T variant="display">{l('Veri Güvenliği ve Açık Rıza', 'Data Safety & Explicit Consent')}</T>
      <T variant="body" color={palette.inkMuted} style={{ marginTop: space.sm }}>
        {l(
          'Seçtiğiniz ürün, mekân ve isteğe bağlı kişi veya vücut bölgesi fotoğrafları; arka plan temizleme, sahne ve gerçekçi yerleştirme önizlemesi oluşturma için sunucularımız üzerinden aşağıdaki üçüncü taraf yapay zekâ servislerine gönderilir:',
          'The product, location, and optional person or body-area photos you select are sent through our servers to the following third-party AI services for background removal, scene generation, and realistic placement previews:',
        )}
      </T>
      <Card style={{ marginTop: space.lg, marginBottom: space.lg, padding: 0, overflow: 'hidden' }}>
        {AI_PROVIDERS.map((provider, index) => <View key={provider} style={{ minHeight: 66, paddingHorizontal: space.md, flexDirection: 'row', alignItems: 'center', gap: space.md, borderBottomWidth: index === AI_PROVIDERS.length - 1 ? 0 : StyleSheet.hairlineWidth, borderBottomColor: palette.hairline }}><View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: palette.fill, alignItems: 'center', justifyContent: 'center' }}><Feather name={index === 0 ? 'aperture' : index === 1 ? 'cloud' : index === 2 ? 'cpu' : 'scissors'} size={17} color={palette.accent} /></View><View style={{ flex: 1 }}><T variant="callout">{provider}</T><T variant="footnote" color={palette.inkMuted}>{index === 0 ? l('Görsel üretimi', 'Image generation') : index === 1 ? l('Yedek görsel motoru', 'Fallback image engine') : index === 2 ? l('Görsel işleme altyapısı', 'Image processing') : l('Arka plan ayırma', 'Background separation')}</T></View><View style={{ backgroundColor: palette.accentSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 4 }}><T variant="caption" color={palette.accent}>{l('GÜVENLİ', 'SECURE')}</T></View></View>)}
      </Card>
      <View style={{ flexDirection: 'row', gap: space.md, backgroundColor: palette.accent, borderRadius: radius.lg, padding: space.lg, marginBottom: space.md }}><Feather name="lock" size={21} color="#FFF" /><View style={{ flex: 1 }}><T variant="headline" color="#FFF">{l('Veri İşleme Mantığı', 'Data Processing Policy')}</T><T variant="footnote" color="rgba(255,255,255,.78)" style={{ marginTop: 4 }}>{l('Yalnızca sizin seçtiğiniz fotoğraflar, yalnızca istediğiniz sonucu üretmek için aktarılır.', 'Only photos you select are transferred, solely to create the result you request.')}</T></View></View>
      <View style={{ flexDirection: 'row', gap: space.md, backgroundColor: palette.surface, borderRadius: radius.lg, padding: space.md, borderWidth: 1, borderColor: palette.hairline }}><Feather name="check-circle" size={19} color={palette.success} /><T variant="footnote" color={palette.inkMuted} style={{ flex: 1 }}>{l('Adınız, e-postanız ve ödeme bilgileriniz yapay zekâ sağlayıcılarına gönderilmez. Vitrivo fotoğraflarınızı kendi modeli için eğitmez; üçüncü taraf işleme koşulları sağlayıcının politikasına tabidir.', 'Your name, email and payment details are never sent to AI providers. Vitrivo does not train its own models on your photos; third-party processing is governed by each provider’s policy.')}</T></View>
      <Pressable onPress={() => void Linking.openURL(`${API_URL}/privacy`)} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: space.sm }}><T variant="caption" color={palette.accent}>{l('GİZLİLİK POLİTİKASINI İNCELE', 'REVIEW PRIVACY POLICY')}</T></Pressable>
    </ScrollView>
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: space.md, paddingBottom: space.lg, gap: space.sm, backgroundColor: palette.bg }}>
      <Button variant="primary" title={l('Onayla ve Devam Et', 'Agree & Continue')} icon="arrow-right" onPress={onAccept} />
      <Button variant="plain" title={l('Şimdi Değil', 'Not Now')} onPress={onDecline} />
    </View>
  </SafeAreaView>;
}

/**
 * Photoroom tarzı ilk açılış anketi + "bir fotoğraftan başla" adımı.
 * Yalnızca ilk kez gösterilir; yanıtlar cihazda tutulur, backend'e gönderilmez.
 */
export function OnboardingScreen({ onComplete }: { onComplete: (answers: Record<string, string>, startWithPhoto: boolean) => void }) {
  const [step, setStep] = useState(0);
  const slides = [
    { title: l('Pahalı Işık ve Stüdyo Masraflarını Azaltın.', 'Reduce Expensive Lighting and Studio Costs.'), text: l('Akıllı telefonunuzla çektiğiniz ürün fotoğraflarını katalog ve e-ticaret sahnelerine dönüştürün.', 'Turn product photos from your phone into catalog and commerce scenes.'), image: require('./assets/scenes/stitch-onboarding-after.jpg') },
    { title: l('Ürününüzün Kimliğini Koruyun.', 'Keep Your Product Identity Intact.'), text: l('Logo, doku, renk ve ürün formu korunurken yalnızca ışık, kadraj ve sahne profesyonelleştirilir.', 'Preserve logo, texture, color and form while professionalizing light, framing and scene.'), image: require('./assets/scenes/white-studio.jpg') },
    { title: l('Her Satış Kanalına Hazır.', 'Ready for Every Sales Channel.'), text: l('Tek çekimden mağaza, sosyal medya ve reklam boyutlarında tutarlı bir ürün kataloğu hazırlayın.', 'Build a consistent catalog for stores, social and ads from one shoot.'), image: require('./assets/scenes/wood-table.jpg') },
  ];
  const slide = slides[step]!;
  return <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }}><StatusBar style="dark" /><ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingBottom: space.xl }} showsVerticalScrollIndicator={false}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space.sm }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>{[0, 1, 2].map((dot) => <View key={dot} style={{ width: dot === step ? 28 : 6, height: 6, borderRadius: radius.pill, backgroundColor: dot === step ? palette.accent : palette.fillActive }} />)}</View><View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: palette.fill, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5, gap: 5 }}><T variant="caption" color={palette.inkMuted}>{l(`ADIM ${step + 1} / 3`, `STEP ${step + 1} / 3`)}</T><View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: '#5654A8' }} /><T variant="caption" color={palette.accent}>{l('ATÖLYE STÜDYOSU', 'ATELIER STUDIO')}</T></View></View>
    <View style={{ marginTop: space.md, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: palette.surface, ...shadow.card }}><View style={{ height: 320, flexDirection: 'row' }}><View style={{ flex: 1 }}><Image source={require('./assets/scenes/stitch-onboarding-before.jpg')} style={{ width: '100%', height: '100%' }} resizeMode="cover" /><View style={{ position: 'absolute', left: 10, bottom: 10, backgroundColor: 'rgba(23,0,64,.82)', borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 5 }}><T variant="caption" color="#FFF">{l('HAM ÇEKİM', 'RAW CAPTURE')}</T></View></View><View style={{ flex: 1 }}><Image source={slide.image} style={{ width: '100%', height: '100%' }} resizeMode="cover" /><View style={{ position: 'absolute', right: 10, top: 10, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,.9)', borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 5 }}><View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: '#5654A8' }} /><T variant="caption" color={palette.accent}>VITRIVO AI STUDIO</T></View><View style={{ position: 'absolute', right: 10, bottom: 10, backgroundColor: 'rgba(255,255,255,.86)', borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 5 }}><T variant="caption" color={palette.inkMuted}>{l('KAYDIR & KARŞILAŞTIR', 'SLIDE & COMPARE')}</T></View></View></View><View style={{ position: 'absolute', left: '50%', top: 142, marginLeft: -18, width: 36, height: 36, borderRadius: 18, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center', ...shadow.card }}><Feather name="chevrons-left" size={15} color={palette.accent} /></View><View style={{ minHeight: 38, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Feather name="zap" size={13} color={palette.accent} /><T variant="caption">{l('Pahalı Ekipman ve Kiralama Gerektirmez', 'No Expensive Equipment or Rentals')}</T></View><Text style={{ color: '#5654A8', fontFamily: fonts.serifRegular, fontStyle: 'italic', fontSize: 10 }}>{l('BASKI NO. 01', 'EDITION NO. 01')}</Text></View></View>
    <View style={{ paddingVertical: space.lg }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><Feather name="zap" size={15} color="#5654A8" /><T variant="caption" color="#5654A8">{l('ATÖLYE DEVRİMİ', 'ATELIER REVOLUTION')}</T></View><T variant="display" style={{ marginTop: space.sm }}>{slide.title}</T><T variant="body" color={palette.inkMuted} style={{ marginTop: space.sm }}>{slide.text}</T></View>
  <View style={{ gap: space.sm, marginBottom: space.lg }}>{[{ icon: 'zap' as const, title: l('Daha Hızlı Ürün Hazırlığı', 'Faster Product Preparation'), text: l('Işık kurulumu ve düzenleme süresini azaltın.', 'Reduce lighting setup and editing time.'), pro: true }, { icon: 'grid' as const, title: l('Referans Odaklı Üretim', 'Reference-Guided Creation'), text: l('Ürün fotoğrafları; biçim, renk, etiket ve malzeme ayrıntıları için doğrudan referans alınır.', 'Product photos are used directly as references for shape, color, label, and material details.'), pro: false }].map((item) => <View key={item.title} style={{ flexDirection: 'row', gap: space.md, backgroundColor: palette.surface, borderRadius: radius.lg, padding: space.md, borderWidth: 1, borderColor: palette.hairline }}><View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Feather name={item.icon} size={18} color={palette.accent} /></View><View style={{ flex: 1 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><T variant="callout" style={{ flexShrink: 1 }}>{item.title}</T>{item.pro && <View style={{ backgroundColor: '#E2DFFF', borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 2 }}><T variant="caption" color={palette.accent}>PRO</T></View>}</View><T variant="footnote" color={palette.inkMuted} style={{ marginTop: 2 }}>{item.text}</T></View></View>)}</View>
    <View style={{ marginTop: 'auto', flexDirection: 'row', alignItems: 'center', gap: space.sm }}><Button variant="plain" title={l('Atla', 'Skip')} onPress={() => onComplete({}, false)} style={{ width: 64 }} /><Button variant="primary" title={step === 2 ? l('Fotoğrafla Başla', 'Start with a Photo') : l('Devam Et', 'Continue')} icon="arrow-right" onPress={() => step === 2 ? onComplete({}, true) : setStep((value) => value + 1)} style={{ flex: 1 }} /></View>
    <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, marginTop: space.sm }}><Feather name="shield" size={11} color={palette.inkFaint} /><T variant="caption" color={palette.inkFaint}>{l('Fotoğraflarınız hesabınıza özel işlenir', 'Your photos are processed for your account')}</T></View>
  </ScrollView></SafeAreaView>;
}

export function AuthScreen({ busy, onClose, onAuthenticate, onSocialAuthenticate, onVerifyEmail }: {
  busy: boolean;
  onClose: () => void;
  onAuthenticate: (mode: 'login' | 'signup', email: string, password: string) => Promise<{ verificationToken?: string; requiresVerification?: boolean } | undefined>;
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
  const [emailOpen, setEmailOpen] = useState(false);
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
    if (destination.includes('verify-email')) { setVerificationToken(linkToken); setMode('verify'); setEmailOpen(true); }
    if (destination.includes('reset-password')) { setResetToken(linkToken); setMode('reset'); setEmailOpen(true); }
  }, [incomingUrl]);

  async function submit() {
    if (mode === 'login') return void await onAuthenticate(mode, email.trim(), password);
    if (mode === 'signup') {
      if (password !== passwordAgain) return void Alert.alert(l('Şifreler eşleşmiyor', 'Passwords do not match'), l('İki şifre alanını aynı girin.', 'Enter the same password in both fields.'));
      const result = await onAuthenticate(mode, email.trim(), password);
      // Doğrulama kapalıysa completeAuthentication zaten ekranı kapattı; yalnız
      // e-posta doğrulaması gerektiğinde verify ekranına geç.
      if (result?.requiresVerification) { setVerificationToken(result.verificationToken ?? ''); setMode('verify'); }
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
      // Kullanıcı iptal ederse (Apple: exception; Google: undefined) sessizce dön.
      if (credential) await onSocialAuthenticate(provider, credential.identityToken, credential.nonce);
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'ERR_REQUEST_CANCELED' || code === 'SIGN_IN_CANCELLED' || code === '-5' || code === '12501') return;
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
  const showProviderChooser = isEntry && !emailOpen;
  const returnToChooser = () => { setMode('login'); setEmailOpen(false); };
  return <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }}><StatusBar style="dark" /><Animated.View style={[{ flex: 1 }, { opacity: panel, transform: [{ translateY: panel.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }]}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: space.sm, paddingBottom: space.xl }} keyboardShouldPersistTaps="handled">
    <View style={{ minHeight: 70, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={l('Yardım', 'Help')} onPress={() => void Linking.openURL(`${API_URL}/support`)} style={({ pressed }) => ({ width: 52, height: 52, borderRadius: 26, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', opacity: pressed ? .7 : 1, ...shadow.card })}><Feather name="help-circle" size={27} color="#09090B" /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={l('Ayarlar ve kapat', 'Settings and close')} onPress={onClose} style={({ pressed }) => ({ width: 52, height: 52, borderRadius: 26, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', opacity: pressed ? .7 : 1, ...shadow.card })}><Feather name="settings" size={27} color="#09090B" /></Pressable>
    </View>

    <View style={{ flex: 1, justifyContent: 'center', paddingTop: 34 }}>
      <Image source={require('./assets/icon.png')} resizeMode="cover" style={{ width: 72, height: 72, borderRadius: 18, marginBottom: 24 }} />
      <Text style={{ color: '#050505', fontFamily: fonts.sansBold, fontSize: 34, lineHeight: 40, letterSpacing: -1.15 }}>{showProviderChooser ? l("Vitrivo'da oturum açın", 'Sign in to Vitrivo') : title}</Text>
      <Text style={{ color: '#6B6B70', fontFamily: fonts.sansRegular, fontSize: 18, lineHeight: 25, marginTop: 14, marginBottom: 34 }}>{showProviderChooser ? l('Görsellerinizi kaydedip düzenlemek için herhangi bir hesapla giriş yapın.', 'Sign in with any account to save and edit your images.') : subtitle}</Text>

      {showProviderChooser ? <>
        <View style={{ gap: 12 }}>
          {appleAvailable && <View style={{ height: 58, borderRadius: 29, overflow: 'hidden', backgroundColor: '#F2F3F7' }}><AppleAuthentication.AppleAuthenticationButton buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE} buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE} cornerRadius={29} style={{ width: '100%', height: 58 }} onPress={() => void signInWithProvider('apple')} /></View>}
          {GOOGLE_SIGN_IN_ENABLED && GoogleSigninButton && <View style={{ height: 58, borderRadius: 29, overflow: 'hidden', backgroundColor: '#F2F3F7', alignItems: 'center', justifyContent: 'center' }}>
            {/* V29: Apple butonuyla aynı kapsül geometri — overflow:hidden + borderRadius:29 resmî butonun
                kare köşelerini kırpar; buton kapsayıcıyı doldurur, ayrı kare kutu/taşan köşe görünmez. */}
            <GoogleSigninButton size={GoogleSigninButton.Size.Wide} color={GoogleSigninButton.Color.Light} disabled={busy} style={{ width: '100%', height: 58 }} onPress={() => void signInWithProvider('google')} />
          </View>}
          <Pressable accessibilityRole="button" onPress={() => setEmailOpen(true)} style={({ pressed }) => ({ height: 58, borderRadius: 29, backgroundColor: '#F2F3F7', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', opacity: pressed ? .78 : 1 })}>
            <Feather name="mail" size={25} color="#8D8D92" style={{ position: 'absolute', left: 24 }} />
            <Text style={{ color: '#111113', fontFamily: fonts.sansMedium, fontSize: 18 }}>{l('E-posta ile devam et', 'Continue with email')}</Text>
          </Pressable>
        </View>

        <Text style={{ color: '#6B6B70', fontFamily: fonts.sansRegular, fontSize: 14, lineHeight: 20, marginTop: 34 }}>
          {l('Devam ederek ', 'By continuing, you agree to our ')}<Text onPress={() => void Linking.openURL(`${API_URL}/terms`)} style={{ color: '#5138EE', fontFamily: fonts.sansBold }}>{l('Koşullarımızı', 'Terms')}</Text>{l(' kabul ediyor ve ', ' and confirm that you have read our ')}<Text onPress={() => void Linking.openURL(`${API_URL}/privacy`)} style={{ color: '#5138EE', fontFamily: fonts.sansBold }}>{l('Gizlilik Politikamızı', 'Privacy Policy')}</Text>{l(' okuduğunu onaylıyorsun.', '.')}
        </Text>
        <Pressable onPress={onClose} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: space.lg }}><Text style={{ color: '#111113', fontFamily: fonts.sansSemibold, fontSize: 15 }}>{l('Giriş yapmadan devam et', 'Continue without signing in')}</Text></Pressable>
      </> : <View style={{ backgroundColor: '#FFFFFF' }}>
        {isEntry && <View style={{ flexDirection: 'row', backgroundColor: '#F2F3F7', borderRadius: radius.pill, padding: 4, marginBottom: space.lg }}>
          {(['login', 'signup'] as const).map((entryMode) => <Pressable key={entryMode} onPress={() => setMode(entryMode)} style={{ flex: 1, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: mode === entryMode ? '#FFFFFF' : 'transparent', ...(mode === entryMode ? shadow.card : {}) }}><T variant="caption" color={mode === entryMode ? palette.accent : palette.inkMuted}>{entryMode === 'login' ? l('GİRİŞ YAP', 'SIGN IN') : l('HESAP OLUŞTUR', 'CREATE ACCOUNT')}</T></Pressable>)}
        </View>}

        {mode !== 'reset' && mode !== 'verify' && <Field label={l('E-posta adresi', 'Email address')} autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} placeholder={l('ornek@eposta.com', 'name@example.com')} />}
        {mode !== 'forgot' && mode !== 'verify' && <Field label={l('Şifre', 'Password')} secureTextEntry={!showPassword} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChangeText={setPassword} placeholder={l('En az 10 karakter', 'At least 10 characters')} right={showPasswordToggle} />}
        {mode === 'signup' && <><Field label={l('Şifreyi tekrar yazın', 'Confirm password')} secureTextEntry={!showPassword} autoComplete="new-password" value={passwordAgain} onChangeText={setPasswordAgain} placeholder={l('Şifrenizi tekrar yazın', 'Enter your password again')} /><T variant="footnote" color={passwordStrong ? palette.success : palette.inkMuted} style={{ marginTop: -space.xs, marginBottom: space.md }}>{passwordStrong ? l('Güçlü parola koşulları tamam', 'Strong password requirements met') : l('10+ karakter · en az 1 harf · en az 1 rakam', '10+ characters · at least 1 letter · at least 1 number')}</T><Pressable onPress={() => setTermsAccepted((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.lg }}><View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: termsAccepted ? palette.accent : palette.hairline, backgroundColor: termsAccepted ? palette.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{termsAccepted && <Feather name="check" size={14} color="#FFF" />}</View><Text style={{ flex: 1, color: palette.inkMuted, fontFamily: fonts.sansRegular, fontSize: 13, lineHeight: 18 }}><Text onPress={() => void Linking.openURL(`${API_URL}/terms`)} style={{ color: palette.accent, fontFamily: fonts.sansBold }}>{l('Kullanım Koşulları', 'Terms of Use')}</Text>{l(' ve ', ' and ')}<Text onPress={() => void Linking.openURL(`${API_URL}/privacy`)} style={{ color: palette.accent, fontFamily: fonts.sansBold }}>{l('Gizlilik Politikası', 'Privacy Policy')}</Text>{l('’nı kabul ediyorum.', '.')}</Text></Pressable></>}

        {mode === 'login' && PASSWORD_RESET_ENABLED && <Pressable onPress={() => setMode('forgot')} style={{ alignSelf: 'flex-end', marginTop: -space.sm, marginBottom: space.md }}><T variant="caption" color={palette.accent}>{l('ŞİFREMİ UNUTTUM?', 'FORGOT PASSWORD?')}</T></Pressable>}
        <Button variant="black" title={submitTitle} icon="arrow-right" onPress={submit} disabled={submitDisabled} loading={busy && !isEntry} />

        <View style={{ marginTop: space.md, gap: space.sm, alignItems: 'center' }}>
          {mode === 'verify' && <Pressable onPress={resendVerification}><T variant="footnote" color={palette.accent}>{l('Doğrulama bağlantısını tekrar gönder', 'Resend verification link')}</T></Pressable>}
          {(mode === 'forgot' || mode === 'reset' || mode === 'verify') && <Pressable onPress={returnToChooser}><T variant="footnote" color={palette.accent}>{l('Giriş seçeneklerine dön', 'Back to sign-in options')}</T></Pressable>}
          {isEntry && <Pressable onPress={returnToChooser} style={{ minHeight: 44, justifyContent: 'center' }}><T variant="footnote" color={palette.accent}>{l('Diğer giriş yöntemleri', 'Other sign-in methods')}</T></Pressable>}
        </View>
      </View>}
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
  // Apple "E-postamı Gizle" adresinde @ öncesi rastgele bir dizedir — isim yerine
  // düzgün bir etiket, e-posta satırında da ham relay adresi yerine açıklama gösterilir.
  const memberFallback = l('Vitrivo Üyesi', 'Vitrivo Member');
  const displayName = accountDisplayName(email, memberFallback);
  const emailHidden = isPrivateRelayEmail(email);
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
  return <Shell><View style={s.flex}><TopBar credits={credits} onCredits={onBuyCredits} /><ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: space.md, paddingBottom: 120 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    <View style={{ alignItems: 'center', marginBottom: space.lg }}>
      <View style={{ width: 82, height: 82, borderRadius: radius.pill, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: palette.surface, ...shadow.card }}><T variant="title" color={palette.accent}>{displayName.trim()[0]?.toUpperCase() ?? 'V'}</T><View style={{ position: 'absolute', right: 0, bottom: 2, width: 24, height: 24, borderRadius: 12, backgroundColor: palette.accent, borderWidth: 3, borderColor: palette.surface, alignItems: 'center', justifyContent: 'center' }}><Feather name="check" size={11} color="#FFF" /></View></View>
      <View style={{ marginTop: space.sm, backgroundColor: palette.accentSoft, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 4 }}><T variant="caption" color={palette.accent}>{l('VITRIVO ATÖLYE ÜYESİ', 'VITRIVO ATELIER MEMBER')}</T></View>
      <T variant="title" center style={{ marginTop: space.xs }}>{displayName}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
        {emailHidden ? <Feather name="shield" size={12} color={palette.inkMuted} /> : null}
        <T variant="footnote" color={palette.inkMuted} center>{emailHidden ? l('E-postan Apple ile gizli', 'Email hidden with Apple') : email}</T>
      </View>
    </View>

    <Card style={{ marginBottom: space.lg, backgroundColor: palette.surface, padding: space.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><View><T variant="caption" color={palette.accent}>{l('MEVCUT BAKİYE', 'CURRENT BALANCE')}</T><View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 2 }}><T variant="display">{credits}</T><T variant="body" color={palette.inkMuted}> {l('Kredi', 'Credits')}</T></View></View><View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Feather name="zap" size={22} color={palette.accent} /></View></View>
      <Button variant="primary" icon="plus-circle" title={l('Kredi Satın Al', 'Buy Credits')} onPress={onBuyCredits} style={{ marginTop: space.md }} />
    </Card>

    <SectionGroup header={l('Hesap ve Güvenlik', 'Account & Security')}>
      <ListRow icon="mail" label={l('E-posta ve giriş yöntemleri', 'Email & sign-in methods')} value={providers.map((p) => p === 'apple' ? 'Apple' : 'Google').join(' · ') || l('E-posta', 'Email')} last />
    </SectionGroup>

    <SectionGroup header={l('Tercihler', 'Preferences')}>
      <ListRow icon="globe" label={l('Uygulama Dili', 'App Language')} value={appLanguage === 'tr' ? 'Türkçe' : 'English'} onPress={() => Alert.alert(l('Uygulama dili', 'App language'), l('Kullanmak istediğiniz dili seçin.', 'Choose the language you want to use.'), [{ text: 'Türkçe', onPress: () => void setAppLanguage('tr') }, { text: 'English', onPress: () => void setAppLanguage('en') }, { text: l('Vazgeç', 'Cancel'), style: 'cancel' }])} />
      <ListRow icon="info" label={l('Uygulama Sürümü', 'App Version')} value={`${Application.nativeApplicationVersion ?? '1.0.0'}${Application.nativeBuildVersion ? ` (${Application.nativeBuildVersion})` : ''}`} last />
    </SectionGroup>

    <SectionGroup header={l('Kredi hareketleri', 'Credit activity')} collapsible defaultCollapsed count={creditHistory.length}>
      {creditHistory.length === 0 ? (
        <ListRow icon="clock" label={l('Henüz hareket yok', 'No activity yet')} last />
      ) : creditHistory.slice(0, 20).map((item, i, arr) => {
        const n = Math.abs(item.amount);
        const label = item.type === 'spend' ? l(`${n} kredi kullanıldı`, `${n} credits used`)
          : item.type === 'refund' ? l(`${n} kredi iade edildi`, `${n} credits refunded`)
          : item.type === 'apple_refund' ? l(`${n} kredi geri alındı (Apple iadesi)`, `${n} credits reversed (Apple refund)`)
          : item.type === 'welcome' ? l(`${n} hoş geldin kredisi`, `${n} welcome credits`)
          : item.type === 'admin_grant' ? l(`${n} kredi eklendi`, `${n} credits added`)
          : l(`${n} kredi satın alındı`, `${n} credits purchased`);
        const icon = item.type === 'spend' ? 'minus-circle'
          : item.type === 'refund' || item.type === 'apple_refund' ? 'rotate-ccw'
          : item.type === 'welcome' ? 'gift' : 'plus-circle';
        return <ListRow key={item.id} icon={icon} label={label} value={formatLocalDate(item.created_at)} last={i === arr.length - 1} />;
      })}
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

export function GalleryScreen({ token, credits, onStudio, onTools, onAccount, onBuyCredits, onOpen }: { token: string; credits: number; onStudio: () => void; onTools: () => void; onAccount: () => void; onBuyCredits: () => void; onOpen: (job: GalleryJob) => void }) {
  const [jobs, setJobs] = useState<GalleryJob[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string>();
  const [filter, setFilter] = useState<'all' | 'created' | 'active'>('all');

  // Madde 6: ilk istekte 24 kayıt; cursor ile sayfalama.
  const fetchPage = useCallback((cursor?: string) => {
    const params = new URLSearchParams({ limit: '24' });
    if (cursor) params.set('cursor', cursor);
    return requestJSON<{ jobs: GalleryJob[]; next_cursor: string | null }>(`/api/images?${params.toString()}`, {}, token);
  }, [token]);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    fetchPage()
      .then((data) => { if (mounted) { setJobs(data.jobs); setNextCursor(data.next_cursor); setError(undefined); } })
      .catch((reason) => { if (mounted) setError(reason instanceof Error ? reason.message : l('Geçmiş alınamadı.', 'Could not load history.')); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [fetchPage]);

  const completed = jobs.filter((job) => job.status === 'completed' && job.final_url);
  const activeJobs = jobs.filter((job) => job.status === 'pending' || job.status === 'processing');
  const failedJobs = jobs.filter((job) => job.status === 'failed' || job.status === 'cancelled').slice(0, 3);
  const visibleCompleted = filter === 'active' ? [] : completed;
  // Madde 2: FlatList sanallaştırması yalnız ekranda görünen kartları mount eder,
  // bu yüzden RevealImage/thumbnail_url yalnız görünür hücrelerde çekilir. "Yeni Çekim"
  // fayansı, orijinal ScrollView davranışıyla aynı konumda kalsın diye grid'in son
  // hücresi olarak eklenir (ayrı bir footer satırı değil).
  type GalleryGridItem = { kind: 'job'; job: GalleryJob; index: number } | { kind: 'new-tile' };
  const gridData: GalleryGridItem[] = visibleCompleted.map((job, index) => ({ kind: 'job', job, index }));
  if (filter !== 'active') gridData.push({ kind: 'new-tile' });

  // Madde 6: yalnız işlenen bir iş varken ilk sayfayı kısa aralıkla tazele.
  useEffect(() => {
    if (activeJobs.length === 0) return;
    const timer = setInterval(() => {
      void fetchPage().then((data) => {
        setJobs((prev) => {
          const fresh = new Set(data.jobs.map((job) => job.id));
          return [...data.jobs, ...prev.filter((job) => !fresh.has(job.id))];
        });
      }).catch(() => undefined);
    }, 6_000);
    return () => clearInterval(timer);
  }, [activeJobs.length, fetchPage]);

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const data = await fetchPage(nextCursor);
      setJobs((prev) => [...prev, ...data.jobs.filter((job) => !prev.some((existing) => existing.id === job.id))]);
      setNextCursor(data.next_cursor);
    } catch { /* sessiz — buton tekrar denenebilir */ } finally { setLoadingMore(false); }
  }
  const listHeader = (
    <View>
      <T variant="caption" color={palette.accent}>{l('ATÖLYE ARŞİVİ', 'ATELIER ARCHIVE')}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xs }}><T variant="display" style={{ flex: 1 }}>{l('Galeri & Çekimlerim', 'Gallery & Creations')}</T><View style={{ backgroundColor: palette.fill, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6 }}><T variant="caption">{completed.length} {l('Seç', 'Items')}</T></View></View>
      <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.sm, marginBottom: space.md }}>{l('Tamamlanan ve devam eden çalışmalarınız burada saklanır.', 'Your completed and active creations are kept here.')}</T>
      <View style={{ flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: palette.fill, borderRadius: radius.pill, padding: 4, marginBottom: space.lg }}>{([{ id: 'all', tr: 'Tümü', en: 'All' }, { id: 'created', tr: 'Üretilen', en: 'Created' }, { id: 'active', tr: 'Devam Eden', en: 'In Progress' }] as const).map((item) => <Pressable key={item.id} onPress={() => setFilter(item.id)} style={{ paddingHorizontal: space.md, minHeight: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: filter === item.id ? palette.accent : 'transparent' }}><T variant="caption" color={filter === item.id ? '#FFF' : palette.inkMuted}>{l(item.tr, item.en)}</T></Pressable>)}</View>
      {loading && jobs.length === 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
          {[0, 1, 2, 3].map((i) => <View key={i} style={{ width: '47.5%', aspectRatio: 1.05, borderRadius: radius.md, backgroundColor: palette.fill }} />)}
        </View>
      )}
      {error && !loading && (
        <Card style={{ marginBottom: space.md, alignItems: 'center', gap: space.sm }}>
          <T variant="footnote" color={palette.danger} center>{error}</T>
          <Button title={l('Tekrar Dene', 'Try Again')} variant="secondary" onPress={() => { setLoading(true); void fetchPage().then((data) => { setJobs(data.jobs); setNextCursor(data.next_cursor); setError(undefined); }).catch((reason) => setError(reason instanceof Error ? reason.message : l('Geçmiş alınamadı.', 'Could not load history.'))).finally(() => setLoading(false)); }} />
        </Card>
      )}
      {filter !== 'created' && activeJobs.map((job) => <Card key={job.id} style={{ marginBottom: space.md, backgroundColor: palette.accentSoft }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}><View style={{ width: 48, height: 48, borderRadius: radius.pill, backgroundColor: palette.surface, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={palette.accent} /></View><View style={{ flex: 1 }}><T variant="caption" color={palette.accent}>{l('İŞLENİYOR', 'PROCESSING')}</T><T variant="headline" style={{ marginTop: 2 }}>{l('Stüdyo Sahnesi Oluşturuluyor', 'Creating Studio Scene')}</T><T variant="footnote" color={palette.inkMuted}>{l('Tamamlandığında bildirim gönderilecek.', 'You will be notified when it is ready.')}</T></View><T variant="caption" color={palette.accent}>AI</T></View></Card>)}
      {filter === 'active' && failedJobs.length > 0 && <T variant="caption" color={palette.inkMuted} style={{ marginBottom: space.sm }}>{l('SON İŞLEMLER', 'RECENT JOBS')}</T>}
      {filter === 'active' && failedJobs.map((job) => <Card key={job.id} style={{ marginBottom: space.md }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}><View style={{ width: 48, height: 48, borderRadius: radius.pill, backgroundColor: palette.fill, alignItems: 'center', justifyContent: 'center' }}><Feather name={job.status === 'cancelled' ? 'x' : 'alert-circle'} size={20} color={palette.inkMuted} /></View><View style={{ flex: 1 }}><T variant="caption" color={palette.inkMuted}>{job.status === 'cancelled' ? l('İPTAL EDİLDİ', 'CANCELLED') : l('TAMAMLANAMADI', 'FAILED')}</T><T variant="footnote" color={palette.inkMuted}>{job.credit_refunded ? l('Kullanılan kredi otomatik iade edildi.', 'The used credit was automatically refunded.') : localizeErrorCode(job.error_code, job.error)}</T></View></View></Card>)}
      {!loading && filter === 'active' && activeJobs.length === 0 && <EmptyState icon="clock" title={l('Devam eden işleminiz bulunmuyor', 'No jobs in progress')} message={l('Yeni bir üretim başlattığınızda ilerlemesini burada takip edebilirsiniz.', 'When you start a new creation, you can follow its progress here.')} action={{ label: l('Stüdyoya Git', 'Go to Studio'), onPress: onStudio }} />}
      {!loading && filter !== 'active' && visibleCompleted.length === 0 && activeJobs.length === 0 && <EmptyState icon="image" title={l('İlk görselinizi oluşturun', 'Create your first image')} message={l('Profesyonel ürün görselleriniz burada görünecek.', 'Your professional product images will appear here.')} action={{ label: l('Stüdyoya Git', 'Go to Studio'), onPress: onStudio }} />}
    </View>
  );
  const listFooter = filter !== 'active' && nextCursor ? (
    <Button title={loadingMore ? l('Yükleniyor…', 'Loading…') : l('Daha Fazla Yükle', 'Load More')} variant="secondary" loading={loadingMore} onPress={() => void loadMore()} style={{ marginTop: space.lg }} />
  ) : null;
  return <Shell><View style={s.flex}><TopBar credits={credits} onCredits={onBuyCredits} />
    <FlatList
      data={gridData}
      numColumns={2}
      keyExtractor={(item) => item.kind === 'job' ? item.job.id : 'new-tile'}
      columnWrapperStyle={{ gap: space.md }}
      contentContainerStyle={{ paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: 120, gap: space.md }}
      ListHeaderComponent={listHeader}
      ListFooterComponent={listFooter}
      onEndReachedThreshold={0.4}
      onEndReached={() => { if (filter !== 'active') void loadMore(); }}
      renderItem={({ item }) => item.kind === 'new-tile' ? (
        <Pressable onPress={onStudio} style={{ flex: 1, aspectRatio: .78, borderRadius: radius.md, backgroundColor: palette.fill, borderWidth: 1, borderColor: palette.hairline, alignItems: 'center', justifyContent: 'center', gap: space.sm }}><View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center' }}><Feather name="camera" size={21} color="#FFF" /></View><T variant="callout">{l('Yeni Çekim', 'New Creation')}</T><T variant="caption" color={palette.inkMuted}>{l('Stüdyoyu Başlat', 'Open Studio')}</T></Pressable>
      ) : (
        <StaggerItem index={item.index % 6} style={{ flex: 1 }}>
          <Pressable onPress={() => onOpen(item.job)} style={{ borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: palette.hairline, backgroundColor: palette.surface }}>
            <RevealImage uri={item.job.thumbnail_url ?? item.job.final_url!} style={{ width: '100%', aspectRatio: item.index % 3 === 1 ? .88 : 1.05, backgroundColor: palette.fill }} />
            <View style={{ padding: space.sm }}>
              <T variant="caption" color={palette.ink}>{galleryJobTitle(item.job)}</T>
              <T variant="caption" color={palette.inkFaint}>{formatLocalDate(item.job.created_at)}</T>
            </View>
          </Pressable>
        </StaggerItem>
      )}
    /><BottomNav active="gallery" onStudio={onStudio} onTools={onTools} onGallery={() => undefined} onAccount={onAccount} credits={credits} /></View></Shell>;
}

function galleryJobTitle(job: GalleryJob) {
  if (job.processing_mode === 'adjust') return l('Düzenlenmiş Görsel', 'Edited Image');
  if (job.processing_mode === 'watermark') return l('Filigranlı Görsel', 'Watermarked Image');
  if (job.processing_mode?.startsWith('export:')) return l('Boyutlandırılmış Görsel', 'Resized Image');
  return getScenes().find((item) => item.id === job.scene_id)?.title ?? l('Ürün Görseli', 'Product Image');
}

export function CreditStoreScreen({ token, userId, credits, onBalance, onBack }: { token: string; userId: string; credits: number; onBalance: (balance: number) => void; onBack: () => void }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState<string>();
  const [storeError, setStoreError] = useState<string>();
  const [iap, setIap] = useState<typeof import('expo-iap')>();
  const [selectedProduct, setSelectedProduct] = useState<string>(CREDIT_PRODUCT_IDS[1]);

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
    <View style={{ height: 116, borderRadius: radius.lg, overflow: 'hidden', marginBottom: space.lg, backgroundColor: palette.accent }}><Image source={require('./assets/scenes/stitch-home-4.jpg')} style={{ width: '100%', height: '100%', opacity: .5 }} resizeMode="cover" /><View style={{ position: 'absolute', inset: 0, padding: space.lg, justifyContent: 'center' }}><T variant="caption" color="#E2DFFF">{l('LÜKS ÇEKİM STÜDYOSU', 'LUXURY PHOTO STUDIO')}</T><T variant="headline" color="#FFF" style={{ marginTop: 4 }}>{l('Tek Dokunuşla Hazır Çekimler', 'Studio Results in One Tap')}</T><T variant="footnote" color="rgba(255,255,255,.78)" style={{ marginTop: 3 }}>{l('Krediler yalnızca tamamlanan işlemlerde kullanılır.', 'Credits are spent only on completed jobs.')}</T></View></View>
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
    <Card style={{ marginTop: space.xl, backgroundColor: palette.fill, borderColor: 'transparent' }}><T variant="headline">{l('Kredi kullanım rehberi', 'Credit guide')}</T><T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.sm }}>{l('Arka Planı Kaldır (saf beyaz fon): 1 kredi', 'Remove Background (pure white): 1 credit')}</T><T variant="footnote" color={palette.inkMuted}>{l('Profesyonel yeniden çekim: 3 kredi', 'Professional reshoot: 3 credits')}</T><T variant="footnote" color={palette.inkMuted}>{l('3 görsellik satış paketi: 5 kredi', '3-image sales pack: 5 credits')}</T></Card>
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

export function Processing({ message, onCancel, onHome, imageUri }: { message?: string; onCancel?: () => void; onHome?: () => void; imageUri?: string }) {
  return <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }}><StatusBar style="dark" />
    <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: space.xl, paddingTop: space.xl, paddingBottom: space.xxl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.lg }}>
        <Pressable onPress={onHome} disabled={!onHome} accessibilityRole="button" accessibilityLabel={l('Ana sayfaya dön', 'Return home')} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: palette.surface, alignItems: 'center', justifyContent: 'center' }}><Feather name="x" size={18} color={palette.ink} /></Pressable>
        <T variant="headline">{l('Görsel hazırlanıyor', 'Preparing your image')}</T>
        <View style={{ width: 38 }} />
      </View>

      <Card style={{ alignItems: 'center', padding: space.lg, marginBottom: space.lg }}>
        <View style={{ width: '100%', aspectRatio: 1, maxHeight: 310, borderRadius: radius.md, backgroundColor: palette.fill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          {imageUri ? <Image source={{ uri: imageUri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <ActivityIndicator size="large" color={palette.accent} />}
          <ScanLine />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.lg }}>
          <ActivityIndicator size="small" color={palette.accent} />
          <T variant="callout" color={palette.accent}>{message ?? l('İşleniyor…', 'Processing…')}</T>
        </View>
      </Card>

      <Card style={{ flexDirection: 'row', gap: space.md, backgroundColor: palette.accentSoft, borderColor: 'transparent', marginBottom: space.lg }}>
        <Feather name="bell" size={20} color={palette.accent} />
        <T variant="footnote" color={palette.inkMuted} style={{ flex: 1 }}>{l(
          'Görseliniz özenle hazırlanıyor. Yüksek kaliteli sonuçlar genellikle yaklaşık bir dakika sürebilir. Uygulamadan ayrılsanız bile işlem güvenli şekilde devam eder; tamamlandığında size bildireceğiz.',
          'Your image is being carefully prepared. High-quality results can take about a minute. You may leave the app while processing continues securely; we’ll notify you when it’s ready.',
        )}</T>
      </Card>

      {onHome && <Button title={l('Ana Sayfaya Dön', 'Return Home')} icon="home" onPress={onHome} />}
      {onCancel && <Pressable onPress={onCancel} hitSlop={8} style={{ alignSelf: 'center', padding: space.md }}><T variant="footnote" color={palette.danger}>{l('İşlemi İptal Et ve Krediyi İade Et', 'Cancel Job & Refund Credit')}</T></Pressable>}
    </ScrollView>
  </SafeAreaView>;
}
