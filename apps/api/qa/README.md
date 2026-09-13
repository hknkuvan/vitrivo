# Vitrivo QA (Q08)

Sürümlü kalite/telemetri altyapısı. `manifest.ts` Q01–Q07'nin her modu için
puanlanan boyutları, ücretsiz sözleşme kontrollerini ve genel açılış eşiğini tanımlar.

## Kurallar

- **Kişisel / izinli görseller Git'e KONMAZ.** Gerçek örnekleri `apps/api/qa/samples/`
  altına koyun — bu klasör `.gitignore`'da.
- Varsayılan QA yalnız sentetik fixture kullanır ve **ücretsizdir**:
  ```
  npm run qa:suite
  ```
- Gerçek sağlayıcı (ücretli) koşusu Hakan onayı + açık USD üst limiti gerektirir ve
  bu ortamda kapalıdır:
  ```
  npm run qa:suite -- --live --max-usd=5
  ```
  `--live` verilip `--max-usd` verilmezse komut hata verip çıkar. `--live` bu repoda
  kasıtlı olarak devre dışıdır; gerçek koşu anahtarlar + Hakan onayıyla ayrıca yapılır.

## Telemetri

Worker her terminal işte tek `job_telemetry` JSON satırı basar (route/model/quality/
prompt_version, attempt, aşama attempt'leri, süre, iade, sonuç — görsel/e-posta/anahtar
YOK). Bu satırları bir dosyaya toplayıp rapor üretin:

```
npm run qa:report -- path/to/worker-logs.jsonl
```

## Ölçüm (Madde 9, 2026-09-13)

`src/services/qa-metrics.ts` — insan gözünün yanına nesnel, tekrarlanabilir bir
sayısal katman. Salt okunur: hiçbir üretim/servis yolundan çağrılmaz, çıktıyı
değiştirmez. `npm run qa:background` artık `qa-output/measurements.json`'a
alfa kanalı histogramı (opak/yumuşak-kenar/şeffaf oranı) ve önizlemenin kenar
beyazlık sapmasını yazar. Testler: `tests/qa-metrics.test.ts` (sentetik,
bilinen-doğru fixture'larla doğrulanmış).

## Genel açılış eşiği

Bir mod `MODE_GATES` içinde `"on"` yapılmadan önce: mod başına ≥ 10 izinli örnekte
kör insan kabulü ≥ %90 **ve** gösterilen ağır kimlik hatası = 0. Eşiği geçmeyen mod
`"beta"` (etiketli önizleme) veya `"off"` (503) kalır. Kıyafet Deneme varsayılan `"beta"`.
