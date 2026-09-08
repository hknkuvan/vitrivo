# Kıyafet / takı / ev / araç kalite düzeltmesi

Hakan'ın doğrudan uygulama ve gerçek test talimatıyla Codex tarafından yapıldı. Model değiştirilmedi: GPT Image 2, medium, PNG. TestFlight build'i alınmadı.

## Doğrulanan sorunlar

1. Çoklu fotoğrafların sırası doğrudur: kişi/oda/yer ilk, ürün ikinci. Bu incelemede bu dört modda yeni bir fotoğraf-sırası/state karışıklığı doğrulanmadı.
2. Bütün düzenleme çıktıları 1024x1024'e zorlanıyordu. Kare olmayan temel fotoğrafta yeniden kadrajlama kaçınılmazdı. Şimdi yaklaşık 1 MP ve 16-piksel adımlarıyla kaynak en-boy oranı korunur; 3:1 üzeri fotoğraf açık hatayla durur. Kaynak referans PNG, EXIF düzeltmesi ve 2048px sınırı korunur. Kare ürün stüdyosu akışları değiştirilmedi.
3. Küpede genel "tek kopya" talimatı çift ürünle çelişiyordu. Takı alt bölgeleri ayrı kurallara kavuştu. Halı, duvar tablosu, lamba, masa, koltuk, dekor ile araç türleri için ayrı fiziksel yerleştirme kuralları eklendi. Kişi/kadraj ve ürün dışındaki alanlar korunmalı; ürün referansındaki stüdyo/model/manken taşınmamalı.
4. **Gerçek negatif kontrol:** doğru araç çıktısı + kasıtlı yanlış kaynak oda. Birleşik üç-görselli değerlendirme, açık oda/otopark farkını gerekçesinde yazmasına rağmen ortamı 100 puanlayıp kabul etti. Ürün puanı bu hatayı maskeleyebiliyordu.
5. Bu nedenle ayrı, yalnız **orijinal kişi/ortam ve çıktı** içeren iki-görselli doğrulama eklendi; girdiler ayrı metinlerle etiketlenir. Aynı negatif kontrol artık ortam 0, yerleşim 0, severe_mismatch=true ve ret. Bu ilave bir vision çağrısıdır; bedelsiz/gecikmesiz değildir.
6. Kabul için ürün eşiklerine ek olarak ortam >=85, yerleşim >=80 ve ağır sapma olmaması gerekir. Bunlar mühendislik eşikleridir; insan veri setinde kalibre edilmiş başarı yüzdesi değildir. Eksik/bozuk kontrol sonucu ücretli üretimi tekrarlatmadan durur; doğrulanmış kusurda en fazla bir geri bildirimli yeniden üretim vardır. Görselleştirme modlarında mevcut marka/yazı eşiği de etkinleştirildi. Ortam/yerleşim puanları güvenli işlem loguna eklenir.

## Gerçek QA

Mevcut yerel QA referanslarıyla eski akışta dört, yeni üretim akışında dört gerçek görsel üretildi. Günlük DB bütçe rezervasyonu kullanıldı; müşteri bakiyesinden test kredisi düşülmedi. Yeni dört çıktı daha sonra son bağımsız iki-aşamalı değerlendiriciyle tekrar kontrol edildi. Tam mobil ağ/iş-kuyruğu testi değil, gerçek sağlayıcılı backend ImageService testi ve son değerlendirici kontrolüdür.

| Mod | Yeni üretim + ilk kontrol süresi | Son ürün / ortam / yerleşim puanı | Son kontrol |
|---|---:|---|---|
| Kıyafet, dış giyim | 72.8 sn | 94 / 95 / 95 | Kabul |
| Takı, kolye | 74.0 sn | 96 / 90 / 85 | Kabul |
| Ev, koltuk | 58.0 sn | 95 / 100 / 95 | Kabul |
| Araç, otomobil | 74.5 sn | 98 / 90 / 80 | Kabul |

