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

### 2026-09-13 — Madde 11: düşük öncelikli notlar (VITRIVO son tamamlama turu denetiminden, aciliyeti yok)

Bu turun (madde 1-9) denetimlerinde görülen ama şu an müdahale gerektirmeyen,
gelecekte değerlendirilebilecek noktalar:

- **Push bildirimi sırası** — `job-worker.ts`da `markJobNotified` çağrısı
  `push.send`'den ÖNCE `true` dönüyor; worker tam o arada çökerse bildirim
  hiç gitmez ama tekrar da denenmez ("en fazla bir kez" — kasıtlı, çift
  bildirim yerine kayıp bildirimi tercih ediyor). Kullanıcı yine de galeriden
  sonucu görebildiği için düşük risk; istenirse "en az bir kez" + client-side
  dedup'a geçiş ayrı bir iş olarak değerlendirilebilir.
- **Kimlik doğrulama (identity) vision kontrolü bütçesiz** —
  `product-identity-service.ts`'teki `structuredVision` (OpenAI vision, iki
  görsel + 900 çıktı token) her zaman zaten bütçelenmiş bir görsel üretiminin
  ARDINDAN çalışıyor (bağımsız/spamlanabilir bir uç değil), bu yüzden
  `/api/copy/generate` gibi acil değildi; yine de tam maliyet görünürlüğü
  isteniyorsa bu çağrı da `budgetGuard` ile sarılabilir. Kalite eşiği/prompt'a
  dokunmadan yalnız maliyet takibi eklemek mümkün — ayrı, dikkatli bir iş.
- **Rate limiter tek süreç, bellek-içi** (`rate-limit.ts`) — Railway'de tek
  instance çalıştığı sürece sorun değil; yatay ölçekleme gündeme gelirse
  Redis/Postgres tabanlı paylaşımlı bir sayaca geçilmeli.
- **Mağaza tanıtım metni "Perspektif düzeltme" ifadesi** (`STORE_SUBMISSION.md`)
  — bu muhtemelen Profesyonel Yeniden Çekim'in "açı/perspektif yeniden
  kurgulama" özelliğine atıfta bulunuyor (kod adı `mode: 'perspective'`), az
  önce deprecated işaretlenen ayrı köşe-tabanlı `/api/images/fix-perspective`
  uç noktasıyla KARIŞTIRILMAMALI. Metin değiştirilmedi (App Store'a
  gönderilmiş olabilir, iş kararı Hakan'a ait); netleştirme istenirse ayrı iş.
- **`hakankuvan148@gmail.com`** eski test hesabı DB'de duruyor (CLAUDE_HANDOFF.md'den
  taşınan açık uç, hâlâ çözülmedi) — Supabase panelinden elle silinebilir.

### 2026-09-11 — ÖNCELİKLİ ÜRÜN KALİTESİ KUYRUĞU: TR/EN, hata metinleri, galeri, hesap ve güncel dokümanlar

**DURUM (2026-09-11):** Hakan'ın bu turdaki açık talebiyle L01–L05 doğrudan Codex tarafından tamamlandı. Runtime değişiklikleri `a6b1628`, güncel doküman temizliği `384a602`. Dil seçimi reaktif ve SecureStore'da kalıcı; API/job hataları kararlı kodlarla mobilde TR/EN gösteriliyor; yeni işler için 480 px WebP galeri thumbnail'ı ve doğru filtre boş durumları var; sahte görünüm satırı kaldırıldı ve sürüm native config'ten okunuyor. Eski galeri kayıtları thumbnail yoksa tam görsele kontrollü fallback yapar. Migration: `202609110016_job_error_codes_and_thumbnails.sql`. API 245/245 test, API build, mobil typecheck ve Expo Doctor 18/18 geçti. Railway deploy, push ve EAS/TestFlight build yapılmadı.

**Claude için sıra ve kapsam:** Aşağıdaki `L01`→`L05` maddeleri sırayla, ayrı commit'lerle uygulanacak. Daha önce tamamlanan görsel model/prompt/routing işleri değiştirilmeyecek. Railway deploy ve EAS/TestFlight build yalnız Hakan açıkça isterse yapılacak. Her adımda ilgili testler, mobil typecheck ve gerektiğinde API testleri çalıştırılacak.

- **L01 — TR/EN dil sistemini çalışma anında değiştirilebilir ve kalıcı hale getir** (Claude; mobil).
  - **Ne:** Modül yüklenirken bir kez hesaplanan sabit `appLanguage` yaklaşımını uygulama çapında reaktif bir dil sağlayıcısı/store ile değiştir. İlk açılışta kayıtlı tercih varsa onu, yoksa cihaz dilini (`tr` ise Türkçe, diğerleri İngilizce) kullan. Hesap ekranındaki “Uygulama Dili / App Language” satırı Türkçe ve English seçeneklerini açsın; seçim SecureStore'da saklansın ve uygulamayı kapatmadan bütün görünür ekranlar, navigasyon etiketleri, tarih biçimleri, hata/boş durum metinleri yeniden çizilsin. Signup, reset, analiz ve üretim istekleri güncel seçili dili backend'e göndersin. Launch/onboarding içindeki `ATELIER NEURAL ENGINE V4.2`, `SAMPLE FRAME: CÔTE D’AZUR`, `Studio-ready output`, `EDITION NO. 01` gibi kullanıcıya yönelik sabit metinleri `l()`/çeviri kataloğuna al; marka adlarını çevirmeye çalışma. iOS `app.json` TR/EN izin açıklamalarını koru.
  - **Neden:** Mevcut dil cihazdan yalnız bir kez seçiliyor, kullanıcı değiştiremiyor ve Türkçe arayüzde İngilizce metinler kalıyor. Hesap ekranındaki dil satırı çalışıyormuş izlenimi verip hiçbir şey yapmıyor.
  - **Kabul:** Temiz kurulumda Türkçe cihaz Türkçe, İngilizce/diğer cihaz İngilizce açılır. Kullanıcı Hesap'tan dili değiştirince açık ekran dahil bütün arayüz yeniden başlatmadan değişir; uygulama kapanıp açıldığında tercih korunur. Dil değişiminden sonra API isteklerinde doğru `language` gönderilir ve tarih/para olmayan yerel biçimler doğru locale kullanır. Kaynak taramasında kullanıcıya yönelik yukarıdaki sabit İngilizce launch/onboarding metinleri kalmaz. Dil seçimi için birim/component testi; mobil typecheck ve Expo Doctor yeşil olur.

- **L02 — Backend hata sözleşmesini kod tabanlı yap ve mobilde TR/EN yerelleştir** (Claude; API + mobil).
  - **Ne:** Kullanıcıya gösterilebilen API ve image-job hatalarını serbest metin yerine kararlı `error_code` + güvenli opsiyonel metadata sözleşmesine geçir. Mobilde merkezi bir hata çeviri tablosu oluştur; seçili dile göre Türkçe/İngilizce başlık, açıklama ve gerekiyorsa düzeltme eylemi göster. Eski mobil/build uyumluluğu için backend geçiş süresince güvenli genel `error` metni döndürebilir; yeni mobil `error_code` varsa ham backend metnini göstermesin. Sağlayıcı mesajı, SQL hatası, anahtar, URL, e-posta veya stack trace kullanıcıya/log dışına sızmasın. Auth, yükleme, kalite kapısı, sağlayıcı kota/yetki/zaman aşımı, kredi, IAP, iptal ve hesap silme hata aileleri kapsansın.
  - **Neden:** Mobil şu anda `job.error` ve `data.error` değerlerini doğrudan gösterebildiği için İngilizce kullanıcı Türkçe hata, kullanıcı ise teknik/sağlayıcı metni görebilir.
  - **Kabul:** Bilinen her kullanıcı hatasının kararlı kodu ve iki dilde mesajı vardır; bilinmeyen kod güvenli genel mesaja düşer. TR/EN testlerinde aynı hata kodu seçili dile göre doğru metni verir. API testleri hiçbir 4xx/5xx yanıtında hassas sağlayıcı/SQL/stack bilgisinin çıkmadığını doğrular. Eski `error` alanına sahip kayıtlar crash yaratmaz; ham `job.error` yeni kullanıcı arayüzünde doğrudan basılmaz. API test/build ve mobil typecheck yeşil olur.

- **L03 — Galeri için gerçek thumbnail, hızlı ilk yükleme ve doğru boş/hata durumları ekle** (Claude; API + storage/DB + mobil).
  - **Ne:** Tam çözünürlüklü sonuçtan ayrı, küçük ve optimize edilmiş galeri thumbnail nesnesi üret; object key/ölçü/format bilgisini kalıcı metadata'da tut ve liste endpoint'inde signed thumbnail URL döndür. Eski kayıtlarda thumbnail yoksa kontrollü geriye uyumlu fallback kullan; liste isteğinde senkron ağır resize yapma. Mobil galeri yalnız görünür kartların thumbnail'larını yüklesin, görüntü cache'i ve skeleton kullansın; tam çözünürlük yalnız detay/kaydet/paylaş ekranında alınsın. “Tümü / Devam Eden / Tamamlanan” filtrelerinin veri ve boş durumlarını ayır. Devam eden iş yoksa “Devam eden işleminiz bulunmuyor”; hiç tamamlanmış görsel yoksa “İlk görselinizi oluşturun” göster. Başarısız/iptal işleri Tümü filtresinin tepesine zorla basma; ayrı durum/filtre veya kullanıcı tarafından kaldırılabilir sade satır kullan. Sayfalama ve URL yenileme davranışını koru.
  - **Neden:** Izgara şu anda tam çözünürlüklü URL yüklediği için ilk açılış gecikiyor ve bellek/veri tüketiyor. Filtreye bağlı olmayan başarısız kartlar ile yanlış boş mesaj profesyonellik hissini bozuyor.
  - **Kabul:** Yeni sonuç kaydında thumbnail üretilir; liste endpoint'i thumbnail URL döndürür, mobil grid tam çözünürlüklü sonuç URL'sini istemez. Eski kayıt thumbnail'sız olsa da galeri açılır. İlk sayfa skeleton'dan içeriğe gereksiz boş beyaz ekran göstermeden geçer; görünür olmayan sayfa görselleri indirilmez. Her filtre için boş/aktif/tamamlanmış/başarısız kombinasyonları component veya saf-state testleriyle doğrulanır. Başarısız işte kredi iadesi bilgisi erişilebilir kalır fakat Tümü ekranını kaplamaz. Migration gerekiyorsa idempotent olur; API test/build, mobil typecheck ve Expo Doctor yeşil olur.

