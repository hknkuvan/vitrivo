// Vitrivo Editorial Studio design system.
// Kural: bu dosyanın dışında ham renk/spacing/radius yazma. Her ekran bu token'ları kullanır.

export const palette = {
  bg: '#FAF9F6',
  surface: '#FFFFFF',
  fill: '#F4F2ED',
  fillActive: '#EAE7EB',
  hairline: '#E4E2DC',
  ink: '#18181B',
  inkMuted: '#52525B',
  inkFaint: '#71717A',
  accent: '#2E1065',
  accentSoft: '#EEE7FA',
  accentInk: '#4B2A82',
  onAccent: '#FFFFFF',
  black: '#17131C',
  onBlack: '#FFFFFF',
  success: '#1F9D63',
  danger: '#E0362C',
  // Editör / paywall degrade başlığı
  gradientTop: '#170040',
  gradientBottom: '#3B176F',
  // Ana sayfa sıcak başlık degrade (opsiyonel, Photoroom cream)
  warmTop: '#F3E9D6',
  warmBottom: '#FFFFFF',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 40 } as const;

export const radius = { sm: 8, md: 16, lg: 24, xl: 32, pill: 999 } as const;

// Tek tipografi ailesi: Hanken Grotesk. Küçük boyutlarda yüksek okunurluk ve net
// Türkçe diakritikleri (ğ, ş, İ, ı, ç). Eski "serif*" anahtarları geriye dönük
// uyumluluk için duruyor; hepsi Hanken ağırlıklarına işaret eder.
export const fonts = {
  serifRegular: 'HankenGrotesk_500Medium',
  serifMedium: 'HankenGrotesk_600SemiBold',
  serifSemibold: 'HankenGrotesk_700Bold',
  sansRegular: 'HankenGrotesk_400Regular',
  sansMedium: 'HankenGrotesk_500Medium',
  sansSemibold: 'HankenGrotesk_600SemiBold',
  sansBold: 'HankenGrotesk_700Bold',
} as const;

// Tipografi ölçeği — tek grotesk aile, telefon ekranı için ayarlı hiyerarşi.
export const type = {
  display: { fontFamily: fonts.sansBold, fontSize: 30, lineHeight: 36, letterSpacing: -0.4 },
  title: { fontFamily: fonts.sansBold, fontSize: 25, lineHeight: 31, letterSpacing: -0.3 },
  headline: { fontFamily: fonts.sansSemibold, fontSize: 17, lineHeight: 23, letterSpacing: -0.2 },
  body: { fontFamily: fonts.sansRegular, fontSize: 15, lineHeight: 22, letterSpacing: -0.1 },
  callout: { fontFamily: fonts.sansSemibold, fontSize: 14, lineHeight: 18, letterSpacing: 0.1 },
  footnote: { fontFamily: fonts.sansRegular, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.sansBold, fontSize: 11, lineHeight: 14, letterSpacing: 0.5 },
} as const;

// Tek yumuşak gölge — kart yükseltmesi için. Hairline VEYA shadow, ikisi bir arada değil.
export const shadow = {
  card: {
    shadowColor: '#2E1065',
    shadowOpacity: 0.07,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 7 },
    elevation: 3,
  },
} as const;

export const layout = {
  screenPadding: 20,
  tabBarHeight: 64,
  buttonHeight: 52,
  fieldHeight: 48,
  optionHeight: 58,
} as const;
