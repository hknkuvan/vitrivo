import type { AppConfig } from "./config.js";
import { resolveCommitSha } from "./config.js";

/**
 * V23: beklenmeyen hataları yapılandırılmış biçimde raporlar. İki hedef:
 *  1. Her zaman: tek satır JSON stderr logu (Railway log akışında crash/istek korelasyonu).
 *  2. SENTRY_DSN ayarlıysa: Sentry ingest API'sine best-effort JSON gönderimi.
 *
 * ASLA PII taşımaz: e-posta, JWT/oturum token'ı, imzalı URL, görsel gövdesi, şifre.
 * Yalnız hata sınıfı/mesajı, istek metodu+yolu (query'siz), istek kimliği, kullanıcı
 * kimliği (opak UUID), iş kimliği ve çalışan commit SHA'sı gider.
 */
export type ErrorContext = {
  requestId?: string;
  method?: string;
  /** Query string'siz path — "/api/images/compose" gibi. */
  path?: string;
  userId?: string;
  jobId?: string;
  /** İsteğe bağlı kısa etiket: "unhandled" | "job-worker" | "apple-notification" vb. */
  scope?: string;
};

const SECRET_KEY_PATTERN = /(token|secret|password|authorization|signed|url|email|dsn|key)/i;

function sanitizeContext(context: ErrorContext): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(context)) {
    if (value == null || value === "") continue;
    if (SECRET_KEY_PATTERN.test(key)) continue;
    out[key] = String(value).slice(0, 200);
  }
  return out;
}

export interface ErrorReporter {
  report(error: unknown, context?: ErrorContext): void;
}

class StructuredErrorReporter implements ErrorReporter {
  private readonly commit: string;
  private readonly sentry?: { host: string; projectId: string; publicKey: string };

  constructor(private readonly config: AppConfig, private readonly fetchImpl: typeof fetch = fetch) {
    this.commit = resolveCommitSha(config);
    if (config.SENTRY_DSN) {
      try {
        const url = new URL(config.SENTRY_DSN);
        const projectId = url.pathname.replace(/^\/+/, "");
        if (url.username && projectId) {
          this.sentry = { host: url.host, projectId, publicKey: url.username };
        }
      } catch {
        // Geçersiz DSN — sessizce yalnız stderr moduna düş.
      }
    }
  }

  report(error: unknown, context: ErrorContext = {}) {
    const name = error instanceof Error ? error.name : "NonError";
    const message = error instanceof Error ? error.message : String(error);
    const safeContext = sanitizeContext(context);

    console.error(JSON.stringify({
      event: "unhandled_error",
      error: name,
      message: message.slice(0, 500),
      commit: this.commit,
      env: this.config.NODE_ENV,
      ...safeContext,
      at: new Date().toISOString()
    }));

    if (!this.sentry) return;
    const stack = error instanceof Error ? error.stack : undefined;
    const body = JSON.stringify({
      timestamp: new Date().toISOString(),
      platform: "node",
      level: "error",
      release: this.commit,
      environment: this.config.NODE_ENV,
      server_name: "vitrivo-api",
      tags: { scope: context.scope ?? "unhandled" },
      extra: safeContext,
      exception: { values: [{ type: name, value: message.slice(0, 500) }] },
      message: stack ? stack.split("\n").slice(0, 12).join("\n") : undefined
    });
    const endpoint = `https://${this.sentry.host}/api/${this.sentry.projectId}/store/`;
    const auth = `Sentry sentry_version=7, sentry_client=vitrivo/1, sentry_key=${this.sentry.publicKey}`;
    // Best-effort: raporlama hatası uygulama akışını hiçbir zaman bozmaz.
    void this.fetchImpl(endpoint, { method: "POST", headers: { "content-type": "application/json", "x-sentry-auth": auth }, body })
      .catch(() => undefined);
  }
}

export function createErrorReporter(config: AppConfig, fetchImpl: typeof fetch = fetch): ErrorReporter {
  return new StructuredErrorReporter(config, fetchImpl);
}
