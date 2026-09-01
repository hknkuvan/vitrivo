import { createRemoteJWKSet, jwtVerify } from "jose";
import type { AppConfig } from "../config.js";
import type { AuthProvider } from "../domain.js";

export type VerifiedSocialIdentity = {
  provider: AuthProvider;
  subject: string;
  email?: string;
  emailVerified: boolean;
  issuedAt: number;
};

export interface SocialIdentityVerifier {
  verify(provider: AuthProvider, identityToken: string, nonce?: string): Promise<VerifiedSocialIdentity>;
}

export class SocialIdentityError extends Error {
  constructor(message: string, readonly code = "SOCIAL_IDENTITY_INVALID", readonly statusCode = 401) { super(message); }
}

export class SocialIdentityService implements SocialIdentityVerifier {
  private readonly appleKeys = createRemoteJWKSet(new URL("https://appleid.apple.com/auth/keys"));
  private readonly googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

  constructor(private readonly config: AppConfig) {}

  async verify(provider: AuthProvider, identityToken: string, nonce?: string): Promise<VerifiedSocialIdentity> {
    if (provider === "apple") {
      const appleAudience = this.config.APPLE_CLIENT_ID ?? this.config.APPLE_BUNDLE_ID;
      if (!appleAudience) throw new SocialIdentityError("Apple ile giriş henüz yapılandırılmamış.", "APPLE_AUTH_NOT_CONFIGURED", 503);
      const { payload } = await jwtVerify(identityToken, this.appleKeys, {
        issuer: "https://appleid.apple.com",
        audience: appleAudience,
        algorithms: ["RS256"]
      }).catch(() => { throw new SocialIdentityError("Apple oturum bilgisi doğrulanamadı."); });
      if (typeof payload.sub !== "string" || payload.sub.length < 3) throw new SocialIdentityError("Apple kullanıcı kimliği eksik.");
      if (nonce && payload.nonce !== nonce) throw new SocialIdentityError("Apple oturum doğrulaması eşleşmedi.", "SOCIAL_NONCE_MISMATCH");
      return {
        provider,
        subject: payload.sub,
        email: typeof payload.email === "string" ? payload.email.toLowerCase() : undefined,
        emailVerified: payload.email_verified === true || payload.email_verified === "true",
        issuedAt: typeof payload.iat === "number" ? payload.iat : 0
      };
    }

    const audiences = this.config.GOOGLE_CLIENT_IDS.split(",").map((value) => value.trim()).filter(Boolean);
    if (audiences.length === 0) throw new SocialIdentityError("Google ile giriş henüz yapılandırılmamış.", "GOOGLE_AUTH_NOT_CONFIGURED", 503);
    const { payload } = await jwtVerify(identityToken, this.googleKeys, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: audiences,
      algorithms: ["RS256"]
    }).catch(() => { throw new SocialIdentityError("Google oturum bilgisi doğrulanamadı."); });
    if (typeof payload.sub !== "string" || payload.sub.length < 3) throw new SocialIdentityError("Google kullanıcı kimliği eksik.");
    return {
      provider,
      subject: payload.sub,
      email: typeof payload.email === "string" ? payload.email.toLowerCase() : undefined,
      emailVerified: payload.email_verified === true || payload.email_verified === "true",
      issuedAt: typeof payload.iat === "number" ? payload.iat : 0
    };
  }
}
