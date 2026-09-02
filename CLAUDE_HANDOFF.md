# Vitrivo — devir notu (2026-09-01, akşam güncelleme)

## Proje
- Repo: `C:\Users\Hakan KUVAN\Documents\ChatGPT\developer-ios` · GitHub `hknkuvan/vitrivo` / `main`
- **Son commit: `ee985c6`** (mobil tasarım geçişi)
- Canlı API: `https://vitrivo-api.onrender.com` · Render servis `srv-daal582d0e5s73de5f00`
- Expo: `@hakankuvan1/vitrivo` · EAS project `e9ca5e8b-2822-4992-bff0-84a261e0ef1f`
- Bundle: `com.hakankuvan.vitrivo` · ASC app id `6807395380` · Team `PGF7YFS63A` (Individual)
- Apple ID: `hakankuvan@hotmail.com` (EAS'te `hakankuvan148@gmail.com` önbellekte kalmıştı; build sırasında hotmail ile giriş yapıldı)

## Bu oturumda yapılanlar
- **EAS build #1** (`968c0717-...`) alındı, TestFlight'a submit edildi, sertifika + provisioning + App Store Connect API key (APP_MANAGER) kuruldu.
- Backend düzeltmeleri (canlıda, `main`'e push, Render otomatik deploy etti):
  - `REQUIRE_EMAIL_VERIFICATION` env (default **false**): e-posta kaydı anında oturum açıyor. Resend doğrulanmış domain hazır olunca `true` yap.
  - Apple identity doğrulaması `APPLE_CLIENT_ID` yoksa `APPLE_BUNDLE_ID`'ye düşüyor → **Apple ile giriş Render config'siz çalışıyor** (kullanıcı TestFlight'ta test etti, çalıştı).
  - `forgot-password` / e-posta doğrulama artık Resend hatasında 500 vermiyor (loglayıp yutuyor).
  - Google butonu env yoksa gizli (`GOOGLE_SIGN_IN_ENABLED`).
  - API testleri 36/36, build/typecheck yeşil.
- **EAS build #2** (`bLpKv0uP...ipa`) alındı + `eas submit` ile App Store Connect'e yüklendi, sürümde göründü. (Google butonu gizli, eski mor tasarım.)
- **Mobil tasarım geçişi (`ee985c6`)** — henüz build alınmadı:
  - Palet: cıvık mor `#712AE2` → sakin arduvaz `#4B4A63`; pembe zemin → nötr `#FBFAF8`
  - Butonlar: `borderRadius 99` → 12-14; yükseklik kısaldı
  - ✦ parıltı glifleri kaldırıldı (marka, kredi çipi, nav, processing, result meta)
  - Display/başlık punto küçültüldü; alt-nav aktif vurgu düzeltildi

## Sıradaki iş — Photoroom düzeninde ekran ekran tasarım (YENİ OTURUM)
**Referans:** kullanıcı 15 Photoroom onboarding+editör ekranı attı. Hedef: aynı düzen, Vitrivo içeriği.
**Foundation hazır (commit'li):**
- `apps/mobile/theme.ts` — tüm token'lar (palette/space/radius/type/shadow/layout)
- `apps/mobile/ui.tsx` — 18 bileşen (Screen, ScreenHeader, ProgressBar, Button, IconButton, Option, Field, Card, SectionGroup/ListRow, ToolTile, PlanCard, EmptyState, ScanLine, SegmentedControl, TabBar, T). Typecheck temiz, `App.tsx`'e HENÜZ bağlı değil.
- `DESIGN_PLAN.md` (repo kökü) — 15 ekranın Vitrivo'ya birebir eşlenmesi + uygulama sırası.

**Yapılacak (DESIGN_PLAN.md sırasıyla):** `App.tsx`'i ui.tsx bileşenlerine geçir, ekran ekran:
1. AuthScreen (pilot) 2. Onboarding (yeni `onboarding` state) 3. account (grouped list) 4. result (editör) 5. processing (ScanLine) + yeni `cutout-ready` 6. credits→paywall (PlanCard) 7. upload/Ana sayfa + gallery + yeni Araçlar sekmesi 8. scene/scan/package/perspective 9. BottomNav→TabBar (3→4 sekme) 10. eski `const C` paletini kaldır.
- İş mantığı (auth, job polling, IAP, state machine) KORUNACAK — sadece sunum.
- Her ekrandan sonra `npm run typecheck`. Codex `App.tsx`'i epey cilaladı — sıfırdan değil, ui.tsx'e taşıma.
- Sonra: yeni EAS build #3 → TestFlight → screenshot → App Store.

## Ertelenen (1.0 sonrası)
- TR/EN i18n eksik string'ler, custom scene prompt, push notification, Sentry.

## App Store 1.0 — kalan (kullanıcı yapacak, ASC web)
`STORE_SUBMISSION.md` içinde hazır metinler var:
- Build'i 1.0 sürümüne bağla · App Privacy formu · metadata (TR birincil + EN) · 5 screenshot (6.9" + 6.5")
- 3 IAP'yi (`credits.10/30/100`) sürüme ekle + review screenshot (kredi mağazası ekranı)
- App Review demo hesabı (Sign-In Required) · Age rating 4+ · Kategori Photo&Video / Business
- Availability: TR + ABD (AB/DSA bitmediyse AB çıkar)
- **KARAR BEKLİYOR:** 1.0'ı mevcut (eski) tasarımla mı gönderelim, yoksa yeni tasarım + build #3 sonrası mı?

## Açık uçlar
- `hakankuvan148@gmail.com` eski test kaydı DB'de duruyor, şifresi bilinmiyor. Supabase panelinden `app_users`'tan silinebilir (DB CLI/script erişimi bu ortamda engelli).
- Google ile giriş 1.1'e ertelendi. Kurulum: Google Cloud projesi → OAuth consent (publish) → iOS + Web client ID → `eas.json` env + `GOOGLE_IOS_URL_SCHEME` + Render `GOOGLE_CLIENT_IDS` + yeni build.
- Render env panel/CLI erişimi yok; env değişikliği kullanıcı elle yapıyor. `render.yaml` blueprint uygulanmıyor (servis manuel yönetiliyor).

## Güvenlik / dosya notları
- Geçmişte sohbette API anahtarları paylaşıldı — koda/loga yazma, sadece Render env, mümkünse rotate et.
- `apps/api/scripts/qa-cost-test.ts` kullanıcının; artık `.gitignore`'da. Silme.
- Untracked ikon adayları (`icon-candidate-v3*`, `icon-source-v2`) — dokunma.
- Önce `git status --short`, kullanıcı değişikliklerini koru.
- Kullanıcı tercihi: onay isteme, kısa yanıt, Türkçe.

## Hızlı doğrulama
```powershell
npm test --workspace apps/api ; npm run build --workspace apps/api
cd apps/mobile ; npm run typecheck ; npx expo-doctor
```
Yeni build: `cd apps/mobile ; npm exec --yes --package=eas-cli@23.2.0 -- eas build --platform ios --profile production`
