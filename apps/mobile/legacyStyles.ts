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

  // Stitch: "Vitrivo - Splash & Brand Açılış" — 390pt iPhone kompozisyonu.
  launch: { flex: 1, width: '100%', backgroundColor: '#FBF8FC' },
  launchCanvas: { flex: 1, width: '100%', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, overflow: 'hidden' },
  launchGlowTop: { position: 'absolute', top: -90, left: 26, width: 338, height: 338, borderRadius: 169, backgroundColor: 'rgba(195,192,255,0.045)' },
  launchGlowBottom: { position: 'absolute', bottom: -136, left: -13, width: 416, height: 416, borderRadius: 208, backgroundColor: 'rgba(234,221,255,0.075)' },
  launchHeader: { width: '100%', minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 2 },
  launchLivePill: { minHeight: 28, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.82)', ...({ shadowColor: '#18181B', shadowOpacity: .035, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 1 } as const) },
  launchLiveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#5654A8' },
  launchMicroLabel: { color: '#494550', fontFamily: fonts.sansBold, fontSize: 9, lineHeight: 13, letterSpacing: 1.25 },
  launchSparklePill: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.68)' },
  launchSparkle: { color: '#5654A8', fontSize: 16, lineHeight: 18 },
  launchMain: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center', zIndex: 2, paddingTop: 2 },
  launchMarkArea: { width: 116, height: 122, alignItems: 'center', justifyContent: 'center', marginBottom: 13 },
  launchRingBase: { position: 'absolute', top: 2, width: 112, height: 112, borderRadius: 56, borderWidth: 1.5, borderColor: '#E4E1E6' },
  launchRingProgress: { position: 'absolute', top: 2, width: 112, height: 112, borderRadius: 56, borderWidth: 1.5, borderTopColor: '#170040', borderRightColor: '#170040', borderBottomColor: 'transparent', borderLeftColor: 'transparent' },
  launchMarkInner: { position: 'absolute', top: 12, width: 92, height: 92, borderRadius: 46, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(228,225,230,.75)', ...({ shadowColor: '#18181B', shadowOpacity: .08, shadowRadius: 9, shadowOffset: { width: 0, height: 4 }, elevation: 3 } as const) },
  launchMarkLetter: { color: '#170040', fontFamily: fonts.serifMedium, fontSize: 28, lineHeight: 34 },
  launchCalibrationPill: { position: 'absolute', bottom: 0, minHeight: 18, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 999, backgroundColor: '#170040', ...({ shadowColor: '#18181B', shadowOpacity: .12, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 2 } as const) },
  launchCalibrationText: { color: '#FFFFFF', fontFamily: fonts.sansBold, fontSize: 8, lineHeight: 12, letterSpacing: .8 },
  launchWordmark: { color: '#170040', fontFamily: fonts.serifSemibold, fontSize: 32, lineHeight: 38, letterSpacing: -.32, marginTop: 0 },
  launchTagline: { color: '#5654A8', fontFamily: fonts.serifRegular, fontStyle: 'italic', fontSize: 11, lineHeight: 16, letterSpacing: .75, marginTop: 1, textTransform: 'uppercase', textAlign: 'center' },
  launchSampleCard: { width: '100%', maxWidth: 350, marginTop: 30, padding: 16, borderRadius: 32, backgroundColor: 'rgba(255,255,255,0.92)', ...({ shadowColor: '#18181B', shadowOpacity: .045, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 } as const) },
  launchSampleFrame: { width: '100%', height: 176, borderRadius: 16, overflow: 'hidden', backgroundColor: '#F0EDF1' },
  launchImageShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 62 },
  launchSampleMeta: { position: 'absolute', left: 12, right: 12, bottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  launchSampleLabel: { flexShrink: 1, color: '#FFFFFF', fontFamily: fonts.sansBold, fontSize: 9, lineHeight: 12, letterSpacing: .45 },
  launchRenderedLabel: { color: 'rgba(255,255,255,.82)', fontFamily: fonts.serifRegular, fontStyle: 'italic', fontSize: 10, lineHeight: 13 },
  launchDescription: { color: '#494550', fontFamily: fonts.sansRegular, fontSize: 13, lineHeight: 18, textAlign: 'center', paddingHorizontal: 8, marginTop: 12 },
  launchFooter: { width: '100%', alignItems: 'center', gap: 13, zIndex: 2, paddingBottom: 2 },
  launchVersionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  launchVersionDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#A7A5FF' },
  launchVersionText: { flexShrink: 1, color: '#494550', fontFamily: fonts.sansSemibold, fontSize: 9, lineHeight: 13, textAlign: 'center' },
  launchLoadingTrack: { width: 128, height: 4, borderRadius: 999, overflow: 'hidden', backgroundColor: '#E4E1E6' },
  launchLoadingFill: { height: 4, borderRadius: 999, backgroundColor: '#170040' },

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