- **L04 — Hesap ekranındaki dil ve görünüm ayarlarını gerçekten çalışır hale getir** (Claude; mobil).
  - **Ne:** Dil satırını L01'deki gerçek seçiciye bağla. “Görünüm / Appearance” için `Sistem / Açık / Koyu` seçimi ekle; tercih SecureStore'da saklansın, Sistem seçeneği cihaz renk şemasını izlesin ve tema tokenları üzerinden bütün ekranlara uygulansın. Eğer mevcut tasarımın tüm ekranlarında güvenli koyu tema bu iş içinde tamamlanamıyorsa sahte “Sistem” satırını kaldır; yarım/kırık tema sunma. Uygulama sürümünü sabit `1.0.0` yerine native uygulama sürümü ve gerekirse build numarasından oku. Büyük yazı/VoiceOver ile ayar satırlarının erişilebilir etiket ve seçili değerlerini doğrula.
  - **Neden:** Mevcut Hesap ekranı görünümü “Sistem” gösterirken uygulama açık temaya zorlanıyor; sürüm metni de gelecekte bayatlayacak. Bunlar kullanıcıya çalışmayan ayar sunuyor.
  - **Kabul:** Dil satırı L01 kabul kriterlerini karşılar. Görünüm özelliği tutulacaksa üç seçenek tüm ana ekranlarda anında çalışır, yeniden açılışta korunur ve Sistem cihaz teması değişimini izler; tutulmayacaksa satır tamamen kaldırılır. Görünen sürüm Expo/native config'teki gerçek version/build ile eşleşir. VoiceOver satır adı, mevcut değer ve düğme rolünü okur; büyük metinde kesilme olmaz. Mobil typecheck ve ilgili UI/state testleri yeşil olur.

- **L05 — Güncel çalışma gerçeğini tek kaynağa indir ve eski dokümanları temizle** (Claude; yalnız doküman/config doğrulaması).
  - **Ne:** `STORE_SUBMISSION.md`, `CLAUDE_HANDOFF.md`, `README.md` ve `PLAN.md` içindeki güncel durum bölümlerini mevcut runtime, Railway adresi, sağlayıcı listesi, model rotaları, arka plan/beyaz fon sözleşmesi, son build durumu ve App Store panel durumuyla karşılaştır. Aktif gerçek olarak Fal, FASHN, BFL/FLUX, Azure MAI, Render, kaldırılmış Kimliği Koru/perspektif/ilan/editör özellikleri veya eski build numarası sunan metinleri kaldır ya da açıkça tarihsel arşiv olarak işaretle. En üste kısa bir “CURRENT TRUTH / GÜNCEL GERÇEK” bölümü koy; geçmiş Done kayıtlarını silme fakat güncel talimat sanılmayacak biçimde ayır. API anahtarı, inceleme hesabı parolası, telefon, banka veya başka kişisel bilgi dokümana yazma.
  - **Neden:** Mevcut dokümanlarda kaldırılmış sağlayıcı ve eski Render/build bilgileri var; gelecekte Claude/Codex veya App Store formu yanlış yönlendirilebilir.
  - **Kabul:** Güncel gerçek bölümü kod/config/health ile doğrulanmıştır; aktif sağlayıcı ve rota iddiaları otomatik kaynak taraması veya ilgili config dosyalarıyla eşleşir. `STORE_SUBMISSION.md` artık kaldırılmış sağlayıcıları güncel App Privacy beyanı gibi sunmaz ve Railway'i tek canlı backend olarak gösterir. Tarihsel kayıtlar açık başlık altında korunur. Hassas veri taramasında yeni sır veya kişisel bilgi bulunmaz. Doküman commit'i diğer dört kod commit'inden ayrıdır; deploy/build yapılmaz.

### 2026-09-08 — GÜNCEL UYGULAMA KUYRUĞU: bütün görsel modlarında kalite ve güvenilirlik

**DURUM (2026-09-09):** Q01–Q08 tamamlandı — commit'ler `298e060` (Q01), `2105fad` (Q02), `553266a` (Q03), `70be5af` (Q04), `979ea15` (Q05), `db04500` (Q06), `8cd3385` (Q07), `049f97e` (Q08). Ayrıntı ve açık kalanlar `Done` bölümünde. Migration: `202609080010`, `202609080011` (Railway'de çalıştırılmalı). Ücretli gerçek QA + Railway deploy + EAS build yapılmadı.

**Claude için sıra ve kapsam:** Aşağıdaki Q01→Q08 maddeleri bu oturumun kesin çalışma kuyruğudur. `Doing` boşsa önce **Q01** alınır; Q01 kapanmadan Q02'ye geçilmez. Eski V01–V28 maddeleri bu kuyruğun önüne geçmez ve daha önce `Done` olmuş işler yeniden yapılmaz. Her Q maddesi ayrı commit olur. Railway deploy, ücretli gerçek sağlayıcı koşusu ve TestFlight/EAS build yalnız Hakan açıkça isterse yapılır.

- **Q01 — Beyaz fon ile gerçek şeffaf arka planı iki ayrı ürün sözleşmesine ayır** (Claude; API + mobil).
  - **Ne:** Kullanıcıya sunulan `white_background` akışı mevcut onaylı `gpt-image-2`, `quality=low`, saf `#FFFFFF`, opak PNG davranışını korusun ve “Beyaz Fon” olarak adlandırılsın. Gerçek alfa isteyen ayrı `transparent_background` akışı yalnız doğrulanmış PhotoRoom/remove.bg sağlayıcı arayüzünü kullansın; GPT çıktısı şeffaf kesimmiş gibi sunulmasın. İçte Kimliği Koru/yerleştirme için gereken alfa kesimi de aynı sağlayıcı arayüzünden geçsin. `BACKGROUND_REMOVAL_MODE=photoroom|removebg` açık seçimini production'da onurlandır; düşük kaliteli local-basic/U2NetP veya üretken modele sessiz fallback yapma.
  - **Neden:** GPT beyaz e-ticaret görselinde iyi sonuç verebilir ama piksel-hassas alfa maskesi garantisi değildir. Canlı health son kontrolde iç kesim sağlayıcısını hâlâ remove.bg gösteriyordu; kotası bittiyse Kimliği Koru ve paket akışları bloke olabilir.
  - **Kabul:** API sözleşme testleri iki işlemi ayırır; beyaz fon çıktısının tüm arka plan pikselleri `#FFFFFF` ve alfa 255, şeffaf çıktıda ürün dışı gerçek alfa vardır. Cam, beyaz ürün, sap/saçak, ince takı ve ayrı ayak fixture'ları geçer; bozuk maske kullanıcıya gösterilmez. Sağlayıcı 401/402/403/429/timeout durumunda kredi düşmeden açık hata; sessiz fallback yok. `/health` etkin sağlayıcıyı anahtar sızdırmadan bildirir. Mobil TR/EN isim ve açıklamalar gerçeği söyler.

- **Q02 — Tüm modların ortak giriş kalite kapısını ve hedef-bölge sözleşmesini kur** (Claude; API + mobil).
  - **Ne:** Ücretli çağrıdan önce bulanıklık, düşük ışık, aşırı sıkıştırma, kesik ürün, çok küçük hedef, yanlış fotoğraf/çoklu kişi ve uygunsuz kadrajı moda göre doğrula. Kıyafet bölgesi, takı ankrajı, oda zemin/duvarı ve araç yerleşim alanı istemci isteğinde tip güvenli hedef metadata'sı olarak taşınsın; backend bunu doğrulamadan üretime başlamasın. Kullanıcıya düzeltilebilir TR/EN yönlendirme ver.
  - **Neden:** Kötü veya yanlış girdi daha uzun promptla düzelmez; pahalı üretim ve anlamsız retry oluşturur. Her modun düzenleyeceği alan farklıdır.
  - **Kabul:** Her mod için iyi/kötü fixture testleri; reddedilen girdide OpenAI/PhotoRoom/remove.bg çağrı sayısı sıfır ve kredi hareketi yok. Yanlış organ, yanlış oda yüzeyi, yolsuz araç sahnesi ve kıyafetin eksik görünmesi ayrı hata kodları üretir. Eski mobil sürüm güvenli varsayılan veya açık upgrade hatası alır; crash olmaz.

- **Q03 — Kimliği Koru'yu kaynak-piksel kilitli, kaliteli kompozit hattına tamamla** (Claude; API).
  - **Ne:** GPT yalnız ürünsüz arka plan plakası üretsin; ürünün RGB/alpha pikselleri hiçbir üretken çağrıda yeniden çizilmesin. Doğrulanmış alfa kesimi, kaynak perspektifini koruyan ölçek/konum, ışık uyumu ve ayrı temas gölgesiyle Sharp/local kompozit kullan. Cam, şeffaf ambalaj, kritik yazı/logo otomatik bu rotaya girsin. Kesim başarısızsa generative fallback yerine açık hata/iade olsun.
  - **Neden:** Bu modun vaadi yeni ürün üretmek değil, gerçek ürünü korumaktır. Kötü alfa ve tek tip gölge sonucu “yapıştırılmış” gösterir.
  - **Kabul:** Ürün içi pikseller toleranslı piksel karşılaştırmasında kaynakla aynıdır; OCR/logo, renk ve geometri değişmez. Cam/sap/ince parça fixture'larında eksik ana bileşen yok; nesne zemine temas eder, gölge ürünün üzerine taşmaz. Üretken çağrıya kullanıcı ürünü eklenmediğini negatif test kanıtlar. İkinci bir ürün veya merkezde istenmeyen nesne oluşmaz.

- **Q04 — Profesyonel Yeniden Çekim'i referans ve kimlik kontrollü premium hatta çevir** (Claude; API + mobil).
  - **Ne:** Tek fotoğrafta açı kilidi zorunlu; gerçek açı değişimi için birbirinden farklı aynı ürüne ait 2–3 referans zorunlu. Referans benzerliği/aynı ürün kontrolü yap. Cam/yazı/logo kritik ürünü Q03'e yönlendir. Üretken rota `gpt-image-2 medium` kalsın; kalite ihtiyacı ölçülmeden otomatik high kullanma. İlk sonuç moda özel kontrolü geçmezse aynı promptu tekrarlama; somut hata nedenlerini tek düzeltme promptuna ekle. İkinci ağır sapmada sonuç gösterme ve tek ledger olayıyla iade et.
  - **Neden:** Tek görüntü görünmeyen ürün yüzeyini kanıtlamaz; büyük açı değişimi halüsinasyon üretir. Mevcut bir başarılı gerçek örnek bütün kategoriler için yeterli kanıt değildir.
  - **Kabul:** Tek referansla büyük açı backend tarafından reddedilir; aynı/yakın kopyalar çoklu referans sayılmaz. Logo/OCR, siluet, parça sayısı, renk, malzeme ve perspektif ayrı skorlanır. En fazla iki ücretli üretim; denetim servisi unavailable ise ikinci üretim yapılmaz. İş metadata'sında attempt/reason/route sürümü vardır; hata halinde kredi tam iade edilir.

