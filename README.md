# Vitrivo — AI Ürün Fotoğrafı

## Güncel çalışma gerçeği (2026-09-13)

- Backend Railway'de çalışır (`https://vitrivo-api-production.up.railway.app`); `main` push otomatik deploy tetikler.
- Beyaz Fon `gpt-image-2` low; profesyonel ve görselleştirme modları `gpt-image-2` medium kullanır.
- Gerçek şeffaf PNG yalnız yapılandırılmış remove.bg/PhotoRoom hattından gelir.
- Fal, FASHN, BFL/FLUX, Azure MAI ve Render aktif runtime değildir.
- Depolama Cloudflare R2 üzerinde (`STORAGE_MODE=r2`); yerel disk yalnız geliştirme/test ortamı.
- Apple IAP (App Store Server API imzalı doğrulama, sunucu bildirimleri, iade/iptal, idempotency) canlı ve test edilmiş.
- Mobil Türkçe/İngilizceyi cihazdan başlatır ve hesap ekranındaki seçimi SecureStore'da kalıcı tutar.
- Galeri ızgarası FlatList ile sanallaştırılmış — yalnız görünür kartların thumbnail'ı yüklenir.
- Hakan açıkça istemeden Railway deploy veya EAS/TestFlight build alınmaz.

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
- Beyaz fon ve ayrı gerçek şeffaf kesim sözleşmeleri
- remove.bg veya PhotoRoom yapılandırılmışsa üretim kalitesinde alfa kesimi
- Beyaz stüdyo, ahşap masa, ev yaşamı ve açık hava kompozisyonları
- OpenAI `gpt-image-2` ile profesyonel çekim ve görselleştirme modları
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

`apps/api/.env` dosyası hazırdır. Beyaz fon işlemi `gpt-image-2` low, profesyonel yeniden çekim
ve gerçek hayatta gör modları `gpt-image-2` medium kullanır. `POST /api/images/compose` yalnız
profesyonel üretim kabul eder ve 3 kredi tüketir; düşük kaliteli yerel kompozisyon veya sessiz
sağlayıcı fallback'i yoktur. Gerçek şeffaf PNG gerektiğinde ayrı `transparent` akışı yalnızca
yapılandırılmış remove.bg veya PhotoRoom segmentasyon sağlayıcısını kullanır.

Tam AI (`perspective`) sonucu üretildikten sonra `POST /api/images/angle-variant`
(`scene_id`, `angle: three_quarter_left | high_angle | close_up`) ile 1 krediye ek kamera
açısı istenebilir. Ham telefon fotoğrafı yerine az önce üretilen temiz hero görseli referans
alır; sahne, ışık ve renk sabit tutulup yalnızca kamera açısı değiştirilir — ürünün görünmeyen
tarafları icat edilmez. Her AI çağrısının sağlayıcıdan dönen gerçek token kullanımı
`image_ai_usage` etiketiyle loglanır; kalite/maliyet kararları tahmine değil bu veriye dayanır.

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

Madde 10 denetimi (2026-09-13): bu listedeki "R2/S3'e geçiş", "imzalı IAP doğrulaması"
ve "gizlilik/hesap silme" maddeleri daha önce burada hâlâ yapılacakmış gibi
duruyordu — üçü de tamamlanmış durumda (bkz. yukarıdaki "Güncel çalışma
gerçeği"). Gerçekten açık kalanlar:

- Gerçek cihazda uçtan uca TestFlight/StoreKit sandbox testi (girişler, satın
  alma/restore, arka plan işi + push bildirimi) — App Store 1.0 gönderimi
  öncesi kullanıcı tarafından elle yapılacak.
- App Store Connect panel adımları (screenshot, App Privacy formu, App Review
  demo hesabı, IAP review görüntüsü) — bkz. `STORE_SUBMISSION.md`.
- PhotoRoom/remove.bg çıktılarının farklı ürün türleriyle (cam, ince sap,
  şeffaf malzeme) genişletilmiş insan QA'sı — `apps/api/qa/README.md`.

## Klasörler

```text
apps/api   Node.js + TypeScript API
apps/mobile Expo/React Native iOS istemcisi
docs       API sözleşmesi ve uygulama notları
```
