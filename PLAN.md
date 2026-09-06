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

- **Render backend deploy** — `main`'deki son commit'ler (ürün kimlik koruması, Google/şifre sıfırlama gate) canlıya çıkmadı (`autoDeploy:false`). Kabul: `/health` yanıtında güncel `scene_provider` görülmeli.
- **Render plan yükseltme** — Free tier 502/OOM geçmişi var, cold start ~50sn. Kabul: Starter/Standard'a geçildi, UptimeRobot ping kuruldu.

## Doing

*(Claude şu an üzerinde çalıştığı maddeyi buraya taşır)*

## Done

- **Google girişi + şifre sıfırlama gate** — production build'de gizlendi (`7e81926`, 2026-09-06).
- **Ürün kimliği koruması + kategori bazlı routing** — commit `81c7902` (2026-09-06).