- **Q05 — Kıyafet denemeyi bölgesel düzenleme ve dürüst Beta hizmetine getir** (Claude; API + mobil).
  - **Ne:** Birinci referans kişi, ikinci referans kıyafet olarak sabitlenir. Üst/alt/elbise/dış giyim için ayrı hedef bölge/mask sözleşmesi ve prompt kullan; yüz, saç, ten, vücut şekli, poz, eller, bacaklar, arka plan ve hedef dışı kıyafetler korunur. Kesim, yaka, kol/paça/etek boyu, desen, logo ve dikiş moda özel denetlenir. Kullanıcıya bunun beden garantisi değil görsel stil önizlemesi olduğu TR/EN açıklanır; gerçek set eşiğini geçene kadar Beta etiketi korunur.
  - **Neden:** Genel görsel model özel fiziksel virtual-try-on veya beden uyumu garantisi vermez. Tam kareyi yeniden üretmek yüz/anatomi ve kıyafet kimliğini bozar.
  - **Kabul:** Yanlış bölge/eksik beden/çoklu kişi ücretli çağrıdan önce reddedilir. Kontrol, kişi tuvali ile kıyafet ROI'sini ayrı değerlendirir. Yüz/ellerde ağır anatomi, farklı kişi, yanlış giysi tipi veya belirgin desen/logo sapması yayımlanmaz; en fazla tek nedenli retry sonra iade. En az 10 izinli örnek kör insan QA'sında ≥%90 kabul ve sıfır ağır yanlış kabul olmadan feature flag ile genel production'a açılmaz.

