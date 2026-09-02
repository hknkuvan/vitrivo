import { StyleSheet } from 'react-native';

// Eski sunum katmanının kalan parçaları. Yalnızca Shell / TopBar / BottomNav
// (legacyUi.tsx) ve LaunchScreen (screens.tsx) bu stilleri kullanır.
// Üretim akışı ekranları artık ui.tsx + theme.ts token'larına taşındı.
export const C = { bg: '#FBFAF8', white: '#FFFFFF', low: '#F3F1ED', high: '#E6E3DD', ink: '#20201E', muted: '#6C6963', line: '#CEC9C1', purple: '#4B4A63', purpleSoft: '#ECEAF0', green: '#1F7A5C', greenSoft: '#E6F1EB' };

export const s = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: C.white },
  pressed: { opacity: .86, transform: [{ scale: .99 }] },

  // LaunchScreen
  launch: { flex: 1, backgroundColor: '#FBFAF8', alignItems: 'center', justifyContent: 'center' },
  launchBrand: { alignItems: 'center' },
  launchMark: { width: 190, height: 190, marginBottom: -16 },
  launchWordmark: { color: '#20201E', fontFamily: 'Manrope_700Bold', fontSize: 18, letterSpacing: 5 },
  launchTagline: { color: '#6C6963', fontFamily: 'Manrope_600SemiBold', fontSize: 10, letterSpacing: .5, marginTop: 9 },

  // TopBar
  topbar: { minHeight: 58, paddingHorizontal: 20, backgroundColor: C.bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.high },
  side: { width: 105 },
  sideRight: { alignItems: 'flex-end' },
  topTitle: { position: 'absolute', left: 120, right: 120, textAlign: 'center', fontFamily: 'PlusJakartaSans_700Bold', fontSize: 17, color: C.ink },
  topBrand: { fontFamily: 'Manrope_700Bold', fontSize: 10, letterSpacing: 1.2 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  arrow: { fontSize: 25, lineHeight: 25 },
  backText: { fontFamily: 'Manrope_600SemiBold', fontSize: 13 },
  credit: { backgroundColor: C.purpleSoft, borderRadius: 99, paddingVertical: 7, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 5 },
  creditText: { fontFamily: 'Manrope_700Bold', color: C.purple, fontSize: 11 },
  topAction: { borderWidth: 1, borderColor: C.high, backgroundColor: C.white, borderRadius: 99, paddingHorizontal: 11, paddingVertical: 7 },
  rightText: { fontFamily: 'Manrope_700Bold', fontSize: 9, color: C.purple, letterSpacing: .8 },

  // BottomNav
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 7, backgroundColor: C.bg, borderTopWidth: StyleSheet.hairlineWidth, borderColor: C.high, flexDirection: 'row' },
  nav: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  navIconWrap: { width: 38, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  navIndicator: { ...StyleSheet.absoluteFillObject, borderRadius: 10, backgroundColor: C.purpleSoft },
  navText: { fontFamily: 'Manrope_600SemiBold', color: C.muted, fontSize: 9, marginTop: 2 },
  navTextActive: { fontFamily: 'Manrope_700Bold', color: C.purple, fontSize: 9, marginTop: 2 },
});
