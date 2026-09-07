# Vitrivo — App Store Connect 1.0 Gönderim Paketi

Build: `968c0717-e21d-428b-8130-138d933f6b35` — **ESKİ.** Aşağıdaki uyumluluk düzeltmelerinden sonra `eas build` ile YENİ bir production build al ve onu gönder.
Apple app id: `6807395380` · Bundle: `com.hakankuvan.vitrivo` · Team: `PGF7YFS63A` (Individual)

---

## 0. 2026-09-03 uyumluluk düzeltmeleri (kod tarafı — yeni build şart)

- **Üçüncü taraf AI rıza ekranı** (Guideline 5.1.2(i), Kasım 2025 zorunlu): ilk fotoğraf akışından önce `AiDisclosureScreen` gösteriliyor; sağlayıcıları adıyla belirtiyor (OpenAI, Microsoft Azure OpenAI, Black Forest Labs, remove.bg, fal.ai, Photoroom) ve açık onay alıyor. Onay `SecureStore`'da saklanıyor.
- **Gizlilik Politikası** artık bu sağlayıcıları açıkça sayıyor (`/privacy` — Railway deploy'u ile canlıya çıkar).
- **Hesap silme** (5.1.1(v)): depolama silme hatası artık hesap silmeyi bloke etmiyor (`Promise.allSettled`).
- **Tasarım:** kalıcı çerçeve (TopBar/BottomNav/Launch) beyaz + `#5B4BFF` tasarım sistemine taşındı; özel font yüklemesi kaldırıldı (daha hızlı açılış).

**YENİ BUILD HAZIR (2026-09-03, Claude aldı):**
- Build ID `30d2525a-d35b-4c7d-8fba-6f01a9e16ce4` · version 1.0.0 · **build number 10** · commit `167b599` · status **finished**
- IPA: https://expo.dev/artifacts/eas/kEnIn9fXqlxyiaGZNa3_8lc8t6x0tOR2fKSZSbJAMPw.ipa
- Konsol: https://expo.dev/accounts/hakankuvan1/projects/vitrivo/builds/30d2525a-d35b-4c7d-8fba-6f01a9e16ce4

**Sıradaki adım — App Store Connect'e gönder (bu komut Claude'da izin engeline takıldı, sen çalıştır):**
```
cd apps/mobile
npx eas-cli submit --platform ios --id 30d2525a-d35b-4c7d-8fba-6f01a9e16ce4 --non-interactive
```
ASC API key EAS'te kayıtlı, ekstra giriş istemez. TestFlight'a düşünce §1'den devam et.

**Backend deploy (Railway):** `main`'e her push Railway'de otomatik deploy tetikler (`railway.json`, healthcheck `/health`). Eski TestFlight build'leri hâlâ `onrender.com`'a baktığı için Railway URL'li yeni build App Store'a çıkmadan Render servisini silme.

---

## 1. Build işlenince (TestFlight)
- App Store Connect → Vitrivo → TestFlight: build "Ready to Test" olunca
- Export Compliance: `app.json`'da `usesNonExemptEncryption: false` var → bu build'de sorarsa **"No"** de, sonraki build'lerde hiç sormaz.
- App Store sekmesi → "1.0 Prepare for Submission" → **Build** bölümünden `968c...` build'ini seç.

---

## 2. App Privacy formu (App Store Connect → App Privacy)

Toplanan veriler (backend Supabase + R2):

| Veri | Amaç | Kullanıcıya bağlı? | Takip? |
|------|------|--------------------|--------|
| E-posta adresi | App Functionality, Account Management | Evet | Hayır |
| Kullanıcı ID | App Functionality | Evet | Hayır |
| Satın alma geçmişi (kredi işlemleri, transaction id) | App Functionality | Evet | Hayır |
| Kullanıcı içeriği — ürün fotoğrafları | App Functionality (görsel üretimi) | Evet | Hayır |
| Ürün kullanımı — iş/oluşturma geçmişi | App Functionality | Evet | Hayır |

