# Görsel kalite arızası: doğrulanmış nedenler ve düzeltme

## Canlı kanıt

Build 29 sonrası Railway gerçekten `gpt-image-2 / medium` kullanıyordu. Son profesyonel iş orijinal 1920×2560 tuzluk fotoğrafıyla iki üretim yaptı; kimlik puanı `1` olduğu için ikisini de reddetti. Bu işin gönderimi/modeli yanlış değildi.

Mevcut karşılaştırıcıya **aynı fotoğrafı iki kere** göndererek arıza yeniden üretildi: açıklama “identical” ve severe_mismatch=false, fakat beş puan da **1**. Uygulama **84/100** bekliyordu. Tuzluk ile mevcut hibrit çıktısında da 0.85–0.9 puanlar geldi. JSON şeması bu sayılara izin veriyor, prompt ölçeği tanımlamıyordu. Önceki birim testleri sadece hazır 91/100 puanlar kullandığı için hatayı yakalamıyordu.

## Uygulanan düzeltmeler

- Karşılaştırıcı için açık 0–100 **tam sayı** sözleşmesi, `score_scale` alanı, 100=aynı ürün örneği. 0–1 yanıtları sessizce çarpılmıyor: biçim hatası olarak durduruluyor. Gerçek düşük puan yüksek puana çevrilmiyor.
- Kontrol servisi/yanıtı bozuksa yeni ücretli görsel üretimi yapılmadan iş iade ediliyor. Gerçek kimlik sapmasında en fazla bir düzeltmeli retry sürüyor.
- Karşılaştırma çözünürlüğü 640'tan 1280'e; kıyafet/takı/ev/araçta kişi/oda bağlamı ayrıca karşılaştırıcıya gidiyor, doğal katlanma/yerleşim değişimleri tanımlanıyor. Retry'a gerçek ret nedenleri ekleniyor. Bunlar prompt tabanlı kontrollerdir; ölçülmüş ROI dedektörü veya fiziksel beden/ölçü garantisi değildir.
- remove.bg `size=auto`, 1920×2560 kaynağı **433×577 preview** olarak döndürüyordu. `full` zorunlu; düşük çözünürlüklü yanıt reddediliyor, kesim cache sürümü yenilendi. Production ve auto, basit fon/known-white bahanesiyle renk eşiği veya küçük ONNX modele düşmüyor.
- Opak RGBA dosya sadece alfa kanalı var diye kesilmiş sayılmıyor. Ürünsüz sahne promptundaki “Image 1” çelişkisi kaldırıldı; eski sahne cache sürümü değişti.
- Mobilde perspektif moduna geçince `preparedCutoutKey` yerine orijinal yükleme kullanılıyor. Bu küçük mobil düzeltme sonraki açıkça istenen build'e dahil edilmeli.

## Gerçek doğrulama ve sınırlar

- Aynı fotoğraf: önce 1/100 ve ret; sonra **100/100 ve kabul**.
- Tuzluk yerine farklı kupa: **0/100, severe_mismatch=true, ret**.
- Aynı tuzlukla profesyonel akış: **tek GPT Image 2 Medium üretimi, 90/100 kabul**, üretim ve değerlendirme toplam **126.6 saniye**. Bütçe rezervasyonu mevcut veritabanı/günlük limit üzerinden yapıldı; kullanıcı bakiyesinden test kredisi düşülmedi.
- Görsel: `apps/api/qa-output/live-diagnosis/fixed-professional.png` (yerel ve gitignored). Önceki hibrit çıktı ve kaynak aynı dizinde. Görseller depoya/build'e eklenmedi.
- **Railway anahtarıyla tam çözünürlük remove.bg çağrısı BACKGROUND_PROVIDER_QUOTA_EXCEEDED döndü.** Kullanılabilir ücretli HD kredi olmadan full kesim doğrulanamaz/çalışamaz. Satın alma yapılmadı. Eski ücretsiz preview'nun büyütülmesi gerçek çözünürlük çözümü değildir.
- Kimliği Koru hâlâ kaynak ürün pikselleriyle kompozisyon yapar; kötü kaynak ışığını veya camın içindeki eski ortam yansımalarını profesyonel yeniden çekim gibi onaramaz.
- Bütün modlar için gerçek insan kabul oranı ölçülmedi. Tek tuzluk testi “tüm ürünlerde kusursuz” kanıtı değildir. Kıyafet/takı/ev/araç gerçek veri seti testi ve gecikme optimizasyonu kalır.

Test komutu: `DOTENV_CONFIG_PATH` var olmayan test yoluna ayarlanıp `npm test --workspace apps/api -- --no-file-parallelism`. Mevcut test dosyaları aynı storage klasörünü sildiğinden paralel çalıştırmada yarış var; .env izolasyonu testlerin gerçek e-posta sağlayıcısına gitmesini önlüyor. API build/typecheck ve mobil typecheck de çalıştırıldı.

Resmî kaynaklar: [remove.bg çözünürlük sözleşmesi](https://www.remove.bg/api), [GPT Image 2](https://developers.openai.com/api/docs/models/gpt-image-2).
