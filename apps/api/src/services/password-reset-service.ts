import { Resend } from "resend";
import type { AppConfig } from "../config.js";

type Language = "tr" | "en";

interface EmailCopy {
  subject: string;
  heading: string;
  intro: string;
  button: string;
  validity: string;
  ignore: string;
  fallbackIntro: string;
  supportLabel: string;
}

export class PasswordResetService {
  constructor(private readonly config: AppConfig) {}

  isConfigured() {
    return Boolean(this.config.RESEND_API_KEY && this.config.PASSWORD_RESET_FROM_EMAIL);
  }

  async send(email: string, token: string, language: Language = "tr") {
    const resetUrl = `${this.config.APP_DEEP_LINK}?token=${encodeURIComponent(token)}`;
    const copy = language === "en"
      ? {
          subject: "Reset your Vitrivo password",
          heading: "Reset your password",
          intro: "We received a request to reset the password for your Vitrivo account. Tap the button below to choose a new one.",
          button: "Reset my password",
          validity: "This link is valid for 30 minutes and can be used once.",
          ignore: "If you didn't request this, you can safely ignore this email — your password stays the same.",
          fallbackIntro: "If the button doesn't work, copy this link into your browser:",
          supportLabel: "Contact support"
        }
      : {
          subject: "Vitrivo şifre sıfırlama",
          heading: "Şifreni yenile",
          intro: "Vitrivo hesabının şifresini sıfırlamak için bir istek aldık. Yeni bir şifre belirlemek için aşağıdaki butona dokun.",
          button: "Şifremi yenile",
          validity: "Bu bağlantı 30 dakika geçerlidir ve yalnızca bir kez kullanılabilir.",
          ignore: "Bu isteği sen yapmadıysan bu e-postayı dikkate almana gerek yok — şifren değişmez.",
          fallbackIntro: "Buton çalışmazsa bu bağlantıyı tarayıcına kopyala:",
          supportLabel: "Destek ile iletişime geç"
        };
    await this.sendMessage(email, copy.subject, renderText(copy, resetUrl, this.supportUrl), renderHtml(copy, resetUrl, this.supportUrl));
  }

  async sendVerification(email: string, token: string, language: Language = "tr") {
    const base = this.config.APP_UNIVERSAL_LINK?.replace(/\/$/, "") ?? "vitrivo://verify-email";
    const verificationUrl = this.config.APP_UNIVERSAL_LINK
      ? `${base}/verify-email?token=${encodeURIComponent(token)}`
      : `${base}?token=${encodeURIComponent(token)}`;
    const copy = language === "en"
      ? {
          subject: "Verify your Vitrivo email",
          heading: "Verify your email",
          intro: "Confirm this is your email address to finish setting up your Vitrivo account.",
          button: "Verify my email",
          validity: "This link is valid for 24 hours.",
          ignore: "If you didn't create a Vitrivo account, you can safely ignore this email.",
          fallbackIntro: "If the button doesn't work, copy this link into your browser:",
          supportLabel: "Contact support"
        }
      : {
          subject: "Vitrivo e-posta doğrulama",
          heading: "E-postanı doğrula",
          intro: "Vitrivo hesabının kurulumunu tamamlamak için bu e-posta adresinin sana ait olduğunu onayla.",
          button: "E-postamı doğrula",
          validity: "Bu bağlantı 24 saat geçerlidir.",
          ignore: "Vitrivo hesabı oluşturmadıysan bu e-postayı dikkate almana gerek yok.",
          fallbackIntro: "Buton çalışmazsa bu bağlantıyı tarayıcına kopyala:",
          supportLabel: "Destek ile iletişime geç"
        };
    await this.sendMessage(email, copy.subject, renderText(copy, verificationUrl, this.supportUrl), renderHtml(copy, verificationUrl, this.supportUrl));
  }

  private get supportUrl() {
    return `${this.config.PUBLIC_BASE_URL.replace(/\/$/, "")}/support`;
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

function renderText(copy: EmailCopy, actionUrl: string, supportUrl: string) {
  return [
    `Vitrivo`,
    ``,
    copy.heading,
    ``,
    copy.intro,
    ``,
    `${copy.button}: ${actionUrl}`,
    ``,
    copy.validity,
    copy.ignore,
    ``,
    `${copy.supportLabel}: ${supportUrl}`
  ].join("\n");
}

function renderHtml(copy: EmailCopy, actionUrl: string, supportUrl: string) {
  const url = escapeHtml(actionUrl);
  return `<!doctype html>
<html lang="tr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;background:#f4f4f6;padding:24px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
    <tr><td align="center">
      <table role="presentation" width="440" cellpadding="0" cellspacing="0" style="max-width:440px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #ececf0;">
        <tr><td style="padding:28px 32px 8px;">
          <div style="font-size:20px;font-weight:700;letter-spacing:-0.4px;color:#050505;">Vitrivo</div>
        </td></tr>
        <tr><td style="padding:8px 32px 0;">
          <h1 style="margin:12px 0 8px;font-size:22px;line-height:1.3;color:#111113;">${escapeHtml(copy.heading)}</h1>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#5b5b61;">${escapeHtml(copy.intro)}</p>
        </td></tr>
        <tr><td style="padding:0 32px 4px;">
          <a href="${url}" style="display:block;text-align:center;background:#5138ee;color:#ffffff;text-decoration:none;font-size:16px;font-weight:600;padding:15px 20px;border-radius:12px;">${escapeHtml(copy.button)}</a>
        </td></tr>
        <tr><td style="padding:16px 32px 0;">
          <p style="margin:0 0 6px;font-size:13px;line-height:1.6;color:#8a8a90;">${escapeHtml(copy.validity)}</p>
          <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#8a8a90;">${escapeHtml(copy.ignore)}</p>
          <p style="margin:0 0 4px;font-size:12px;line-height:1.6;color:#a3a3a8;">${escapeHtml(copy.fallbackIntro)}</p>
          <p style="margin:0 0 20px;font-size:12px;line-height:1.6;word-break:break-all;"><a href="${url}" style="color:#5138ee;">${url}</a></p>
        </td></tr>
        <tr><td style="padding:16px 32px 28px;border-top:1px solid #ececf0;">
          <a href="${escapeHtml(supportUrl)}" style="font-size:13px;color:#5138ee;text-decoration:none;">${escapeHtml(copy.supportLabel)}</a>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}
