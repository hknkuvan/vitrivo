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
- **Global AI bütçe kapağı** (Claude) — kullanıcı başı günlük 100 iş var ama toplamda sağlayıcı maliyetine kapak yok. Kabul: `AI_GLOBAL_JOB_LIMIT_PER_DAY` aşılınca 503 döner, testle kanıtlanır.
- **Hoş geldin kredisi** (Claude) — yeni kullanıcı 0 kredi, sahne üretimi ilk denemede kilitli. Kabul: kayıtta tek seferlik `welcome` tipi kredi transaction'ı, testle kanıtlanır. (Mobil build gerektirmez, sunucu state'i.)

- **Saklama temizliği görevi** (Claude) — 30 gün sonra süresi dolan görseller DB'de duruyor, galeri kırık link gösterir. Kabul: süresi dolan `object_owners`/job kayıtları temizleniyor, testle kanıtlanır.

*(Codex tokeni bitene kadar bu maddeleri Claude planlayıp uyguluyor.)*

## Doing

## Done

- **CI + repo temizliği** — `.github/workflows/ci.yml`, `apps/ios`/`stitch-import` silindi, `.gitattributes` eklendi (2026-09-06).
- **Google girişi + şifre sıfırlama gate** — production build'de gizlendi (`7e81926`, 2026-09-06).
- **Ürün kimliği koruması + kategori bazlı routing** — commit `81c7902` (2026-09-06).
