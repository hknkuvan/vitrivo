import type { AppConfig } from "../config.js";

export class PasswordResetService {
  constructor(private readonly config: AppConfig) {}

  isConfigured() {
    return Boolean(this.config.RESEND_API_KEY && this.config.PASSWORD_RESET_FROM_EMAIL);
  }

  async send(email: string, token: string) {
    if (!this.config.RESEND_API_KEY || !this.config.PASSWORD_RESET_FROM_EMAIL) {
      throw new Error("Şifre sıfırlama e-posta servisi yapılandırılmamış.");
    }
    const resetUrl = `${this.config.APP_DEEP_LINK}?token=${encodeURIComponent(token)}`;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "User-Agent": "studio-ai-api/1.0"
      },
      body: JSON.stringify({
        from: this.config.PASSWORD_RESET_FROM_EMAIL,
        to: [email],
        subject: "Studio AI şifre sıfırlama",
        text: `Şifrenizi yenilemek için bu bağlantıyı açın: ${resetUrl}\n\nBu bağlantı 30 dakika geçerlidir.`
      })
    });
    if (!response.ok) throw new Error(`Şifre sıfırlama e-postası gönderilemedi (${response.status}).`);
  }
}
