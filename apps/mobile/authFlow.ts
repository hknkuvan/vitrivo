// Saf karar mantığı — React Native'e bağımlı değildir, bu yüzden ayrı test edilir.
// Ekran bileşenleri (App.tsx, screens.tsx, ui.tsx) bu yardımcıları kullanır.

export type SignupOutcome =
  | { kind: 'session'; accessToken: string; email?: string }
  | { kind: 'verify'; verificationToken?: string };

/**
 * `/api/auth/signup` yanıtını yorumlar. Backend doğrulama kapalıyken hazır bir
 * oturum (`access_token`) döndürür; bu durumda kullanıcı doğrulama ekranına
 * gönderilmez.
 */
export function resolveSignupOutcome(response: {
  access_token?: string;
  requires_email_verification?: boolean;
  verification_token?: string;
  user?: { email?: string };
}): SignupOutcome {
  if (response.access_token && !response.requires_email_verification) {
    return { kind: 'session', accessToken: response.access_token, email: response.user?.email };
  }
  return { kind: 'verify', verificationToken: response.verification_token };
}

/**
 * Önce/sonra karşılaştırması yalnızca gerçek bir kaynak fotoğraf varsa ve kaynak
 * ile sonuç farklıysa yapılabilir. Aksi halde sahte karşılaştırma gösterilmez.
 */
export function canCompareBeforeAfter(beforeUri: string | undefined, afterUri: string | undefined): boolean {
  return Boolean(beforeUri && afterUri && beforeUri !== afterUri);
}

/** Slider tutacağını [0, width] aralığına sıkıştırır. */
export function clampSliderHandle(x: number, width: number): number {
  if (!Number.isFinite(x) || width <= 0) return 0;
  return Math.max(0, Math.min(width, x));
}

const APPLE_PRIVATE_RELAY_DOMAIN = 'privaterelay.appleid.com';

/**
 * Apple "E-postamı Gizle" adresi mi? Örn. `n56rv2p9xk@privaterelay.appleid.com`.
 * Bu adreslerin yerel kısmı rastgele üretilmiş bir dizedir.
 */
export function isPrivateRelayEmail(email: string | undefined | null): boolean {
  return typeof email === 'string'
    && email.trim().toLowerCase().endsWith(`@${APPLE_PRIVATE_RELAY_DOMAIN}`);
}

/**
 * Hesap ekranında gösterilecek görünen ad. Apple gizli adresinde yerel kısım
 * rastgele bir dizedir — onu isim gibi göstermek yerine verilen yedeği
 * kullanırız. Normal e-postada `@` öncesini döndürür.
 */
export function accountDisplayName(email: string | undefined | null, fallback: string): string {
  if (!email || isPrivateRelayEmail(email)) return fallback;
  const local = email.split('@')[0]?.trim();
  return local ? local : fallback;
}

/**
 * `expo-file-system` indirme yanıtı başarılı mı? 401/403 genellikle signed URL
 * süresinin dolduğunu gösterir; bu durumda sunucudan taze bir bağlantı alınıp
 * indirme bir kez daha denenir. Görsel byte'ları hiçbir yeniden kodlamadan
 * geçmez — indirilen dosya Fotoğraflar'a olduğu gibi kaydedilir.
 */
export function isSuccessfulDownload(status: number): boolean {
  return Number.isFinite(status) && status >= 200 && status < 300;
}
