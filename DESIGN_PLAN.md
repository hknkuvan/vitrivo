# Vitrivo — Photoroom düzeninde tam tasarım planı

Referans: kullanıcının attığı 15 Photoroom ekranı. Hedef: aynı düzen/şema, Vitrivo içeriğiyle.
Token kaynağı: `apps/mobile/theme.ts` (palette / space / radius / type / shadow / layout).

## Genel dil (her ekranda)
- Zemin **saf beyaz** (`palette.bg`). Renk lekesi yok.
- Yatay kenar boşluğu **24** (`layout.screenPadding`).
- Başlıklar: **SF Pro, 800 ağırlık**, `type.display` (30) veya `type.title` (22). Özel font YOK.
- Butonlar/seçenekler: **açık gri dolgu** (`palette.fill`), köşe `radius.md` (14) — pill değil, hafif yuvarlak.
- Birincil CTA: dolu **mor** (`palette.accent`), tam genişlik, yükseklik 54, `radius.lg` (20), beyaz metin 700.
- İkincil CTA: `palette.accentSoft` zemin + mor metin.
- Sosyal butonlar: Google = **siyah dolu** (`palette.black`); Apple/e-posta = `palette.fill`. İkon solda 20pt, metin ortada.
- İkonlar: `@expo/vector-icons` **Feather** (zaten kurulu). Metin glifi (◆ ▦ ○ ₺) KULLANMA.
- Onboarding ekranlarında üstte **ilerleme çubuğu** (dolu mor / gri track, height 4, radius pill).
- Alt tab bar: 4 sekme, Feather ikon + etiket, aktif = mor. Kapsül beyaz zemin + üstte hairline.

---

## BÖLÜM A — Açılış & Onboarding akışı

### A1. Splash  (Photoroom #1)
- Beyaz zemin, ortada soluk Vitrivo logosu (`assets/icon.png` gri tint veya opacity .12).
- `LaunchScreen` zaten var — görseli sadeleştir, mor arka planı kaldır, beyaz yap.

### A2. Kayıt / Giriş  (Photoroom #2)  → mevcut `AuthScreen` (mode `login`/`signup`)
- Üstte logo (48pt kare). `type.display` başlık + `type.body` `inkMuted` alt metin.
- Buton yığını (gap 12), her biri yükseklik 54, `radius.lg`, ikon solda:
  1. **Google ile Devam Et** — siyah dolu (yalnız `GOOGLE_SIGN_IN_ENABLED` ise)
  2. **Apple ile Devam Et** — `palette.fill`
  3. **E-posta ile devam et** — `palette.fill` → e-posta/şifre formunu açar
- Altta `type.footnote` yasal metin, mor+kalın linkler.
- E-posta formu: iki `Field` + birincil CTA. `verify`/`forgot`/`reset` aynı desen.

### A3–A4. Onboarding soruları  (Photoroom #3, #4)  → YENİ ekran `onboarding`
- Q1 "Vitrivo'yu nereden duydunuz?" → Kulaktan kulağa / App Store / Instagram / TikTok / Google / ChatGPT / Diğer
- Q2 "Ne satıyorsun?" → mevcut `categories`
- Q3 "Ayda kaç ürün görseli?" → 1–10 / 10–50 / 50+
- Düzen: ilerleme çubuğu → `type.title` soru → `Option` listesi (tam genişlik, yükseklik 58, `palette.fill`, sol hizalı, gap 12). Seçince otomatik ilerle. Cevaplar `SecureStore`.
- Sağ üstte "Atla".

### A5. "Bir fotoğraftan başla"  (Photoroom #5)  → `upload` ekranının onboarding hâli
- İlerleme çubuğu → `type.display` başlık → alt metin.
- Ortada 3 örnek ürün kartı, hafif eğik, üst üste.
- Alt sabit: birincil CTA "Bir fotoğraf seç" + ikincil "Örnek görsel dene".

---

## BÖLÜM B — Ana üretim akışı

### B1. Arka plan kaldırılıyor  (Photoroom #6)  → `processing` (stage `remove`)
- Ürün fotoğrafı `radius.lg` kartta, üzerinde yatay **mor tarama çizgisi** animasyonu (1.4s döngü).
- Altında küçük durum metni. Adım listesi YOK.

### B2. "Arka plan kaldırıldı!"  (Photoroom #7)  → YENİ ara ekran `cutout-ready`
- `type.caption` mor üst etiket "TIPKI SİHİR GİBİ" → `type.display` "Arka plan kaldırıldı!".
- Şeffaf zeminde kesilmiş ürün.
- Alt sabit CTA "Sahne seçmeye başla".

### B3. Sahne seçimi  → mevcut `scene`
- `type.title` "Bir sahne seç". 2 sütun grid: 4 sahne kartı. Seçili = mor border 2px.
- Alt sabit CTA "Oluştur (N kredi)".

### B4. Üretim  → `processing` (stage `compose`) — B1 ile aynı desen.

### B5. Sonuç / Editör  (Photoroom #10)  → mevcut `result`
- Üst: sol dairesel X · orta yüzen kapsül araç çubuğu (Feather rotate-ccw/rotate-cw/download/share) · sağ dairesel +.
- Tuval: sonuç beyaz zeminde ince hairline çerçeve, `radius.lg`.
- Pill: "Vitrivo görselini otomatik kaydeder".
- 2×3 `ToolTile` grid: Sahne değiştir · Açı varyasyonu · Perspektif düzelt · Satış açıklaması · Farklı sahne · Galeriye kaydet.
- Alt sabit CTA "Kaydet" (download ikonu).

