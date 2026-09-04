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

export const fonts = {
  serifRegular: 'BodoniModa_400Regular',
  serifMedium: 'BodoniModa_500Medium',
  serifSemibold: 'BodoniModa_600SemiBold',
  sansRegular: 'HankenGrotesk_400Regular',
  sansMedium: 'HankenGrotesk_500Medium',
  sansSemibold: 'HankenGrotesk_600SemiBold',
  sansBold: 'HankenGrotesk_700Bold',
} as const;

// Stitch "Editorial Studio" tipografi ölçeği: Bodoni Moda + Hanken Grotesk.
export const type = {
  display: { fontFamily: fonts.serifSemibold, fontSize: 32, lineHeight: 38, letterSpacing: -0.32 },
  title: { fontFamily: fonts.serifMedium, fontSize: 28, lineHeight: 34, letterSpacing: -0.28 },
  headline: { fontFamily: fonts.serifSemibold, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: fonts.sansRegular, fontSize: 15, lineHeight: 21, letterSpacing: -0.08 },
  callout: { fontFamily: fonts.sansSemibold, fontSize: 14, lineHeight: 18, letterSpacing: 0.28 },
  footnote: { fontFamily: fonts.sansRegular, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.sansBold, fontSize: 11, lineHeight: 14, letterSpacing: 0.66 },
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
