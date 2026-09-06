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
  OPENAI_IMAGE_MODEL: z.string().default("gpt-image-2"),
  OPENAI_IMAGE_QUALITY: z.enum(["low", "medium", "high"]).default("medium"),
  OPENAI_BACKGROUND_QUALITY: z.enum(["low", "medium", "high"]).default("low"),
  IMAGE_AI_PROVIDER: z.enum(["auto", "openai", "azure-mai", "bfl"]).default("auto"),
  BFL_API_KEY: z.string().optional(),
  BFL_IMAGE_MODEL: z.enum(["flux-2-pro", "flux-2-pro-preview", "flux-2-klein-4b", "flux-2-klein-9b", "flux-2-klein-9b-preview", "flux-2-max", "flux-2-flex"]).default("flux-2-klein-9b"),
  AZURE_MAI_ENDPOINT: z.string().url().optional(),
  AZURE_MAI_API_KEY: z.string().optional(),
  AZURE_MAI_DEPLOYMENT: z.string().optional(),
  IMAGE_COMPOSITION_MODE: z.enum(["auto", "hybrid", "openai", "local"]).default("auto"),
  PHOTOROOM_API_KEY: z.string().optional(),
  FAL_KEY: z.string().optional(),
  FASHN_API_KEY: z.string().optional(),
  VIRTUAL_TRYON_MODE: z.enum(["performance", "balanced", "quality"]).default("quality"),
  BACKGROUND_REMOVAL_MODE: z.enum(["auto", "removebg", "fal-birefnet", "photoroom", "local-ai", "local-basic"]).default("auto"),
  /**
   * V28: remove.bg segmentasyon anahtarı. Yalnız bu env değişkeninden okunur;
   * Git'e, PLAN'a veya loglara yazılmaz. Yoksa removebg modu açıkça "unavailable" döner.
   */
  REMOVE_BG_API_KEY: z.string().optional(),
  LOCAL_BG_MODEL_PATH: z.string().default("models/u2netp.onnx"),
  LOCAL_BG_TOLERANCE: z.coerce.number().int().min(20).max(120).default(58),
  DATA_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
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
  /** Tüm kullanıcılar toplamında günlük AI iş kapağı. Tanımsızsa devre dışı — sağlayıcı maliyetini sınırlamak için Render'da ayarlanır. */
  AI_GLOBAL_JOB_LIMIT_PER_DAY: z.coerce.number().int().positive().optional(),
  /** V05: iş sayısına ek, tüm sağlayıcılar toplamında gerçek günlük USD harcama kapağı. Hakan onayı: $5/gün (2026-09-06). */
  AI_DAILY_BUDGET_USD: z.coerce.number().positive().default(5),
  /** Yeni hesaba kayıtta tek seferlik hediye kredi. 0 = kapalı. */
  WELCOME_CREDIT_AMOUNT: z.coerce.number().int().min(0).max(50).default(2),
  APPLE_BUNDLE_ID: z.string().min(3).default("com.hakankuvan.vitrivo"),
  APPLE_APP_ID: z.coerce.number().int().positive().default(6807395380)
}).superRefine((value, context) => {
  if (value.NODE_ENV === "production" && (value.JWT_SECRET === "development-secret-change-me" || value.JWT_SECRET.length < 32)) {
    context.addIssue({ code: "custom", path: ["JWT_SECRET"], message: "Production JWT_SECRET en az 32 karakterlik rastgele bir değer olmalıdır." });
  }
});

export type AppConfig = z.infer<typeof schema>;

export function readConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return schema.parse({ ...process.env, ...overrides });
}
