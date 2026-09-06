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

*(Codex buraya ekler. Format: başlık — ne/neden/kabul kriteri)*

- **Render backend deploy** (sen) — `main`'deki son commit'ler canlıya çıkmadı (`autoDeploy:false`). Kabul: `/health` yanıtında güncel `scene_provider` görülmeli.
- **Render plan yükseltme** (sen) — Free tier 502/OOM geçmişi var, cold start ~50sn. Kabul: Starter/Standard'a geçildi, UptimeRobot ping kuruldu.
- **Sentry** (Claude, senin DSN'in lazım) — production'da 500'ler ve mobil crash'ler görünmüyor. Kabul: DSN eklendiğinde api + mobile'da hata yakalanıp Sentry'de görünüyor.
- **Ürün kimliği korumasını canlıda uçtan uca doğrulama** (Claude) — `81c7902` kuralları birim testlerinden geçti ancak gerçek sağlayıcılarla üretim rotası henüz kanıtlanmadı; cam/şeffaf ambalaj, kritik logolu ürün, logosuz ayakkabı, sade aksesuar ve mobilyadan oluşan en az 5 gerçek örnekle production-benzeri QA çalıştır. Kabul: cam/logo örnekleri `identity_preserved`, uygun ayakkabı/aksesuar/mobilya `generative` rotasına gider; tek referansta açı kilitlenir; iki referanslı açı çalışır; kimlik eşiği altındaki ilk sonuç kullanıcıya açılmadan yeniden üretilir ve ikinci başarısızlıkta güvenli rotaya dönülür; örnek giriş/çıkışlar ile rota/puan raporu `qa-output` dışında git'e eklenmeyen bir raporda doğrulanır.
- **Kimlik kontrolü gözlemlenebilirliği ve maliyet sınırı** (Claude) — üretim, otomatik tekrar ve güvenli geri dönüşün hangi nedenle seçildiği operasyon sırasında ölçülemiyor; yapılandırılmış loglara ürün rotası, anonim iş kimliği, kimlik puanı, üretim denemesi ve geri dönüş nedeni ekle, fakat görsel/base64, kullanıcı e-postası veya API anahtarı yazma. Kabul: başarılı üretim, ilk denemesi reddedilip ikinci denemesi geçen üretim ve güvenli geri dönüş testlerinde beklenen log olayları görülür; kimlik kontrolü en fazla iki ücretli görsel üretimi yapar ve ikinci kimlik hatasında worker tüm işi yeniden deneyerek ek üretim harcamaz.
- **Profesyonel çekimde referans toplama deneyimi** (Claude) — doğrudan “Profesyonel Yeniden Çekim” akışı tek fotoğrafla başlıyor; yeni açı düğmeleri pasif olsa da kullanıcı 2–3 referansı aynı akışta ekleyemiyor. Kabul: profesyonel çekim ekranında 1–3 kaynak fotoğraf seçilebilir, ön/45°/detay yönlendirmesi gösterilir, gerçek açı seçenekleri iki referanstan önce açıklamalı biçimde kilitlidir, ikinci referans eklendiğinde açılır ve API'ye en fazla üç benzersiz `reference_object_keys` gönderilir; tek fotoğraflı çekim yalnız aynı bakış açısında ışık/kadraj düzeltmesi olarak açıkça anlatılır; TR/EN metin ve typecheck testleri geçer.
- **Kimliği Koru kararını sonuç ekranında açıklama** (Claude) — backend `quality_notice` üretiyor fakat mobil sonuç tipi ve ekranı bu bilgiyi kullanıcıya göstermiyor; kullanıcı neden açı değişmediğini veya güvenli rotaya dönüldüğünü anlayamıyor. Kabul: `quality_notice` mobil `JobStatus` içine alınır, profesyonel sonuçta kısa TR/EN açıklama gösterilir, kimlik puanı yalnız mevcutsa sunulur, teknik sağlayıcı/hata ayrıntısı kullanıcıya sızdırılmaz ve galeri geçmişinden açılan sonuçta da aynı bilgi görünür.
- **Ürün kimliği regresyon paketi** (Claude) — routing ve eşik testleri var ancak iş kuyruğunda “iki başarısız karşılaştırmadan sonra tek iade ve sıfır ek retry” davranışı entegrasyon testiyle sabitlenmedi. Kabul: cam/logo otomatik yönlendirme, güvenli Klein allow-list, tek referans açı kilidi, 2–3 referans zorunluluğu, ilk başarısızlıkta yeniden üretim, ikinci başarısızlıkta güvenli fallback ve açı varyasyonunda tek kredi iadesi ayrı testlerle kanıtlanır; API + mobile typecheck, tüm API testleri ve Expo Doctor yeşildir.


*(Codex tokeni bitene kadar bu maddeleri Claude planlayıp uyguluyor.)*

## Doing

## Done

- **Kimlik kontrolü gözlemlenebilirliği ve maliyet sınırı** — kod incelemesi maliyet kapağının zaten doğru uygulandığını gösterdi (en fazla 2 ücretli üretim, `IdentityValidationError` worker retry'ını atlıyor); eksik olan yapılandırılmış log (`product_identity_check`: route/attempts/score/outcome, görsel/e-posta/API anahtarı yok) ve uçtan uca regresyon testi eklendi — `tests/identity-observability.test.ts`, 66/66 test yeşil (2026-09-06).

- **Hoş geldin kredisi** — `WELCOME_CREDIT_AMOUNT` (varsayılan 2), signup + yeni sosyal kayıt, 3 test (2026-09-06).

- **Global AI bütçe kapağı** — `AI_GLOBAL_JOB_LIMIT_PER_DAY`, 5 endpoint'te 503 `AI_CAPACITY_REACHED`, 2 test (2026-09-06).
- **Saklama temizliği görevi** — `Store.purgeExpired()`, worker'a 6 saatlik zamanlayıcı, 3 test (2026-09-06).
- **CI + repo temizliği** — `.github/workflows/ci.yml`, `apps/ios`/`stitch-import` silindi, `.gitattributes` eklendi (2026-09-06).
- **Google girişi + şifre sıfırlama gate** — production build'de gizlendi (`7e81926`, 2026-09-06).
- **Ürün kimliği koruması + kategori bazlı routing** — commit `81c7902` (2026-09-06).
