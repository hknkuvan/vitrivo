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
