# Vitrivo — App Store Connect 1.0 Gönderim Paketi

## CURRENT TRUTH / GÜNCEL GERÇEK — 2026-09-13 (madde 10 denetiminde yeniden doğrulandı, içerik değişmedi)

- Canlı API yalnız Railway: `https://vitrivo-api-production.up.railway.app`.
- Aktif görsel sağlayıcıları: OpenAI (`gpt-image-2`), remove.bg ve PhotoRoom. Fal, FASHN, BFL/FLUX, Azure MAI ve Render aktif runtime değildir.
- Beyaz Fon: OpenAI `gpt-image-2` low ile opak saf beyaz e-ticaret çıktısı. Şeffaf PNG: yalnız yapılandırılmış remove.bg/PhotoRoom segmentasyonu sağlayıcısı.
- Profesyonel Yeniden Çekim ile kıyafet/takı/ev/araç görselleştirmeleri: OpenAI `gpt-image-2` medium.
- App Store Connect'e yüklenmiş güncel referans build: **#35**, EAS ID `5198fe56-ab20-44db-8a81-7d2fc54c59a9`. Yeni kod değişiklikleri için Hakan istemeden build/submit yapılmaz.
- App Privacy yayımlandı; İngilizce ve Türkçe metadata girildi. Uygulama henüz review/yayın için gönderilmeyecek.
- Apple app id: `6807395380` · Bundle: `com.hakankuvan.vitrivo` · Team: `PGF7YFS63A` (Individual).

Bu bölüm güncel operasyon kaynağıdır. Aşağıdaki maddeler gönderim zamanı kullanılacak kontrol listesidir.

---

## 1. Build işlenince (TestFlight)
- App Store Connect → Vitrivo → TestFlight: build "Ready to Test" olunca
- Export Compliance: `app.json`'da `usesNonExemptEncryption: false` var → bu build'de sorarsa **"No"** de, sonraki build'lerde hiç sormaz.
- App Store sekmesi → "1.0 Prepare for Submission" → **Build** bölümünde o gün kullanılacak en yeni doğrulanmış build'i seç.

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
- **Üçüncü taraf paylaşımı:** Kullanıcı fotoğrafları seçilen işleme göre OpenAI, remove.bg veya PhotoRoom'a aktarılabilir. Amaç yalnız **App Functionality**; uygulama içi rıza ekranı bu paylaşımdan önce açık onay alır.

---

## 3. App Store listeleme metni

### Türkçe yerelleştirme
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
  > "Before the first photo workflow, the app shows a consent screen naming the third-party providers (OpenAI, remove.bg, and Photoroom) that may process uploaded photos for the selected feature. Photos are sent only after the user agrees. Account and payment details are not sent to these image providers."
- **Content Rights:** App Store Connect'teki güncel yanıt **Yes**.
- **Age Rating:** anket → muhtemelen 4+
- **Kategori:** Primary = Photo & Video, Secondary = Business

---

## 7. Yayın bölgeleri
- İlk sürüm: Türkiye + ABD. AB/DSA doğrulaması bitmediyse AB ülkelerini çıkar.
- Pricing and Availability → ülke seçimi.

---

## 8. Lansmandan SONRA (1.0'ı bloke etmez)
- [x] Arayüz metinlerini TR/EN yerelleştirme; uygulama içi kalıcı dil seçimi
- [x] Push notification: "görselin hazır" (expo-notifications; gerçek cihaz teslim testi yayın öncesi yapılacak)
- [ ] Crash monitoring: Sentry (DSN gerekir)
- [ ] Custom scene prompt özelliği