### B6. Açıklama üretici → `result` içinde alt sheet: `Field` x2 + CTA + çıktı kutusu.

---

## BÖLÜM C — Paywall (Photoroom #8, #9)  → YENİ `paywall` (kredi paketleri)

### C1. Değer ekranı (#8)
- Üst: koyu mor degrade blok (`gradientTop`→`gradientBottom`) + logo + slogan.
- İçinde yüzen 3 eğik ürün kartı.
- Beyaz sheet üste biner: `type.display` "Kredi paketini seç".
- `FeatureRow` satırları (kare ikon kutusu + etiket): tik/kilit.
- Alt sabit CTA "Paketleri gör" → C2.

### C2. Paket seçimi (#9)  → mevcut `credits`, StoreKit ürünleriyle
- Degrade üst + sağ üst dairesel X.
- 3 `PlanCard` (`CREDIT_PRODUCT_IDS`): 100 kredi seçili + "EN İYİ DEĞER" rozeti; 30/10 beyaz+hairline.
- Kartta: radio · "N kredi" · `Product.displayPrice` + "₺X / kredi".
- Alt sabit CTA "Satın Al". İnce yazı + "Satın alımı geri yükle" (`restorePurchases`).

---

## BÖLÜM D — Ana uygulama (4 sekme: Ana sayfa · Araçlar · Galeri · Hesabım)

### D1. Ana sayfa  (Photoroom #11)  → `upload` kalıcı hâli
- Üst: opsiyonel sıcak degrade şerit; sağ "Kredi: N" pill.
- Segmented filtre satırı (yatay scroll).
- "Hızlı başla" → 2 büyük aksiyon kartı: "Ürünü tara" · "Tek fotoğraf düzenle".
- "Önerilen" → 3 sütun grid (sahneler + YZ arka plan + orijinal).
- "Boş tuvalden başla" → yatay scroll sahne kartları.

### D2. Araçlar  (Photoroom #12)  → YENİ sekme
- Header: avatar chip + zil + kredi.
- "Görsel oluştur" → 2 sütun kart (etiket sol, görsel sağ): Sahne oluştur · Açı varyasyonu · Perspektif düzelt · Kalite iyileştir.
- "Düzenleme araçları" → 2 sütun: Arka plan kaldır · Ürün tara · Satış açıklaması · Galeri.

### D3. Galeri  → mevcut `gallery`
- 2 sütun grid, "..." menü (indir/sil). Boş durum = `EmptyState` + normal `Button` (blob YOK).
- Alt yüzen pill "Yeni görsel".

### D4. Hesabım  → mevcut `account`, iOS **gruplu liste**
- Grup 1: E-posta · Kredi bakiyesi ("Satın al" >)
- Grup 2: Kredi geçmişi > · Dil (TR/EN) >
- Grup 3: Gizlilik > · Koşullar > · Destek >
- Grup 4: Çıkış Yap (nötr `ListRow`, `danger` metin)
- Grup 5 (altta ayrı): "Hesabı ve verileri sil" — `danger`, onay alt sheet.
- `ListRow`: yükseklik 48, sol etiket, sağ değer + chevron, hairline ayraç.

---

## Bileşen kütüphanesi — `apps/mobile/ui.tsx` (önce bunu yaz)

| Bileşen | Not |
|---|---|
| `Screen` | SafeArea + ScrollView + 24 padding, opsiyonel `header` |
| `ScreenHeader` | `type.display` başlık + opsiyonel geri/kapat dairesel ikon + sağ aksesuar |
| `ProgressBar` | onboarding, `value` 0–1 |
| `Button` | `variant`: primary/secondary/plain/black/danger; `icon?`; yükseklik 54; `radius.lg` |
| `IconButton` | dairesel, `palette.fill`, Feather |
| `Option` | onboarding seçeneği; tam genişlik `fill` satır + seçili mor tik |
| `Field` | `TextInput` sarmalayıcı, `fill`, yükseklik 52, `radius.md`, label + hata |
| `Card` | `radius.lg`, hairline VEYA `shadow.card` |
| `ListRow` + `SectionGroup` | iOS grouped list (Hesabım) |
| `ToolTile` | `fill` kare, ikon + etiket (result grid) |
| `PlanCard` | paywall paketi (radio + başlık + fiyat + rozet) |
| `EmptyState` | ikon + başlık + metin + CTA |
| `ScanLine` | Animated tarama çizgisi |
| `Chip` / `SegmentedControl` | filtre satırları |
| `TabBar` | 4 sekme, Feather, aktif mor |

## Uygulama sırası (yeni oturum)
1. `ui.tsx` — bileşenler, `theme.ts` token'larıyla.
2. `AuthScreen` (A2) — pilot.
3. Onboarding A3–A5 — yeni `onboarding` state.
4. `account` (D4) — grouped list.
5. `result` (B5) — editör.
6. `processing` (B1/B4) + `cutout-ready` (B2).
7. `credits`/`paywall` (C1/C2).
8. `upload`/Ana sayfa (D1) + `gallery` (D3) + yeni `Araçlar` (D2).
9. `scene`/`scan`/`package`/`perspective` — en son.
10. `TabBar` 3→4 sekme.
11. `C` paletini kaldır, her yer `theme.ts`.
12. Yeni EAS build (#3) → TestFlight → screenshot → App Store.

## Riskler
- `App.tsx` 1082 satır tek dosya (62k token). Ekran ekran git, her adımda `npm run typecheck`.
- İş mantığı (auth, job polling, IAP, state machine) KORUNACAK — sadece sunum değişir.
- Codex paralel çalışıyor olabilir; oturum başında `git pull` + `git log`.
