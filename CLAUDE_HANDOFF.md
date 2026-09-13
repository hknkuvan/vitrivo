# Vitrivo — devir notu

## CURRENT TRUTH / GÜNCEL GERÇEK — 2026-09-13

- Repo `main`; canlı API yalnız Railway: `https://vitrivo-api-production.up.railway.app`.
- Aktif görsel runtime: OpenAI `gpt-image-2` (beyaz fon low; üretken modlar medium), şeffaf kesim için yapılandırmaya göre remove.bg veya PhotoRoom. Fal/FASHN/BFL/FLUX/Azure MAI/Render aktif değildir.
- Build #35 App Store Connect'te bulunuyor; bu dosyadaki daha eski build/Render anlatımları tarihsel kayıttır. Hakan istemeden deploy, EAS build veya submit yapılmaz.
- TR/EN kalıcı uygulama içi dil seçimi, kod tabanlı hata yerelleştirme, galeri thumbnail hattı ve doğru galeri boş durumları 2026-09-11 çalışma dalında hazırlanmış, migration `202609110016_job_error_codes_and_thumbnails.sql` uygulanmıştır.
- **2026-09-13 "son tamamlama turu" (madde 1-9, commit'ler `6d92426`..`43d5f71`, `main`'e push'landı):**
  galeri `ScrollView`→`FlatList` sanallaştırma; TR/EN'de ~24 eksik hata kodu +
  InputGateError için sunucu-taraflı doğru dilde metnin artık istemcide
  görmezden gelinmemesi (`localized: true`); auth'ta timing-bazlı hesap
  enumeration'ı kapatan bcrypt/e-posta gönderim düzeltmeleri + hesap kurtarma
  regresyon testleri; `/api/copy/generate`'in artık diğer ücretli uçlarla aynı
  atomik AI bütçe rezervasyonuna tabi olması; ölü `fix-perspective`/`watermark`
  endpoint'lerinin `Deprecation` başlığıyla işaretlenmesi (silinmedi); mock/
  fixture soak test altyapısı (`tests/soak.test.ts`); salt-okunur görsel QA
  ölçüm katmanı (`qa-metrics.ts`, alfa kapsamı + kenar beyazlığı). GPT model/
  kalite/prompt/mod eşiği hiçbirinde DEĞİŞTİRİLMEDİ. apps/api 42/42 dosya ·
  262/262 test yeşil, apps/mobile typecheck temiz. Railway deploy/EAS build
  yapılmadı — yalnız `git push origin main` (Railway auto-deploy tetiklenmiş
  olabilir, ayrıca doğrulanmadı).
- App Store gönderimi ertelendi. İnceleme parolası, telefon, API anahtarları ve banka bilgileri bu repoya yazılmaz.

## TARİHSEL DEVİR KAYDI — aşağıdaki eski durum güncel talimat değildir

## Proje
- Repo: `C:\Users\Hakan KUVAN\Documents\ChatGPT\developer-ios` · GitHub `hknkuvan/vitrivo` / `main`
- **Son commit: `43d19b0`** (Photoroom redesign: 5 ekran bitti, foundation + 5 ekran push'lu)
- Canlı API: `https://vitrivo-api-production.up.railway.app` (Railway Hobby, `railway.json` config-as-code).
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

**BİTEN ekranlar (push'lu, typecheck temiz, commit'ler `868317c`..`43d19b0`):**
- ✅ AuthScreen — `868317c`
- ✅ AccountScreen (grouped list) — `fed7023`
- ✅ Processing (ScanLine, `imageUri` prop eklendi) — `ed9332f`
- ✅ CreditStoreScreen (PlanCard + `selectedProduct` state + tek Satın Al CTA) — `77d6b5c`
- ✅ GalleryScreen (EmptyState + temiz grid) — `43d19b0`

**BİTEN (devam):**
- ✅ upload / Ana sayfa (2 Card aksiyon + kredi chip) — `bd25e75`
- ✅ result / editör (IconButton toolbar + ToolTile grid + before/after segmented) — `bd25e75`

**Token düzeltmesi (2026-09-02) — BİTTİ:** App.tsx **137KB→60KB (-%56)**. Dosya bölümü tamam, typecheck + expo-doctor yeşil, commit'li:
- `legacyStyles.ts` — `s` StyleSheet + `C` palet
- `legacyUi.tsx` — eski sunum bileşenleri (Shell, TopBar, SceneCard, Primary, Outline, Metric, BottomNav, showError)
- `lib.tsx` — paylaşılan tipler, sabitler (API_URL, CREDIT_*, SCREEN_DEPTH), `requestJSON`, `requestSocialCredential`, `scenes`, etiket haritaları
- `screens.tsx` — yaprak ekranlar (Auth/Account/Gallery/CreditStore/Processing/Launch + ScreenTransition/StaggerItem/RevealImage)
- `App.tsx` — sadece `VitrivoApp` container + henüz yeniden tasarlanmamış üretim akışı ekranları (scan/scan-review/package/scene/perspective/upload/result)
Sıradaki ekran işi: App.tsx'te ilgili `if (screen === ...)` bloğu + `ui.tsx` okumak yeterli; tüm dosyayı okuma.

**KALAN ekranlar:**
1. ✅ `scene` — ui.tsx'e taşındı (Card/Button/T/ScreenHeader)
2. ✅ `scan` / `scan-review` / `package` — ui.tsx'e taşındı
3. ✅ `perspective` — ui.tsx'e taşındı (tap-target + köşe noktaları token'lı)
4. ✅ `LaunchScreen` beyaz zemin — `legacyStyles.ts`
5. `BottomNav`→`TabBar`: ATLANDI — TabBar 4 sabit sekme (home/tools/gallery/account), app 3 sekme (studio/gallery/account). TabBar'ı esnetmeden temiz değil. `upload`/`result` hâlâ BottomNav kullanıyor, çalışıyor.
6. eski ekranlar taşınınca `legacyStyles.ts`/`legacyUi.tsx` ölü stil temizliği (EN SON — artık yapılabilir: TopBar/Primary/Outline/Metric/SceneCard + ilgili `s` anahtarları ölü)
- Not: bu ekranlar hâlâ eski stilde ÇALIŞIR — bozuk değil, sadece eski görünüm.
- İş mantığı KORUNACAK — sadece sunum. Her ekrandan sonra `npm run typecheck`.
- ui.tsx bileşenleri: `Screen, ScreenHeader, ProgressBar, Button, IconButton, Option, Field, Card, SectionGroup, ListRow, ToolTile, PlanCard, EmptyState, ScanLine, SegmentedControl, TabBar, T` — hepsi `theme.ts` token'larıyla.
- Kullanılmayan importlar var (`EmptyState` bazı yerlerde, `GoogleSigninButton`) — sorun değil, temizlik en sona.
- Sonra: yeni EAS build #3 → `eas submit` → TestFlight → screenshot → App Store 1.0.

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
- Railway env panel/CLI erişimi yok; env değişikliği kullanıcı elle yapıyor (Service → Variables). `render.yaml` silindi.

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
## 2026-09-11 — Gün sonu App Store / Railway durumu

- Railway canlı backend: `https://vitrivo-api-production.up.railway.app`
- Canlı commit: `f758147a5920`; `/ready` 200, veritabanı ve R2 sağlıklı.
- Railway'den eski `BFL_API_KEY` ve `BFL_IMAGE_MODEL` silindi. `FAL_KEY`, `FASHN_API_KEY`, `BFL_*`, `AZURE_MAI_*`, `FLUX_*` kalmadı.
- App Store Server Notifications V2 production ve sandbox URL'leri kaydedildi: `https://vitrivo-api-production.up.railway.app/api/iap/apple-notifications`
- EAS production Build **#35** tamamlandı ve App Store Connect'e yüklendi. Build ID: `5198fe56-ab20-44db-8a81-7d2fc54c59a9`; git commit: `f758147a592086b7ba3f814b1f0085a1f17ab796`.
- Build #35, App Store sürüm **1.0** ile eşleştirildi ve kaydedildi.
- App Privacy yayımlandı: Email Address, Photos or Videos, User ID, Device ID, Purchase History, Product Interaction; hepsi App Functionality, kullanıcıya bağlı, tracking yok.
- App Information kaydedildi: alt başlık `AI product photography`; kategoriler Photo & Video / Business; yaş derecesi 4+; content rights `Yes`.
- App Store 1.0 için güncel İngilizce ve Türkçe tanıtım metni, açıklama ve anahtar kelimeler girildi; copyright `2026 Hakan Kuvan`.
- IAP fiyatları doğrulandı: 10 kredi ₺249,99 (gelir ₺168,22), 30 kredi ₺599,99 (gelir ₺403,74), 100 kredi ₺1.499,99 (gelir ₺1.009,37).
- IAP'lerin üçü de `Prepare for Submission`; her biri için kredi mağazasını gösteren review screenshot eksik.
- HTTP temel ölçüm: `/health` 50/50 başarı, p95 956 ms; `/ready` 50/50 başarı, p95 1124,8 ms. Bu gerçek AI/RAM soak testi değil.

### Yarın ilk sıra

1. Gerçek iPhone'dan 6.5/6.9 inç App Store ekran görüntülerini ve kredi mağazası IAP review görüntüsünü almak/yüklemek.
2. App Review test hesabı (e-posta + şifre) ve iletişim telefonu/e-postasını doldurmak.
3. Üç IAP'yi sürüm 1.0'a eklemek; eksikler bitince kullanıcıya son özeti gösterip ayrı onayla `Add for Review` / submit yapmak.
4. Build #35'i iPhone'da test etmek: girişler, satın alma/restore, tam çözünürlükte kaydetme, arka planda iş ve push bildirimi.
5. Ayrı veri setiyle mod başına 10 örnek kalite testi ve gerçek AI iş yükü/RAM testi. Bunlar henüz tamamlanmış sayılmayacak.
