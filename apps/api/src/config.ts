import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  PUBLIC_BASE_URL: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1).optional(),
  JWT_SECRET: z.string().min(16).default("development-secret-change-me"),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default("gpt-4.1-mini"),
  PRODUCT_IDENTITY_MIN_SCORE: z.coerce.number().min(70).max(98).default(84),
  /**
   * Q05: Kıyafet Deneme yayın kapısı. "beta" = açık ama "görsel önizleme (beta)" etiketiyle
   * (varsayılan); "on" = 10 örnek kör QA ≥%90 sonrası genel; "off" = 503 (kapalı).
   */
  CLOTHING_TRYON_MODE: z.enum(["beta", "on", "off"]).default("beta"),
  /**
   * Q08: mod bazlı server-side yayın kapısı. JSON: {"professional":"on","jewelry":"on",
   * "home":"on","vehicle":"on","clothing":"beta"}. Eşiği geçmeyen mod Railway'den "beta"
   * veya "off" yapılır; "off" → 503, "beta" → sonuç "önizleme (beta)" etiketiyle sunulur.
   * Tanımsız/eksik anahtar = "on".
   */
  // string (env JSON), zaten parse edilmiş nesne (readConfig({...config}) yeniden parse) veya undefined kabul eder.
  MODE_GATES: z.unknown().optional().transform((raw) => {
    const gates: Record<string, "on" | "beta" | "off"> = {};
    let source: unknown = raw;
    if (typeof raw === "string") {
      try { source = JSON.parse(raw); } catch { source = {}; }
    }
    if (source && typeof source === "object") {
      for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
        if (value === "on" || value === "beta" || value === "off") gates[key] = value;
      }
    }
    return gates;
  }),
  PHOTOROOM_API_KEY: z.string().optional(),
  BACKGROUND_REMOVAL_MODE: z.enum(["auto", "removebg", "photoroom", "local-ai", "local-basic"]).default("auto"),
  /**
   * V28: remove.bg segmentasyon anahtarı. Yalnız bu env değişkeninden okunur;
   * Git'e, PLAN'a veya loglara yazılmaz. Yoksa removebg modu açıkça "unavailable" döner.
   */
  REMOVE_BG_API_KEY: z.string().optional(),
  LOCAL_BG_MODEL_PATH: z.string().default("models/u2netp.onnx"),
  LOCAL_BG_TOLERANCE: z.coerce.number().int().min(20).max(120).default(58),
  DATA_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
  /**
   * Madde 7 (Hakan, 2026-09-08): Expo push erişim token'ı. Opsiyonel — Expo push
   * gönderimi token olmadan da çalışır; ayarlıysa güvenlik için Authorization
   * başlığına eklenir. Git/PLAN/loga yazılmaz; yalnız env'den okunur.
   */
  EXPO_ACCESS_TOKEN: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  PASSWORD_RESET_FROM_EMAIL: z.string().optional(),
  REQUIRE_EMAIL_VERIFICATION: z.union([z.boolean(), z.enum(["true", "false"])]).default(false).transform((value) => value === true || value === "true"),
  APP_DEEP_LINK: z.string().default("vitrivo://reset-password"),
  APP_UNIVERSAL_LINK: z.string().url().optional(),
  APPLE_CLIENT_ID: z.string().min(3).optional(),
  GOOGLE_CLIENT_IDS: z.string().default(""),
  STORAGE_MODE: z.enum(["auto", "local", "r2"]).default("auto"),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET: z.string().optional(),
  R2_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(604800).default(900),
  CORS_ORIGINS: z.string().default(""),
  GLOBAL_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(10).max(10000).default(120),
  AUTH_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(3).max(1000).default(10),
  AI_JOB_LIMIT_PER_DAY: z.coerce.number().int().min(1).max(10000).default(100),
  /** Tüm kullanıcılar toplamında günlük AI iş kapağı. Tanımsızsa devre dışı — sağlayıcı maliyetini sınırlamak için Railway'de ayarlanır. */
  AI_GLOBAL_JOB_LIMIT_PER_DAY: z.coerce.number().int().positive().optional(),
  /** V05: iş sayısına ek, tüm sağlayıcılar toplamında gerçek günlük USD harcama kapağı. Hakan onayı: $5/gün (2026-09-06). */
  AI_DAILY_BUDGET_USD: z.coerce.number().positive().default(5),
  /** Yeni hesaba kayıtta tek seferlik hediye kredi. 0 = kapalı. */
  WELCOME_CREDIT_AMOUNT: z.coerce.number().int().min(0).max(50).default(2),
  APPLE_BUNDLE_ID: z.string().min(3).default("com.hakankuvan.vitrivo"),
  APPLE_APP_ID: z.coerce.number().int().positive().default(6807395380),
  /**
   * V23: hata raporlama DSN'i. Ayarlıysa beklenmeyen hatalar Sentry ingest API'sine
   * gönderilir; PII, token, imzalı URL ve görsel gövdesi gönderilmez. Yoksa yalnız
   * yapılandırılmış stderr logu. Git/PLAN/loga yazılmaz; yalnız env'den okunur.
   */
  SENTRY_DSN: z.string().url().optional(),
  /**
   * V23: çalışan sürümün commit SHA'sı. Railway build sırasında RAILWAY_GIT_COMMIT_SHA
   * olarak enjekte edilir; /health ve /ready bunu bildirir ki deploy'un gerçekten
   * güncel commit'i çalıştırdığı doğrulanabilsin.
   */
  GIT_COMMIT_SHA: z.string().optional(),
  RAILWAY_GIT_COMMIT_SHA: z.string().optional()
}).superRefine((value, context) => {
  if (value.NODE_ENV === "production" && (value.JWT_SECRET === "development-secret-change-me" || value.JWT_SECRET.length < 32)) {
    context.addIssue({ code: "custom", path: ["JWT_SECRET"], message: "Production JWT_SECRET en az 32 karakterlik rastgele bir değer olmalıdır." });
  }
  // V23: production'da DATABASE_URL yoksa süreç MemoryStore'a sessizce düşer ve her
  // restart'ta kullanıcı/kredi/iş verisi kaybolur. Fail-fast — deploy hiç ayağa kalkmasın.
  if (value.NODE_ENV === "production" && !value.DATABASE_URL) {
    context.addIssue({ code: "custom", path: ["DATABASE_URL"], message: "Production'da DATABASE_URL zorunludur; kalıcı olmayan bellek deposuna düşülemez." });
  }
});

export type AppConfig = z.infer<typeof schema>;

/** V23: RAILWAY_GIT_COMMIT_SHA veya GIT_COMMIT_SHA'dan çalışan sürümün kısa SHA'sı. */
export function resolveCommitSha(config: AppConfig): string {
  return (config.GIT_COMMIT_SHA ?? config.RAILWAY_GIT_COMMIT_SHA ?? "unknown").slice(0, 12);
}

export function readConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return schema.parse({ ...process.env, ...overrides });
}