- **IP adresi:** yalnızca anlık rate-limiting için, saklanmıyor/bağlanmıyor → forma eklemene gerek yok.
- **Tracking (ATT):** Yok. Üçüncü taraf reklam/analitik SDK yok.
- **Data used to track you:** Hiçbiri.
- Her veri için "Data linked to you" = Evet, "Used for tracking" = Hayır.
- **Üçüncü taraf paylaşımı:** "Kullanıcı içeriği — ürün fotoğrafları" ve "Ürün kullanımı" verileri, işleme için üçüncü taraf AI sağlayıcılarına (OpenAI, Microsoft Azure OpenAI, Black Forest Labs, remove.bg, fal.ai, Photoroom) aktarılır. Apple bu veriler için "shared with third parties" sorusuna **Evet** işaretlenmeli; amaç yine yalnızca **App Functionality**. Uygulama içi rıza ekranı bu paylaşımdan önce açık onay alır (5.1.2(i)).

---

## 3. App Store listeleme metni

### Türkçe (birincil dil: Türkçe)
- **Ad:** Vitrivo
- **Alt başlık (30 karakter):** Yapay zekâ ürün fotoğrafı
- **Anahtar kelimeler (100 karakter):**
  `ürün fotoğrafı,yapay zeka,fotoğraf,arka plan,e-ticaret,ürün çekimi,stüdyo,katalog,mağaza,AI`
- **Tanıtım metni (170 karakter):**
  `Telefonunla çektiğin sıradan ürün fotoğrafını saniyeler içinde profesyonel stüdyo çekimine dönüştür.`
- **Açıklama:**
```
Vitrivo, küçük işletmeler ve satıcılar için yapay zekâ destekli ürün fotoğrafı stüdyosudur. Ürününü telefonunla çek, Vitrivo arka planı temizlesin, profesyonel bir sahneye yerleştirsin ve e-ticaret ilanların için hazır görseller üretsin.

NASIL ÇALIŞIR
• Ürün fotoğrafını yükle veya çek
• Yapay zekâ arka planı otomatik kaldırır
• Beyaz stüdyo, ahşap masa, lifestyle veya açık hava sahnelerinden birini seç
• Saniyeler içinde yüksek çözünürlüklü görseli indir

ÖZELLİKLER
• Otomatik arka plan kaldırma
• Hazır profesyonel sahneler
• Perspektif düzeltme ve görüntü kalite kontrolü
• Farklı kamera açısı varyasyonları
• Oluşturulan tüm görsellerin galerisi
• Fotoğraflar uygulamana kaydet ve paylaş

KREDİ SİSTEMİ
Görsel üretimi kredi ile çalışır. 10, 30 veya 100 kredilik paketler uygulama içinden satın alınır. Krediler süresizdir.

Hesap oluşturmak için e-posta, Apple ile giriş veya Google ile giriş kullanabilirsin. Hesabını ve verilerini istediğin zaman uygulama içinden silebilirsin.
```
- **Destek URL:** https://vitrivo-api-production.up.railway.app/support
- **Pazarlama URL (opsiyonel):** https://vitrivo-api-production.up.railway.app
- **Gizlilik Politikası URL:** https://vitrivo-api-production.up.railway.app/privacy

### English (ikinci dil ekle)
- **Subtitle:** AI product photography
- **Keywords:** `product photo,AI,photography,background remover,ecommerce,product shot,studio,catalog,shop,seller`
- **Promo text:** `Turn ordinary phone snapshots of your products into professional studio shots in seconds.`
- **Description:**
```
Vitrivo is an AI-powered product photography studio for small businesses and online sellers. Shoot your product with your phone and let Vitrivo remove the background, place it in a professional scene, and produce store-ready images for your listings.

HOW IT WORKS
• Upload or capture a product photo
• AI removes the background automatically
• Pick a scene: white studio, wood table, lifestyle indoor, or outdoor
• Download the high-resolution image in seconds

FEATURES
• Automatic background removal
• Ready-made professional scenes
• Perspective correction and image quality checks
• Alternate camera-angle variations
• Gallery of every image you create
• Save to your Photos and share

CREDITS
Image generation runs on credits. Buy 10, 30, or 100-credit packs via in-app purchase. Credits never expire.

Sign up with email, Sign in with Apple, or Sign in with Google. You can delete your account and data anytime from within the app.
```
- Support/Privacy URL aynı.

