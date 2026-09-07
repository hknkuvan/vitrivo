# Vitrivo — Ortak Plan

Codex ve Claude'un ortak çalışma panosu. **Codex plan yazar, Claude kod yazar.**

## Kurallar

1. **Codex** yalnızca bu dosyaya yazar (Backlog'a madde ekler/önceliklendirir). Kod dosyasına dokunmaz.
2. **Claude** yalnızca kod yazar. Bir maddeyi alınca `Doing`'e taşır, bitirince commit hash'iyle `Done`'a taşır.
3. Her iki taraf da işe başlamadan önce **`git pull`** yapar. Hiçbir "yaptım/push ettim" iddiası `git log` ile doğrulanmadan gerçek sayılmaz.
4. Her Backlog maddesi şunu içerir: **ne**, **neden**, **kabul kriteri** (nasıl doğrulanır). Belirsiz madde ("şunu iyileştir" gibi) işlenmez, önce netleştirilir.
5. Bir madde `Doing`'deyken başka kimse aynı dosyalara dokunmaz.
6. Bitmiş maddeler silinmez, `Done` altında kalır — geçmiş burada okunur, `CLAUDE_HANDOFF.md` vb. dosyalara bakmaya gerek kalmaz.

---

## Backlog

### 2026-09-07 — Giriş ekranı sosyal buton biçimi

- **V29 — Google ile devam et butonunu Apple butonuyla aynı kapsül geometriye getir** (Claude, mobil UI).
  - **Ne:** `apps/mobile/screens.tsx` içindeki resmî `GoogleSigninButton` kare/dikdörtgen görünmemeli. Google butonunu kırpmayı destekleyen bir dış kapsayıcıyla (`overflow: hidden`) sarmala ve Apple ile devam et butonuyla aynı görünür genişlik, 58 pt yükseklik, köşe yarıçapı, yatay hizalama ve dikey boşlukları kullan. Resmî çok renkli Google “G” işareti, doğru “Google ile devam et / Continue with Google” metni ve mevcut OAuth davranışı korunmalı; buton sıkışmamalı, ayrı bir kare kutu veya taşan beyaz köşe görünmemeli. Google marka kurallarını bozacak logo yeniden çizimi/renk değişimi yapma.
  - **Neden:** Build #28 gerçek cihaz ekranında Google seçeneği kare köşeli görünürken Apple seçeneği kapsül biçimli; aynı sosyal giriş grubunda tutarsız ve amatör bir görünüm oluşturuyor.
  - **Kabul:** iPhone/TestFlight ekran görüntüsünde Google ve Apple butonlarının dış sınırları piksel seviyesinde aynı genişlik, yükseklik ve köşe yarıçapına sahip; Google butonunun dört köşesinde kare arka plan/taşma yok. TR ve EN metinleri tek satır ve ortalı, logo solda doğru oranla görünür, loading/disabled durumları çalışır, VoiceOver etiketi korunur. Expo Go'da native modül yokken mevcut gizleme/fallback davranışı bozulmaz; mobil typecheck ve auth-flow testleri yeşil olur. Hakan açıkça istemeden EAS/TestFlight build alınmaz.

- **V30 — Fal.ai desteğini ve kullanıcıya gösterilen tüm Fal referanslarını tamamen kaldır** (Claude, backend + legal).
  - **Ne:** Hakan'ın “Fal kullanmayalım” kararını eksiksiz uygula. `FAL_KEY` yapılandırmasını, `fal-birefnet` enum/route ve sağlayıcı implementasyonunu, `https://fal.run/...` çağrısını, Fal'a özel test fixture/testlerini, `.env.example`/deployment değişkenlerini ve güncel gizlilik/AI rıza metinlerindeki `fal.ai` ifadesini kaldır. Geçmiş commit ve migration kayıtlarına dokunma. Arka plan kaldırmada yalnız remove.bg production rotası kalsın; remove.bg yok/kota dolu/başarısız olduğunda karmaşık fotoğraf sessizce Fal veya düşük kaliteli yerel moda düşmesin, açık ve kullanıcıya anlaşılır hata dönsün.
  - **Neden:** Repoda Fal hâlâ çalıştırılabilir bir fallback olarak mevcut; buna rağmen ürün kararı Fal kullanılmaması yönünde. Kullanılmayan sağlayıcıyı config ve yasal metinde tutmak güvenlik yüzeyini büyütüyor ve App Store veri paylaşımı beyanını gereksiz yere karmaşıklaştırıyor.
  - **Kabul:** `rg -i "fal\\.ai|fal_key|fal-birefnet|fal\\.run" apps/api apps/mobile` güncel runtime, config, test ve legal dosyalarında sonuç döndürmez. `BACKGROUND_REMOVAL_MODE=auto` karmaşık fonda remove.bg kullanır; anahtar/yetki/kota/ağ hatasında düşük kaliteli fallback üretmeden belirlenmiş 4xx/5xx hata kodu verir. Background-removal testleri yeni sözleşmeyi doğrular; tüm API testleri ve typecheck yeşil olur. Railway'de eski `FAL_KEY` varsa Hakan'a panelden silme adımı açıkça bildirilir; Claude panel değişikliği yapmaz. Hakan açıkça istemeden deploy veya TestFlight build alınmaz.

### 2026-09-06 — Hakan kararı: mod bazlı sağlayıcı rotası (son karar)

- **V26 — Sağlayıcı seçimini tek global modelden çıkarıp mod bazlı, testli router'a bağla** (Claude; V03/V05/V13–V15/V19 ile birlikte).
  - **Ne:** Tek global `BFL_IMAGE_MODEL` seçimiyle bütün modları aynı modele göndermeyi bırak; merkezi ve tip güvenli capability/routing tablosu oluştur. Son karar tablosu: `background_remove` ve beyaz fon kesimi → remove.bg + deterministik Sharp kompoziti; `identity_lock` → `gpt-image-2` ile yalnız ürünsüz sahne ve kaynak ürün pikselleriyle yerel kompozit; `professional_reshoot` → mevcut zorunlu `gpt-image-2` hattı; `clothing_try_on` → V27'deki `gpt-image-2` beta hattı; `jewelry`, `home`, `vehicle` ve gerçekten desteklenen çok-referanslı açı varyasyonu → `flux-2-pro`; basit/logosuz standart sahne ve maliyet odaklı uygun işler → `flux-2-klein-9b`. Model seçimi istek gövdesinden kullanıcı tarafından keyfî değiştirilemez; server-side allowlist/router belirler. Her iş metadata'sında gerçek provider/model/route sürümü tutulur. Kimliği Koru'da ürün piksellerini FLUX'a yeniden çizdirme. Arka plan kaldırma üretken modele düşmez. Hiçbir premium rota başka modele sessiz fallback yapmaz; sağlayıcı yoksa kredi düşmeden açık `503` döner. Hakan'ın açık isteği olmadan TestFlight build/submit yapma.
  - **Neden:** 2026-09-06 canlı `/health` çıktısı üretimde `bfl/flux-2-klein-9b`, arka plan için `local-ai`, kıyafet için `fallback-to-scene-provider` gösterdi ve Hakan gerçek iPhone testinde hiçbir modun kabul edilebilir sonuç vermediğini bildirdi. Pro'ya geçmek üretken kaliteyi artırabilir; ancak 320×320 U2NetP maskesini, kıyafet geometrisini veya moda özel çıktı doğrulamasını kendiliğinden çözmez. Her şeyi Pro'ya yönlendirmek pahalı hataları büyütür.
  - **Kabul:** Router birim testleri yukarıdaki her modun tam provider/model sonucunu ve yapılandırma yokluğu davranışını doğrular. Özellikle profesyonel modun yanlışlıkla FLUX'a, takı/ev/araç modlarının Klein'a, kıyafetin FLUX/FASHN'a ve arka plan kesiminin üretken modele gitmediği negatif testlerle kanıtlanır. Takı için anatomi/parça-taş-logo, ev için oda perspektifi/ölçek/çakışma, araç için gövde-jant-far-logo/zemin kontrolü sonucu yayımlanmadan önce çalışır; kritik sapmada en fazla tek kontrollü retry veya iade vardır. Tek kaynaklı profesyonel çekimde açı kilitli, büyük açı için 2–3 gerçekten farklı aynı-ürün referansı zorunlu. V05 bütçe rezervasyonu seçilen gerçek modele ve referans sayısına göre hesaplanır; health/readiness gizli anahtar göstermeden etkin route tablosunun sürümünü bildirir. V15 veri setinde Klein 9B–Pro kör karşılaştırması yapılır; Pro anlamlı kalite kazancı göstermeyen mod Klein 9B'de kalabilir. Mock testler ücretli çağrı yapmaz; gerçek A/B testi ayrıca Hakan'ın USD bütçe onayını gerektirir.

### 2026-09-06 — Hakan kararı: FASHN kaldırma ve beyaz fonu ayrı düzeltme

- **V27 — FASHN'ı tamamen kaldır; kıyafet denemeyi GPT-Image-2 ölçümlü beta hattına taşı** (Claude; V05/V13/V15/V16).
  - **Ne:** FASHN istemci/çağrı/polling/hata sınıfları, env/config şeması, `render.yaml`, `.env.example`, health/capability etiketi, fiyat sabiti, test fixture'ları, mobil sağlayıcı/rıza listesi ve artık gerçeği yansıtmayan gizlilik/AI sağlayıcı metninden tamamen kaldır. Eski `FASHN_API_KEY` Render'da varsa çalışma zamanı artık okumamalı; canlı deploy sonrasında ayrıca ortam değişkeninden silinmesi için Hakan'a açık panel adımı bildir. Kıyafet denemede birinci girdi kişi, ikinci girdi tam kıyafet referansı olacak şekilde `gpt-image-2` Images Edit API kullan; üst/alt/elbise/dış giyim için ayrı bölge ve kimlik promptları. İlk sürüm `medium` kalite ve beta etiketi; kişi yüzü/vücudu/poz/arka planı ile kıyafet kesimi/deseni/logosu için üretim sonrası ayrı doğrulama. FLUX.2 Pro/Klein/Fal'a sessiz fallback yapma; OpenAI uygun değilse işlem başlamadan unavailable döndür ve kredi düşme.
  - **Neden:** Hakan FASHN'ın üründen çıkarılmasına karar verdi. Genel görsel model gerçek beden/ölçü doğruluğu garanti etmez; bu nedenle yalnız iki referanslı görsel önizleme sunulmalı. Resmî OpenAI dokümanı GPT-Image-2'nin çoklu yüksek sadakatli görsel düzenlemeyi desteklediğini belirtir, ancak bunu özel virtual try-on veya fiziksel beden garantisi olarak tanımlamaz.
  - **Kabul:** Repoda ve kullanıcıya gösterilen güncel legal/capability metninde FASHN kalmaz; geçmiş kayıtlar/migration bozulmaz. Yanlış vücut bölgesi, birden çok kişi, eksik beden kadrajı veya kıyafetin net görünmemesi ücretli çağrıdan önce reddedilir. En az 10 izinli örnekte yüz/vücut korunması, anatomi, kıyafet boyu-kesimi, desen/logo ve fotogerçekçilik kör puanlanır; V15 eşiği geçmezse production'da kapalı kalır. Sonuç "bedenime kesin olur" iddiası taşımaz. Mock testler ücretsizdir; gerçek test bütçesi Hakan'dan ayrıca onay alınmadan harcanmaz.

- **V28 — Beyaz fonu üretken modelden bağımsız, yüksek çözünürlüklü segmentasyonla düzelt** (Claude; V02/V06/V15).
  - **Ne:** Mevcut 320×320 U2NetP maskesini production kalite hattı sayma. Hakan 2026-09-06'da remove.bg testini seçti ve API anahtarını edindi; anahtar Git'e/PLAN'a/loga yazılmadan yerelde ve Render'da yalnız `REMOVE_BG_API_KEY` gizli env değişkeninden okunacak. Arka plan kaldırmayı sağlayıcı arayüzü arkasına al ve remove.bg `type=product`, tam çözünürlüklü, alfa kanallı PNG çıktısını kullan; yerel daha kaliteli model adayını aynı gerçek veri setinde doğruluk/bellek/hız/maliyet için daha sonra karşılaştır. Hakan Fal istemediği için Fal kullanma. Beyaz fon çıktısı doğrulanmış şeffaf kesimin gerçek `#FFFFFF` üzerine deterministik kompoziti olmalı; GPT/FLUX'a beyaz fon çizdirme. Aynı kaynak+segmentasyon sürümü için doğrulanmış kesimi cache'le; kota tüketimini tekrar etme.
  - **Neden:** Canlı `/health` `background_removal: local-ai` gösteriyor. Kod, kaynağı 320×320'ye esneterek maske çıkarıyor, maskeyi büyük görsele büyütüyor ve en büyük bileşenin %18'inden küçük bağlı parçaları silebiliyor; sap, askı, ince takı, sandalye ayağı ve ayrı parçalı ürünlerde kullanıcı testindeki bozulmayı açıklayabilir. FLUX.2 Pro veya GPT-Image-2'ye geçmek doğru alfa maskesi üretimini kendiliğinden çözmez.
  - **Kabul:** Opak RGBA, JPEG/HEIC, beyaz-üstüne-beyaz ürün, cam, saçak, sap, ince takı ve ayrı ayak/parçalar fixture + izinli gerçek fotoğraflarla test edilir. Beyaz modda ürün dışındaki pikseller tam `#FFFFFF`; şeffaf modda gerçek alfa vardır. Maske kenarı, eksik ana parça, foreground alanı ve bağlı bileşen kontrolü geçmeyen sonuç gösterilmez; kullanıcıdan daha iyi fotoğraf istenir. Hedef Render instance'ta OOM/502 yok ve p95 ölçülür. remove.bg 401/402/403/429/timeout yanıtlarında kredi düşmeden açık hata döner; karmaşık fotoğrafı sessizce düşük kaliteli U2NetP/local-basic sonucuna indirmez. `health` sağlayıcı adını anahtarı sızdırmadan bildirir. Anahtarın bulunmadığı production başlatması fail-fast veya arka plan aracını açıkça unavailable yapar. Resmî ücretsiz kota test içindir; ücretli pakete otomatik geçilmez. Arka plan silmenin ücretsiz kalıp kalamayacağı gerçek kabul-edilen-çıktı maliyetiyle yeniden fiyatlanır.

### 2026-09-06 — Kalite, güvenilirlik ve maliyet yol haritası

Bu bölüm **planlama** çıktısıdır; uygulama kodu, Render yapılandırması, ücretli API veya TestFlight bu incelemede değiştirilmedi. Claude uygulamadan önce güncel kodla maddeyi yeniden doğrulasın; tamamlanan aynı işi tekrarlamasın. Aşağıdaki ölçüm hedefleri mevcut başarı/hız iddiası değildir.

**İnceleme sınırı:** çalışma ağacı + API/mobil kaynak kodu + tek anonim canlı `/health` isteği. Canlı yanıt yaklaşık 1,53 sn: `local-ai`, `hybrid`, `bfl`, `flux-2-klein-9b`, `virtual_try_on: fallback-to-scene-provider`, `supabase-postgres`, `r2`. Bu yanıt yapılandırma bildirir; sağlayıcıya gerçek üretim, DB/R2 erişimi, uygulama açılış hızı veya deploy commit'ini kanıtlamaz. Bu turda ücretli görsel testi/iPhone testi yapılmadı. İnceleme sırasında Claude kimlik log/test işini `e915c81` commit'iyle tamamladı; aşağıdaki yeni işler onu tamamlar, yeniden yaptırmaz.

**Zaten var; yeniden inşa etme:** Postgres kayıt/kredi/iş saklama, Apple/e-posta giriş temeli, StoreKit imza ve tekrarlı ödeme doğrulaması, yerel arka plan silme, Klein 9B, modlara özel promptlar, yeniden kullanılan boş sahneler, kimlik rotası/karşılaştırması, günlük iş sayısı kapağı, 2 hoş geldin kredisi, saklama temizliği ve CI. Bunların varlığı bütün akışlarının üretimde doğrulandığı anlamına gelmez.

**Uygulama sırası:** P0 → P1 → P2. Önce V01/V03/V04/V05/V06; sonra sunucu paketi ve kalıcı işlem kayıtları; kalite veri setini bu değişiklikleri karşılaştırmak için erkenden hazırla. Mevcut Doing/Done kimlik log/test işi V03/V15'in ön çalışmasıdır; aynı değişikliği ikinci kez yapma. Bir maddenin başka kod dosyalarına bağımlılığı varsa Claude çakışan Doing işi bitmeden başlamasın. Her kod maddesi uygun otomatik testler + API/mobil typecheck ile kapanmalı; gerçek sağlayıcı testi için önce küçük, kullanıcı onaylı USD bütçesi gerekir. TestFlight yalnız Hakan açıkça istediğinde.

### P0 — Kredi, iş devamlılığı ve yanlış sonuç riskleri

- **V01 — Orijinal fotoğrafı bütün profesyonel giriş yollarında koru** (Claude, ilk iş).
  - **Ne:** Doğrudan Profesyonel Yeniden Çekim, tarama paketi ve galeri yeniden üretimi aynı kaynak/kimlik karar hattını kullansın. Karar öncesinde zorunlu arka plan silme yapılmasın; değişmemiş kaynak ile işleme türevi ayrı tanımlansın.
  - **Neden:** `App.tsx` doğrudan profesyonel araçta `quick_listing` bırakıyor; segmentasyonu atlayan koşul yalnız `pro_reshoot`. Analize kesilmiş/eksilmiş nesne gidebilir. `composeAngleVariant` değerlendirme yapıyor ama `identity_preserved` rotasına uymuyor; genel `compose` içinde `IMAGE_COMPOSITION_MODE=openai` de koruma yolunu atlayabilir.
  - **Kabul:** Tüm giriş yolları için cam/şeffaf ambalaj/kritik logo örneklerinde üretken nesne değiştirme çağrısı sıfır; güvenli ayakkabı/mobilya/sade aksesuar allow-list çalışır; tek kaynakta açı kilidi backend'de de uygulanır; angle/close-up her zaman gerçek kullanıcı kaynağına bağlanır, sadece AI çıktısı kimlik referansı olmaz. Sağlayıcı ayarı güvenlik rotasını devre dışı bırakamaz. İstenen açı güvenli üretilemiyorsa açık açıklama ve önceden tanımlı kredi politikası uygulanır.

- **V02 — Kesilmiş nesne doğruluğu ve Kimliği Koru geri dönüşü** (Claude; V01 ile birlikte).
  - **Ne:** `metadata.hasAlpha` yerine kaynak türü + gerçek maske/şeffaflık doğrulaması; kesim kalitesi kontrolü; cam, beyaz ürün, saçak ve ince takı için ayrı maske testleri. Beyaz fon varsayılanı ile isteğe bağlı şeffaf PNG çıktısını açıkça ayır.
  - **Neden:** Alfa kanalı olan ama tamamen opak PNG kesilmiş sayılabiliyor. Kimliği Koru ürünü yeniden çizmez, ancak hatalı kesim kaybolan sapı/logoyu geri getirmez; fallback çıktısında son kalite kontrolü yok. Şeffaf camdan görünen eski fonun kusursuz ayrılması her fotoğrafta mümkün değildir.
  - **Kabul:** Opak RGBA/JPEG/gerçek cutout yolları ayrı fixture'larla test edilir; önceden doğrulanmış maske tekrar üretilmez. Ürün dışındaki boş beyaz alan #FFFFFF, şeffaf seçenekte alfa doğrulanır. Kritik kayıp sonucu yayımlanmaz; yeniden fotoğraf veya ileride maske düzeltme önerilir. Tam görüntüye her defasında pahalı denetim yerine risk bazlı maske kontrolü uygulanır; zor cam örneği için başarı garantisi verilmez.

- **V03 — Yeniden denemede aynı görsele tekrar ödeme yapılmasını önle** (Claude; mevcut kimlik log/test işinin devamı, yeniden yazımı değil).
  - **Ne:** İşin alt aşaması, sağlayıcı task/request ID'si, çıktı anahtarı, deneme sayısı ve maliyet rezervasyonu kalıcı olsun. Sağlayıcı üretimi, sonucu indirme, kimlik denetimi ve R2 yazımı ayrı yeniden denenebilir adımlar olsun.
  - **Neden:** Kimlik reddinde iki üretim sınırı var; ancak genel ağ/depolama hatasında worker bütün işi tekrar çağırabiliyor. Sağlayıcı üretip ücret aldıktan sonra sonuç indirme hatası yeni POST'a dönüşebilir. Kimlik denetimi servis hatası da bugün gerçek kimlik uyuşmazlığı gibi ikinci ücretli üretime yol açabiliyor.
  - **Kabul:** Ağ kopması/R2 500/denetim timeout'u/worker restart hata enjeksiyonunda tamamlanmış sağlayıcı işi tekrar başlatılmaz; toplam üretim denemesi işin ömrü boyunca en fazla 2 ve USD sınırı içinde. Denetim sonucu `pass/fail/unavailable` ayrılır; unavailable görüntünün bozuk olduğuna kanıt sayılmaz, önce yalnız denetim denenir. POST kabul edildi mi bilinmeyen durumda destekleniyorsa sağlayıcı idempotency anahtarı kullanılır; desteklenmiyorsa sınırsız tekrar yerine belirsiz durum ve sınırlı uzlaştırma politikası. Sağlayıcı desteği olmadan mutlak exactly-once sözü verilmez.

- **V04 — Kredi düşümü + iş oluşturma tek veritabanı işlemi olsun** (Claude, P0).
  - **Ne:** İş kabulü, kredi rezervasyonu ve kuyruk kaydı atomik; istemci tekrarlarına sahiplik kapsamlı idempotency anahtarı. Batch kabulü de tümü ya da hiçbiri veya açık kısmi sözleşme kullansın.
  - **Neden:** `consumeCredits` ve `saveJob` ayrı; iş kaydı başarısız olursa kredi düşebilir. Batch'te bazı işler kaydedilip sonra tam iade yapılması ücretsiz çalışacak iş bırakabilir.
  - **Kabul:** Aynı istek 20 kez/eşzamanlı tekrarlandığında tek mantıksal iş/tek düşüm; aynı anahtar farklı payload ile reddedilir. DB hatasında bakiyesiz iş veya işsiz borç oluşmaz. Başarısızlık, iptal ve tekrar teslimde tek iade; eşzamanlı işlemde negatif bakiye yok. Mevcut satın alma idempotency'si korunur.

- **V05 — Günlük iş sayısına ek gerçek USD harcama kapağı** (Claude; V03/V04).
  - **Ne:** Sağlayıcı/model bazında her ücretli çağrıdan önce atomik tahmini bütçe ayır; gerçek kullanım ile uzlaştır. Kullanıcı + uygulama toplamı, rezervasyon + harcama, alarm ve yeni üretim kapatma anahtarı ekle.
  - **Neden:** `AI_GLOBAL_JOB_LIMIT_PER_DAY` bir iş sayacı, dolar bütçesi değil; bir iş farklı modeller/tekrarlar ile farklı tutar yakabilir. Kontrol-sonra-kayıt yarışları var. `/copy/generate`, analizler, fallback ve ilk sahne üretimleri de maliyet yaratır.
  - **Kabul:** Eşzamanlı istekler rezervasyon dahil belirlenen kapağı aşamaz; ana üretim, kalite kontrolü, metin, otomatik tekrar ve cache-miss sahne üretimi kapsanır. Sağlayıcı/iş/çıktı bazında ücret ölçülür, sırlar/görseller loglanmaz. Limitte yeni üretim nazikçe durur; giriş, geçmiş ve önceden üretilmiş indirmeler çalışır. Fiyat tablosu sürümlü; rezervasyon süre aşımında çalışmakta olan çağrının maliyeti yanlışlıkla serbest bırakılmaz. Bütçe miktarını Hakan seçer.

- **V06 — Bellek ve kuyruk dayanıklılığı; sonra Render plan kararı** (Claude ölçüm; Hakan ücretli plan onayı).
  - **Ne:** ONNX yükleme/inference, Sharp decode, yükleme ve çok referanslı üretimde tepe RSS/event-loop/iş süresi ölç. CPU ağırlıklı kesim ile dış sağlayıcıyı bekleyen işleri kontrollü ayrı çalıştır; kuyruk lease heartbeat/fencing ve kapanışta işi bırakma/sonraki worker'ın devam etmesi.
  - **Neden:** Aynı API sürecinde seri worker uzun üretimi beklerken kısa kesim işleri birikir. 8 dakikalık stale-job geri alma var, periyodik heartbeat yok. Sharp cache/thread sınırları zaten konmuş; körlemesine concurrency artırmak OOM'u büyütür.
  - **Kabul:** Hedef instance'ta 10 ardışık kesim + 3 eşzamanlı karışık istek ve ayrı soak testi sırasında OOM/restart/502 yok; tepe bellek için en az %25 güvenlik payı veya ölçülmüş daha uygun kapasite. Sağlayıcı beklemesi health/auth'u bloke etmez. 8 dakikayı aşan simüle iş iki worker'da iki kez sahiplenilmez; restart'ta V03 kaydından sürer. Ölçüm raporuna göre plan öner; satın alma/deploy otomatik yapılmaz. **Starter da 512 MB: uyku sorununu azaltması RAM sorununu çözdüğü anlamına gelmez. Ping servisi OOM çözümü değildir.**

- **V07 — Üçlü paket ve batch'i telefondan sunucuya taşı** (Claude; V03/V04/V06).
  - **Ne:** Kalıcı üst paket işi ve bağlı alt çıktılar; tek paket kimliğiyle ilerleme, kaldığı yerden devam, kısmi başarı ve kredi muhasebesi. Ürün kaynakları ve seçilen sahneler veritabanında kayıtlı olsun.
  - **Neden:** `complete_listing` mobilde sıralı API çağrılarıyla yönetiliyor; tek `ACTIVE_JOB_KEY` mevcut alt işi kurtarsa da uygulama kapanınca kalan paketi başlatma garantisi yok.
  - **Kabul:** 1., 2. ve 3. aşamada uygulamayı kapat/aç, bağlantıyı kes ve sunucuyu yeniden başlat: aynı paket tamamlanır, yeni kredi düşmez. Kullanıcı 1/3, 2/3, 3/3 görür; başarısız alt çıktı ayrı yeniden denenir. İş iptalinde başlamamış ücretli aşama çalışmaz; sağlayıcıda zaten başlamış işin geri alınamayabileceği açıklanır. Kısmi teslim/iade politikası satın alma öncesi görünür. Mevcut bir ana görsel + yeniden kullanılabilir sahne yaklaşımı korunur; üç farklı açı vaat edilmez.

- **V08 — Şifre kurtarma ve üretim ortamı üyelik kapıları** (Claude; gerektiğinde Hakan domain/hesap erişimi).
  - **Ne:** Resend doğrulanmış gönderici ve TR/EN e-posta, şifre sıfırlama/yeniden gönderim, email doğrulama ve oturum iptali uçtan uca çalışsın. Google girişini yalnız production OAuth testi geçince aç; Apple/e-posta girişini koru.
  - **Neden:** Production `eas.json` şifre sıfırlamayı kapatıyor; Google kimlikleri yalnız preview/development'ta. Backend fonksiyonu var demek müşterinin hesabını kurtarabildiği anlamına gelmiyor.
  - **Kabul:** Gerçek iPhone'da uygulama açık/kapalı, kurulu/kurulu değil durumlarında doğrulama/reset bağlantısı anlamlı sonuç verir; token tek kullanımlı/süreli, hesap varlığını sızdırmayan yanıt, hız sınırı, eski oturumların politikaya uygun iptali testli. Production doğrulama gerekliliği ve Google capability açıkça doğrulanır. Apple private relay ve sosyal/e-posta çakışması testlenir. Uygulama kurulmadıysa güvenli web yönlendirmesi sağlanır; sırf düğme görünmesi tamam sayılmaz.

- **V09 — Satın alma tamamlanması ve Apple iade bildirimleri** (Claude; V04, V10).
  - **Ne:** StoreKit işlem dinleyicisini kredi ekranı yerine oturum/uygulama seviyesinde yönet; yarım/ertelenmiş işlemleri yeniden uzlaştır. App Store Server Notifications V2 ile imzalı refund/refund-reversed olaylarını idempotent işle.
  - **Neden:** Mevcut listener CreditsScreen yaşam döngüsüne bağlı; geç gelen işlem ekran kapalıyken yakalanmayabilir. İlk ödeme imzası/tekrar kredileme korunmuş, fakat daha sonra Apple'dan gelen iade akışı eksik.
  - **Kabul:** Ödeme sonrası ekranı kapat/aç, uygulamayı öldür, backend'i erişilemez yap, onayı geciktir: doğrulanmış satın alma tam bir kere işlenir; backend onayı gelmeden finish edilmez. Bildirim tekrarında tek ledger olayı; bilinmeyen işlem güvenli şekilde uzlaştırılır. Sandbox/production bakiyesi ve AI harcama limiti ayrılır; TestFlight testi kontrolsüz gerçek üretim kredisine dönüşmez. Tüketilmiş kredi paketlerini Apple'dan yeniden verilecek satın alma gibi “geri yükle” diye vaat etme; mevcut bakiye sunucudan alınır. Apple iade ettikten sonra tüketilmiş kredi için politika Hakan tarafından onaylanır.

- **V10 — İş geçmişinden bağımsız kredi defteri** (Claude; V04 ile tasarla).
  - **Ne:** Satın alma, hoş geldin, harcama, iade, yönetici düzeltmesi ve Apple iadesi bağımsız kalıcı kredi olayları; bakiye uzlaştırma ve sayfalama.
  - **Neden:** `/credits/history` harcama/iade satırlarını son 100 işten türetiyor; 30 günlük iş temizliği eski kredi hareketlerini görünmez yapar. Hoş geldin kredisi satın alma olarak listeleniyor.
  - **Kabul:** 30 gün sonrası görseller/işler temizlense de gerekli finansal kredi kayıtları kaybolmaz; saklama süresi gizlilik/vergi yükümlülüklerine göre ayrıca belirlenir, süresiz kişisel veri tutma varsayılmaz. Bakiye = açılış + kayıtlı hareketler; eski kayıtlara kanıtsız geçmiş uydurulmaz. TR/EN etiketler doğru; 100+ hareket sayfalanır. Hesap silme ile yasal saklama/pseudonimleştirme politikası uyumludur.

- **V11 — Hesap/görsel silme sonunda gerçekten temizlik** (Claude; V03/V07).
  - **Ne:** Depolama hatalarını dayanıklı silme kuyruğuna kaydet; hesap silindikten sonra aktif işler çıktı yayımlamasın. R2 `users/` lifecycle ve veritabanı retention'ının canlıda eşleştiğini doğrula; geçici/kimsesiz çıktıları temizle.
  - **Neden:** `Promise.allSettled` hesap silmeyi bloke etmez ama başarısız nesne silmesini sonradan tekrar edecek kayıt yok. DB purge tek başına R2 objesini silmez; lifecycle script'inin repoda olması canlıda kurulu olduğunu kanıtlamaz.
  - **Kabul:** R2 kapalıyken hesap silinir, erişim hemen kapanır, hizmet dönünce bekleyen nesneler temizlenir; sürmekte olan üretim yeni yetim çıktı bırakmaz. Süresi dolmuş nesneye tekil sonuç endpoint'inden yeniden signed URL verilmez; mevcut signed URL'nin kendi süresince geçerli kalabileceği politikada doğru anlatılır. Orijinal/maske/thumbnail/referans/fallback nesnelerinin sahiplik ve retention kaydı var. Apple ile giriş hesap silmede token iptali gereksinimi uygulanır/doğrulanır. Gerçek kullanıcı verisi üzerinde test yapılmaz.

### P1 — Her modun verdiği sözü yerine getirmesi

- **V12 — Kaynak, referans ve açı deneyimi** (Claude; V01/V07; önceki referans toplama maddesinin kapsamı).
  - **Ne:** Profesyonel akışta 1–3 kaynak ve ön/45°/detay rehberi; açı koru/değiştir kullanıcının seçimi olsun. Aynı ürünün farklı açıları olduğu doğrulansın; kaynak ve türev ilişkisi sunucuda tutulup galeri/resume'da geri gelsin.
  - **Neden:** İki farklı object key aynı fotoğrafın yeniden yüklenmesi olabilir. İki fotoğraf olması görünmeyen her ayrıntıyı kanıtlamaz. Galeriden açma/resume mevcut yerel referans state'ine güvenmemeli.
  - **Kabul:** Aynı dosya ve yakın kopya iki referans olarak sayılmaz; farklı ürün/yanlış organ/uygunsuz kadraj için ücretli üretimden önce yönlendirme yapılır. Tek fotoğrafta büyük açı değişimi backend'de reddedilir; iki kaynak otomatik olarak açı değiştirme izni sayılmaz. Kullanıcı A'nın eski referansları B'nin işine taşınmaz. Kamera rehberi TR/EN; küçük yazı için detay referansı gösterilir. Görsel kalite puanı ürünün tamamen kadraja sığdığını tek başına kanıtlamaz.

- **V13 — Kıyafet denemede gerçek sağlayıcı ve dürüst hizmet seviyesi** (Claude; Hakan API/bütçe kararı; V03/V05).
  - **Ne:** Direct FASHN `tryon-v1.6` hattının gerçek erişimini test et; generic Klein denemesi ile özel VTO'yu capability/sonuç metadata ve fiyatlandırmada ayır. Fal kullanma. Sağlayıcı yokken sessizce farklı kalite sınıfına geçme.
  - **Neden:** Canlı `/health` özel VTO yerine `fallback-to-scene-provider` bildiriyor. Kodda FASHN entegrasyonu bulunması üretimde FASHN kullanıldığı anlamına gelmiyor.
  - **Kabul:** Sağlayıcı yapılandırılmadı/401/429/timeout senaryolarında doğru durum ve ücret politikası. Aynı izinli kişi+kıyafet örneklerinde Klein ve direct VTO kör karşılaştırılır; kumaş/desen/logo, giysi boyu, yüz/vücut korunması ve anatomi ayrı değerlendirilir. Kalite artışı kabul edilen sonuç başına maliyeti haklı çıkarıyorsa premium VTO açılır; aksi halde beta/kısıtlı mod. Gerçek beden/ölçü uyumu garantisi verilmez; görsel önizleme olduğu açıklanır.

- **V14 — Takı, ev ve araç için mod bazlı son kontrol** (Claude; V03/V05/V12).
  - **Ne:** Mevcut özel promptlara ek doğrulama ve uygun ürün/konum seçimi: takıda parça sayısı/taş/desen/uzuv; evde oda geometrisi/konum/ölçek/örtüşme; araçta gövde/jant/ayna/logo ve zemin/ışık/yansıma.
  - **Neden:** `visualize` bu modlarda çıktıyı kimlik karşılaştırması yapmadan kaydediyor. Ürün fotoğrafını koruma kontrolü tek başına doğru anatomiyi, mobilyanın odaya sığmasını veya gerçekçi park yerini doğrulamaz.
  - **Kabul:** Her mod için en az 10 izinli sabit örnek ve insan puanlama yönergesi; kritik değişiklikler kullanıcıya otomatik başarı olarak sunulmaz. Kontrol hatası ile hizmet kesintisi ayrıdır. Gerçek boyut yoksa takı/mobilya ölçüsü “yaklaşık” olarak anlatılır; kesin sığma/beden iddiası yapılmaz. Hedef alan/ölçek düzenleme veya daha iyi referans isteme seçenekleri tanımlanır. Gereksiz tüm görüntü üretimi yerine mümkün olan yerleşim/maske düzeltmesi tercih edilir.

- **V15 — Kimlik ve görsel kalite için sabit regresyon veri seti** (Claude; ilk hazırlık erken, final koşusu V01–V14 sonrası).
  - **Ne:** Önce cam/logolu ürün/ayakkabı/sade aksesuar/mobilya için 5 gerçek örnekle rotayı doğrula; sonra ürün, kıyafet, takı, ev, araçtan 10'ar adet olmak üzere 50 örnekli sürümlü izinli set. Zor örnekler: beyaz üstüne beyaz, opak RGBA, cam sapı, küçük yazı, kötü ışık, kesik kadraj, yinelenen referans. Prompt/model değişikliklerinde aynı seti kullan.
  - **Neden:** Unit testler piksel kalitesini veya görsel hakemin doğru kararını ispatlamaz; LLM puanı kalibre edilmiş başarı olasılığı değildir. Mevcut kimlik log/test işi yararlıdır ama gerçek ürün ölçümünün yerine geçmez.
  - **Kabul:** Kör insan değerlendirmesi: ürün sadakati, gerçekçilik, talimata uyum, kullanıma uygunluk ayrı; ilk denemede kabul, tekrar, güvenli fallback, yanlış kabul ve kabul edilen sonuç başına USD raporlanır. Cam/logo rotasında generative çağrı olmaması ve angle fail'de tek iade mevcut testlere eklenir/varsa korunur. İlk sürüm hedefi mod başına en az %90 insan-kabul ve benchmark'ta kritik kimlik bozulması gösterilmiş sonuç sayısı 0; karşılamayan mod kısıtlanır/beta kalır. Küçük setten genel “%90 başarı” pazarlama iddiası çıkarılmaz. Ölçüm sırası mock → 5 örnek → onaylı bütçeyle 50; görseller/kişisel veriler git'e konmaz.

- **V16 — Sonuç açıklaması, fallback bedeli ve kullanıcı kontrolü** (Claude; V01/V10; önceki quality_notice maddesinin devamı).
  - **Ne:** `route`, `provider`, `model`, `reason_code`, `attempt_count`, kaynak ilişkisi ve kontrol durumu ayrı alanlarda saklansın; `quality_notice` canlı sonuç/galeride TR/EN gösterilsin. Orijinal-sonuç karşılaştırması ve “ürün değişmiş” geri bildirimi olsun.
  - **Neden:** Bazı BFL sonuçları teknik olarak `mode: openai` dönüyor; route puanı string içinde, mobil sonuçta görünmüyor. İstenen perspektif yerine ucuz Kimliği Koru teslim edilmişse kullanıcı aynı hizmeti aldığını sanabilir.
  - **Kabul:** Ürüne dokunmadan arka plan değişti / açı kilitli / üretim kontrolü geçti / güvenli dönüş ayrı açıklanır; sağlayıcı hataları ve iç puanlar ham gösterilmez. “%91 kimlik” yerine kontrol durumu göster; skoru yüzde başarı garantisi gibi sunma. Hakan'ın onayladığı kredi farkı/iade politikası tek ledger olayı ile uygulanır. Yeniden üretim ücretsiz hata telafisi mi ücretli yeni tercih mi önceden açık; otomatik pahalı model yükseltmesi yok.

- **V17 — Ürün kategorisine uygun sahne ve yerleşim** (Claude; V02/V12).
  - **Ne:** Var olan 4 sahne/cache sistemini kategori, kamera yüksekliği, boş yerleşim alanı, ışık yönü, zemin ve en-boy oranı metadata'sıyla geliştir. Ayakkabı/kozmetik için tezgâh; koltuk için oda zemini; araç için uygun geniş dış mekân gibi uyum filtresi.
  - **Neden:** Sabit merkez boyutu/gölge/floorY tüm ürünlere aynı fiziksel ortamı vermez; önceden üretilmiş güzel fon tek başına perspektif uyumu sağlamaz.
  - **Kabul:** Nesne havada yüzmez, masa üstünde uygunsuz mobilya/araç önerilmez; taban teması, gölge ve ölçek kalibrasyonu referans setinden geçer. Ölçü olmadan fiziksel ölçek kesinliği iddia edilmez. Kişisel veri içermeyen boş sahneler ortak cache; kullanıcı ürünü/odası/yüzü kullanıcılar arasında yeniden kullanılmaz. Var olan cache tekrar inşa edilmez; anahtar prompt/sahne/model sürümünü içerir.

### P2 — Maliyet optimizasyonu, mobil deneyim ve yayın kapıları

- **V18 — Aynı ürün için analizi/maske üretimini tekrar ödeme** (Claude; V03/V11/V15).
  - **Ne:** Kullanıcıya ait kaynak hash'i + model/prompt/maske sürümü ile analiz ve doğrulanmış kesim cache'i. Üçlü pakette bir ana üretim ve kaynak maskesiyle iki sahne varyantını tekrar kullan; her sonucu bağımsız yeni nesne çizimi olarak üretme.
  - **Neden:** Boş fon cache'i zaten var; gerçek ek tasarruf aynı ürüne tekrar analiz/segmentasyon/üretim yapmamak. Her otomatik retry, girdi kalitesi sorunuysa aynı hatayı pahalı biçimde tekrarlar.
  - **Kabul:** Aynı ürünle farklı sahnede aynı geçerli maske/analiz kullanılınca ikinci çağrı sayısı testle düşer; referans/prompt değişimi cache'i doğru bozar; hesap silme cache'i temizler. Önce/sonra ölçümünde insan-kabul oranı gerilemeden kabul edilen çıktı başına toplam maliyet düşer. Gerçek açı veya fiziksel ışık değişimi gerekiyorsa 2D yapıştırma aynı hizmetmiş gibi sunulmaz.

- **V19 — Klein 9B temel kalsın; ucuz/premium modelleri ölçümle seç** (Claude plan/test; ücretli karşılaştırma Hakan onayı).
  - **Ne:** Varsayılan 9B korunur. 4B yalnız daha basit, ürünün yeniden çizilmediği uygun işlerde ölçümlü deney; Pro yalnız kullanıcı seçimi/önceden onaylı bütçe ve kalite veri setinde anlamlı kazanç varsa. Mod başına gerçek maliyet ve kabul oranıyla karar.
  - **Neden:** 1 MP + tek referansta 4B yaklaşık $0.015, 9B $0.017: fark sadece $0.002. Küçük tasarruf daha çok başarısız yeniden denemeyle kaybolabilir. Her şeyi Pro'ya geçirmek temel sorunu çözmez.
  - **Kabul:** Aynı girişler/çıktı boyutu ve eşit insan değerlendirmesiyle net USD/kabul edilen çıktı tablosu; eski ve yeni prompt sürümleri korunur. Çözünürlüğü körlemesine küçültme; BFL her referansı ayrı en az 1 MP ücretlendirdiğinden 1024→512 referans küçültmesi otomatik API tasarrufu değildir. 9B ticari self-host için lisans + GPU + operasyon maliyeti araştırılmadan “ücretsiz” denmez; mevcut düşük hacimde GPU kiralama/sunucu taşıma yapılmaz.

- **V20 — Galeri, signed URL ve ağ maliyeti** (Claude; V07/V11/V12).
  - **Ne:** Cursor sayfalama, küçük thumbnail, görünür öğeleri yükleme, aktif iş varken uyarlanır polling; URL süre bitiminde/foreground'da güvenli yenileme. Birden fazla aktif iş ve kaynağı sunucudan geri yükleme.
  - **Neden:** Galeri tekrarlarında son 100 iş/nesne sahipliği/signed URL işleri gereksiz yineleniyor; kısa ömürlü URL'yi uzun süre state'te tutmak açılmayan görsele dönüşebilir.
  - **Kabul:** 150+ görselli hesapta tüm geçmiş sayfalanır, tam çözünürlük liste için indirilmez; URL süresi geçtikten sonra tekrar açma çalışır. İş yokken sık polling durur, arka planda gereksiz istek yok; test hesabında önce/sonra istek/byte/SQL sayısı raporlanır. Kaynak bağları ve hesaplar arası ayrım korunur.

- **V21 — Ürün sözü ve mobil kullanılabilirlik testi** (Claude; iPhone testinde Hakan).
  - **Ne:** Misafir gezinme korunur, kayıt üretim/kaydetme gibi hesap gerektiren adımda istenir. TR/EN eksikleri, beyaz/şeffaf çıktı metni, tek/üç sonuç, açıda kilit nedeni, izin/çevrimdışı/boş durumlar, erişilebilirlik, safe-area/klavye ve düşük bellekli cihaz QA'sı.
  - **Neden:** Kodda bazı açıklamalar gerçek akışla çelişiyor; estetik ekranlar kesik bağlantı/izin reddi/iş devamı sorunlarını çözmez. Bunların hepsi görsel cihaz testi olmadan bozuk diye varsayılmaz.
  - **Kabul:** Küçük/büyük iPhone, büyük yazı, VoiceOver, TR/EN, fotoğraf izni sınırlı/reddedilmiş, LTE/Wi-Fi kopması ve oturum süresi dolması matrisi geçer. Uygulama kabuğu backend health'i beklemeden açılır; belirlenen cihazda soğuk/sıcak açılış ayrı ölçülür. Fiyatlar StoreKit `displayPrice` kaynağından kalır: Türkçe dil = zorunlu TL değildir, Apple mağaza bölgesi para birimini belirler. Sonuç sayısı ve kredi bedeli gerçek işe göre gösterilir.

- **V22 — Mod bazlı maliyet defteri ve paket kârlılığı** (Claude; V05/V09/V10/V15).
  - **Ne:** Sağlayıcı maliyeti, kalite kontrolü, tekrar, başarısız iş, kullanıcıya iade, R2/compute payı ve fiilî App Store net geliri ile mod/paket katkısı raporu. Kredi paketleri 10/30/100 mevcut; satış fiyatı ile işlem kredi maliyetini ayrı değerlendir.
  - **Neden:** Tek API isteğinin ucuzluğu toplam kâr demek değil. FASHN ile basit sahnenin aynı kredi sınıfında kalması zarar ettirebilir; ücretsiz kesim API açısından ücretsiz olsa da RAM/CPU kullanır.
  - **Kabul:** İlk 100 onaylı/gerçek üretimden sonra model, mod, deneme, ilk-kabul, nihai-kabul ve USD/kabul edilen çıktı raporu; ilk ölçüm öncesi onaylı sentetik fatura fixture'larıyla doğrulama. Vergi/komisyon varsayımları açık, fiilî Apple proceeds ile uzlaştırılır; Türkiye vergi oranları kod içinde tahminen sabitlenmez. Sabit sunucu gideri hacme bölünür; kötü senaryoda yüksek retry/FASHN payıyla paket marjı pozitif değilse fiyat/limit revizyonu Hakan'a sunulur. Ölçüm gelmeden sınırsız abonelik veya bedava premium deneme başlatılmaz.

- **V23 — Sağlık, sürüm, Sentry ve kontrollü canlı yayın** (Claude; servis/DSN/deploy Hakan kararı).
  - **Ne:** Yaşam kontrolü ve bağımlılık readiness ayrı; commit SHA ve mobil uyum sürümü, güvenli feature flags, production zorunlu config doğrulaması. Sentry/alternatifinde crash + iş/request korelasyonu; sürümlü migration, yedekleme/geri dönüş kontrol listesi.
  - **Neden:** `/health` hep `ok:true` ve config etiketi dönüyor; BFL görünmesi son commit'in deploy edildiğini kanıtlamaz. `DATABASE_URL` yoksa MemoryStore'a düşmek production'da kalıcılık kaybını gizleyebilir. `autoDeploy:false` nedeniyle kod ve canlı sürüm ayrı doğrulanmalı.
  - **Kabul:** Production eksik DB/R2 veya gerekli model yapılandırmasında fail-fast; ücretli sağlayıcıyı her health çağrısında test etmeden readiness/son başarılı işlem takibi. DB kapalıyken health/readiness doğru ayrılır. Test hatası dashboard'a gelir, PII/token/signed URL/görsel gönderilmez. Son onaylı SHA deploy/readback ile eşleşir; migration başarısızlık ve rollback provası yapılır. Eski TestFlight/app sürümüyle geriye uyum testli. Bu plan deploy yetkisi değildir.

- **V24 — Hoş geldin kredisi ve ücretsiz uçların kötüye kullanım sınırı** (Claude; V05/V08/V10).
  - **Ne:** Kayıt başına verilen mevcut 2 krediyi doğrulama ve kullanıcı bazlı adil limitlerle koru; hesap sil-yeniden aç senaryosu, ücretsiz kesim ve metin uçlarının kaynak tüketimi incelensin. Genel kullanım kısıtlaması için rate limit + günlük bütçe birlikte.
  - **Neden:** `welcome:<userId>` aynı hesapta çift krediyi önler; hesabı silip yeni ID ile açmak aynı koruma değildir. Sadece IP engellemesi ortak Wi-Fi kullanıcılarını da etkileyebilir.
  - **Kabul:** Doğrulanmamış/çok hızlı tekrarlanan kayıtlar ücretli AI harcamasını artırmaz; abuse testinde günlük USD kapağı korunur. Saklanan tekrar-kayıt sinyalleri amaç/süre ve hesap silme politikasıyla uyumlu, gereksiz cihaz parmak izi yok. Meşru ikinci giriş/Apple relay hesabı yanlışlıkla kilitlenmez; destek yolu var.

- **V25 — App Store yayın kapısı ve tek sürüm kontrol listesi** (Claude hazırlık; Hakan panel/yayın onayı).
  - **Ne:** Güncel build/SHA/model/capability tek kontrol listesinde; AI paylaşım rızası ve legal sayfaları gerçek sağlayıcılarla, App Privacy formu gerçek veri akışıyla eşleştir. IAP/hesap silme/demo hesap, destek URL, screenshot ve yerelleştirme kontrolü. Sürüm bilgisi tutarsız eski dokümanları Claude uygun işte güncellesin.
  - **Neden:** Eski teslim notlarında farklı build'ler/Google durumu var; mevcut izin ekranı ve gizlilik metni bulunması yeni sağlayıcı veya kullanım amacını otomatik kapsamaz. App Store onayı garanti edilemez.
  - **Kabul:** Güncel sürümden alınmış TR/EN ekranlar, gerçek StoreKit paketleri ve sandbox uçtan uca ödeme, giriş/reset/silme, AI rızası verilmeden dışa kişisel fotoğraf gönderilmemesi doğrulanır. Hesap değişimi/sağlayıcı-amacı değişince gereken rıza sürümü yönetilir. App Privacy'ye soyut bir “AI paylaşımı: Yes” kutusu uydurulmaz; Apple'ın gerçek veri türü/amaç/ilişkilendirme soruları doldurulur. Kritik P0 açıkken veya bir mod V15 eşiğini geçmemişken o mod genel kullanıma açılmaz; son gönderim yalnız Hakan isteğinde.

### Ölçülecek başarı kapıları

- İş/kredi doğruluğu: hata enjeksiyonlarında çift ücret/düşüm/iade yok, kayıp paket yok; provider tarafındaki belirsiz kabul durumu ayrıca raporlanır.
- Kalite: mod başına insan-kabul, ilk denemede kabul ve ağır kimlik bozulmasının yanlış kabulü ayrı. Tek bir global “başarı yüzdesi” yok.
- Hız: örnek cihazda sıcak uygulama kabuğu için <2 sn; sıcak backend iş kabulü p95 <1 sn; hedef yükte profesyonel tek çıktı p50 <25 sn, p95 <60 sn **ilk hedef**, ölçümle revize edilir. Cold start, upload, kuyruk, sağlayıcı, QA, indirme ayrı zamanlanır. Üçlü paket ve özel VTO için ayrı hedef belirlenir; provider reklam hızı uçtan uca hız sayılmaz.
- Maliyet: toplam değişken gider / insan tarafından kabul edilmiş sonuç; yalnız başarılı provider çağrısının ücreti değil. Sabit gider ve App Store net geliri ayrı raporlanır.
- Yayın: temel auth/ödeme/silme/saklama/iş devamı testi + CI yeşil + sınırlı gerçek cihaz testi. Otomatik test veya tek health isteği “kusursuz” kabulü değildir.

### Maliyet notları ve kaynaklar — 2026-09-06

Planlama hesabı: çıktı 1024×1024; her kaynak en fazla 1 MP; tek deneme; standart liste fiyatı. Vergi/kur/QA/altyapı ve tekrarlar dahil değil. Sağlayıcı fiilî request maliyeti esastır.

| İş | Yalnız sağlayıcı üretim maliyeti |
| --- | ---: |
| Klein 9B, 1 kaynak | $0.017 |
| Klein 9B, 2 kaynak (örn. nesne + ortam) | $0.019 |
| Klein 9B, 3 kaynak | $0.021 |
| Klein 4B, 1 kaynak | $0.015 |
| FLUX.2 Pro, 1 kaynak | $0.045 |
| Direct FASHN tryon-v1.6, 1 çıktı | $0.075 |

BFL hesabı: 9B ilk çıktı MP $0.015 + referans başına $0.002; 4B $0.014 + $0.001; Pro $0.03 + $0.015. Her referans/çıktı ayrı üst MP'ye yuvarlanır. 9B tek kaynakta iki üretim $0.034; 1000 iş ve %20 tek yeniden üretim varsayımıyla $20.40 (yalnız image API). Aynı hacimde 4B/9B taban farkı $2; kaliteyi bozacak düşüş çoğu zaman buna değmez. Bu iş karışımı ve tekrar yüzdesi örnektir, Vitrivo ölçümü değildir.

OpenAI kontrolünün gerçek ücreti token usage'dan alınmalı. Mevcut varsayılan gpt-4.1-mini için 1M input $0.40 / output $1.60; bir kontrolün varsayımsal toplam 3000 input + 300 output token kullanması $0.00168 eder. Fotoğraf/token sayısı bu örnekten çıkarılamaz. R2 Standard liste fiyatı $0.015/GB-ay + işlemler, egress ücretsiz; free tier/gerçek GB ayrıca hesaba katılır. Yerel ONNX çağrısı için dış API faturası yok, compute maliyeti var. Ücretli Starter'ın RAM'i Free gibi 512 MB; daha fazla bellek ihtiyacı ayrıca çözülmeli.

Kaynaklar: [BFL fiyatlandırma](https://bfl.ai/pricing?category=flux.2), [BFL API fiyat dokümanı](https://docs.bfl.ai/quick_start/pricing), [FASHN API](https://help.fashn.ai/plans-and-pricing/api-pricing), [OpenAI gpt-4.1-mini](https://developers.openai.com/api/docs/models/gpt-4.1-mini), [Render plan belleği](https://render.com/docs/compute-plans), [Render Free](https://render.com/docs/free), [R2](https://developers.cloudflare.com/r2/pricing/), [Apple iade bildirimleri](https://developer.apple.com/documentation/storekit/handling-refund-notifications), [Apple inceleme kuralları](https://developer.apple.com/app-store/review/guidelines/).

**Bu tur kapsamı dışında:** yeni mod ekleme, model/sunucu aboneliği satın alma, ücretli A/B üretimi, Render deploy, EAS build/submit. Önce mevcut modların doğruluğu ve ölçümü.

## Doing

## Done

- **Auth / e-posta / sonuç ekranı sprinti (Hakan'ın 2026-09-07 doğrudan talimatı; Codex backlog'u dışında)** — commit'ler `aae3f5c`, `40b8fc9`, `80ba952`, `d5c7689`, `22991e3` + testler (2026-09-07). AI modeli/prompt/kredi/fiyat değişmedi; EAS/TestFlight build alınmadı.
  - **Google production girişi:** `eas.json` production env'ine Web/iOS Client ID + URL scheme; sağlayıcı seçicisine resmî `GoogleSigninButton` (guard'lı `require`, Expo Go'da gizli — gerçek build ile doğrulanacak); iptal kodları sessiz, config/ağ hatası `showError`. Backend audience/`GOOGLE_CLIENT_IDS` doğrulaması aynen.
  - **Signup sözleşmesi:** mobil `SignupResponse` tipi + `authFlow.resolveSignupOutcome()`; `access_token` gelirse doğrudan `completeAuthentication`, yalnız `requires_email_verification=true` ise verify ekranı.
  - **Şifre sıfırlama:** `EXPO_PUBLIC_PASSWORD_RESET_ENABLED=true`; `password-reset-service` TR/EN markalı mobil HTML + düz metin (buton, 30 dk/tek kullanım, "istemediysen yoksay", destek linki). Backend akışı (hash'li tek kullanımlık 30 dk token, generic 202, `revokeAllSessions`) zaten doğruydu.
  - **ScanLine:** `absoluteFill` + `onLayout` ile gerçek yükseklik, sabit 300px kaldırıldı, tam üst→tam alt→geri ~2 sn döngü, gradient+glow, `pointerEvents="none"`, unmount'ta stop, Reduce Motion'da statik çizgi.
  - **BeforeAfterSlider (ui.tsx):** PanResponder, AFTER alt katman / BEFORE soldan kırpılan üst katman, %50 başlangıç, 42pt tutacak, `l()` etiketleri, adjustable a11y. Kaynak yoksa veya `before===after` ise Compare sekmesi gizli + açıklama. Ölü `showAfter` state silindi.
  - **Railway/legal:** `legal-pages.ts`, `apple-iap-service.ts`, `config.ts`, `README.md`, `STORE_SUBMISSION.md` Render→Railway. Gizlilik sayfasındaki AI sağlayıcı listesi (OpenAI, Azure OpenAI, FLUX, remove.bg, fal.ai, Photoroom) gerçek routing ile eşleşiyor; değişiklik gerekmedi.
  - **Testler:** `apps/api/tests/mobile-auth-flow.test.ts` (signup outcome / compare uygunluğu / slider clamp). API vitest tamamı + mobil/API typecheck + expo-doctor yeşil.

- **V26 + V27 — Mod bazlı sağlayıcı router'ı + FASHN'ın tamamen kaldırılması** — commit `e078bd2` (2026-09-07). İki madde tek refactor'da; kod dosyaları ayrılamadığı için tek commit.
  - **Yeni `src/services/image-router.ts`** — `ROUTE_TABLE_VERSION` + sabit tablo: `background_remove→removebg`, `identity_lock`/`professional_reshoot`→`openai/gpt-image-2`, `clothing_try_on`→`openai/gpt-image-2` (beta), `placement_jewelry`/`placement_home`/`placement_vehicle`/`angle_variant_supported`→`bfl/flux-2-pro`, `standard_scene`→`bfl/flux-2-klein-9b`. `routeForVisualization()`, `routeProviderConfigured()`, `estimateRouteCostUsd()` (V05: seçilen gerçek modele göre rezervasyon).
  - **V27:** `FASHN_API_KEY`/`VIRTUAL_TRYON_MODE` config şemasından, `render.yaml`, `.env.example`'dan kaldırıldı; `FASHN_DIRECT_TRYON_USD` sabiti silindi; `generateClothingTryOn`/`readFashnOutput`/`fashnResponseError` + tüm `api.fashn.ai` çağrıları silindi. Legal sayfaları + mobil `AI_PROVIDERS` + `STORE_SUBMISSION.md`: FASHN → remove.bg (V28 sağlayıcısı). Çalışma zamanı artık `FASHN_API_KEY` okumuyor. **Hakan: Render panelinden `FASHN_API_KEY` ortam değişkenini elle sil.**
  - **V27 kıyafet deneme:** yeni `SceneGenerationService.clothingTryOn()` — `gpt-image-2` Images Edit API, 1. girdi kişi (`person.jpg`), 2. girdi tam kıyafet (`garment-reference.jpg`), üst/alt/elbise/dış giyim bölge promptları, `medium` kalite + beta etiketi. OpenAI yoksa iş başlamadan `CLOTHING_TRYON_PROVIDER_NOT_CONFIGURED` (503) — FLUX/Klein/Fal'a sessiz fallback yok.
  - **V26 yerleştirme:** yeni `SceneGenerationService.placementPreview()` — takı/ev/araç HER ZAMAN `flux-2-pro` (global `BFL_IMAGE_MODEL` Klein olsa bile). `generateWithBfl` artık `modelOverride` alıyor. BFL yoksa `PLACEMENT_PROVIDER_NOT_CONFIGURED` (503).
  - **`visualize()` dağıtıcı** (`scene-generation-service` + `image-service`): kıyafet→clothingTryOn, diğer→placementPreview. `image-service.visualize` artık V05 bütçe rezervasyonu yapıyor (rota modeline göre), üretim sonrası ürün kimliği referansla karşılaştırılıyor; kritik sapmada 1 kontrollü retry, sonra `IdentityValidationError` → job-worker krediyi iade ediyor.
  - **Metadata + gözlemlenebilirlik:** `ImageJob.route` + `routeVersion` alanları; job-worker visualize işine yazıyor. `/health` → `route_table: <version>` ve `virtual_try_on: "gpt-image-2:clothing-tryon-beta"` (veya `"unavailable"`).
  - **job-worker fail-fast:** `PERMANENT_SCENE_CODES` (provider-not-configured / auth) retry döngüsüne girmeden `failed` + kredi iadesi.
  - **Testler:** yeni `tests/image-router.test.ts` (8 test — negatif: profesyonel FLUX'a, takı/ev/araç Klein'a, kıyafet FLUX/FASHN'a, arka plan üretken modele GİTMEZ); `tests/scene-generation.test.ts` FASHN testleri gpt-image-2/flux-2-pro rotalarıyla değiştirildi (+503 negatif testler). **103/103 API testi yeşil, `tsc` + build temiz, mobil `tsc` temiz.**
  - **Yapılmadı (bilinçli, sonraki iş):** takı anatomi / ev oda-geometrisi / araç gövde-jant bespoke geometrik doğrulayıcıları — şimdilik referansa karşı ürün kimliği karşılaştırması + 1 retry var, tam geometrik kontrol V15 veri seti + kör puanlamayla gelecek. Angle-variant çok-referans rotası hâlâ mevcut sağlayıcıyı kullanıyor (flux-2-pro'ya tam bağlama ayrı iş). Klein 9B ↔ Pro kör A/B: Hakan USD onayı gerektirir. Render deploy / TestFlight: Hakan istemedi.

- **V28 — Beyaz fonu üretken modelden bağımsız, yüksek çözünürlüklü segmentasyonla düzelt** — commit `a647d37` (2026-09-06).
  - `REMOVE_BG_API_KEY` yalnız env'den okunuyor (config.ts, zod optional); koda/PLAN'a/loga yazılmıyor. `.env.example` ve `render.yaml`'da boş/`sync:false` olarak tanımlı.
  - `BACKGROUND_REMOVAL_MODE` enum'ına `removebg` eklendi. `BackgroundRemovalService`: yeni `removeWithRemoveBg()` — `https://api.remove.bg/v1.0/removebg`, `X-Api-Key`, form `type=product` + `size=auto` + `format=png`, 45sn timeout. `activeMode()` anahtar varsa (auto dahil) `removebg`'yi Fal'dan önce seçer; düz beyaz fon yine ücretsiz yerelde kalır.
  - `assertCutoutQuality()`: sağlayıcı çıktısı gösterilmeden önce foreground oranı, kenar sızıntısı ve bağlı-bileşen kontrolü. Geçmezse `CUTOUT_SUBJECT_NOT_FOUND` / `CUTOUT_BACKGROUND_NOT_REMOVED` / `CUTOUT_MASK_FRAGMENTED` (422). Ayrı parçalara izin verir (en büyük iki bileşen ≥ %80).
  - Hata haritası: 401/403 → `BACKGROUND_PROVIDER_AUTH_FAILED`, 402/429 → `BACKGROUND_PROVIDER_QUOTA_EXCEEDED`, timeout/ağ → `BACKGROUND_PROVIDER_UNAVAILABLE`. Anahtar yoksa `removebg` modu `BACKGROUND_PROVIDER_NOT_CONFIGURED` (503) — sessizce local-basic'e düşmez.
  - `job-worker`: kalıcı arka plan hataları retry'siz `failed` + kredi iadesi (`IdentityValidationError` deseni).
  - `ImageService.removeBackground()`: doğrulanmış `removebg` kesimi `system/cutouts/<segmentation-version>-<sha256>.png` altında cache'leniyor.
  - `/health` `background_removal` alanı artık `removebg:<segmentation-version>`.
  - `tests/background-removal.test.ts` +7 test; 93/93 API testi yeşil, `tsc --noEmit` temiz.
  - **Not:** Ücretsiz remove.bg kotası preview çözünürlüğü ile sınırlı; tam çözünürlük ücretli plan gerektirir. Yerel yüksek kaliteli model adayı karşılaştırması ayrı iş.

- **Kimliği Koru + Profesyonel Yeniden Çekim → zorunlu gpt-image-2** — Hakan'ın bu oturumdaki doğrudan/ayrıntılı talimatı (exact prompt metinleriyle). **ÇELİŞKİ NOTU (Codex/Hakan netleştirmeli):** V26 "Hakan kararı: FLUX.2 Pro" diyor, bu talimatla çelişiyor — canlı/güncel talimat esas alındı.
  - Kimliği Koru (`compose`, mode:'hybrid', 1 kredi): artık boş sahneyi HER ZAMAN `identityLockScene()` ile gpt-image-2'den alıyor (BFL/Azure'a asla düşmez, anahtar yoksa 503); ürün pikselleri bu çağrıya hiç girmiyor (açı/logo yapı gereği değişemez), local Sharp kompoziti değişmedi. Metadata: provider/model/quality.
  - Profesyonel Yeniden Çekim (`composeProfessional`, 3 kredi): yeni `professionalReshootGenerate()` — Hakan'ın verdiği tam prompt, HER ZAMAN gpt-image-2 Images Edit API. Tek referansta ANGLE LOCK, 2-3 referansla kontrollü açı (korundu). **Davranış değişikliği:** ikinci kimlik hatasında artık Kimliği Koru'ya sessiz düşmüyor — `IdentityValidationError` fırlatıp krediyi iade ediyor (composeAngleVariant'la aynı desen). Yeni `premium_quality` alanı (`POST /api/images/compose`, varsayılan false→medium, true→high).
  - `tests/gpt-image-2-modes.test.ts` (6 yeni test): her iki mod da yalnız gpt-image-2 endpoint'ine gidiyor, OpenAI yoksa BFL'e düşmüyor (503), ANGLE LOCK metni gönderiliyor, ikinci hatada worker ekstra üretim yapmadan iade ediyor. Mock fetch, ücretli çağrı yok. 87/87 test yeşil, tsc+build temiz.
  - **Açık kalan:** mobil "Premium Kalite" toggle'ı yok (backend hazır, UI ayrı iş); cam/şeffaf ürünler için adım 5'teki GPT-Image-2 masked-edit refinement (rim/refraction) uygulanmadı — mekanik kompozit yeterli kabul edildi.



- **V06 (kod dilimi) — kuyruk lease heartbeat** — `Store.touchJob()`, `MemoryStore`'un senkronsuz 2dk eşiği Postgres'in 8dk'sıyla hizalandı (`STALE_PROCESSING_MS`), worker'da 2dk'lık heartbeat (`finally`'de temizleniyor) — gerçekten uzun süren iş artık restart/başka worker tarafından çift işlenmiyor. `tests/queue-heartbeat.test.ts`, 81/81 test yeşil (2026-09-06). **Yapılmayan (Hakan onayı gerekli):** gerçek RSS/event-loop soak testi, CPU-ağırlıklı kesim ile sağlayıcı-bekleyen işlerin ayrılması, Render plan önerisi — paralı altyapı ve ücretli plan kararı gerektiriyor.

---

## P0 durumu (2026-09-06 sonu)

V01, V03, V04, V05, V06 — hepsi **kısmi ama gerçek, test edilmiş dilimler** olarak tamamlandı (her birinin "Done" notunda ne kapsandı/ne açık kaldı yazılı). Toplam: 6 commit, 81 API testi, tsc+build her adımda temiz. Kalan büyük parçalar (mobil `App.tsx` routing denetimi, tam durable job alt-aşama mimarisi, istemci idempotency anahtarı, tam USD bütçe kapsamı, gerçek soak testi) yeni oturumlarda — bazıları bilgi/onay gerektiriyor (bkz. yukarıdaki notlar).

- **V05 (dilim) — günlük gerçek USD harcama kapağı** — Hakan onayı: **$5/gün** (`AI_DAILY_BUDGET_USD`). `pricing.ts` (PLAN.md fiyat tablosuyla eşleşen sürümlü tahmin), `Store.reserveBudget/settleBudget/releaseBudget` (Postgres: `pg_advisory_xact_lock` ile aynı UTC gün için serialize), `ImageService`'e opsiyonel `BudgetGuard` (varsayılan no-op — mevcut testler etkilenmedi), her `sceneGeneration.generate()`/`generateAngleVariant()` çağrısından önce rezervasyon. `BudgetExceededError` worker'da `IdentityValidationError` gibi ele alınıyor (retry yok, direkt iade). `tests/ai-budget-cap.test.ts`, 78/78 test yeşil (2026-09-06). **Açık kalan:** metin üretimi (`/copy/generate`), kimlik denetimi vizyon çağrıları, sahne arka planı cache-miss üretimi bütçeye dahil değil — ayrı, daha küçük eklemeler olarak yapılmalı.

- **V04 (dilim) — kredi düşümü + iş kaydı atomik** — `Store.consumeCreditsAndSaveJob(s)`: `PostgresStore` gerçek `sql.begin()` transaction'ı (email-doğrulama token rotasyonunda zaten kullanılan aynı primitif); `saveJob` artık opsiyonel transaction handle alıyor. `/api/images/compose|batch-compose|visualize|angle-variant` bağlandı — batch artık tümü-ya-da-hiçbiri. `tests/atomic-credit-job.test.ts`, 74/74 test yeşil (2026-09-06). **Açık kalan:** istemci-tekrarı idempotency anahtarı (aynı isteğin 20 kez tekrarında tek mantıksal iş) — ayrı mekanizma, bu turda yapılmadı.

- **V03 (dilim) — üretim sonrası depolama hatası ücretli işi tekrarlatmıyor** — `ImageService.putGeneratedOutput()`: sağlayıcı üretimi başarılı olduktan SONRA R2 yazımı geçici hata verirse (R2 500 vb.) worker'ın tüm işi baştan çağırıp ikinci kez ücretli üretim yapmasını önleyen 3 denemelik yerel retry; sadece sağlayıcı çıktısı için (ücretsiz ara adımlar etkilenmez). `tests/generation-write-retry.test.ts`, 70/70 test yeşil (2026-09-06). **Açık kalan (V03'ün kapsamadığı):** tam kalıcı alt-aşama/sağlayıcı-task-ID/idempotency-anahtarı mimarisi — yeni DB şeması ve tasarım kararı gerektirir, ayrı bir mimari iş olarak ele alınmalı.

- **V01 (backend dilimi) — sağlayıcı ayarı kimlik korumasını atlayamaz** — `composeProfessional`'ın assess/generate/compare/retry/fallback mantığı `generateWithIdentityGuard()` private metoduna çıkarıldı, düz `compose()`'un üretken dalı (perspektif DIŞI, `IMAGE_COMPOSITION_MODE=openai` durumu dahil) artık aynı hattan geçiyor — eskiden bu dal kimlik kontrolü olmadan doğrudan üretiyordu. `composeProfessional` dış davranışı değişmedi (saf refactor, mevcut testler değişmeden geçti). Yeni test: `tests/compose-identity-guard.test.ts`. 68/68 API testi, tsc + build temiz. **Açık kalan (V01'in kapsamayan kısmı):** mobil `App.tsx`'te `quick_listing`/`pro_reshoot` segmentasyon atlama sırasının denetimi — ayrı, daha büyük bir mobil değişiklik; bu turda yapılmadı.

- **Kimlik kontrolü gözlemlenebilirliği ve maliyet sınırı** — kod incelemesi maliyet kapağının zaten doğru uygulandığını gösterdi (en fazla 2 ücretli üretim, `IdentityValidationError` worker retry'ını atlıyor); eksik olan yapılandırılmış log (`product_identity_check`: route/attempts/score/outcome, görsel/e-posta/API anahtarı yok) ve uçtan uca regresyon testi eklendi — `tests/identity-observability.test.ts`, 66/66 test yeşil (2026-09-06).

- **Hoş geldin kredisi** — `WELCOME_CREDIT_AMOUNT` (varsayılan 2), signup + yeni sosyal kayıt, 3 test (2026-09-06).

- **Global AI bütçe kapağı** — `AI_GLOBAL_JOB_LIMIT_PER_DAY`, 5 endpoint'te 503 `AI_CAPACITY_REACHED`, 2 test (2026-09-06).
- **Saklama temizliği görevi** — `Store.purgeExpired()`, worker'a 6 saatlik zamanlayıcı, 3 test (2026-09-06).
- **CI + repo temizliği** — `.github/workflows/ci.yml`, `apps/ios`/`stitch-import` silindi, `.gitattributes` eklendi (2026-09-06).
- **Google girişi + şifre sıfırlama gate** — production build'de gizlendi (`7e81926`, 2026-09-06).
- **Ürün kimliği koruması + kategori bazlı routing** — commit `81c7902` (2026-09-06).
