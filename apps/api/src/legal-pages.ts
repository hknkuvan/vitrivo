const styles = `
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#fcf8f8;color:#1a1c1e;margin:0}
  main{max-width:760px;margin:0 auto;padding:48px 22px 80px;line-height:1.65}
  h1{font-size:36px;line-height:1.15}h2{margin-top:32px}a{color:#712ae2}small{color:#65676b}
  .brand{font-weight:800;letter-spacing:.16em;color:#712ae2}.card{background:#fff;border:1px solid #ebe7e7;border-radius:20px;padding:22px;margin:20px 0}
`;

function page(title: string, content: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Vitrivo</title><style>${styles}</style></head><body><main><div class="brand">✦ VITRIVO</div>${content}<p><small>Last updated / Son güncelleme: September 7, 2026 / 7 Eylül 2026</small></p></main></body></html>`;
}

export const privacyPage = page("Gizlilik Politikası", `
  <h1>Privacy Policy</h1><p>Vitrivo transforms product photos into professional sales visuals and can preview clothing, jewelry, home items, or vehicles in a user-provided person or location photo. We process account details, selected images, generated results, purchase records and limited security logs only to provide, secure and improve the service.</p>
  <h2>Third-party AI processing</h2><p>To remove backgrounds, generate scenes, create placement previews and write product copy, the product, room, vehicle, and optional person or body-area photos you select may be sent from our servers to the following third-party AI providers: <strong>OpenAI</strong>, <strong>Microsoft Azure OpenAI</strong>, <strong>Black Forest Labs (FLUX)</strong>, <strong>remove.bg</strong>, <strong>fal.ai</strong> and <strong>Photoroom</strong>. Only the images and product text needed for the requested operation are shared; your name, email and payment information are never sent to these providers. Vitrivo does not train its own models on your photos. Third-party processing and any provider-side improvement use are governed by the selected provider's terms and privacy choices. The app asks for your explicit consent before the first time your images are shared.</p>
  <h2>Service providers and retention</h2><p>Depending on the enabled features, Vitrivo may use Railway, Supabase, Cloudflare R2, Resend, Apple, Google and the AI providers listed above. Only data required to deliver the service is shared. Product images are retained for a limited period under the configured deletion policy. You can request deletion from the app.</p>
  <h2>Contact</h2><p>For privacy requests, email <a href="mailto:hakankuvan148@gmail.com">hakankuvan148@gmail.com</a>.</p><hr>
  <h1>Gizlilik Politikası</h1><p>Vitrivo, ürün fotoğraflarını profesyonel satış görsellerine dönüştürmek için çalışır. Bu politika hangi verileri neden işlediğimizi açıklar.</p>
  <h2>İşlediğimiz veriler</h2><ul><li>Hesap oluşturmak için e-posta adresi ve güvenli biçimde özetlenmiş parola,</li><li>Apple veya Google ile giriş seçilirse sağlayıcı hesap kimliği,</li><li>Kullanıcının seçtiği ürün, oda, araç ve isteğe bağlı kişi veya vücut bölgesi fotoğrafları; oluşturulan sonuçlar ve işlem kayıtları,</li><li>Kredi bakiyesi ve Apple uygulama içi satın alma işlem kimlikleri,</li><li>Güvenlik, hata giderme ve kötüye kullanımı önleme için sınırlı teknik kayıtlar.</li></ul>
  <h2>Kullanım amacı</h2><p>Veriler; hesabı çalıştırmak, görsel üretmek, satın alımları doğrulamak, kredileri yönetmek, destek sağlamak ve sistemi korumak amacıyla işlenir. Vitrivo kişisel verileri reklam amacıyla satmaz.</p>
  <h2>Üçüncü taraf yapay zekâ işleme</h2><p>Arka plan temizleme, sahne ve yerleştirme önizlemesi oluşturma ve ürün açıklaması yazma işlemleri için seçtiğiniz ürün, oda, araç ve isteğe bağlı kişi veya vücut bölgesi fotoğrafları sunucularımız üzerinden şu üçüncü taraf yapay zekâ sağlayıcılarına gönderilebilir: <strong>OpenAI</strong>, <strong>Microsoft Azure OpenAI</strong>, <strong>Black Forest Labs (FLUX)</strong>, <strong>remove.bg</strong>, <strong>fal.ai</strong> ve <strong>Photoroom</strong>. Yalnızca istenen işlem için gereken görseller ve ürün metni paylaşılır; adınız, e-postanız ve ödeme bilgileriniz bu sağlayıcılara gönderilmez. Vitrivo fotoğraflarınızı kendi modelini eğitmek için kullanmaz. Üçüncü taraf işleme ve sağlayıcının hizmet geliştirme amacıyla kullanımı, seçilen sağlayıcının koşullarına ve gizlilik tercihlerine tabidir. Uygulama, görselleriniz ilk kez paylaşılmadan önce açık onayınızı ister.</p>
  <h2>Hizmet sağlayıcılar</h2><p>Altyapı ve özelliklere göre Railway, Supabase, Cloudflare R2, Resend, Apple, Google ve yukarıda listelenen yapay zekâ sağlayıcıları kullanılabilir. Yalnızca hizmetin sunulması için gerekli veriler aktarılır.</p>
  <h2>Saklama ve silme</h2><p>Ürün görselleri varsayılan olarak sınırlı süre saklanır ve otomatik silme politikasına tabidir. Uygulamadaki “Hesabı Kalıcı Olarak Sil” seçeneği hesap ve ilişkili uygulama kayıtlarının silinmesini başlatır. Yasal veya güvenlik yükümlülükleri gerektiren sınırlı kayıtlar gerekli süre boyunca tutulabilir.</p>
  <h2>İletişim</h2><p>Gizlilik talepleri için <a href="mailto:hakankuvan148@gmail.com">hakankuvan148@gmail.com</a> adresine yazabilirsiniz.</p>
`);

export const termsPage = page("Kullanım Koşulları", `
  <h1>Terms of Use</h1><p>Vitrivo edits product photos and creates visual placement previews using AI and image-processing methods. Results can vary; you must verify color, logos, text, shape, scale, size, fit and other details before purchase or publication. Previews are not measurements or guarantees. Upload only content you are authorized to use.</p>
  <h2>Credits and purchases</h2><p>Credits are consumable digital goods sold through Apple In-App Purchase. Apple displays the applicable price and payment terms. Refund requests are governed by Apple policies and applicable law. Credits used by a confirmed failed image job may be returned automatically.</p>
  <h2>Contact</h2><p>For questions, email <a href="mailto:hakankuvan148@gmail.com">hakankuvan148@gmail.com</a>.</p><hr>
  <h1>Kullanım Koşulları</h1><p>Vitrivo’yu kullanarak bu koşulları kabul etmiş olursunuz.</p>
  <h2>Hizmet</h2><p>Vitrivo, yüklediğiniz ürün fotoğraflarını düzenler ve yapay zekâ ile görsel yerleştirme önizlemeleri oluşturur. Sonuçlar değişken olabilir; kullanıcı satın almadan veya yayınlamadan önce ürünün renk, logo, yazı, biçim, ölçek, beden ve uyum ayrıntılarını kontrol etmelidir. Önizlemeler ölçüm veya garanti değildir.</p>
  <h2>İçerik hakları</h2><p>Yalnızca kullanma ve işleme hakkına sahip olduğunuz görselleri yükleyebilirsiniz. Yasa dışı, yanıltıcı veya üçüncü kişilerin haklarını ihlal eden içerik yüklenemez.</p>
  <h2>Krediler ve satın alımlar</h2><p>Krediler Apple uygulama içi satın alma sistemi üzerinden sunulan tüketilebilir dijital ürünlerdir. Fiyat ve ödeme koşulları satın alma ekranında Apple tarafından gösterilir. İade talepleri Apple’ın politikalarına ve yürürlükteki hukuka tabidir. Başarısız olduğu doğrulanan görsel işlemlerinde kullanılan kredi otomatik olarak iade edilebilir.</p>
  <h2>Hesap güvenliği ve fesih</h2><p>Hesabınızın güvenliğinden siz sorumlusunuz. Kötüye kullanım, yetkisiz erişim veya hizmete zarar veren davranışlarda erişim sınırlandırılabilir. Hesabınızı uygulama içinden silebilirsiniz.</p>
  <h2>İletişim</h2><p>Sorular için <a href="mailto:hakankuvan148@gmail.com">hakankuvan148@gmail.com</a> adresine yazabilirsiniz.</p>
`);

export const supportPage = page("Destek", `
  <h1>Vitrivo Support</h1><div class="card"><p>For account, credit, purchase or image-generation help, email <a href="mailto:hakankuvan148@gmail.com?subject=Vitrivo%20Support">hakankuvan148@gmail.com</a>.</p></div><p>You can delete your account from Account → Delete account and data. For a pending purchase, use Credit Store → Restore Purchases.</p><hr>
  <h1>Vitrivo Destek</h1><div class="card"><h2>Yardıma mı ihtiyacınız var?</h2><p>Hesap, kredi, satın alma veya görsel üretimiyle ilgili sorununuzu e-posta ile iletin.</p><p><a href="mailto:hakankuvan148@gmail.com?subject=Vitrivo%20Destek">hakankuvan148@gmail.com</a></p></div>
  <h2>Hesap silme</h2><p>Uygulamada Hesabım → Hesabı ve verileri sil bölümünü kullanabilirsiniz. Uygulamaya erişemiyorsanız kayıtlı e-posta adresinizden destek adresine yazın.</p>
  <h2>Satın alma sorunu</h2><p>Bekleyen bir işlem için Kredi Mağazası → Satın Alımları Geri Yükle seçeneğini kullanın. Apple tarafından ücret alınmış fakat kredi eklenmemişse Apple işlem bilgisiyle destek ekibine ulaşın.</p>
`);
