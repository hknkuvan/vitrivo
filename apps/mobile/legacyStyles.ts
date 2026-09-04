import { StyleSheet } from 'react-native';
import { palette } from './theme';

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
  launch: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  launchBrand: { alignItems: 'center' },
  launchMark: { width: 142, height: 142, marginBottom: 6, borderRadius: 32 },
  launchWordmark: { color: C.ink, fontFamily: 'Georgia', fontWeight: '600', fontSize: 32, letterSpacing: -.5 },
  launchTagline: { color: C.muted, fontWeight: '600', fontSize: 11, letterSpacing: .8, marginTop: 10, textTransform: 'uppercase' },

  // TopBar
  topbar: { minHeight: 58, paddingHorizontal: 20, backgroundColor: C.bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.high },
  side: { width: 105 },
  sideRight: { alignItems: 'flex-end' },
  topTitle: { position: 'absolute', left: 120, right: 120, textAlign: 'center', fontWeight: '700', fontSize: 17, color: C.ink },
  topBrand: { fontFamily: 'Georgia', fontWeight: '600', fontSize: 20, letterSpacing: -.3, color: C.ink },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  arrow: { fontSize: 25, lineHeight: 25, color: C.ink },
  backText: { fontWeight: '600', fontSize: 13, color: C.ink },
  credit: { backgroundColor: C.purpleSoft, borderRadius: 99, paddingVertical: 7, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 5 },
  creditText: { fontWeight: '800', color: C.purple, fontSize: 11 },
  topAction: { borderWidth: 1, borderColor: C.high, backgroundColor: C.white, borderRadius: 99, paddingHorizontal: 11, paddingVertical: 7 },
  rightText: { fontWeight: '800', fontSize: 9, color: C.purple, letterSpacing: .8 },

  // BottomNav
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 7, backgroundColor: C.bg, borderTopWidth: StyleSheet.hairlineWidth, borderColor: C.high, flexDirection: 'row' },
  nav: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  navIconWrap: { width: 38, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  navIndicator: { ...StyleSheet.absoluteFillObject, borderRadius: 10, backgroundColor: C.purpleSoft },
  navText: { fontWeight: '600', color: C.muted, fontSize: 9, marginTop: 2 },
  navTextActive: { fontWeight: '800', color: C.purple, fontSize: 9, marginTop: 2 },
});