- **Q06 — Takı, Ev & Yaşam ve Araç modlarını ankraj/ölçek/zemin kontrollü yap** (Claude; API + mobil; üç alt modu aynı altyapı commit'inde, testleri ayrı gruplar).
  - **Ne:** Takıda yüzük/bileklik/saat/kolye/küpe için kullanıcı ankrajı ve yaklaşık ölçek; evde ürünün konacağı zemin/duvar bölgesi ile isteğe bağlı gerçek ölçü; araçta sürülebilir/park edilebilir yüzey ve kaynakta görünen yön korunması istenir. Mümkün olan yerlerde kaynak ürün kesimi + yerel perspektif/ışık/gölge kompoziti kullan; üretken düzenleme yalnız fiziksel entegrasyon için ve hedef maskeyle sınırlı olsun. Takıda anatomi/parça/taş/metal, evde geometri/ölçek/düzlem/çakışma, araçta gövde/jant/far/logo/plaka/lastik teması ayrı değerlendirilsin.
  - **Neden:** Genel kimlik skoru yanlış takı konumunu, havada duran mobilyayı veya yeniden tasarlanmış aracı güvenilir biçimde yakalayamaz.
  - **Kabul:** Mod/subtype başına fixture ve negatif test; ankraj dışında kişi/oda/sahne değişmez. Takı organı bozulmaz ve parça/taş sayısı korunur; mobilya duvar/zemin tipine uygun ve çakışmasızdır; araçta görünmeyen yeni taraf uydurulmaz, lastikler zemindedir. Gerçek ölçü yoksa kesin sığma/ölçü iddiası gösterilmez. Kritik sapmada tek gerekçeli retry, sonra sonuç gizleme+iade.

- **Q07 — Üçlü satış paketini dayanıklı, devam edebilir ve tekrar kullanımlı iş akışına çevir** (Claude; API + DB + mobil).
  - **Ne:** Önce tek ana/hero görsel üret ve moda özel kontrolden geçir; iki ek sahneyi yalnız kabul edilmiş hero + kaynak kimlik referansından türet. `image_jobs` altında her alt aşamayı kalıcı state, attempt, provider task/result ve object key ile sakla; idempotency ile aynı aşama çift ücretlenmesin. Uygulama kapanması, Railway restart, timeout ve R2 geçici hatasında son tamamlanan aşamadan devam et. Kısmi paket mobilde profesyonel ilerleme olarak gösterilsin.
  - **Neden:** Mevcut çok aşamalı işlem uzun ve ağ/uygulama kapanmasında yarım paket veya tekrarlı ücret riski taşıyor.
  - **Kabul:** Her 1/3–3/3 aşamasında enjekte edilen crash/restart testinden sonra kayıp çıktı, çift provider çağrısı, çift kredi veya yetim nesne yok. Başarılı aşama tekrar üretilmez. İptal/iade politikası deterministik; uygulama yeniden açılınca iş sunucudan devam eder ve tamamlanınca tek bildirim kaydı oluşur.

- **Q08 — Kalite ölçümü, hız/maliyet telemetrisi ve production kapıları** (Claude; test/rapor/feature flags; ücretli koşu Hakan onayından sonra).
  - **Ne:** Q01–Q07 için sürümlü ama kişisel görselleri Git'e koymayan test manifesti hazırla. Önce mock+fixture, ardından Hakan onayıyla mod başına 5 pilot ve 10 izinli gerçek örnek kör QA. Her işte route/model/quality/prompt version, giriş reddi, attempt, kontrol nedenleri, p50/p95 süre kırılımı, gerçek usage maliyeti, iade ve insan kabulü ölçülsün. Eşiği geçmeyen mod server-side feature flag ile Beta/kapalı kalsın.
  - **Neden:** 168 otomatik test sözleşmeyi kanıtlar; fotoğrafın güzel ve satılabilir olduğunu kanıtlamaz. Tek bir iyi örnekten başarı yüzdesi çıkarılamaz.
  - **Kabul:** Mod başına ilk-kabul, nihai-kabul, ağır yanlış kabul, retry/iade, USD/kabul edilen çıktı ve upload/queue/provider/QA/storage süreleri raporu üretilir. Genel açılış eşiği ≥%90 kör insan kabulü ve gösterilen ağır kimlik hatası 0; karşılamayan mod kapalı/Beta. Testler ücretsiz fixture ile varsayılan çalışır; gerçek API koşusu ayrı komut ve açık USD üst limiti olmadan başlamaz. API build/typecheck/test ve mobil typecheck/expo-doctor yeşil; Claude commit hash'leri, migration'lar ve Hakan'ın Railway/APNs/EAS panel adımlarını son raporda listeler. Hakan istemeden deploy/build/submit yok.

### 2026-09-07 — Giriş ekranı sosyal buton biçimi

- **V29 — Google ile devam et butonunu Apple butonuyla aynı kapsül geometriye getir** (Claude, mobil UI).
  - **Ne:** `apps/mobile/screens.tsx` içindeki resmî `GoogleSigninButton` kare/dikdörtgen görünmemeli. Google butonunu kırpmayı destekleyen bir dış kapsayıcıyla (`overflow: hidden`) sarmala ve Apple ile devam et butonuyla aynı görünür genişlik, 58 pt yükseklik, köşe yarıçapı, yatay hizalama ve dikey boşlukları kullan. Resmî çok renkli Google “G” işareti, doğru “Google ile devam et / Continue with Google” metni ve mevcut OAuth davranışı korunmalı; buton sıkışmamalı, ayrı bir kare kutu veya taşan beyaz köşe görünmemeli. Google marka kurallarını bozacak logo yeniden çizimi/renk değişimi yapma.
  - **Neden:** Build #28 gerçek cihaz ekranında Google seçeneği kare köşeli görünürken Apple seçeneği kapsül biçimli; aynı sosyal giriş grubunda tutarsız ve amatör bir görünüm oluşturuyor.
  - **Kabul:** iPhone/TestFlight ekran görüntüsünde Google ve Apple butonlarının dış sınırları piksel seviyesinde aynı genişlik, yükseklik ve köşe yarıçapına sahip; Google butonunun dört köşesinde kare arka plan/taşma yok. TR ve EN metinleri tek satır ve ortalı, logo solda doğru oranla görünür, loading/disabled durumları çalışır, VoiceOver etiketi korunur. Expo Go'da native modül yokken mevcut gizleme/fallback davranışı bozulmaz; mobil typecheck ve auth-flow testleri yeşil olur. Hakan açıkça istemeden EAS/TestFlight build alınmaz.

- **V30 — Fal.ai desteğini ve kullanıcıya gösterilen tüm Fal referanslarını tamamen kaldır** (Claude, backend + legal).
  - **Ne:** Hakan'ın “Fal kullanmayalım” kararını eksiksiz uygula. `FAL_KEY` yapılandırmasını, `fal-birefnet` enum/route ve sağlayıcı implementasyonunu, `https://fal.run/...` çağrısını, Fal'a özel test fixture/testlerini, `.env.example`/deployment değişkenlerini ve güncel gizlilik/AI rıza metinlerindeki `fal.ai` ifadesini kaldır. Geçmiş commit ve migration kayıtlarına dokunma. Arka plan kaldırmada yalnız remove.bg production rotası kalsın; remove.bg yok/kota dolu/başarısız olduğunda karmaşık fotoğraf sessizce Fal veya düşük kaliteli yerel moda düşmesin, açık ve kullanıcıya anlaşılır hata dönsün.
  - **Neden:** Repoda Fal hâlâ çalıştırılabilir bir fallback olarak mevcut; buna rağmen ürün kararı Fal kullanılmaması yönünde. Kullanılmayan sağlayıcıyı config ve yasal metinde tutmak güvenlik yüzeyini büyütüyor ve App Store veri paylaşımı beyanını gereksiz yere karmaşıklaştırıyor.
  - **Kabul:** `rg -i "fal\\.ai|fal_key|fal-birefnet|fal\\.run" apps/api apps/mobile` güncel runtime, config, test ve legal dosyalarında sonuç döndürmez. `BACKGROUND_REMOVAL_MODE=auto` karmaşık fonda remove.bg kullanır; anahtar/yetki/kota/ağ hatasında düşük kaliteli fallback üretmeden belirlenmiş 4xx/5xx hata kodu verir. Background-removal testleri yeni sözleşmeyi doğrular; tüm API testleri ve typecheck yeşil olur. Railway'de eski `FAL_KEY` varsa Hakan'a panelden silme adımı açıkça bildirilir; Claude panel değişikliği yapmaz. Hakan açıkça istemeden deploy veya TestFlight build alınmaz.

### 2026-09-07 — Hakan kararı: üretken görsel motorunu GPT-Image-2'de birleştir

- **V31 — Tüm üretken fotoğraf modlarını GPT-Image-2'ye taşı; ürün kaynağını kayıpsız ve kimliği koruyarak işle** (Claude, V26'nın provider tablosunu bu güncel kararla değiştirir; V28'in deterministik kesim kararını korur).
  - **Ne:** Profesyonel Yeniden Çekim, Kıyafet Deneme, Takı Deneme, Ev & Yaşam, Araç, desteklenen açı varyasyonu ve üretken boş sahne oluşturmayı yalnız OpenAI `gpt-image-2` Images Edit/Generation API üzerinden ve production'da sabit `quality=medium` ile çalıştır. `FLUX.2 Pro`, `FLUX.2 Klein`, BFL runtime çağrıları ve bunlara ait aktif route/config/legal/rıza metinlerini kaldır; eski veri kayıtlarındaki provider metadata'sını bozma. Eski `premium_quality`/`high` seçeneğinin kullanıcıdan veya eski istemciden gelmesi rotayı değiştirmesin; geriye uyumlu biçimde `medium` olarak işlensin ve yeni mobil arayüzde sunulmasın. **Arka plan kaldırma GPT'ye taşınmayacak:** karmaşık/sade tüm gerçek ürün kesimlerinde remove.bg kullanılacak; beyaz fon doğrulanmış alfa kesimini saf `#FFFFFF` üzerine Sharp ile kompoze edecek; perspektif düzeltme kaynak pikselleriyle yerel/geometrik kalacak. `local-basic` ve 320×320 U2NetP hiçbir production kullanıcı fotoğrafında otomatik fallback olmayacak. GPT-Image-2 için `input_fidelity` gönderme (model tüm girdileri yüksek sadakatle işler); ürün kaynaklarını 1024 JPEG'e gereksiz yeniden sıkıştırma, EXIF yönünü düzeltip API'nin kabul ettiği kayıpsız/çok yüksek kaliteli biçimde ve desteklenen sınırlar içinde koru. Çıktıyı PNG sakla; galeri/export aşamasına kadar ek JPEG nesli oluşturma. `quality=low` veya `quality=high` kullanma; seçilen `medium` kalite job metadata'sında kayıtlı olsun.
  - **Neden:** Hakan düşük kaliteli/kararsız çoklu model rotası istemiyor ve üretken modları tek kaliteli modelde toplamak istiyor. Ancak GPT ile tam görseli yeniden üretmek logo, yazı, doku ve geometriyi %100 aynı tutmayı garanti etmez; bu nedenle piksel hassas görevler remove.bg + yerel kompozitte kalmalı. 2026-09-07 canlı testinde profesyonel ve dört görselleştirme modu kimlik kontrolünden geçmedi; sade fonda `local-basic` ürünü parçaladı. Yalnız model adını değiştirmek bu iki problemi çözmez.
  - **Kabul:** Router testleri bütün üretken modlarda yalnız `gpt-image-2` ve tam olarak `quality=medium` kullanıldığını; hiçbir istek veya eski `premium_quality` değerinin `low`/`high` üretemediğini; BFL/Flux/Fal/PhotoRoom/Azure'a sessiz fallback olmadığını kanıtlar. Background removal, beyaz fon ve perspektif testleri hiçbir GPT görsel çağrısı yapılmadığını ve ürün piksellerinin korunmasını doğrular. Tek fotoğraflı profesyonel çekimde görünmeyen yeni yüz/açı üretilmez; gerçek açı değişiminde 2–3 farklı aynı-ürün referansı zorunlu. Kritik logo/yazı/cam ürün otomatik olarak Exact Product (remove.bg + masked/piksel-kilitli sahne) rotasına geçer. Kıyafet için kişi kimliği ve kıyafet kesim/desen; takı için parça/taş/ölçek/anatomi; ev için ürün geometrisi/ölçek/zemin; araç için gövde/jant/far/renk ayrı mod-spesifik değerlendiricilerle ölçülür. Genel tam-kare ürün karşılaştırıcısı kıyafet katlanmasını veya sahne içindeki ölçek değişimini otomatik hata saymaz; ürün ROI'si ve moda özel eşikler kullanılır. İlk sonuç geçmezse ikinci üretim aynı promptla tekrarlanmaz: denetim nedenleri düzeltme promptuna eklenir; denetim servisi unavailable ise yeni ücretli üretim yapılmaz. İki gerçek üretimden sonra ağır kimlik sapması varsa sonuç gösterilmez ve kredi iade edilir. İzinli en az 10 örnek/mod kör QA'da ağır kimlik hatası sıfır ve insan kabul oranı en az %90 olmadan ilgili mod production'da açılmaz. Mod başına p50/p95 süre, sağlayıcı çağrı sayısı, kabul edilen sonuç başına USD ve iade oranı raporlanır; p95 90 saniyeyi aşıyorsa kullanıcıya yanlış hız vaadi verilmez ve kuyruk/progress UX'i zorunlu olur. Tüm testler/typecheck yeşil; Hakan ayrıca istemeden Railway deploy veya TestFlight build alınmaz.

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

### 2026-09-13 — VITRIVO son tamamlama turu, madde 1-9 (Claude; Hakan'ın 11 maddelik son denetim/iş listesi)

Hakan'ın "kalan işler / son tamamlama turu" talimatındaki 11 maddeden 1-9 tamamlandı,
her madde ayrı commit ve testle (`main`'e push'landı, sırayla): `6d92426` (madde 2),
`e8804d1` (madde 3), `82ece9c` (madde 4), `2b97e3a` (madde 6), `fc8f224` (madde 7),
`e4e7d53` (madde 8), `43d5f71` (madde 9). Madde 1 ve 5 saf denetimdi (kod değişikliği
gerekmedi — bulgular aşağıda). Madde 10-11 bu commit'te.

- **Madde 1 (denetim)** — git/PLAN.md/CLAUDE_HANDOFF.md doğrulandı, HEAD `36d9414`→bu turun başlangıcı.
- **Madde 2** — `apps/mobile/screens.tsx` `GalleryScreen`: `ScrollView`+manuel wrap → `FlatList numColumns=2`. Yalnız görünür kartlar mount edilir (RevealImage/thumbnail yalnız görünür hücrede çekilir). "Yeni Çekim" fayansı grid veri dizisinin son öğesi (ayrı footer değil). Server-side thumbnail zaten L03'te bitmişti, backfill job gerekmedi.
- **Madde 3** — TR/EN denetiminde ~24 hata kodunun (`INVALID_PROVIDER_OUTPUT`, `CUTOUT_*`, `SOCIAL_IDENTITY_*`, `IAP_*`, vb.) `errorMessages.ts`'te karşılığı olmadığı bulundu → eklendi. Daha köklü bulgu: Q02 InputGateService sunucuda `pick(language,...)` ile doğru dilde metin üretiyordu ama mobil bunu hep görmezden gelip code'a göre jenerik mesaj gösteriyordu — `app.ts` artık `localized: true` gönderiyor, mobil bu bayrakla server metnini doğrudan kullanıyor. Yeni regresyon testi `tests/error-code-i18n.test.ts` (statik kod taraması, gelecekte kapsanmayan yeni kod eklenirse kırılır).
- **Madde 4** — Auth/hesap kurtarma: token expiry/reuse zaten DB seviyesinde atomikti (doğrulandı). Gerçek bulgu: `/api/auth/login`'de kullanıcı yok/social-only iken bcrypt.compare atlanıyordu (timing-bazlı enumeration) → her durumda `TIMING_SAFE_DUMMY_HASH`'e karşı çalıştırılıyor. `forgot-password`/`resend-verification`'da e-posta gönderimi request/response döngüsünü bekliyordu (aynı timing sızıntısı) → fire-and-forget yapıldı (signup'taki strictDelivery yolu değişmedi). E-posta/sosyal hesap birleşmesi zaten doğru çalışıyordu (doğrulandı, test eklendi). Yeni test: `tests/account-recovery.test.ts` (7 test).
- **Madde 5 (denetim, değişiklik yok)** — worker restart (Postgres `for update skip locked` + 8dk stale reclaim), R2 geçici hata toleransı (V03 — depolama hatası ücretli üretimi tekrarlatmıyor), duplicate push bildirimi (`markJobNotified` idempotent) — üçü de zaten sağlam ve test edilmişti.
- **Madde 6** — `/api/copy/generate` (metin üretimi) kredi düşmüyordu VE hiçbir günlük AI bütçe kapağına tabi değildi — pricing.ts'te hazır duran ama hiç kullanılmayan `estimateOpenAiCostUsd` bunu doğruladı. `COPY_GENERATION_ESTIMATED_USD` eklendi, route artık diğer ücretli uçlarla aynı atomik reserve/settle/release desenini kullanıyor; global hata middleware'i `BudgetExceededError`'ı 503 `AI_BUDGET_EXCEEDED`'e çeviriyor. Yeni test: `tests/copy-generation-budget.test.ts`.
- **Madde 7** — `/api/images/fix-perspective` ve `/api/images/watermark` mobilde hiçbir yerde çağrılmıyor (grep ile doğrulandı). Kaldırılmadı (bilinmeyen istemci riski), yalnız `Deprecation: true` HTTP başlığıyla işaretlendi.
- **Madde 8** — `tests/soak.test.ts`: gerçek/ücretli çağrı yapmadan (local-basic) 24 iş art arda worker'dan geçiriliyor, terminal durum/çift kayıt/galeri sayfalama tutarlılığı doğrulanıyor.
- **Madde 9** — `src/services/qa-metrics.ts`: salt okunur, üretim yoluna hiç bağlı olmayan iki ölçüm fonksiyonu (`measureAlphaCoverage`, `measureBorderWhiteness`). `npm run qa:background` artık `qa-output/measurements.json` yazıyor — çıktının kendisi değişmedi.

**Kısıtlar korundu:** Railway deploy/EAS build yapılmadı, GPT model/kalite/prompt/mod eşiği hiçbirinde değiştirilmedi, ücretli gerçek API çağrısı yapılmadı, API anahtarı okunmadı/loglanmadı/commit'lenmedi. apps/api 42/42 dosya · 262/262 test yeşil (madde 9 sonu); apps/mobile typecheck her adımda temiz.