---

## 4. Ekran görüntüleri (zorunlu)

Gerekli boyutlar:
- **6.9" iPhone (iPhone 16 Pro Max):** 1320 × 2868 — zorunlu
- **6.5" iPhone (iPhone 11 Pro Max / 8 Plus):** 1242 × 2688 — zorunlu
- iPad göndermiyorsun (`supportsTablet: false`) → iPad screenshot gerekmez.

Çekilecek 5 ekran (YENİ build'den simulator veya cihazla):
1. Upload ekranı
2. Sahne seçimi — 4 sahne kartı
3. Sonuç ekranı — üretilmiş profesyonel görsel
4. Galeri
5. Kredi mağazası — 3 paket

Not: AI rıza ekranı (`AiDisclosureScreen`) ilk açılışta çıkar; screenshot çekmeden önce bir kez "Kabul Ediyorum" ile geç.

En kolay yol: iPhone 16 Pro Max + iPhone 8 Plus simulator, `Cmd+S` ile kaydet.

---

## 5. IAP'leri review'a ekleme

App Store Connect → Vitrivo → 1.0 sürümü → **In-App Purchases and Subscriptions** → 3 ürünü ekle:
- `com.hakankuvan.vitrivo.credits.10` / `.30` / `.100`

Her ürün için **review screenshot** = kredi mağazası ekranının görüntüsü. Aynı screenshot üçüne de yüklenebilir.
Review notes hazır. Ürünler "Ready to Submit" olunca sürümle birlikte review'a girer.

---

## 6. Sürüm bilgileri (App Review)
- **Sign-in gerekli** → App Review Information > Sign-In Required işaretle, doğrulanmış test hesabı ver.
  - Demo hesabı: uygulamadan bir e-posta ile kayıt ol (örn. `review@vitrivo.app`), sonra krediyi yükle:
    ```
    cd apps/api
    DATABASE_URL="<Railway'deki DATABASE_URL>" npx tsx scripts/grant-credits.ts review@vitrivo.app 50
    ```
  - Not: "Credits were granted to the review account manually; in-app purchases can also be tested via the sandbox."
- **Review Notes'a ekle (AI açıklaması için):**
  > "On first launch the app shows a consent screen naming the third-party AI providers (OpenAI, Microsoft Azure OpenAI, Black Forest Labs, remove.bg, fal.ai, Photoroom) that process uploaded photos for background removal, scene generation, and virtual try-on. Photos are only sent after the user taps 'I Agree'. No personal identifiers (name, email, payment) are sent to these providers. See Privacy Policy → 'Third-party AI processing'."
- **Content Rights:** "No"
- **Age Rating:** anket → muhtemelen 4+
- **Kategori:** Primary = Photo & Video, Secondary = Business

---

## 7. Yayın bölgeleri
- İlk sürüm: Türkiye + ABD. AB/DSA doğrulaması bitmediyse AB ülkelerini çıkar.
- Pricing and Availability → ülke seçimi.

---

## 8. Lansmandan SONRA (1.0'ı bloke etmez)
- [ ] Arayüz metinlerini TR/EN yerelleştirme (App.tsx, ~250 string; cihaz dili default + Hesabım'da seçim)
- [ ] Push notification: "görselin hazır" (expo-notifications)
- [ ] Crash monitoring: Sentry (DSN gerekir)
- [ ] Custom scene prompt özelliği