Süreler bağımsız ikinci kontrol eklenmeden önceki üretim turuna aittir; son kontrol ayrı çalıştırıldı. Üretim denemeleri her modda bir. Puanlar model değerlendirmesidir, yüzde başarı veya garanti değildir. Önceki r2 akışı da bu temiz örneklerde kabul verdi; bu deney bütün yeni çıktıların eskilerden estetik açıdan üstün olduğunu kanıtlamaz. Kadraj sözleşmesi ve yanlış ortam negatif kontrolü somut iyileştirmelerdir.

Görsel incelemesi: kıyafette blazer tasarımı ve gövde yerleşimi kullanılabilir; takı boyutu ve taş rengi yaklaşık kalıyor. Evde oda/ürün yerleşimi kullanılabilir, kumaş ayrıntısı mesafede azalıyor. Araçta görünür tasarım korunuyor; gerçek boyut/park hizası ölçü garantisi yok. Kişi fotoğraflarında küçük ten/saç/kadraj değişiklikleri tamamen sıfırlanmış değildir. Üretken düzenleme piksel-kilitli maske uygulaması değildir.

Yerel (gitignored, buluta veya depoya eklenmeyen) kanıtlar:

- Referanslar: `apps/api/qa-output/live-modes-2026-09-07/*-item.jpg` ve kişi/oda/sahne JPG'leri.
- Karşılaştırmalar: `apps/api/qa-output/visualization-quality/baseline/` ve `revised/`.
- Son görseller: `revised/{clothing,jewelry,home,vehicle}-accepted.png`.
- Son puanlar: `revised/*-final-evaluation.json`.
- Gerçek olumsuz test: `visualization-quality/negative-context.json`.
- Test sürücüleri: `qa-output/verify-visualization-quality.mts`, `recheck-visualization-canvases.mts`, `check-visualization-negative.mts`.

144 birim/entegrasyon testi geçti; 18 alt kategori için istek sözleşmeleri test edildi. Gerçek görsel QA yalnız yukarıdaki dört örnektir; bütün alt kategorilerde, zor kullanıcı fotoğraflarında ve farklı insanlarda doğrulama tamamlanmış değildir. Remove.bg HD kota konusu bu dört moddan bağımsızdır; burada remove.bg çağrısı yapılmaz.

Canlı sürüm işareti: `/health` → `route_table: 2026-09-07-r3`.

## 2026-09-08 gecikme düzeltmesi

- Ürün kimliği ve kişi/oda yerleşim değerlendirmeleri birbirinden bağımsız oldukları halde art arda bekleniyordu. İki gerçek vision kontrolü artık `Promise.all` ile paralel çalışır; iki kalite kapısı da sonuç vermeden görsel kabul edilmez.
- Ürün kontrolünden gereksiz kişi/oda girdisi çıkarıldı. Ürün kontrolü yalnız ürün referansları + sonucu, canvas kontrolü yalnız kişi/oda kaynağı + sonucu görür. Bu hem görev ayrımını netleştirir hem bir yüksek-sadakatli görsel girdisini azaltır.
- Aynı kıyafet/dış-giyim referanslarında yeni uçtan uca gerçek backend testi tek denemede **57.15 sn** sürdü ve ürün 95 / ortam 90 / yerleşim 90 ile kabul edildi. Önceki gerçek tur 72.81 sn idi; ölçülen fark %21.5. Teker teker sağlayıcı çağrıları değişken olduğu için bu garanti edilen her-istek hızlanması değildir.
- Bu koşulda yaklaşık 51 sn GPT Image 2 Medium üretimi, 5.7 sn paralel iki kontrol ve yerel/R2 dışı hazırlık tamamlandı. Asıl alt sınır görsel sağlayıcısının üretimidir. Kalite `medium`, çıktı PNG, eşikler ve tek kontrollü retry korunmuştur.
- 150 test geçti. Yeni concurrency testi iki kontrolün gerçekten aynı anda çalıştığını doğrular. Canlı sürüm işareti: `/health` → `route_table: 2026-09-08-r4`.

Resmî API boyut/çoklu görsel kuralları: https://developers.openai.com/api/docs/guides/image-generation
