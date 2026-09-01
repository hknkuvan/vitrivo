// Vitrivo tasarım sistemi — Photoroom benzeri, disiplinli token seti.
// Kural: bu dosyanın dışında ham renk/spacing/radius yazma. Her ekran bu token'ları kullanır.

export const palette = {
  // Nötr zemin — Photoroom saf beyaz kullanıyor, biz de öyle.
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  fill: '#F1F1F4', // açık gri dolgu — pill butonlar, seçenekler, input
  fillActive: '#E7E7EC',
  hairline: '#E4E4E9',
  ink: '#0A0A0A', // başlıklar, birincil metin
  inkMuted: '#6E6E76', // alt metin
  inkFaint: '#A0A0A8', // placeholder, pasif
  // Tek aksan — Photoroom'un moru. Sadece birincil CTA, seçili durum, ilerleme.
  accent: '#5B4BFF',
  accentSoft: '#ECEAFF', // aksan tint zemin (seçili plan kartı, ikincil buton)
  accentInk: '#5B4BFF',
  onAccent: '#FFFFFF',
  black: '#0A0A0A', // Google butonu gibi siyah dolgu CTA
  onBlack: '#FFFFFF',
  success: '#1F9D63',
  danger: '#E0362C',
  // Editör / paywall degrade başlığı
  gradientTop: '#3B2E80',
  gradientBottom: '#6A5CD8',
  // Ana sayfa sıcak başlık degrade (opsiyonel, Photoroom cream)
  warmTop: '#F3E9D6',
  warmBottom: '#FFFFFF',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 40 } as const;

export const radius = { sm: 10, md: 14, lg: 20, pill: 999 } as const;

// 5 boyut. Sistem fontu (SF Pro) — özel font kullanma.
export const type = {
  display: { fontSize: 30, lineHeight: 36, fontWeight: '800' as const, letterSpacing: -0.5 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '800' as const, letterSpacing: -0.3 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '700' as const },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '400' as const },
  callout: { fontSize: 15, lineHeight: 20, fontWeight: '600' as const },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  caption: { fontSize: 11, lineHeight: 14, fontWeight: '600' as const, letterSpacing: 0.4 },
} as const;

// Tek yumuşak gölge — kart yükseltmesi için. Hairline VEYA shadow, ikisi bir arada değil.
export const shadow = {
  card: {
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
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
