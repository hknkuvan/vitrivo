import { Resend } from "resend";
import type { AppConfig } from "../config.js";

export class PasswordResetService {
  constructor(private readonly config: AppConfig) {}

  isConfigured() {
    return Boolean(this.config.RESEND_API_KEY && this.config.PASSWORD_RESET_FROM_EMAIL);
  }

  async send(email: string, token: string, language: "tr" | "en" = "tr") {
    const resetUrl = `${this.config.APP_DEEP_LINK}?token=${encodeURIComponent(token)}`;
    if (language === "en") return this.sendMessage(
      email,
      "Reset your Vitrivo password",
      `Open this link to reset your password: ${resetUrl}\n\nThis link is valid for 30 minutes.`,
      `<p>Open the link below to reset your password:</p><p><a href="${escapeHtml(resetUrl)}">Reset my password</a></p><p>This link is valid for 30 minutes.</p>`
    );
    await this.sendMessage(
      email,
      "Vitrivo şifre sıfırlama",
      `Şifrenizi yenilemek için bu bağlantıyı açın: ${resetUrl}\n\nBu bağlantı 30 dakika geçerlidir.`,
      `<p>Şifrenizi yenilemek için aşağıdaki bağlantıyı açın:</p><p><a href="${escapeHtml(resetUrl)}">Şifremi yenile</a></p><p>Bu bağlantı 30 dakika geçerlidir.</p>`
    );
  }

  async sendVerification(email: string, token: string, language: "tr" | "en" = "tr") {
    const base = this.config.APP_UNIVERSAL_LINK?.replace(/\/$/, "") ?? "vitrivo://verify-email";
    const verificationUrl = this.config.APP_UNIVERSAL_LINK
      ? `${base}/verify-email?token=${encodeURIComponent(token)}`
      : `${base}?token=${encodeURIComponent(token)}`;
    if (language === "en") return this.sendMessage(
      email,
      "Verify your Vitrivo email",
      `Open this link to verify your email address: ${verificationUrl}\n\nThis link is valid for 24 hours.`,
      `<p>Open the link below to verify your Vitrivo account:</p><p><a href="${escapeHtml(verificationUrl)}">Verify my email</a></p><p>This link is valid for 24 hours.</p>`
    );
    await this.sendMessage(
      email,
      "Vitrivo e-posta doğrulama",
      `E-posta adresinizi doğrulamak için bu bağlantıyı açın: ${verificationUrl}\n\nBu bağlantı 24 saat geçerlidir.`,
      `<p>Vitrivo hesabınızı doğrulamak için aşağıdaki bağlantıyı açın:</p><p><a href="${escapeHtml(verificationUrl)}">E-postamı doğrula</a></p><p>Bu bağlantı 24 saat geçerlidir.</p>`
    );
  }

  private async sendMessage(email: string, subject: string, text: string, html: string) {
    if (!this.config.RESEND_API_KEY || !this.config.PASSWORD_RESET_FROM_EMAIL) throw new Error("E-posta servisi yapılandırılmamış.");
    const { error } = await new Resend(this.config.RESEND_API_KEY).emails.send({
      from: this.config.PASSWORD_RESET_FROM_EMAIL,
      to: [email],
      subject,
      text,
      html
    });
    if (error) throw new Error(`E-posta gönderilemedi: ${error.message}`);
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}
