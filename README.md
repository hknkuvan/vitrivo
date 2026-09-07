# Vitrivo — AI Ürün Fotoğrafı

Türk butik ve küçük e-ticaret satıcıları için ürün fotoğrafını hazır sahnelere yerleştiren ve Türkçe ilan açıklaması üreten iOS MVP'si.

Üretim API adresi: `https://vitrivo-api-production.up.railway.app` (Railway; `main`'e push → otomatik deploy, ayarlar `railway.json`)

## Şu an çalışanlar

- E-posta doğrulamalı e-posta/şifre kaydı, şifre sıfırlama ve JWT oturumu
- Apple ile Giriş ve Google ile Giriş; sağlayıcı token'ları sunucuda imza, issuer, audience ve nonce kontrollerinden geçer
- Şifreli ve sosyal hesaplarda yeniden kimlik doğrulamalı hesap/veri silme
- Supabase PostgreSQL varsa kalıcı kullanıcı, kredi, görsel sahipliği ve işlem kayıtları
- Kredi bakiyesi ve geliştirme ortamında test kredisi
- JPEG/PNG yükleme (12 MB sınırı)
- Yüklemede çözünürlük, bulanıklık, pozlama ve kontrast kalite kontrolü; sorunlu çekimlerde kullanıcı uyarısı
- Kullanılabilir fotoğraflarda sunucu tarafında güvenli yön düzeltme, hafif pozlama ve keskinlik iyileştirmesi
- Kutu, kitap, telefon ve tablo gibi düz yüzeyler için kredi harcamayan dört-köşe perspektif düzeltme
- Arka planı silinen görsel otomatik şekil analizinden geçer; düz yüzey tespit edilirse ücretsiz perspektif düzeltme önerilir (`free_correction_suggested`)
- Anahtarsız çalışan gerçek yerel arka plan silme (düz/tek renkli fonlar)
- PhotoRoom anahtarı varsa karmaşık fotoğraflar için üretim kalitesinde arka plan silme
- Beyaz stüdyo, ahşap masa, ev yaşamı ve açık hava kompozisyonları
- OpenAI `gpt-image-2` veya Azure `MAI-Image-2.5-Flash` ile açı, perspektif, ışık ve gölge uyumlu üretken sahneler
- OpenAI API anahtarı varsa `gpt-4.1-mini` ile, yoksa yerel şablonla Türkçe açıklama
- Expo/React Native kayıt, stüdyo, sonuç, paylaşım ve kredi paketi ekranları
- StoreKit ürün kataloğu iskeleti (gerçek ödeme güvenli sunucu doğrulaması tamamlanana kadar kapalı)
- Keychain'de oturum saklama

## Backend'i Windows'ta çalıştırma

Gerekenler: Node.js 22+ ve npm.

```powershell
Copy-Item apps/api/.env.example apps/api/.env
npm install
npm run dev
```

Sağlık kontrolü: `http://localhost:3000/health`

Test ve doğrulama:

```powershell
npm run typecheck
npm test
npm run build
npm audit --omit=dev
```

`apps/api/.env` dosyası hazırdır. `BACKGROUND_REMOVAL_MODE=auto` önce düz fonları ücretsiz yerel
algoritmayla işler; karmaşık arka planlarda `FAL_KEY` varsa BiRefNet v2 kullanır. Auto modu artık
PhotoRoom'u kendiliğinden seçmez; PhotoRoom yalnızca bilinçli olarak `BACKGROUND_REMOVAL_MODE=photoroom`
ayarlandığında çağrılır. Böylece bitmiş bir PhotoRoom kotasına yanlışlıkla istek gönderilmez.
`OPENAI_API_KEY` Türkçe ilan metnini yapay zekâyla üretmek için isteğe bağlıdır; boşken yerel şablon çalışır.
Anahtar bulunduğunda standart üretim hibrit çalışır: `gpt-image-2` yalnızca düşük maliyetli arka planı
üretir, gerçek ürün kesiti gölgeyle birlikte sahneye kodla yerleştirilir. `POST /api/images/compose`
isteğinde `mode=hybrid` 1 kredi, `mode=perspective` tam AI düzenlemesi 3 kredi kullanır.
Tam AI kalitesi `OPENAI_IMAGE_QUALITY=medium`, hibrit arka plan kalitesi
`OPENAI_BACKGROUND_QUALITY=low` ile ayarlanır. Ücretsiz yerel kompozisyona dönmek için
`IMAGE_COMPOSITION_MODE=local` kullanılabilir.

Tam AI (`perspective`) sonucu üretildikten sonra `POST /api/images/angle-variant`
(`scene_id`, `angle: three_quarter_left | high_angle | close_up`) ile 1 krediye ek kamera
açısı istenebilir. Ham telefon fotoğrafı yerine az önce üretilen temiz hero görseli referans
alır; sahne, ışık ve renk sabit tutulup yalnızca kamera açısı değiştirilir — ürünün görünmeyen
tarafları icat edilmez. Her AI çağrısının sağlayıcıdan dönen gerçek token kullanımı
`image_ai_usage` etiketiyle loglanır; kalite/maliyet kararları tahmine değil bu veriye dayanır.

Azure MAI kullanmak için Foundry deployment oluşturulduktan sonra yalnızca sunucuda
`IMAGE_AI_PROVIDER=azure-mai`, `AZURE_MAI_ENDPOINT=https://RESOURCE_NAME.services.ai.azure.com`,
`AZURE_MAI_API_KEY` ve `AZURE_MAI_DEPLOYMENT` ayarlanır. Endpoint `/openai/v1` ile değil,
kaynağın `services.ai.azure.com` kök adresiyle verilmelidir. `auto` modu bu üç Azure değeri
doluysa Azure MAI'yi, değilse OpenAI'yi seçer.
Anahtarları mobil uygulamanın içine, sohbete veya Git'e koymayın.

## Üyelik ve sosyal giriş ayarları

E-posta doğrulama ve şifre sıfırlama için Railway'da `RESEND_API_KEY` ile doğrulanmış bir
`PASSWORD_RESET_FROM_EMAIL` tanımlanır. Uygulama bağlantıları varsayılan olarak
`vitrivo://verify-email` ve `vitrivo://reset-password` şemalarını kullanır. Bir alan adı ve
Apple Associated Domains dosyası yayınlandıktan sonra `APP_UNIVERSAL_LINK` HTTPS adresiyle değiştirilebilir.

Apple için App Store Connect/Developer portalında `com.hakankuvan.vitrivo` App ID'sinde
Sign in with Apple yeteneği açılır ve Railway'daki `APPLE_CLIENT_ID` aynı bundle ID olur.

Google Cloud Console'da bir Web OAuth istemcisi ile bir iOS OAuth istemcisi oluşturulur.
Railway `GOOGLE_CLIENT_IDS` alanına iki Client ID virgülle ayrılarak, `apps/mobile/.env`
dosyasına `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` ve ters
çevrilmiş `GOOGLE_IOS_URL_SCHEME` yazılır. Google native modülü Expo Go'da bulunmadığı için
bu akış EAS development build veya TestFlight build'iyle denenmelidir. Gizli anahtar gerekmez;
OAuth Client ID değerleri gizli değildir, fakat sunucu yalnızca izin verilen audience değerlerini kabul eder.

## Supabase veritabanını bağlama

1. Supabase Dashboard'da bir proje oluşturun.
2. Üst menüdeki **Connect** ekranından **Session pooler** bağlantı adresini kopyalayın.
3. Adresi yalnızca `apps/api/.env` dosyasına `DATABASE_URL=...` olarak ekleyin.
4. Şemayı bir kez kurun:

```powershell
npm run db:migrate --workspace @aifoto/api
```

API yeniden başladığında `http://localhost:3000/health` cevabındaki `database` alanı
`supabase-postgres` olur. `DATABASE_URL` yoksa geliştirme kolaylığı için bellek deposu kullanılır.
Veritabanı parolasını veya bağlantı adresini mobil uygulamaya, sohbete ya da Git'e koymayın.

Arka plan motorunu görsel olarak kontrol etmek için:

```powershell
npm run qa:background --workspace @aifoto/api
```

Çıktılar `apps/api/qa-output` klasörüne yazılır.

## iOS uygulamasını açma

Mobil uygulama `apps/mobile` altındaki Expo SDK 54 projesidir. E-posta akışı Expo Go'da
görülebilir; Apple ve Google native girişleri için EAS development build gerekir:

```powershell
Copy-Item apps/mobile/.env.example apps/mobile/.env
cd apps/mobile
npm install
npx eas build --profile development --platform ios
```

Windows'tan EAS bulut derlemesi kullanılabildiği için yerel Mac zorunlu değildir. Fiziksel
iPhone ile yerel API testinde `127.0.0.1` yerine Windows bilgisayarın aynı Wi-Fi ağındaki IP
adresi kullanılmalıdır. Yayında HTTPS zorunludur.

## Kritik üretim işleri

Bu sürüm geliştirme için çalışan dikey dilimdir. App Store'a gönderilmeden önce:

- Apple/Google gerçek cihaz oturumları ve e-posta teslimatı production kimlik bilgileriyle uçtan uca doğrulanmalı.
- Yerel dosya servisi Cloudflare R2/S3 ve süreli URL'lerle değiştirilmeli.
- App Store Server API ile imzalı işlem doğrulaması ve tekrar-kredi engeli tamamlanmalı.
- Gizlilik politikası, kullanım koşulları ve uygulama içinden veri/hesap silme eklenmeli.
- PhotoRoom çıktıları farklı ürün türleriyle kalite testinden geçirilmeli.
- Xcode'da gerçek cihaz, TestFlight ve StoreKit sandbox testleri yapılmalı.

## Klasörler

```text
apps/api   Node.js + TypeScript API
apps/mobile Expo/React Native iOS istemcisi
docs       API sözleşmesi ve uygulama notları
```