### 2026-09-11 — V23/V10/V09/V04/V24/V11: kredi güvenliği + gözlemlenebilirlik + dayanıklılık (Claude; Hakan "hepsini tamamla + push + migration" dedi)

Yeni migration'lar: `202609100012_credit_ledger`, `202609110013_idempotency_keys`, `202609110014_welcome_grants`, `202609110015_pending_deletions` — Dockerfile CMD deploy'da `run-migrations.js` ile otomatik uygular.

- **V23** — commit `355324c`. `readConfig()` production'da `DATABASE_URL` yoksa fail-fast (sessiz MemoryStore düşüşü yok). `/health` = liveness + çalışan commit SHA (`RAILWAY_GIT_COMMIT_SHA`); yeni `/ready` = readiness (DB ping, düşükse 503). `error-reporter.ts`: beklenmeyen hata tek satır JSON (X-Request-Id + userId + path + commit ile korele, PII/token/URL/e-posta hariç), `SENTRY_DSN` varsa Sentry ingest. `Store.ping()`. `tests/observability.test.ts`.
- **V10** — commit `297cec2`. `credit_ledger` tablosu: append-only, hareket başına tek satır (purchase/welcome/admin_grant/spend/refund/apple_refund), işaretli tutar, `reference`. `user_id` FK değil (hesap silinince finansal geçmiş kalır). Kısmi benzersiz indeks purchase/welcome/apple_refund'u idempotent yapar. Store her bakiye mutasyonuyla aynı transaction'da defter satırı yazar; `purgeExpired` deftere dokunmaz. `/api/credits/history` artık defterden + cursor sayfalama + otoriter bakiye. Yeni `Store.applyAppleRefund` (idempotent, bakiye 0'da taban). Mobil `CreditHistoryItem` 6 türe genişledi. `tests/credit-ledger.test.ts`.
- **V09** — commit `a251ac2`. `POST /api/iap/apple-notifications` (auth yok, JWS imzasıyla korunur). REFUND/REVOKE → defterdeki satın alan kullanıcıyı bul, krediyi düş (idempotent, 0 taban), `apple_refund` kaydı. REFUND_REVERSED → krediyi geri ver. ONE_TIME_CHARGE → istemci verify'ı kaçırdıysa yedek. Geçersiz imza 422. `tests/apple-refund-notifications.test.ts`. **Hakan: App Store Connect → App Store Server Notifications V2 production URL = `https://vitrivo-api-production.up.railway.app/api/iap/apple-notifications`**.
- **V04** — commit `040cabc`. `idempotency_keys` tablosu + `Store.beginIdempotent/finishIdempotent/abortIdempotent`. `app.ts` `idempotent()` helper 6 iş endpoint'ine bağlı: eşzamanlı çift → 409, yalnız <300 yanıt saklanır (geçici 402/404/5xx gerçek retry'a izin verir). Mobil `contentKey()` içerikten kararlı anahtar üretir, 6 POST `Idempotency-Key` gönderir. 2 gün sonra `purgeExpired` temizler. `tests/idempotency.test.ts`.
- **V24** — commit `601786a`. `welcome_grants` tablosu (parmak izi = normalize e-posta / sosyal subject SHA-256'sı; PII değil, hesap silinince silinmez). `Store.claimWelcomeGrant`: parmak izi başına ömür boyu tek hoş geldin kredisi. gmail nokta/`+alias` birleştirilir. `tests/welcome-abuse.test.ts`.
- **V11** — commit `a31c938`. `pending_deletions` tablosu (backoff + last_error). `Store.enqueue/claimDue/resolve/failDeletion` (10 denemeden sonra düşer). `ImageJobWorker.sweepDeletions()` 5 dk'da bir. `DELETE /api/account` silinemeyen nesneleri kuyruğa alır. `purgeExpired` süresi dolan anahtarları da kuyruğa yazar. `tests/deletion-queue.test.ts`.

245 API testi yeşil, API build + mobil tsc temiz. **Yapılmayan (kodla kapanmaz):** V06 soak/RAM ölçümü + Railway plan kararı; V21 cihaz matrisi QA; V25 App Privacy formu + Railway'de ölü env silme (FAL_KEY, FASHN_API_KEY, BFL_*, AZURE_MAI_*, FLUX_*); V16/V17/V18/V13/V22.

### 2026-09-09 — Q08: Kalite ölçümü, telemetri ve mod bazlı production kapıları (Claude)

- **commit `049f97e`** (API). Sadece scaffold/telemetri/feature-flag — **ücretli QA koşusu YAPILMADI** (Hakan onayı + USD limiti gerektirir). Migration YOK; Railway/EAS yok.
- **`config.MODE_GATES`** (JSON: `{"professional":"on","jewelry":"on","home":"on","vehicle":"on","clothing":"beta"}`) — string/nesne/undefined kabul eder, tanımsız anahtar `"on"`, geçersiz JSON → boş kayıt (servis düşmez). `src/mode-gate.ts`: `modeGate(config, mode)` / `allModeGates`; clothing Q05 `CLOTHING_TRYON_MODE` ile birlikte daha kısıtlı olan kazanır.
- **Yayın kapıları**: `off` → 503 (`HOME_DISABLED`/`VEHICLE_DISABLED`/`JEWELRY_DISABLED`/`PROFESSIONAL_DISABLED`/`CLOTHING_TRYON_DISABLED`), kredi düşmeden — `visualize` (4 mod) + `compose` perspective + `sales-pack`. `/health.mode_gates` etkin değerleri bildirir.
- **İş telemetrisi**: worker her terminal işte tek `job_telemetry` JSON satırı (job_id/kind/status/route/route_version/prompt_version/attempts/stage_attempts/credit_cost/credit_refunded/error_code/total_ms/worker_ms) — görsel/e-posta/anahtar YOK. `PROMPT_VERSION` sabiti (`scene-generation-service`).
- **`apps/api/qa/manifest.ts`** (`QA_MANIFEST_VERSION="2026-09-08-q1"`): Q01–Q07'nin her modu için puanlanan boyutlar, ücretsiz sözleşme kontrolleri, `requiresLiveSamples`, `humanAcceptThreshold=0.9`, `recommendedGate`. `qa/README.md`: kural + eşik. `.gitignore` `apps/api/qa/samples/` (kişisel/izinli görseller asla commit edilmez).
- **`npm run qa:suite`** (`scripts/qa-suite.ts`): ücretsiz — manifest + her modun sözleşme testinin varlığını doğrular. `--live` için `--max-usd=<N>` zorunlu; `--live` bu repoda kasıtlı devre dışı (anahtar + Hakan onayıyla ayrı). **`npm run qa:report -- <telemetry.jsonl>`**: `job_telemetry` satırlarından rota başına iş/tamamlandı/başarısız/iade/p50/p95 tablosu.
- Testler: `tests/qa-gates.test.ts` (7). 226 API testi yeşil, tsc+build temiz, mobil tsc + expo-doctor 18/18. `qa:suite` 10/10 mod PASS.
- **AÇIK KALAN (Hakan onayı):** mod başına 5 pilot + 10 izinli gerçek örnek kör QA; gerçek USD/kabul edilen çıktı ve insan-kabul oranı ölçümü; sonuçlar ≥%90 + 0 ağır kimlik hatası ise ilgili mod `MODE_GATES`'te `"on"` yapılır.

### 2026-09-08 — Q07: Dayanıklı, devam edebilir sunucu-yönetimli üçlü satış paketi (Claude)

- **commit `8cd3385`** (API + DB + mobil). **MIGRATION: `202609080011_sales_pack_jobs.sql`** — `image_jobs.stages jsonb` + `kind` CHECK'e `sales_pack`. AI prompt/fiyat değişmedi; Railway/EAS yok.
- **`domain.ts`**: `PackStage` (`key`/`status`/`attempts`/`resultObjectKey`/`providerTaskId`/`error`), `PackStageKey` (hero/isolate/scene_lifestyle/scene_warm), `PACK_STAGE_MAX_ATTEMPTS=2`, `PACK_DELIVERABLE_STAGES`. `ImageJob.kind += "sales_pack"`, `ImageJob.stages?`.
- **`store.ts`**: `stages` jsonb persistence (saveJob + tüm SELECT + `mapJob`); **`refundJobCreditAmount(jobId, amount)`** — kısmi iade, tek ledger olayı (`credit_refunded` bir kez), `least(amount, credit_cost)`.
- **`POST /api/images/sales-pack`** (yeni): 5 kredi atomik (V04), `sales_pack` iş + 4 pending aşama. `GET /api/images/:id` yanıtına `stages` (aşama durumu + tamamlanan aşama signed URL'leri) eklendi.
- **`job-worker.processSalesPack`**: hero (`composeProfessional`, moda özel kontrol) → isolate (`removeBackground` known-white) → scene_lifestyle + scene_warm (kabul edilmiş hero kesiminden hibrit kompozit). Her aşama `stages`'e kalıcı; `completed` aşama restart/timeout sonrası **yeniden üretilmez** (çift provider çağrısı / çift kredi yok). `in_progress`'te kalan aşama restart'ta `pending`'e çevrilir, deneme kapağı içinde tekrar denenir. Hero kalıcı başarısız → tam iade (0 teslim). Kısmi teslim → teslim edilen + eksik görsel başına 2 kredi tek iade. İptal → `cancelPack` (tam iade, sağlayıcı çağrısı yok).
- **Mobil**: `complete_listing` artık istemci-tarafı 4 ayrı çağrı değil; tek `POST /api/images/sales-pack` + `waitForSalesPack` (aşama ilerlemesi 1/3–3/3) + `showSalesPack` (kısmi teslim uyarısı). `resumeActiveJob` `sales-pack` aşamasını sunucudan devam ettirir (ACTIVE_JOB_KEY).
- Testler: `tests/sales-pack.test.ts` (5 — tam koşu, restart→hero yeniden üretilmez, hero kalıcı başarısız→tam iade+yetim yok, kısmi teslim→2 görsel + tek kısmi iade, iptal→sağlayıcı çağrısı yok+tam iade). 219 API testi yeşil, tsc+build temiz, mobil tsc + expo-doctor 18/18.
- **HAKAN'IN YAPACAĞI:** Railway Postgres'te migration çalıştır (0010 + 0011).

### 2026-09-08 — Q06: Takı / Ev & Yaşam / Araç ankraj-ölçek-zemin kontrolü (Claude)

- **commit `db04500`** (API + DB + mobil). **MIGRATION: `202609080010_placement_and_route_metadata.sql`** — `image_jobs`'a `route`, `route_version`, `placement_target jsonb` (hepsi nullable). Üç alt mod aynı commit, testler ayrı gruplar. Railway/EAS yok.
- **`domain.ts`**: `PlacementTarget.realMeasureMm?` (isteğe bağlı gerçek ölçü). `ImageJob.placementTarget?`.
- **`store.ts`**: PostgresStore `saveJob` insert+update + tüm SELECT/returning listeleri + `JobRow`/`mapJob` artık `route`/`route_version`/`placement_target`'ı okuyup yazıyor (V26'dan beri `route` yalnız MemoryStore'da kalıyordu — düzeltildi).
- **`/api/images/visualize`**: `target` şemasına `real_measure_mm` eklendi; Q02 kapısından dönen **doğrulanmış** hedef işe (`placementTarget`) yazılır.
- **`SceneGenerationService.placementTargetInstruction`** (yeni, export): doğrulanmış ankraj/bölge/zemin/ölçüyü kesin prompt yönergesine çevirir — `visualize` → `placementPreview`/`clothingTryOn` prompt'una eklenir:
  - takı: işaretli nokta + organ + parça/taş/metal koruması; ölçü yoksa "temkinli ölçek, kesin sığma iddiası yok", ölçü varsa "≈N mm gerçekçi ölçek".
  - ev: zemin/duvar/masa düzlemine bitişik, yüzer/kesişen/çakışan yerleşim yasak.
  - araç: sürülebilir zeminde, kaynakta görünen yön/gövde/jant/far/plaka korunur (yeni taraf uydurulmaz), lastikler zeminde.
  - hepsi: "ankraj bölgesi dışında kişi/oda/sahne piksel-aynı kalır" (üretken düzenleme hedef bölgeyle sınırlı).
- Post-üretim değerlendirme zaten mod-spesifik (`visualizationComparisonInstructions`: takı parça/taş/metal, ev geometri/düzlem, araç gövde/jant/far) + bağımsız canvas kontrolü + tek retry → iade (mevcut).
- **Mobil**: `placementTargetFor(mode, subtype)` — alt-türden türetilen geleneksel hedef (ankraj/zemin) gönderilir; clothing hedef göndermez (Q05 güvenli varsayılan). Serbest sürüklemeli seçici ayrı iş.
- Testler: `tests/placement-modes.test.ts` (10 — birim + takı/ev/araç grupları + negatif + kalıcılık). 214 API testi yeşil, tsc+build temiz, mobil tsc + expo-doctor 18/18.
- **HAKAN'IN YAPACAĞI:** Railway Postgres'te migration çalıştır (`npm run db:migrate` veya deploy hook) — Q07 de bunun üstüne kuruluyor.

### 2026-09-08 — Q05: Kıyafet Deneme bölgesel + dürüst Beta (Claude)

- **commit `979ea15`** (API + mobil). AI prompt zaten bölgesel (üst/alt/elbise/dış giyim + kişi koruma); migration YOK; Railway/EAS yok.
- **`CLOTHING_TRYON_MODE`** config (`beta` varsayılan | `on` | `off`). `off` → visualize clothing `503 CLOTHING_TRYON_DISABLED` (kredi düşmez). `/health.virtual_try_on` moda göre `...clothing-tryon-beta` / `...clothing-tryon` / `unavailable`. → "gerçek set eşiğini geçene kadar Beta" feature-flag'i.
- **`ProductIdentityService.assessTryOnInput`** (ucuz gpt-4.1-mini vision, ücretli görsel çağrısı DEĞİL): person_count / garment_matches_subtype / full_body_visible / target_area_visible. Vision yoksa `available:false` → kapı uygulanmaz (geçiş serbest, sonuç yine Beta).
- **`ImageService.assertClothingTryOnReady`** → `/api/images/visualize` (clothing) Q02 kapısından SONRA, kredi düşümünden ÖNCE: `TRYON_MULTIPLE_PEOPLE` / `TRYON_NO_PERSON` / `TRYON_WRONG_GARMENT_TYPE` / `TRYON_BODY_NOT_FULLY_VISIBLE` / `TRYON_TARGET_AREA_HIDDEN` (TR/EN). Reddedilen girdide iş/kredi/ücretli çağrı yok.
- Kişi = `context`, kıyafet = `item` sırası doğrulandı (`clothingTryOn(person, garment)`); post-üretim kişi tuvali (canvas) ile kıyafet ROI'si zaten bağımsız değerlendiriliyor (`compare` + `compareCanvas`), tek nedenli retry sonra iade (mevcut).
- **Mobil**: Kıyafet Deneme kartı açıklaması "özel virtual try-on modeli" (FASHN kalıntısı yanlış ifade) → "AI ile önizleyin (beta) — beden/ölçü garantisi değildir". Sonuç ekranında zaten "görsel önizleme; gerçek beden/ölçü farklı olabilir" uyarısı var.
- Testler: `tests/clothing-tryon.test.ts` (9). 204 API testi yeşil, tsc+build temiz, mobil tsc + expo-doctor 18/18.

### 2026-09-08 — Q04: Profesyonel Yeniden Çekim referans + kimlik kontrollü premium hat (Claude)

- **commit `70be5af`** (API). Üretken rota `gpt-image-2 medium` korundu (otomatik high yok); migration YOK; Railway/EAS yok.
- **`reference-set-service.ts`** (yeni): algısal aHash + Hamming ile `dedupeReferences` / `distinctReferenceCount`. Aynı/yakın-kopya referanslar tek sayılır.
- **`generateWithIdentityGuard`**: açı politikası artık `distinctReferenceCount ≥ 2` ise `reference_supported`, değilse `locked` (yakın-kopya iki foto açı kilidini AÇMAZ). `professionalReshootGenerate` tek referansta zaten "VIEWPOINT GUARD" promptu; retry promptu somut `identityFeedback` nedenlerini ekler, aynı promptu tekrarlamaz.
- **Cam/yazı-logo kritik ürün → Kimliği Koru (Q03)**: risk analizi GÜVENİLİR (`confident`) biçimde glass/critical dediğinde profesyonel rota bile `identity_preserved`'e gider; vision flaky (`confident:false` / conservative) ise profesyonel üretken hatta kalır (degrade yok). `ProductRiskAssessment.confident` eklendi.
- **`composeAngleVariant`**: iki yakın-kopya referans gerçek açı değişimi için reddedilir.
- **İş metadata**: profesyonel sonuç `route` (`professional_reshoot` / `identity_preserved`) + `routeVersion` + `attempts` taşır; worker `image_jobs.route`/`routeVersion`'a yazar. attempt/reason yapılandırılmış `product_identity_check` logunda. İkinci ağır sapma → `IdentityValidationError` → tek ledger iade (mevcut).
- Testler: `tests/professional-reference.test.ts` (5). `professional-routing` Q04 sözleşmesine güncellendi (V31-dönemi "riskli üründe de GPT" testi Q04 ile çelişiyordu); `identity-observability`/`ai-budget-cap` angle-variant fixture'ları benzersiz referansa çevrildi. 195 API testi yeşil, tsc+build temiz.

### 2026-09-08 — Q03: Kimliği Koru kaynak-piksel kilitli kompozit hattı (Claude)

- **commit `553266a`** (API). AI prompt/fiyat değişmedi; migration YOK; Railway/EAS yok.
- **`composeIdentityPreserved`**: opak kaynakta artık doğrulanmış segmentasyon sağlayıcısının kesimi (`createTransparentCutout` → `assertCutoutQuality`) kullanılır; kesim başarısızsa hata yukarı fırlar (worker kredi iade) — **üretken fallback yok**. Şeffaf kaynak zaten olduğu gibi korunur.
- **`HybridCompositionService.compose`**: ürün oranı bozulmaz; uzaktan çekilmiş küçük ürün kutuyu doldurmak için aşırı büyütülmez (en fazla 1.3×) → kaynak ölçek/kadraj algısı korunur. Temas gölgesi ürün z-sırasının altında (ürünün üzerine taşmaz).
- Yapı gereği ürün pikselleri hiçbir üretken çağrıya girmez: `identityLockScene` yalnız prompt'lu `images/generations` (görsel eklenmez); prompt "EMPTY ... no product ... no occluders" ile ikinci ürün/merkez nesne üretimini yasaklar.
- Testler: `tests/identity-preserved-composite.test.ts` (4 — negatif üretken-çağrı, piksel/oran koruması, kesim 402 → hata + sıfır sahne çağrısı, plaka promptu). 189 API testi yeşil, tsc+build temiz.

### 2026-09-08 — Q02: Ortak giriş kalite kapısı + mod bazlı hedef-bölge sözleşmesi (Claude)

- **commit `2105fad`** (API + mobil). AI modeli/prompt/fiyat değişmedi; migration YOK; Railway/EAS yok.
- **`domain.ts`**: `PlacementTarget` (`region` normalize 0–1, `surface`, `anchor`, `bodyPart`), `placementSurfaces`, `bodyParts`, `EXPECTED_BODY_PART` (alttür→organ).
- **`InputGateService`** (yeni): `assertVisualizationReady(itemPhoto, mode, subtype, target, language)` — ücretli çağrıdan ÖNCE: (1) foto kalite kapısı (bulanık/karanlık/aşırı parlak/çok düşük çözünürlük → `INPUT_QUALITY_*`), (2) hedef bölge sınır + alan (`TARGET_TOO_SMALL`/`TARGET_TOO_LARGE`/`TARGET_REGION_OUT_OF_BOUNDS`), (3) mod sözleşmesi: `JEWELRY_ANCHOR_MISSING`/`JEWELRY_ANCHOR_OUT_OF_BOUNDS`, `ROOM_SURFACE_MISSING`/`WRONG_ROOM_SURFACE`, `VEHICLE_SURFACE_MISSING`/`WRONG_VEHICLE_SURFACE` (yolsuz araç sahnesi), `CLOTHING_REGION_MISMATCH`, (4) `TARGET_WRONG_BODY_PART` (yanlış organ), (5) `GARMENT_NOT_FULLY_VISIBLE`. Her hata TR/EN düzeltilebilir `guidance` taşır. Hedef gönderilmezse güvenli varsayılan (eski istemci crash olmaz).
- **`ImageService.assertVisualizationInputReady`**: stored objeyi yükleyip kapıyı uygular.
- **`/api/images/visualize`**: `target` (opsiyonel, tip güvenli) + `language` şemaya eklendi; `ownsObject` sonrası, `consumeCreditsAndSaveJob` ÖNCESİ kapı çalışır → reddedilirse iş oluşmaz, kredi hareket etmez, sağlayıcı çağrılmaz.
- **Mobil**: `visualize` isteğine `language` eklendi (görsel hedef-bölge seçici Q06'ya bırakıldı; backend güvenli varsayılanı uygular).
- Testler: `tests/input-gate.test.ts` (11 — birim + HTTP). `tests/app.test.ts` görselleştirme fixture'ı gerçekçi fotoğrafa çevrildi (80×80 düz görsel yeni kaliteyi geçmiyor). 185 API testi yeşil, tsc+build temiz, mobil tsc + expo-doctor 18/18.

### 2026-09-08 — Q01: Beyaz fon ↔ gerçek şeffaf arka plan iki ayrı sözleşme (Claude)

- **commit `298e060`** (API + mobil). AI modeli/prompt/fiyat değişmedi; Railway/EAS yok.
- **`BackgroundRemovalService`**: `supportsAlphaCutout()` (yalnız `removebg`/`photoroom` true) + `removeToTransparent()` — gerçek alfa kesimi yalnız doğrulanmış sağlayıcıdan; sağlayıcı yoksa `BACKGROUND_PROVIDER_NOT_CONFIGURED` (503), `local-basic`/`local-ai`/üretken modele sessiz düşüş yok.
- **`ImageService`**: `supportsAlphaCutout()` + `createTransparentCutout()` — segmentasyon sürümüyle cache'li, GPT çağrısı yok.
- **`/api/images/remove-bg`**: `mode_hint: "transparent"` eklendi (1 kredi). Sağlayıcı yoksa kredi düşmeden 503. `ai-white` (Beyaz Fon: GPT Image 2 low, saf `#FFFFFF`, opak PNG) davranışı korundu.
- **`job-worker`**: `processingMode === "transparent"` → `createTransparentCutout`, `route: "background_cutout"`. Sağlayıcı 401/402/403/429/timeout kodları zaten `PERMANENT_BACKGROUND_CODES` → retry yok, kredi iadesi.
- **`/health`**: `background_transparent` alanı (aktif sağlayıcı etiketi veya `unavailable`, anahtar sızmadan).
- **Mobil**: Kredi rehberindeki yanlış "Şeffaf arka plan kaldırma: ücretsiz" ifadesi kaldırıldı → "Arka Planı Kaldır (saf beyaz fon): 1 kredi".
- Testler: `tests/background-contract.test.ts`.

### 2026-09-08 — Arka Planı Kaldır → GPT-Image-2 Low saf beyaz fon (Codex; Hakan doğrudan Codex'in uygulamasını istedi)

- Kullanıcıya sunulan **Arka Planı Kaldır** akışı, gerçek bardak QA sonucunda onaylanan sıkı ürün-koruma promptuyla `gpt-image-2`, `quality=low`, `1024x1024`, opak PNG ve saf `#FFFFFF` fona geçirildi. Ürünün ölçek/konum/açı/logo/yazı/doku özelliklerini değiştirmeme talimatı sabitlendi.
- Nihai beyaz-fon edit'i, diğer modların ihtiyaç duyduğu şeffaf alfa kesiminden ayrıldı: dahili kompozitlerdeki `remove.bg`/PhotoRoom cutout hattı bozulmadı. Router'da `background_remove→openai/gpt-image-2`, `background_cutout→removebg` ayrımı ve `2026-09-08-r5` sürümü eklendi.
- İşlem 1 kredi; kredi düşümü + iş kaydı atomik. OpenAI yetki/kota/yapılandırma veya bütçe hatasında genel retry'a girilmeden kredi iade edilir. Günlük USD bütçesinde gerçek QA kullanımı (~$0.015) için temkinli `$0.02` rezervasyon yapılır; sağlayıcı üretim yaptıktan sonraki depolama hatası gerçek harcamayı bütçeden yanlışlıkla silmez.
- Mobilde eski “ücretsiz/şeffaf PNG” vaatleri kaldırıldı; TR/EN metinleri saf beyaz sonuç ve 1 krediyle eşleştirildi. Aynı işi yapan ayrı “Beyaz Fon” kartı kaldırıldı. TestFlight build alınmadı.
- Doğrulama: API `168/168` test, API typecheck+build, mobil typecheck, Expo Doctor `18/18`. Gerçek onay örneği: `apps/api/qa-output/gpt-image-2-low-white-background-strict/` (git dışı QA çıktısı).

### 2026-09-08 — Sonuç/üretim ekranı sadeleştirme + tam çözünürlük kaydetme + araç kaldırma (Claude; Hakan'ın 8 maddelik doğrudan talimatı, Codex backlog'u dışında)

**Yapılan — commit `34c9a39` (mobil, push'landı). AI modeli/prompt/kredi/fiyat/backend değişmedi; EAS/TestFlight yok.**
- **Madde 1 — Tam çözünürlüklü Cihaza Kaydet:** Sonuç ekranı alt butonu "Cihaza Kaydet / Save to Photos". `cacheResult()` orijinal R2 dosyasını signed URL ile indirir (`FileSystem.downloadAsync`) + `MediaLibrary` ile kaydeder — ImageManipulator/resize/re-encode YOK, byte ve çözünürlük kaynakla birebir. 2xx dışı yanıtta (süresi dolmuş signed URL) `GET /api/images/:id`'den taze `final_url` alıp bir kez daha dener (`resultJobId` state). TR/EN yükleme/başarı/izin reddi/indirme hatası mesajları. Yeni saf `authFlow.isSuccessfulDownload` + testler.
- **Madde 2 — Sonuç ekranı sadeleştirildi:** Sağlayıcı-model-kalite bilgisi (`quality_notice` pill), iç kimlik puanı metni, Filigran ve Düzenle kutucukları kaldırıldı. Kalan: görsel, önce/sonra, Kaydet, Paylaş, Yeniden Üret, Ana ekrana dön. `quality_notice` backend job metadata'sında kalıyor, kullanıcıya gösterilmiyor.
- **Madde 3 — Gereksiz metinler:** "Ürün vizörü", "Fotoğraf seçildi", dosya adı, üretim ekranındaki "Aşağı indir / Minimize" chrome kaldırıldı. A11y etiketleri korundu.
- **Madde 4 — Kullanılmayan araçlar kaldırıldı:** Perspektif düzeltme, İlan metni üret, Editör, Boyut seçimi, Filigran modu — Araçlar listesi, ana sayfa hızlı araçları, sonuç kutucukları, nav route'ları, perspektif ekranı ve ilgili fonksiyon/state/tip/import'lardan silindi (`AdvancedEditor/ExportSizes/BrandKit/CopyGenerator` ekranları silindi). Backend endpoint'leri (`/api/images/adjust|export-sizes|watermark`, `/api/copy/generate`, `/api/images/fix-perspective`) eski TestFlight istemcileri için yerinde bırakıldı. Kalan ufak ölü kod: `step`/`freeCorrectionSuggested` yalnız yazılan state (fonksiyonel etkisi yok), `@react-native-community/slider` artık kullanılmıyor (package.json'da).
- **Madde 8 — Üretim ekranı metni:** Sahte 4 aşamalı ilerleme + "bulut motoru" metni yerine onaylanan TR/EN mesajı + belirlenemez spinner (gerçek `busy` durumu varsa gösterilir). Sahte yüzde yok. **Not:** metin "tamamlandığında size bildireceğiz" diyor — bu push bildirimini (Madde 7) vaat ediyor; Madde 7 gelene kadar iş sunucuda tamamlanıp Galeri'de görünüyor ama aktif bildirim yok.
- Doğrulama: mobil `tsc` + `expo-doctor` 18/18 temiz; API `tsc` + `build` + 152 test yeşil.

**Madde 7 — Arka plan işlem + push bildirimi — commit `70852cf` (push'landı):**
- Migration `202609080009`: `push_tokens` (token PK, user_id FK→app_users cascade, platform, language) + `job_notifications` (job_id PK, status) — iş başına tek bildirim.
- `Store`: `savePushToken`/`deletePushToken`/`listPushTokensForUser`/`markJobNotified` (idempotent) — MemoryStore + PostgresStore. Hesap silme: Postgres FK cascade, Memory elle.
- `PushNotificationService`: Expo public push API'sine doğrudan `fetch` (SDK yok). Geçersiz token'ları eler, 100'lük chunk, 15 sn timeout, opsiyonel `EXPO_ACCESS_TOKEN` bearer. **Asla fırlatmaz** — hata yalnız loglanır.
- `job-worker`: her iş kesinleştikten sonra best-effort `notify()`. Yalnız `completed`/`failed`'de (iptal DEĞİL), iş başına 1 kez, yalnız kayıtlı cihaz varsa. Push hatası completion'ı veya kredi iadesini bloke etmez. `process()` → `process()`/`processJob()` ayrıldı.
- `app.ts`: `POST`/`DELETE /api/push/register` (auth); `/api/auth/logout` istemci `push_token` gönderirse cihaz token'ını siler.
- `config`: `EXPO_ACCESS_TOKEN` (opsiyonel, yalnız env).
- Mobil: `expo-notifications ~0.32.17` + `app.json` plugin. `lib.registerForPushNotifications` (izin iste, token al, dille kaydet — fırlatmaz). App.tsx: login sonrası + oturum geri yüklemede kayıt; logout / hesap silmede (şifre + sosyal) kayıt kaldırma; bildirime dokununca ilgili sonuç ekranı (ön plan + soğuk açılış); ön plan banner handler.
- Testler: token doğrulama, TR/EN metin, `send()` (filtre / tek istek / fırlatmama / auth başlığı), `markJobNotified` idempotency, token yaşam döngüsü.
- **HAKAN'IN YAPACAKLARI:** Expo projesine APNs auth key yükle (EAS credentials) · yeni EAS build (native modül + plugin için) · opsiyonel Railway'e `EXPO_ACCESS_TOKEN`.

**Madde 6 — Galeri performansı — commit `ed209e6` (push'landı). Migration YOK (index zaten var):**
- `store.listJobsPage(userId, limit, beforeCreatedAt?)` — `image_jobs_user_created_idx` ile karşılanan keyset sayfa. MemoryStore + PostgresStore.
- `GET /api/images` artık sayfalı: `?limit` (≤60, vars. 24) & `?cursor` (ISO created_at) → `{ jobs, next_cursor }`. Parametresiz istek (eski istemci) ilk 24'ü alır, çalışmaya devam eder.
- İş başına `ownsObject()` (N+1, galeri açılışı başına ~100 DB round-trip) → tek `listObjectsForUser()` sorgusu + bellekte filtre.
- Mobil `GalleryScreen`: 24'erli çekim + "Daha Fazla Yükle" butonu (cursor). Polling artık yalnız pending/processing iş varken (6 sn, sadece ilk sayfa + merge). Skeleton kutucuklar + "Tekrar Dene" kartı.
- **Yapılmadı (sunucu thumbnail pipeline'ı gerektirir):** gerçek thumbnail — ızgara hâlâ tam çözünürlüklü sonuç URL'lerini yüklüyor. Ayrı iş.
- Testler: `listJobsPage` sıralama / cursor / kullanıcı ayrımı.

**Madde 5 — Arka plan kaldırma sağlayıcısı — commit `41c0991` (push'landı):**
- **BULGU (raporlandı, sahte entegrasyon YAPILMADI):** BFL FLUX.2 Pro arka plan kaldıramaz. BFL API'sinde (docs.bfl.ml) segmentasyon/matting/alfa endpoint'i YOK; her FLUX endpoint'i RGB PNG/JPEG döndürür, üretken model ürün pikselini/yazı/logo/cam/kenarı değiştirir. Talimat gereği FLUX kesim yazılmadı.
- `activeMode()` artık production'da da açık `BACKGROUND_REMOVAL_MODE=photoroom` (veya `removebg`) modunu onurluyor (eskiden production remove.bg'ye kilitliydi → kota bitince tüm kesim akışı çaresiz bloke). Varsayılan değişmedi.
- `removeWithPhotoRoom()` remove.bg seviyesine çıkarıldı: `size=full` (hd değil), EXIF döndürme + ≤10MP normalizasyon, gerçek-alfa + boyut kontrolü, düşük çözünürlük guard'ı, `assertCutoutQuality()`, 402/429→`QUOTA_EXCEEDED` / 401/403→`AUTH_FAILED`. Sessiz fallback yok.
- `/health` aktifken `photoroom:segment-full-v1` bildiriyor (anahtar sızmadan).
- Testler: full-res alfa çıktı, 402→QUOTA_EXCEEDED, production'da açık photoroom modu. 166 test yeşil.
- **HAKAN'IN KARARI:** PhotoRoom `size=full` de tıpkı remove.bg `size=full` gibi ücretli plan istiyor — bu değişiklik yalnız hangisine ödeyeceğini seçtiriyor. Adanmış bir segmentasyon sağlayıcısı (remove.bg HD / PhotoRoom / benzeri) şart; FLUX seçenek değil.

### 2026-09-08 — Görselleştirme gecikmesini kalite düşürmeden azalt (Codex; Hakan doğrudan istedi)

- Ürün ve kişi/ortam kontrolleri paralelleştirildi; ürün kontrolünden gereksiz canvas girdisi çıkarıldı. Her iki sonuç gelmeden kabul yok, eşikler ve GPT Image 2 Medium değişmedi. Aynı kıyafet QA girdisinde tek-deneme uçtan uca süre 72.81 sn'den 57.15 sn'ye indi (sağlayıcı dalgalanması içerir), puanlar 95/90/90 ve kabul. 150 test yeşil. Ayrıntı: `VISUALIZATION_QUALITY_2026-09-07.md`. Canlı işaret `2026-09-08-r4`; TestFlight build'i yok.

### 2026-09-07 — Diğer dört modun kalite düzeltmesi (Codex; Hakan doğrudan istedi)

- Kaynak kişi/oda kadrajını zorunlu kareye çevirmeme; 18 alt kategori için yerleştirme/giysi kuralları; bağımsız iki-görselli kişi/ortam doğrulaması ve yerleşim puanı. Birleşik kontrolün doğru araç + yanlış oda testini kabul etmesi gerçek çağrıyla yakalandı; bağımsız kontrol aynı hatayı 0 puanla reddetti. GPT Image 2 Medium korundu.
- 4 eski + 4 yeni gerçek üretim, yeni dört çıktının son bağımsız kontrolü tamamlandı; hepsi bu temiz QA örneklerinde geçti. 144 test yeşil. Tüm ürünlerde kusursuzluk veya alt kategorilerin tamamında gerçek QA iddiası yok. Ayrıntı: `VISUALIZATION_QUALITY_2026-09-07.md`. Sürüm işareti `2026-09-07-r3`; TestFlight build'i istenmedi/alınmadı. Commit bu kaydı ekleyen `fix(visualization): preserve canvas and independently verify placement` commit'idir.

### 2026-09-07 — Görsel kalite kök neden düzeltmesi (Codex; Hakan doğrudan düzeltme istedi)

- Yayın engeli: API-only GitHub CI, mobil saf auth helper'ını import ederken kurulu olmayan `expo/tsconfig.base` arıyordu; Railway Wait for CI deploy'u atlıyordu. API Vitest'e açık dönüşüm ayarları, test .env izolasyonu ve ortak storage testleri için sıralı çalıştırma eklendi. Varsayılan komutla 116/116 test yeşil. Görsel düzeltme commit'i `66a0856`; canlıya çıkış `/health` r2 ile ayrıca doğrulanmalı.

- Canlı arıza yeniden üretildi: aynı fotoğraf karşılaştırması 0–1 ölçeğinde `1` veriyor, backend 84/100 beklediği için mükemmel eşleşmeyi reddediyordu. Tam sayı 0–100 sözleşmesi, kontrollü hata davranışı, moda özgü bağlam ve retry geri bildirimi eklendi. Gerçek tekrar testinde aynı fotoğraf 100, yanlış kupa 0, profesyonel tuzluk ilk üretimde 90 puanla sonuçlandı (126.6 sn).
- remove.bg auto'nun 1920×2560 kaynağı 433×577 preview'a düşürdüğü bulundu; full isteği, çözünürlük doğrulaması, cache sürümü, production'da local-basic engeli ve opak RGBA kontrolü düzeltildi. **Canlı full çağrısı kota/bakiye hatası veriyor; ücretli HD kredi olmadan arka plan / beyaz fon / kesim gerektiren Kimliği Koru akışı bloke.** Satın alma yapılmadı.
- Mobilde perspektife geçişte önceden hazırlanmış kesim yerine orijinal kaynak seçiliyor; bu mobil değişiklik sonraki build'i bekler. Yeni TestFlight build talep edilmedi/başlatılmadı.
- Ayrıntılı kanıt ve kalan sınırlar: `IMAGE_QUALITY_FIX_2026-09-07.md`. Bu kayıt tüm modlarda gerçek QA tamamlandı anlamına gelmez. Commit: bu kaydı ekleyen `fix(images): correct identity score scale and prevent preview cutout degradation` commit'i (git log ile bulunabilir).

- **V29 — Google butonu Apple butonuyla aynı kapsül geometri** — commit `3fdf0ff` (2026-09-07). `screens.tsx` sağlayıcı seçicisinde resmî `GoogleSigninButton` artık `{ height: 58, borderRadius: 29, overflow: 'hidden', backgroundColor: '#F2F3F7' }` kapsayıcı içinde; Apple ile aynı genişlik/yükseklik/köşe/boşluk. Resmî "G", buton metni ve OAuth davranışı değişmedi; Expo Go fallback korundu. Cihaz ekran görüntüsü doğrulaması Hakan'da.

- **V30 — Fal.ai tamamen kaldırıldı** — commit `3af5cae` (2026-09-07). `FAL_KEY` config, `fal-birefnet` enum/route, `removeWithFal` + `https://fal.run` çağrısı, Fal test fixture'ı, `.env.example` girdisi, gizlilik/rıza metnindeki `fal.ai` ve mobil `AI_PROVIDERS` listesindeki `fal.ai` silindi. `rg -i "fal\.ai|fal_key|fal-birefnet|fal\.run" apps/` temiz. Arka plan kaldırmada tek production rotası remove.bg; auto modda karmaşık fon doğrudan remove.bg'ye gider, yetki/kota/ağ hatasında açık 4xx/5xx döner. **Hakan: Railway panelinden `FAL_KEY` sil.**

- **V31 — Bütün üretken fotoğraf modları gpt-image-2 `quality=medium`'de birleşti** — commit `660a0fe` (2026-09-07). Router tablosu: arka plan kaldırma dışındaki her rota (`identity_lock`, `professional_reshoot`, `clothing_try_on`, `placement_jewelry/home/vehicle`, `angle_variant_supported`, `standard_scene`) → `openai/gpt-image-2`. `ROUTE_TABLE_VERSION=2026-09-07-r1`. `scene-generation-service` OpenAI-only yeniden yazıldı: `generateWithBfl`/polling/`bflResponseError` ve tüm Azure MAI dalları kaldırıldı; `placementPreview` artık gpt-image-2 Images Edit (sahne ilk, ürün ikinci). `OpenAiQuality` tipi `"medium"`e daraldı; eski `high`/`premium_quality` kabul edilir ama medium işlenir. Ürün kaynakları kayıpsız PNG olarak gönderilir (gereksiz 1024 JPEG yok), EXIF düzeltilir, 2048px sınır; `input_fidelity` gönderilmez; çıktı PNG. Config'ten `IMAGE_AI_PROVIDER`, `BFL_*`, `AZURE_MAI_*`, `OPENAI_IMAGE_MODEL`, `OPENAI_IMAGE_QUALITY`, `OPENAI_BACKGROUND_QUALITY` çıkarıldı. `/health`: `scene_provider: "openai"`, `scene_quality: "gpt-image-2:medium"`. Legal + mobil `AI_PROVIDERS`: Azure OpenAI + FLUX çıkarıldı (kalan: OpenAI, remove.bg, Photoroom). Arka plan kaldırma + perspektif düzeltme dokunulmadı — bu yollarda hiçbir kullanıcı fotoğrafı GPT çağrısına girmez. Eski iş kayıtlarının provider metadata'sı korundu. Router/scene-gen/gpt-image-2-modes testleri güncellendi (105 test yeşil). **Hakan: Railway'de FLUX/BFL + Azure MAI değişkenleri silinebilir.** Mod-spesifik değerlendiriciler, ROI eşikleri ve kör QA kapıları (V31 kabul kriterlerinin ölçüm kısmı) ayrı iş; bu commit routing/config birleştirmesini kapsar.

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
