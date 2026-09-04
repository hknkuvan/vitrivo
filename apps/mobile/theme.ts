// Vitrivo Editorial Studio design system.
// Kural: bu dosyanın dışında ham renk/spacing/radius yazma. Her ekran bu token'ları kullanır.

export const palette = {
  bg: '#FBF8FC',
  surface: '#FFFFFF',
  fill: '#F4F1F6',
  fillActive: '#EAE7ED',
  hairline: '#E7E1EA',
  ink: '#170A2B',
  inkMuted: '#5D5863',
  inkFaint: '#918A98',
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

export const radius = { sm: 10, md: 16, lg: 24, pill: 999 } as const;

// Yerleşik iOS Georgia + sistem sans; ağdan font indirilmez, açılış gecikmez.
export const type = {
  display: { fontFamily: 'Georgia', fontSize: 30, lineHeight: 37, fontWeight: '600' as const, letterSpacing: -0.5 },
  title: { fontFamily: 'Georgia', fontSize: 23, lineHeight: 29, fontWeight: '600' as const, letterSpacing: -0.3 },
  headline: { fontFamily: 'Georgia', fontSize: 18, lineHeight: 23, fontWeight: '600' as const },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '400' as const },
  callout: { fontSize: 15, lineHeight: 20, fontWeight: '600' as const, letterSpacing: 0.1 },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  caption: { fontSize: 11, lineHeight: 14, fontWeight: '600' as const, letterSpacing: 0.4 },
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
  screenPadding: space.xl, // 24 — Photoroom yatay kenar boşluğu
  tabBarHeight: 60,
  buttonHeight: 54,
  fieldHeight: 52,
  optionHeight: 58,
} as const;
