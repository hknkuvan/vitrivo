import { StyleSheet } from 'react-native';
import { fonts, palette } from './theme';

// Kalıcı uygulama çerçevesi (Shell / TopBar / BottomNav — legacyUi.tsx) ve
// LaunchScreen (screens.tsx) bu stilleri kullanır. Renkler artık theme.ts
// token'larından gelir; içerik ekranlarıyla aynı beyaz/mor sistem.
export const C = {
  bg: palette.bg,
  white: palette.surface,
  low: palette.fill,
  high: palette.hairline,
  ink: palette.ink,
  muted: palette.inkMuted,
  line: palette.hairline,
  purple: palette.accent,
  purpleSoft: palette.accentSoft,
  green: palette.success,
  greenSoft: '#E6F1EB',
};

export const s = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: C.bg },
  pressed: { opacity: .86, transform: [{ scale: .99 }] },

  // LaunchScreen — native splash ile aynı sıcak açık yüzey.
  launch: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  launchBrand: { alignItems: 'center' },
  launchMark: { width: 170, height: 170, marginBottom: 24, borderRadius: 28 },
  launchWordmark: { color: C.ink, fontFamily: fonts.serifMedium, fontSize: 42, lineHeight: 50, letterSpacing: -.6 },
  launchTagline: { color: C.muted, fontFamily: fonts.sansSemibold, fontSize: 11, letterSpacing: 1.15, marginTop: 12, textTransform: 'uppercase', textAlign: 'center' },

  // TopBar
  topbar: { minHeight: 64, paddingHorizontal: 20, backgroundColor: C.bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(46,16,101,0.06)' },
  side: { width: 105 },
  sideRight: { alignItems: 'flex-end' },
  topTitle: { position: 'absolute', left: 112, right: 112, textAlign: 'center', fontFamily: fonts.serifSemibold, fontSize: 18, lineHeight: 24, color: C.ink },
  topBrand: { fontFamily: fonts.serifSemibold, fontSize: 20, lineHeight: 26, letterSpacing: -.2, color: C.purple },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  arrow: { fontSize: 25, lineHeight: 25, color: C.ink },
  backText: { fontFamily: fonts.sansSemibold, fontSize: 13, color: C.ink },
  credit: { minHeight: 36, backgroundColor: C.low, borderRadius: 99, paddingVertical: 7, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 5 },
  creditText: { fontFamily: fonts.sansBold, color: C.purple, fontSize: 11 },
  topAction: { borderWidth: 1, borderColor: C.high, backgroundColor: C.white, borderRadius: 99, paddingHorizontal: 11, paddingVertical: 7 },
  rightText: { fontFamily: fonts.sansBold, fontSize: 9, color: C.purple, letterSpacing: .8 },

  // BottomNav
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 8, paddingTop: 8, backgroundColor: 'rgba(250,249,246,0.98)', borderTopWidth: StyleSheet.hairlineWidth, borderColor: C.high, flexDirection: 'row' },
  nav: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  navIconWrap: { width: 38, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  navIndicator: { ...StyleSheet.absoluteFillObject, borderRadius: 14, backgroundColor: C.purpleSoft, opacity: .7 },
  navText: { fontFamily: fonts.sansSemibold, color: C.muted, fontSize: 10, marginTop: 2 },
  navTextActive: { fontFamily: fonts.sansBold, color: C.purple, fontSize: 10, marginTop: 2 },
});
