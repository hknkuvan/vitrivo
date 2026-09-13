import { createHash, randomBytes, randomUUID } from "node:crypto";
import path from "node:path";
import bcrypt from "bcryptjs";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import multer from "multer";
import { z } from "zod";
import { authMiddleware, signAccessToken, type AuthenticatedRequest } from "./auth.js";
import type { AppConfig } from "./config.js";
import { readConfig, resolveCommitSha } from "./config.js";
import { createErrorReporter } from "./error-reporter.js";
import { angleVariants, bodyParts, packStageKeys, placementSurfaces, sceneIds, type ImageJob, type PlacementTarget } from "./domain.js";
import { InputGateError } from "./services/input-gate-service.js";
import { allModeGates, modeGate } from "./mode-gate.js";
import { ImageJobWorker } from "./job-worker.js";
import { rateLimit } from "./rate-limit.js";
import { CopyService } from "./services/copy-service.js";
import { BackgroundRemovalError } from "./services/background-removal-service.js";
import { ROUTE_TABLE_VERSION } from "./services/image-router.js";
import { exportPresets, ImageService, BudgetExceededError, type BudgetGuard } from "./services/image-service.js";
import { COPY_GENERATION_ESTIMATED_USD } from "./services/pricing.js";
import { PasswordResetService } from "./services/password-reset-service.js";
import { PushNotificationService } from "./services/push-notification-service.js";
import { SceneGenerationError } from "./services/scene-generation-service.js";
import { PerspectiveCorrectionError } from "./services/perspective-correction-service.js";
import { AppleIapError, AppleIapService } from "./services/apple-iap-service.js";
import { SocialIdentityError, SocialIdentityService, type SocialIdentityVerifier } from "./services/social-identity-service.js";
import { createStore, type Store } from "./store.js";
import { privacyPage, supportPage, termsPage } from "./legal-pages.js";

const emailSchema = z.string().trim().email().transform((value) => value.toLowerCase());
const passwordSchema = z.string().min(10).max(128).refine((value) => /\p{L}/u.test(value) && /\d/.test(value), "Şifre en az bir harf ve bir rakam içermelidir.");
const languageSchema = z.enum(["tr", "en"]).default("tr");
const signupSchema = z.object({ email: emailSchema, password: passwordSchema, accepted_terms: z.literal(true), language: languageSchema });
const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
const socialAuthSchema = z.discriminatedUnion("provider", [
  z.object({ provider: z.literal("apple"), identity_token: z.string().min(20), nonce: z.string().min(8).max(256) }),
  z.object({ provider: z.literal("google"), identity_token: z.string().min(20), nonce: z.string().min(8).max(256).optional() })
]);
const verificationSchema = z.object({ token: z.string().min(32).max(256) });
const copySchema = z.object({
  product_name: z.string().min(2).max(120),
  features: z.array(z.string().min(1).max(120)).max(8).default([]),
  language: z.enum(["tr", "en"]).default("tr"),
  channel: z.enum(["marketplace", "amazon", "social"]).default("marketplace")
});
const composeSchema = z.object({
  bg_removed_object_key: z.string().min(1),
  scene_id: z.enum(sceneIds),
  mode: z.literal("perspective").default("perspective"),
  reference_object_keys: z.array(z.string().min(1)).max(3).default([]),
  product_category: z.enum(["auto", "fashion", "cosmetics", "food", "jewelry", "home", "vehicle", "other"]).default("auto"),
  // V31: kabul ediliyor ama artık yok sayılıyor — tüm üretken modlar sabit quality=medium.
  premium_quality: z.boolean().default(false)
});
// Q02: her modun düzenleyeceği alan farklı — istemci tip güvenli hedef metadata'sı gönderir.
const placementTargetSchema = z.object({
  region: z.object({
    x: z.number().min(0).max(1), y: z.number().min(0).max(1),
    width: z.number().min(0).max(1), height: z.number().min(0).max(1)
  }),
  surface: z.enum(placementSurfaces).optional(),
  anchor: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional(),
  body_part: z.enum(bodyParts).optional(),
  // Q06: isteğe bağlı gerçek ölçü (mm). Yoksa "yaklaşık ölçek" — kesin sığma iddiası yok.
  real_measure_mm: z.number().positive().max(100000).optional()
}).optional();
const visualizationBase = { item_object_key: z.string().min(1), context_object_key: z.string().min(1), target: placementTargetSchema, language: z.enum(["tr", "en"]).default("tr") };
const visualizationSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("clothing"), subtype: z.enum(["top", "bottom", "dress", "outerwear"]), ...visualizationBase }),
  z.object({ mode: z.literal("jewelry"), subtype: z.enum(["earring", "necklace", "bracelet", "ring"]), ...visualizationBase }),
  z.object({ mode: z.literal("home"), subtype: z.enum(["seating", "table", "lighting", "rug", "wall_art", "decor"]), ...visualizationBase }),
  z.object({ mode: z.literal("vehicle"), subtype: z.enum(["car", "motorcycle", "bicycle", "other"]), ...visualizationBase })
]);
const removeBgSchema = z.object({
  object_key: z.string().min(1),
  // Q01: "ai-white" = GPT Image 2 low, saf #FFFFFF, opak PNG (Beyaz Fon).
  // "transparent" = gerçek alfa kesimi, YALNIZ remove.bg / PhotoRoom sağlayıcısı.
  mode_hint: z.enum(["auto", "known-white", "ai-white", "transparent"]).default("auto")
});
const angleVariantSchema = z.object({
  object_key: z.string().min(1),
  scene_id: z.enum(sceneIds),
  angle: z.enum(angleVariants),
  reference_object_keys: z.array(z.string().min(1)).max(3).default([])
});
const fixPerspectiveSchema = z.object({
  object_key: z.string().min(1),
  corners: z.array(z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })).length(4)
});
// Madde 4: hesap var mı yok mu sorusunun yanıt SÜRESİNDEN sızmaması için — kullanıcı
// bulunamadığında/parolası olmadığında da bu sabit hash'e karşı bcrypt.compare çalıştırılır.
// Gerçek bir parolanın karşılığı değildir, yalnız zamanlama normalizasyonu içindir.
const TIMING_SAFE_DUMMY_HASH = "$2b$12$YM0bFp0QLDSPdpH2vjbU4O4e6bOSTOPTYhl9Qvvp.GOEtNaZL3Yae";
const forgotPasswordSchema = z.object({ email: emailSchema, language: languageSchema });
const resetPasswordSchema = z.object({ token: z.string().min(32).max(256), password: passwordSchema });
const directUploadTicketSchema = z.object({
  file_name: z.string().min(1).max(200),
  content_type: z.enum(["image/jpeg", "image/png", "image/webp"])
});
const directUploadCompleteSchema = z.object({
  object_key: z.string().min(1).max(500),
  file_name: z.string().min(1).max(200)
});
const deleteAccountSchema = z.union([
  z.object({ password: z.string().min(1).max(128) }),
  z.object({ provider: z.literal("apple"), identity_token: z.string().min(20), nonce: z.string().min(8).max(256) }),
  z.object({ provider: z.literal("google"), identity_token: z.string().min(20), nonce: z.string().min(8).max(256).optional() })
]);
const productScanSchema = z.object({
  object_keys: z.array(z.string().min(1)).min(1).max(3),
  category: z.enum(["auto", "fashion", "cosmetics", "food", "jewelry", "home", "vehicle", "other"]).default("auto"),
  language: z.enum(["tr", "en"]).default("tr")
});
const iapVerifySchema = z.object({ signed_transaction_info: z.string().min(100).max(100_000) });
const adjustImageSchema = z.object({
  object_key: z.string().min(1),
  brightness: z.number().min(0.5).max(1.5).default(1),
  saturation: z.number().min(0).max(2).default(1),
  warmth: z.number().min(-1).max(1).default(0),
  sharpness: z.number().min(0).max(2).default(0)
});
const exportSizesSchema = z.object({
  object_key: z.string().min(1),
  presets: z.array(z.enum(Object.keys(exportPresets) as [keyof typeof exportPresets, ...(keyof typeof exportPresets)[]])).min(1).max(4)
});
const watermarkSchema = z.object({
  object_key: z.string().min(1),
  text: z.string().trim().min(1).max(40),
  opacity: z.number().min(0.1).max(1).default(0.75),
  position: z.enum(["northwest", "northeast", "center", "southwest", "southeast"]).default("southeast")
});
const batchComposeSchema = z.object({
  object_keys: z.array(z.string().min(1)).min(1).max(6),
  scene_id: z.enum(sceneIds)
});
// Q07: sunucu-yönetimli üçlü satış paketi.
const salesPackSchema = z.object({
  object_key: z.string().min(1),
  reference_object_keys: z.array(z.string().min(1)).max(3).default([]),
  product_category: z.enum(["auto", "fashion", "cosmetics", "food", "jewelry", "home", "vehicle", "other"]).default("auto")
});

export function createApp(options: { config?: AppConfig; store?: Store; startWorker?: boolean; socialVerifier?: SocialIdentityVerifier; appleIapService?: Pick<AppleIapService, "verify" | "verifyNotification" | "products" | "isConfigured"> } = {}) {
  const config = options.config ?? readConfig();
  const store = options.store ?? createStore(config);
  const copyService = new CopyService(config);
  // V05: gerçek Store'u ImageService'in beklediği ince BudgetGuard arayüzüne sarar.
  const budgetGuard: BudgetGuard = {
    reserve: (provider, operation, estimatedUsd) => store.reserveBudget(provider, operation, estimatedUsd, config.AI_DAILY_BUDGET_USD),
    settle: (reservationId, actualUsd) => store.settleBudget(reservationId, actualUsd),
    release: (reservationId) => store.releaseBudget(reservationId)
  };
  const imageService = new ImageService(config, undefined, undefined, undefined, undefined, budgetGuard);
  const pushService = new PushNotificationService(config.EXPO_ACCESS_TOKEN);
  const jobWorker = new ImageJobWorker(store, imageService, pushService);
  const passwordResetService = new PasswordResetService(config);
  const socialVerifier = options.socialVerifier ?? new SocialIdentityService(config);
  const appleIapService = options.appleIapService ?? new AppleIapService(config);
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024 } });
  const requireAuth = authMiddleware(config, store);
  const errorReporter = createErrorReporter(config);
  const commitSha = resolveCommitSha(config);
  const app = express();
  const workerEnabled = options.startWorker ?? true;
  if (workerEnabled) jobWorker.start();

  // Render terminates HTTPS in front of the service. Trust exactly that proxy so
  // rate limiting uses the real client IP instead of grouping every user together.
  app.set("trust proxy", 1);
  const allowedOrigins = config.CORS_ORIGINS.split(",").map((value) => value.trim()).filter(Boolean);
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(cors({ origin: (origin, callback) => callback(null, !origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) }));
  app.use(express.json({ limit: "1mb" }));
  // V23: her isteğe kısa bir korelasyon kimliği — hata raporu, log ve istemci
  // yanıtı (X-Request-Id) aynı kimliği taşır. Gelen başlık varsa kabul edilir.
  app.use((request, response, next) => {
    const incoming = request.header("x-request-id");
    const requestId = incoming && /^[\w-]{6,64}$/.test(incoming) ? incoming : randomUUID();
    (request as Request & { requestId: string }).requestId = requestId;
    response.setHeader("x-request-id", requestId);
    next();
  });
  app.use("/api", rateLimit(config.GLOBAL_RATE_LIMIT_PER_MINUTE));
  app.use("/api/auth", rateLimit(config.AUTH_RATE_LIMIT_PER_MINUTE));
  app.use("/storage", express.static(path.resolve(process.cwd(), "storage"), { maxAge: "1h" }));

  app.get("/privacy", (_request, response) => response.type("html").send(privacyPage));
  app.get("/terms", (_request, response) => response.type("html").send(termsPage));
  app.get("/support", (_request, response) => response.type("html").send(supportPage));

  // V23: liveness — süreç ayakta mı? Bağımlılık kontrolü YOK; her zaman hızlı 200.
  app.get("/health", (_request, response) => response.json({
    ok: true,
    service: "vitrivo-api",
    commit: commitSha,
    background_removal: imageService.backgroundRemovalProviderLabel(),
    // Q01: iki ayrı sözleşme — beyaz fon (GPT Image 2 low, opak) ve gerçek şeffaf kesim (yalnız remove.bg/PhotoRoom).
    background_white: config.OPENAI_API_KEY ? "gpt-image-2:low" : "unavailable",
    background_transparent: imageService.supportsAlphaCutout() ? imageService.backgroundRemovalProviderLabel() : "unavailable",
    scene_generation: imageService.compositionMode(),
    scene_provider: config.OPENAI_API_KEY ? "openai" : "unavailable",
    scene_quality: imageService.compositionMode() === "local" ? "local" : "gpt-image-2:medium",
    virtual_try_on: !config.OPENAI_API_KEY || config.CLOTHING_TRYON_MODE === "off"
      ? "unavailable"
      : config.CLOTHING_TRYON_MODE === "on" ? "gpt-image-2:clothing-tryon" : "gpt-image-2:clothing-tryon-beta",
    route_table: ROUTE_TABLE_VERSION,
    // Q08: mod bazlı yayın kapıları (kör QA eşiğini geçmeyen mod beta/off).
    mode_gates: allModeGates(config),
    copy_generation: config.OPENAI_API_KEY ? "openai" : "local-template",
    database: config.DATABASE_URL ? "supabase-postgres" : "memory",
    storage: imageService.storageMode()
  }));

  // V23: readiness — bağımlılıklar gerçekten erişilebilir mi? DB düşükse 503 döner,
  // böylece load balancer trafiği kesebilir ve `/health` (liveness) ile ayrışır.
  app.get("/ready", async (_request, response) => {
    const databaseReady = config.DATABASE_URL ? await store.ping().catch(() => false) : true;
    const ready = databaseReady;
    response.status(ready ? 200 : 503).json({
      ready,
      commit: commitSha,
      checks: {
        database: config.DATABASE_URL ? (databaseReady ? "ok" : "unreachable") : "memory",
        storage: imageService.storageMode()
      }
    });
  });

  app.post("/api/auth/signup", async (request, response) => {
    const input = signupSchema.parse(request.body);
    if (config.NODE_ENV === "production" && config.REQUIRE_EMAIL_VERIFICATION && !passwordResetService.isConfigured()) return response.status(503).json({ error: "E-posta doğrulama servisi henüz yapılandırılmamış." });
    if (await store.findUserByEmail(input.email)) return response.status(409).json({ error: "Bu e-posta zaten kayıtlı." });
    const user = { id: randomUUID(), email: input.email, passwordHash: await bcrypt.hash(input.password, 12), createdAt: new Date().toISOString() };
    await store.createUser(user);
    let verificationToken: string;
    try {
      verificationToken = await issueEmailVerification(user.id, user.email, store, passwordResetService, input.language, config.NODE_ENV === "production" && config.REQUIRE_EMAIL_VERIFICATION);
    } catch (error) {
      // Never leave a production user permanently locked behind an email that
      // could not be delivered. The user can retry registration after recovery.
      await store.deleteUser(user.id);
      throw error;
    }
    await grantWelcomeCredit(store, config, user.id, welcomeFingerprint("email", normalizeEmailForFingerprint(input.email)));
    if (!config.REQUIRE_EMAIL_VERIFICATION) {
      await store.markEmailVerified(user.id);
      return response.status(201).json({
        user: { id: user.id, email: user.email, created_at: user.createdAt },
        requires_email_verification: false,
        access_token: await createSession(user.id, store, config),
        token_type: "bearer",
        verification_token: verificationToken
      });
    }
    return response.status(201).json({
      user: { id: user.id, email: user.email, created_at: user.createdAt },
      requires_email_verification: true,
      ...(config.NODE_ENV !== "production" ? { verification_token: verificationToken } : {})
    });
  });

  app.post("/api/auth/login", async (request, response) => {
    const input = loginSchema.parse(request.body);
    const user = await store.findUserByEmail(input.email);
    // Madde 4: kullanıcı yoksa/social-only ise bcrypt.compare'i atlamak, hesabın var
    // olup olmadığını yanıt süresinden sızdırır (timing-based enumeration). Her durumda
    // aynı maliyetli karşılaştırma çalıştırılır.
    const passwordMatches = await bcrypt.compare(input.password, user?.passwordHash ?? TIMING_SAFE_DUMMY_HASH);
    if (!user?.passwordHash || !passwordMatches) return response.status(401).json({ error: "E-posta veya şifre hatalı." });
    if (config.REQUIRE_EMAIL_VERIFICATION && !user.emailVerifiedAt) return response.status(403).json({ error: "Giriş yapmadan önce e-posta adresinizi doğrulayın.", code: "EMAIL_NOT_VERIFIED" });
    return response.json({ access_token: await createSession(user.id, store, config), token_type: "bearer" });
  });

  app.post("/api/auth/social", async (request, response) => {
    const input = socialAuthSchema.parse(request.body);
    const verified = await socialVerifier.verify(input.provider, input.identity_token, input.nonce);
    let identity = await store.findAuthIdentity(verified.provider, verified.subject);
    let user = identity ? await store.findUserById(identity.userId) : undefined;
    if (!user) {
      if (!verified.email || !verified.emailVerified) return response.status(422).json({ error: "Sağlayıcı doğrulanmış bir e-posta adresi göndermedi.", code: "SOCIAL_EMAIL_REQUIRED" });
      user = await store.findUserByEmail(verified.email);
      if (!user) {
        user = { id: randomUUID(), email: verified.email, emailVerifiedAt: new Date().toISOString(), createdAt: new Date().toISOString() };
        await store.createUser(user);
        // E-posta varsa e-posta parmak izi (signup yoluyla birleşir); yoksa sağlayıcı subject'i.
        const welcomeFp = verified.email
          ? welcomeFingerprint("email", normalizeEmailForFingerprint(verified.email))
          : welcomeFingerprint(verified.provider, verified.subject);
        await grantWelcomeCredit(store, config, user.id, welcomeFp);
      } else if (!user.emailVerifiedAt) {
        await store.markEmailVerified(user.id);
        user = { ...user, emailVerifiedAt: new Date().toISOString() };
      }
      const now = new Date().toISOString();
      await store.linkAuthIdentity({ provider: verified.provider, providerSubject: verified.subject, userId: user.id, providerEmail: verified.email, createdAt: now, lastLoginAt: now });
      identity = await store.findAuthIdentity(verified.provider, verified.subject);
      if (!identity) throw new SocialIdentityError("Sosyal hesap bağlantısı kaydedilemedi.", "SOCIAL_IDENTITY_LINK_FAILED", 500);
      if (identity.userId !== user.id) {
        const linkedUser = await store.findUserById(identity.userId);
        if (!linkedUser) throw new SocialIdentityError("Sosyal hesap bağlantısı geçersiz.", "SOCIAL_IDENTITY_LINK_FAILED", 500);
        user = linkedUser;
      }
    } else {
      await store.touchAuthIdentity(verified.provider, verified.subject);
    }
    return response.json({ access_token: await createSession(user.id, store, config), token_type: "bearer", user: { id: user.id, email: user.email }, provider: input.provider });
  });

  app.post("/api/auth/verify-email", async (request, response) => {
    const input = verificationSchema.parse(request.body);
    const userId = await store.consumeEmailVerificationToken(hashResetToken(input.token));
    if (!userId) return response.status(400).json({ error: "Doğrulama bağlantısı geçersiz veya süresi dolmuş." });
    await store.markEmailVerified(userId);
    return response.json({ access_token: await createSession(userId, store, config), token_type: "bearer" });
  });

  app.post("/api/auth/resend-verification", async (request, response) => {
    const input = z.object({ email: emailSchema, language: languageSchema }).parse(request.body);
    const user = await store.findUserByEmail(input.email);
    let developmentToken: string | undefined;
    if (user && !user.emailVerifiedAt) developmentToken = await issueEmailVerification(user.id, user.email, store, passwordResetService, input.language);
    return response.status(202).json({ message: input.language === "tr" ? "Bu e-posta doğrulanmamışsa yeni bağlantı gönderildi." : "If this email is awaiting verification, a new link has been sent.", ...(config.NODE_ENV !== "production" && developmentToken ? { verification_token: developmentToken } : {}) });
  });

  app.post("/api/auth/forgot-password", async (request, response) => {
    const input = forgotPasswordSchema.parse(request.body);
    if (config.NODE_ENV === "production" && !passwordResetService.isConfigured()) {
      return response.status(503).json({ error: "Şifre sıfırlama e-posta servisi henüz yapılandırılmamış." });
    }
    const user = await store.findUserByEmail(input.email);
    let developmentToken: string | undefined;
    if (user?.passwordHash) {
      const token = randomBytes(32).toString("hex");
      await store.createPasswordResetToken({
        id: randomUUID(),
        userId: user.id,
        tokenHash: hashResetToken(token),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        createdAt: new Date().toISOString()
      });
      if (passwordResetService.isConfigured()) {
        // Madde 4: gönderimi burada beklemek, "bu e-posta kayıtlı mı" sorusunun
        // yanıt SÜRESİNDEN sızmasına yol açar (mesaj metni jenerik olsa bile).
        // Arka planda devam etsin; hata yalnız loglanır.
        passwordResetService.send(user.email, token, input.language).catch((error) => {
          console.error("[forgot-password] e-posta gönderilemedi", error);
        });
      } else developmentToken = token;
    }
    return response.status(202).json({
      message: input.language === "tr" ? "Bu e-posta kayıtlıysa şifre yenileme bağlantısı gönderildi." : "If this email is registered, a password reset link has been sent.",
      ...(config.NODE_ENV !== "production" && developmentToken ? { reset_token: developmentToken } : {})
    });
  });

  app.post("/api/auth/reset-password", async (request, response) => {
    const input = resetPasswordSchema.parse(request.body);
    const userId = await store.consumePasswordResetToken(hashResetToken(input.token));
    if (!userId) return response.status(400).json({ error: "Şifre yenileme bağlantısı geçersiz veya süresi dolmuş." });
    await store.updatePassword(userId, await bcrypt.hash(input.password, 12));
    await store.markEmailVerified(userId);
    await store.revokeAllSessions(userId);
    return response.json({ message: "Şifreniz yenilendi. Yeni şifrenizle giriş yapabilirsiniz." });
  });

  app.get("/api/auth/me", requireAuth, async (request, response) => {
    const userId = (request as AuthenticatedRequest).userId;
    const user = await store.findUserById(userId);
    if (!user) return response.status(404).json({ error: "Kullanıcı bulunamadı." });
    return response.json({ id: user.id, email: user.email, email_verified: Boolean(user.emailVerifiedAt), has_password: Boolean(user.passwordHash), providers: await store.listAuthProviders(userId), created_at: user.createdAt });
  });

  app.post("/api/auth/logout", requireAuth, async (request, response) => {
    const authRequest = request as AuthenticatedRequest;
    await store.revokeSession(authRequest.sessionId, authRequest.userId);
    // Madde 7: çıkış yapan cihaz artık önceki kullanıcının bildirimlerini almasın.
    const parsed = z.object({ push_token: z.string().min(1).max(256).optional() }).safeParse(request.body ?? {});
    if (parsed.success && parsed.data.push_token) await store.deletePushToken(parsed.data.push_token).catch(() => undefined);
    return response.status(204).send();
  });

  // Madde 7: cihaz Expo push token'ı kaydı / silme.
  app.post("/api/push/register", requireAuth, async (request, response) => {
    const input = z.object({
      token: z.string().min(1).max(256),
      platform: z.enum(["ios", "android"]).default("ios"),
      language: z.enum(["tr", "en"]).default("tr")
    }).parse(request.body);
    await store.savePushToken((request as AuthenticatedRequest).userId, input.token, input.platform, input.language);
    return response.status(204).send();
  });

  app.delete("/api/push/register", requireAuth, async (request, response) => {
    const input = z.object({ token: z.string().min(1).max(256) }).parse(request.body);
    await store.deletePushToken(input.token);
    return response.status(204).send();
  });

  app.delete("/api/account", requireAuth, async (request, response) => {
    const input = deleteAccountSchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    const user = await store.findUserById(userId);
    if (!user) return response.status(401).json({ error: "Hesap doğrulanamadı." });
    if ("password" in input) {
      if (!user.passwordHash || !(await bcrypt.compare(input.password, user.passwordHash))) return response.status(401).json({ error: "Şifre hatalı." });
    } else {
      const verified = await socialVerifier.verify(input.provider, input.identity_token, input.nonce);
      if (!verified.issuedAt || Math.abs(Date.now() / 1000 - verified.issuedAt) > 5 * 60) {
        return response.status(401).json({ error: "Hesap silme için sosyal hesabınızla yeniden giriş yapın.", code: "SOCIAL_REAUTH_REQUIRED" });
      }
      const identity = await store.findAuthIdentity(input.provider, verified.subject);
      if (!identity || identity.userId !== userId) return response.status(401).json({ error: "Sosyal hesap doğrulaması bu hesapla eşleşmedi." });
    }
    // App Store 5.1.1(v): hesap silme, depolama hatalarına takılmadan tamamlanmalı.
    // V11: silinemeyen nesneler dayanıklı kuyruğa alınır — sweeper yeniden dener, yetim kalmaz.
    const objectKeys = await store.listObjectsForUser(userId);
    let queued = 0;
    await Promise.all(objectKeys.map(async (objectKey) => {
      try {
        await imageService.delete(objectKey);
      } catch {
        queued += 1;
        await store.enqueueDeletion(objectKey, "account-deleted").catch(() => undefined);
      }
    }));
    if (queued > 0) console.warn(`[delete-account] ${queued}/${objectKeys.length} nesne silinemedi, kuyruğa alındı`);
    await store.deleteUser(userId);
    return response.status(204).send();
  });

  app.get("/api/credits", requireAuth, async (request, response) => {
    const userId = (request as AuthenticatedRequest).userId;
    response.json({ user_id: userId, balance: await store.creditBalance(userId), updated_at: new Date().toISOString() });
  });

  app.post("/api/images/upload", requireAuth, upload.single("image"), async (request, response) => {
    if (!request.file || !request.file.mimetype.startsWith("image/")) return response.status(400).json({ error: "JPEG, PNG veya HEIC görsel gönderin." });
    const extension = request.file.originalname.split(".").pop() ?? "jpg";
    const userId = (request as AuthenticatedRequest).userId;
    const uploadResult = await imageService.saveUpload(request.file.buffer, extension, userId);
    await store.registerObject(uploadResult.objectKey, userId);
    response.json({
      object_key: uploadResult.objectKey,
      upload_url: await imageService.publicUrl(uploadResult.objectKey),
      quality: uploadResult.quality
    });
  });

  app.post("/api/images/upload-ticket", requireAuth, async (request, response) => {
    const input = directUploadTicketSchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    const extension = input.file_name.split(".").pop() ?? "jpg";
    const ticket = await imageService.createDirectUploadTicket(userId, extension, input.content_type);
    response.json({ object_key: ticket.objectKey, upload_url: ticket.uploadUrl, expires_in: ticket.expiresIn });
  });

  app.post("/api/images/upload-complete", requireAuth, async (request, response) => {
    const input = directUploadCompleteSchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    const uploadResult = await imageService.finalizeDirectUpload(input.object_key, input.file_name, userId);
    await store.registerObject(uploadResult.objectKey, userId);
    response.json({
      object_key: uploadResult.objectKey,
      upload_url: await imageService.publicUrl(uploadResult.objectKey),
      quality: uploadResult.quality
    });
  });

  app.post("/api/product-scans/analyze", requireAuth, async (request, response) => {
    const input = productScanSchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    const uniqueKeys = [...new Set(input.object_keys)];
    if (uniqueKeys.length !== input.object_keys.length) return response.status(400).json({ error: "Her açı için farklı bir fotoğraf gönderin." });
    const ownership = await Promise.all(uniqueKeys.map((key) => store.ownsObject(key, userId)));
    if (ownership.some((owned) => !owned)) return response.status(404).json({ error: "Ürün fotoğraflarından biri bulunamadı." });

    // Sıralı işlenir: 3 tam çözünürlük görseli aynı anda decode etmek düşük bellekli
    // örneklerde (Render free tier) OOM'a ve dolayısıyla 502'ye yol açıyordu.
    const reports = [];
    for (const key of uniqueKeys) reports.push(await imageService.analyzeStoredObject(key));
    const averageQuality = Math.round(reports.reduce((sum, report) => sum + report.score, 0) / reports.length);
    const coverageScore = uniqueKeys.length === 3 ? 100 : uniqueKeys.length === 2 ? 72 : 42;
    const fidelityScore = Math.min(97, Math.round((averageQuality * 0.58) + (coverageScore * 0.42)));
    const criticalCount = reports.filter((report) => report.grade === "retake").length;
    const readiness = criticalCount > 0 ? "retake" : uniqueKeys.length < 2 ? "limited" : "ready";
    const recommendations: string[] = [];
    if (uniqueKeys.length < 3) recommendations.push(input.language === "tr"
      ? uniqueKeys.length === 1 ? "Açılı ve detay fotoğrafı ekleyin; AI görünmeyen yüzleri daha az tahmin eder." : "Logo, doku veya etiketi gösteren bir detay fotoğrafı ekleyin."
      : uniqueKeys.length === 1 ? "Add angle and detail photos so AI has to infer fewer hidden surfaces." : "Add a detail photo showing the logo, texture, or label.");
    if (criticalCount > 0) recommendations.push(input.language === "tr" ? "Kırmızı işaretli fotoğrafı yeniden çekin; bulanıklık ve karanlık ürün detaylarını bozabilir." : "Retake the photo marked in red; blur and darkness can damage product details.");
    if (recommendations.length === 0) recommendations.push(input.language === "tr" ? "Referans seti profesyonel satış görseli üretmeye hazır." : "The reference set is ready for professional product image creation.");

    const packages = input.language === "tr" ? [
      { id: "quick_listing", title: "Hızlı İlan", credits: 1, outputs: ["Beyaz fon ana görseli"], fidelity_mode: "pixel_locked" },
      { id: "pro_reshoot", title: "Profesyonel Çekim", credits: 3, outputs: ["Yeni 3/4 açı", "Profesyonel ışık ve mekân"], fidelity_mode: "reference_guided" },
      { id: "complete_listing", title: "Tam Satış Paketi", credits: 5, outputs: ["Beyaz fon", "Lifestyle", "Sıcak ürün sahnesi", "İlan metni"], fidelity_mode: "reference_guided" }
    ] : [
      { id: "quick_listing", title: "Quick Listing", credits: 1, outputs: ["Main image on white"], fidelity_mode: "pixel_locked" },
      { id: "pro_reshoot", title: "Professional Reshoot", credits: 3, outputs: ["New 3/4 angle", "Professional lighting and setting"], fidelity_mode: "reference_guided" },
      { id: "complete_listing", title: "Complete Sales Pack", credits: 5, outputs: ["White background", "Lifestyle", "Warm product scene", "Listing copy"], fidelity_mode: "reference_guided" }
    ];

    response.json({
      category: input.category,
      readiness,
      coverage_score: coverageScore,
      quality_score: averageQuality,
      fidelity_score: fidelityScore,
      views: reports.map((quality, index) => ({ role: ["front", "angle", "detail"][index], object_key: uniqueKeys[index], quality })),
      recommendations,
      packages
    });
  });

  app.post("/api/images/remove-bg", requireAuth, async (request, response) => {
    const input = removeBgSchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    if (await idempotent(request, response, store, "remove-bg")) return;
    if (await dailyLimitReached(store, userId, config.AI_JOB_LIMIT_PER_DAY)) return response.status(429).json({ error: "Günlük yapay zekâ işlem sınırına ulaştınız.", code: "DAILY_AI_LIMIT" });
    if (await globalDailyLimitReached(store, config.AI_GLOBAL_JOB_LIMIT_PER_DAY)) return response.status(503).json({ error: "Sistem geneli günlük AI kapasitesine ulaşıldı, lütfen daha sonra tekrar deneyin.", code: "AI_CAPACITY_REACHED" });
    const aiWhite = input.mode_hint === "ai-white";
    const transparent = input.mode_hint === "transparent";
    const creditCost = aiWhite || transparent ? 1 : 0;
    if (aiWhite && !config.OPENAI_API_KEY) return response.status(503).json({ error: "AI beyaz fon servisi şu anda yapılandırılmamış.", code: "IMAGE_PROVIDER_NOT_CONFIGURED" });
    // Q01: gerçek şeffaf arka plan yalnız doğrulanmış segmentasyon sağlayıcısıyla üretilir;
    // sağlayıcı yoksa kredi düşmeden açık hata döner (sessiz düşük kaliteli fallback yok).
    if (transparent && !imageService.supportsAlphaCutout()) return response.status(503).json({ error: "Gerçek şeffaf arka plan servisi şu anda yapılandırılmamış.", code: "BACKGROUND_PROVIDER_NOT_CONFIGURED" });
    if (creditCost > 0 && (await store.creditBalance(userId)) < creditCost) return response.status(402).json({ error: "Bu işlem için en az 1 kredi gerekiyor.", code: "INSUFFICIENT_CREDITS" });
    if (!(await store.ownsObject(input.object_key, userId))) return response.status(404).json({ error: "Görsel bulunamadı." });
    const jobId = randomUUID();
    const now = new Date().toISOString();
    const job: ImageJob = {
      id: jobId, userId, objectKey: input.object_key, kind: "remove_background", status: "pending",
      attempts: 0, maxAttempts: 3, cancellationRequested: false, creditCost, creditRefunded: false,
      processingMode: input.mode_hint,
      createdAt: now, updatedAt: now
    };
    if (creditCost > 0) {
      if (!(await store.consumeCreditsAndSaveJob(userId, creditCost, job))) {
        return response.status(402).json({ error: "Bu işlem için en az 1 kredi gerekiyor.", code: "INSUFFICIENT_CREDITS" });
      }
    } else {
      await store.saveJob(job);
    }
    if (workerEnabled) jobWorker.wake();
    response.status(202).json({ job_id: jobId, status: "pending", balance: await store.creditBalance(userId) });
  });

  // Madde 7: mobil uygulamada (apps/mobile) hiçbir yerde çağrılmıyor — grep ile doğrulandı
  // (2026-09-13). Kaldırılmadı çünkü eski/bilinmeyen bir istemci hâlâ kullanıyor olabilir;
  // yalnız `Deprecation` başlığıyla işaretlendi. Davranış/durum kodu DEĞİŞMEDİ.
  app.post("/api/images/fix-perspective", requireAuth, async (request, response) => {
    response.setHeader("Deprecation", "true");
    const input = fixPerspectiveSchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    if (!(await store.ownsObject(input.object_key, userId))) return response.status(404).json({ error: "Görsel bulunamadı." });
    const corrected = await imageService.fixPerspective(input.object_key, input.corners, userId);
    await store.registerObject(corrected.objectKey, userId);
    return response.json({
      object_key: corrected.objectKey,
      preview_url: await imageService.publicUrl(corrected.objectKey),
      width: corrected.width,
      height: corrected.height,
      quality: corrected.quality
    });
  });

  app.post("/api/images/adjust", requireAuth, async (request, response) => {
    const input = adjustImageSchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    if (!(await store.ownsObject(input.object_key, userId))) return response.status(404).json({ error: "Görsel bulunamadı." });
    const edited = await imageService.adjust(input.object_key, userId, input);
    await store.registerObject(edited.objectKey, userId);
    await recordCompletedOutput(store, userId, input.object_key, edited.objectKey, "adjust");
    return response.json({ object_key: edited.objectKey, preview_url: await imageService.publicUrl(edited.objectKey) });
  });

  app.post("/api/images/export-sizes", requireAuth, async (request, response) => {
    const input = exportSizesSchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    if (!(await store.ownsObject(input.object_key, userId))) return response.status(404).json({ error: "Görsel bulunamadı." });
    const outputs = await imageService.exportSizes(input.object_key, userId, input.presets);
    for (const output of outputs) {
      await store.registerObject(output.objectKey, userId);
      await recordCompletedOutput(store, userId, input.object_key, output.objectKey, `export:${output.preset}`);
    }
    return response.json({ outputs: await Promise.all(outputs.map(async (output) => ({
      preset: output.preset, object_key: output.objectKey, width: output.width, height: output.height,
      url: await imageService.publicUrl(output.objectKey)
    }))) });
  });

  // Madde 7: mobil uygulamada hiçbir yerde çağrılmıyor — yalnız eski galeri kayıtlarının
  // processing_mode==='watermark' etiketi görüntüleniyor (screens.tsx galleryJobTitle),
  // canlı bir çağrı yok. Kaldırılmadı, yalnız `Deprecation` başlığıyla işaretlendi.
  app.post("/api/images/watermark", requireAuth, async (request, response) => {
    response.setHeader("Deprecation", "true");
    const input = watermarkSchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    if (!(await store.ownsObject(input.object_key, userId))) return response.status(404).json({ error: "Görsel bulunamadı." });
    const watermarked = await imageService.addTextWatermark(input.object_key, userId, input);
    await store.registerObject(watermarked.objectKey, userId);
    await recordCompletedOutput(store, userId, input.object_key, watermarked.objectKey, "watermark");
    return response.json({ object_key: watermarked.objectKey, preview_url: await imageService.publicUrl(watermarked.objectKey) });
  });

  app.post("/api/images/compose", requireAuth, async (request, response) => {
    const input = composeSchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    if (await idempotent(request, response, store, "compose")) return;
    const creditCost = 3;
    const referenceObjectKeys = [...new Set(input.reference_object_keys)];
    if (imageService.compositionMode() === "local") {
      return response.status(503).json({ error: "AI açı kurtarma için görsel sağlayıcısı yapılandırılmamış.", code: "IMAGE_PROVIDER_NOT_CONFIGURED" });
    }
    // Q08: Profesyonel Yeniden Çekim yayın kapısı.
    if (modeGate(config, "professional") === "off") {
      return response.status(503).json({ error: "Profesyonel Yeniden Çekim şu anda kapalı.", code: "PROFESSIONAL_DISABLED" });
    }
    if (await dailyLimitReached(store, userId, config.AI_JOB_LIMIT_PER_DAY)) return response.status(429).json({ error: "Günlük yapay zekâ işlem sınırına ulaştınız.", code: "DAILY_AI_LIMIT" });
    if (await globalDailyLimitReached(store, config.AI_GLOBAL_JOB_LIMIT_PER_DAY)) return response.status(503).json({ error: "Sistem geneli günlük AI kapasitesine ulaşıldı, lütfen daha sonra tekrar deneyin.", code: "AI_CAPACITY_REACHED" });
    if ((await store.creditBalance(userId)) < creditCost) return response.status(402).json({ error: `Bu işlem için en az ${creditCost} kredi gerekiyor.`, code: "INSUFFICIENT_CREDITS" });
    if (!(await store.ownsObject(input.bg_removed_object_key, userId))) return response.status(404).json({ error: "Görsel bulunamadı." });
    const referenceOwnership = await Promise.all(referenceObjectKeys.map((key) => store.ownsObject(key, userId)));
    if (referenceOwnership.some((owned) => !owned)) return response.status(404).json({ error: "Referans görsellerden biri bulunamadı." });
    const jobId = randomUUID();
    const now = new Date().toISOString();
    // V04: kredi düşümü + iş kaydı tek transaction'da — aradaki bir hata krediyi düşüp iş kaydı bırakmaz.
    if (!(await store.consumeCreditsAndSaveJob(userId, creditCost, {
      id: jobId, userId, objectKey: input.bg_removed_object_key, referenceObjectKeys, sceneId: input.scene_id,
      kind: "compose", status: "pending", attempts: 0, maxAttempts: 3,
      cancellationRequested: false, creditCost, creditRefunded: false,
      // V31: kalite tek değer (medium). Eski istemciden gelen premium_quality yok sayılır.
      processingMode: `perspective:${input.product_category}:medium`,
      createdAt: now, updatedAt: now
    }))) return response.status(402).json({ error: `Bu işlem için en az ${creditCost} kredi gerekiyor.`, code: "INSUFFICIENT_CREDITS" });
    if (workerEnabled) jobWorker.wake();
    response.status(202).json({ job_id: jobId, status: "pending", balance: await store.creditBalance(userId) });
  });

  app.post("/api/images/batch-compose", requireAuth, async (request, response) => {
    const input = batchComposeSchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    if (await idempotent(request, response, store, "batch-compose")) return;
    const objectKeys = [...new Set(input.object_keys)];
    if (objectKeys.length !== input.object_keys.length) return response.status(400).json({ error: "Her ürün için farklı bir fotoğraf gönderin." });
    if (await dailyLimitExceededBy(store, userId, config.AI_JOB_LIMIT_PER_DAY, objectKeys.length)) return response.status(429).json({ error: "Bu toplu işlem günlük yapay zekâ sınırını aşar.", code: "DAILY_AI_LIMIT" });
    if (await globalDailyLimitExceededBy(store, config.AI_GLOBAL_JOB_LIMIT_PER_DAY, objectKeys.length)) return response.status(503).json({ error: "Sistem geneli günlük AI kapasitesine ulaşıldı, lütfen daha sonra tekrar deneyin.", code: "AI_CAPACITY_REACHED" });
    const ownership = await Promise.all(objectKeys.map((key) => store.ownsObject(key, userId)));
    if (ownership.some((owned) => !owned)) return response.status(404).json({ error: "Ürün fotoğraflarından biri bulunamadı." });
    // Every catalog item now uses the same full GPT Image 2 Medium professional
    // pipeline as a single reshoot; the removed one-credit local compositor is
    // no longer available.
    const creditCost = objectKeys.length * 3;
    const now = new Date().toISOString();
    const jobs: ImageJob[] = objectKeys.map((objectKey) => ({
      id: randomUUID(), userId, objectKey, sceneId: input.scene_id, kind: "compose", status: "pending",
      attempts: 0, maxAttempts: 3, cancellationRequested: false, creditCost: 3, creditRefunded: false,
      processingMode: "perspective:auto:medium", createdAt: now, updatedAt: now
    }));
    // V04: kredi düşümü + tüm iş kayıtları tek transaction'da — kısmi kaydedip sonra iade etme deseni yerine tümü ya da hiçbiri.
    if (!(await store.consumeCreditsAndSaveJobs(userId, creditCost, jobs))) {
      return response.status(402).json({ error: `Bu işlem için ${creditCost} kredi gerekiyor.`, code: "INSUFFICIENT_CREDITS" });
    }
    if (workerEnabled) jobWorker.wake();
    return response.status(202).json({ job_ids: jobs.map((job) => job.id), status: "pending", balance: await store.creditBalance(userId) });
  });

  app.post("/api/images/visualize", requireAuth, async (request, response) => {
    const input = visualizationSchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    if (await idempotent(request, response, store, "visualize")) return;
    const creditCost = 3;
    if (!config.OPENAI_API_KEY) return response.status(503).json({ error: "Gerçek hayatta gör modu için görsel sağlayıcısı yapılandırılmamış.", code: "VISUALIZATION_PROVIDER_NOT_CONFIGURED" });
    // Q08: mod bazlı yayın kapısı — kör QA eşiği geçilene kadar "off" tutulabilir.
    if (modeGate(config, input.mode) === "off") {
      const code = input.mode === "clothing" ? "CLOTHING_TRYON_DISABLED" : `${input.mode.toUpperCase()}_DISABLED`;
      return response.status(503).json({ error: `${input.mode} modu şu anda kapalı.`, code });
    }
    if (await dailyLimitReached(store, userId, config.AI_JOB_LIMIT_PER_DAY)) return response.status(429).json({ error: "Günlük yapay zekâ işlem sınırına ulaştınız.", code: "DAILY_AI_LIMIT" });
    if (await globalDailyLimitReached(store, config.AI_GLOBAL_JOB_LIMIT_PER_DAY)) return response.status(503).json({ error: "Sistem geneli günlük AI kapasitesine ulaşıldı, lütfen daha sonra tekrar deneyin.", code: "AI_CAPACITY_REACHED" });
    if ((await store.creditBalance(userId)) < creditCost) return response.status(402).json({ error: `Bu işlem için en az ${creditCost} kredi gerekiyor.`, code: "INSUFFICIENT_CREDITS" });
    if (input.item_object_key === input.context_object_key) return response.status(400).json({ error: "Ürün ve yerleştirme için iki farklı fotoğraf gönderin." });
    if (!(await store.ownsObject(input.item_object_key, userId))) return response.status(404).json({ error: "Ürün fotoğrafı bulunamadı." });
    if (!(await store.ownsObject(input.context_object_key, userId))) return response.status(404).json({ error: "Yerleştirme fotoğrafı bulunamadı." });
    // Q02: ücretli çağrıdan ÖNCE moda göre giriş kalite kapısı + hedef-bölge sözleşmesi.
    // Reddedilirse iş oluşturulmaz, kredi hareket etmez.
    const target: PlacementTarget | undefined = input.target
      ? { region: input.target.region, surface: input.target.surface, anchor: input.target.anchor, bodyPart: input.target.body_part, realMeasureMm: input.target.real_measure_mm }
      : undefined;
    let validatedTarget: PlacementTarget | undefined;
    try {
      const gate = await imageService.assertVisualizationInputReady(input.item_object_key, input.mode, input.subtype, target, input.language);
      validatedTarget = gate.target;
      // Q05: Kıyafet Deneme'de çoklu kişi / kişi yok / yanlış giysi tipi / eksik beden
      // ücretli çağrıdan önce reddedilir (context=kişi, item=kıyafet).
      if (input.mode === "clothing") {
        await imageService.assertClothingTryOnReady(input.context_object_key, input.item_object_key, input.subtype, input.language);
      }
    } catch (error) {
      if (error instanceof InputGateError) {
        // Madde 3: error.message burada zaten `pick(language, tr, en)` ile istek dilinde
        // seçilmiş gerçek metin — jenerik safeApiError() gibi TR-sabit/redakte değil.
        // Mobil taraf bunu code'a bakmadan doğrudan gösterebilsin diye işaretliyoruz.
        return response.status(error.statusCode).json({ error: error.message, code: error.code, guidance: error.guidance, localized: true });
      }
      throw error;
    }
    const jobId = randomUUID();
    const now = new Date().toISOString();
    // V04: kredi düşümü + iş kaydı tek transaction'da.
    if (!(await store.consumeCreditsAndSaveJob(userId, creditCost, {
      id: jobId,
      userId,
      objectKey: input.item_object_key,
      referenceObjectKeys: [input.context_object_key],
      kind: "compose",
      status: "pending",
      attempts: 0,
      maxAttempts: 3,
      cancellationRequested: false,
      creditCost,
      creditRefunded: false,
      processingMode: `visualize:${input.mode}:${input.subtype}`,
      placementTarget: validatedTarget,
      createdAt: now,
      updatedAt: now
    }))) return response.status(402).json({ error: `Bu işlem için en az ${creditCost} kredi gerekiyor.`, code: "INSUFFICIENT_CREDITS" });
    if (workerEnabled) jobWorker.wake();
    response.status(202).json({ job_id: jobId, status: "pending", balance: await store.creditBalance(userId) });
  });

  app.post("/api/images/angle-variant", requireAuth, async (request, response) => {
    const input = angleVariantSchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    if (await idempotent(request, response, store, "angle-variant")) return;
    const creditCost = 1;
    const referenceObjectKeys = [...new Set(input.reference_object_keys)];
    if (input.angle !== "close_up" && referenceObjectKeys.length < 2) {
      return response.status(400).json({ error: "Gerçek açı değişimi için aynı ürünün 2–3 referans fotoğrafını yükleyin.", code: "ANGLE_REFERENCES_REQUIRED" });
    }
    if (imageService.compositionMode() === "local") {
      return response.status(503).json({ error: "AI açı üretimi için görsel sağlayıcısı yapılandırılmamış.", code: "IMAGE_PROVIDER_NOT_CONFIGURED" });
    }
    if (await dailyLimitReached(store, userId, config.AI_JOB_LIMIT_PER_DAY)) return response.status(429).json({ error: "Günlük yapay zekâ işlem sınırına ulaştınız.", code: "DAILY_AI_LIMIT" });
    if (await globalDailyLimitReached(store, config.AI_GLOBAL_JOB_LIMIT_PER_DAY)) return response.status(503).json({ error: "Sistem geneli günlük AI kapasitesine ulaşıldı, lütfen daha sonra tekrar deneyin.", code: "AI_CAPACITY_REACHED" });
    if ((await store.creditBalance(userId)) < creditCost) return response.status(402).json({ error: `Bu işlem için en az ${creditCost} kredi gerekiyor.`, code: "INSUFFICIENT_CREDITS" });
    if (!(await store.ownsObject(input.object_key, userId))) return response.status(404).json({ error: "Görsel bulunamadı." });
    const referenceOwnership = await Promise.all(referenceObjectKeys.map((key) => store.ownsObject(key, userId)));
    if (referenceOwnership.some((owned) => !owned)) return response.status(404).json({ error: "Referans görsellerden biri bulunamadı." });
    const jobId = randomUUID();
    const now = new Date().toISOString();
    // V04: kredi düşümü + iş kaydı tek transaction'da.
    if (!(await store.consumeCreditsAndSaveJob(userId, creditCost, {
      id: jobId, userId, objectKey: input.object_key, referenceObjectKeys, sceneId: input.scene_id, angleVariant: input.angle,
      kind: "angle_variant", status: "pending", attempts: 0, maxAttempts: 3,
      cancellationRequested: false, creditCost, creditRefunded: false,
      createdAt: now, updatedAt: now
    }))) return response.status(402).json({ error: `Bu işlem için en az ${creditCost} kredi gerekiyor.`, code: "INSUFFICIENT_CREDITS" });
    if (workerEnabled) jobWorker.wake();
    response.status(202).json({ job_id: jobId, status: "pending", balance: await store.creditBalance(userId) });
  });

  app.post("/api/images/sales-pack", requireAuth, async (request, response) => {
    const input = salesPackSchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    if (await idempotent(request, response, store, "sales-pack")) return;
    const creditCost = 5;
    if (imageService.compositionMode() === "local") {
      return response.status(503).json({ error: "Satış paketi için görsel sağlayıcısı yapılandırılmamış.", code: "IMAGE_PROVIDER_NOT_CONFIGURED" });
    }
    if (modeGate(config, "professional") === "off") {
      return response.status(503).json({ error: "Satış paketi (profesyonel ana görsel) şu anda kapalı.", code: "PROFESSIONAL_DISABLED" });
    }
    if (await dailyLimitReached(store, userId, config.AI_JOB_LIMIT_PER_DAY)) return response.status(429).json({ error: "Günlük yapay zekâ işlem sınırına ulaştınız.", code: "DAILY_AI_LIMIT" });
    if (await globalDailyLimitReached(store, config.AI_GLOBAL_JOB_LIMIT_PER_DAY)) return response.status(503).json({ error: "Sistem geneli günlük AI kapasitesine ulaşıldı, lütfen daha sonra tekrar deneyin.", code: "AI_CAPACITY_REACHED" });
    if ((await store.creditBalance(userId)) < creditCost) return response.status(402).json({ error: "Satış paketi için 5 kredi gerekiyor.", code: "INSUFFICIENT_CREDITS" });
    const referenceObjectKeys = [...new Set(input.reference_object_keys)];
    if (!(await store.ownsObject(input.object_key, userId))) return response.status(404).json({ error: "Ürün fotoğrafı bulunamadı." });
    for (const key of referenceObjectKeys) {
      if (!(await store.ownsObject(key, userId))) return response.status(404).json({ error: "Referans görsellerden biri bulunamadı." });
    }
    const jobId = randomUUID();
    const now = new Date().toISOString();
    if (!(await store.consumeCreditsAndSaveJob(userId, creditCost, {
      id: jobId, userId, objectKey: input.object_key, referenceObjectKeys, sceneId: "white_studio",
      kind: "sales_pack", status: "pending", attempts: 0, maxAttempts: 3,
      cancellationRequested: false, creditCost, creditRefunded: false,
      processingMode: `sales_pack:${input.product_category}`,
      stages: packStageKeys.map((key) => ({ key, status: "pending" as const, attempts: 0 })),
      createdAt: now, updatedAt: now
    }))) return response.status(402).json({ error: "Satış paketi için 5 kredi gerekiyor.", code: "INSUFFICIENT_CREDITS" });
    if (workerEnabled) jobWorker.wake();
    response.status(202).json({ job_id: jobId, status: "pending", balance: await store.creditBalance(userId) });
  });

  app.get("/api/images/:jobId", requireAuth, async (request, response) => {
    const jobId = z.string().uuid().parse(request.params.jobId);
    const job = await store.getJob(jobId);
    const userId = (request as AuthenticatedRequest).userId;
    if (!job || job.userId !== userId) return response.status(404).json({ error: "Görsel işi bulunamadı." });
    const finalUrl = job.resultObjectKey ? await imageService.publicUrl(job.resultObjectKey) : job.finalUrl;
    const thumbnailUrl = job.thumbnailObjectKey ? await imageService.publicUrl(job.thumbnailObjectKey) : undefined;
    const bgRemovedUrl = job.bgRemovedObjectKey ? await imageService.publicUrl(job.bgRemovedObjectKey) : undefined;
    const contextUrl = job.processingMode?.startsWith("visualize:") && job.referenceObjectKeys?.[0]
      ? await imageService.publicUrl(job.referenceObjectKeys[0])
      : undefined;
    response.json({
      id: job.id, kind: job.kind, status: job.status, attempts: job.attempts, max_attempts: job.maxAttempts,
      scene_id: job.sceneId, angle: job.angleVariant, bg_removed_object_key: job.bgRemovedObjectKey, bg_removed_url: bgRemovedUrl,
      final_url: finalUrl, thumbnail_url: thumbnailUrl, result_object_key: job.resultObjectKey, processing_mode: job.processingMode, quality_notice: job.qualityNotice,
      reference_count: job.referenceObjectKeys?.length ?? 0,
      context_url: contextUrl,
      // Q07: sunucu-yönetimli satış paketi aşama ilerlemesi + tamamlanan aşama URL'leri.
      stages: job.stages
        ? await Promise.all(job.stages.map(async (stage) => ({
            key: stage.key,
            status: stage.status,
            attempts: stage.attempts,
            url: stage.status === "completed" && stage.resultObjectKey ? await imageService.publicUrl(stage.resultObjectKey) : undefined
          })))
        : undefined,
      free_correction_suggested: job.freeCorrectionSuggested,
      cancellation_requested: job.cancellationRequested, credit_refunded: job.creditRefunded,
      error: job.error ? safeApiError(job.errorCode) : undefined, error_code: job.errorCode, created_at: job.createdAt, updated_at: job.updatedAt
    });
  });

  app.get("/api/images", requireAuth, async (request, response) => {
    const userId = (request as AuthenticatedRequest).userId;
    // Madde 6: cursor tabanlı sayfalama. Parametresiz istek (eski istemci) ilk sayfayı alır.
    const query = z.object({
      limit: z.coerce.number().int().min(1).max(60).default(24),
      cursor: z.string().datetime({ offset: true }).optional()
    }).parse(request.query);

    const page = await store.listJobsPage(userId, query.limit + 1, query.cursor);
    const hasMore = page.length > query.limit;
    const jobs = hasMore ? page.slice(0, query.limit) : page;
    const nextCursor = hasMore ? jobs[jobs.length - 1]?.createdAt ?? null : null;

    // Madde 6: iş başına ownsObject (N+1) yerine kullanıcının nesnelerini tek sorguda çek.
    const ownedObjects = new Set(await store.listObjectsForUser(userId));
    const visibleJobs = jobs.filter((job) => {
      const outputKey = job.resultObjectKey ?? (job.kind === "remove_background" ? job.bgRemovedObjectKey : undefined);
      return !outputKey || ownedObjects.has(outputKey);
    });

    response.json({
      jobs: await Promise.all(visibleJobs.map(async (job) => ({
        id: job.id, kind: job.kind, status: job.status, scene_id: job.sceneId,
        final_url: job.resultObjectKey ? await imageService.publicUrl(job.resultObjectKey) : job.kind === "remove_background" && job.bgRemovedObjectKey ? await imageService.publicUrl(job.bgRemovedObjectKey) : job.finalUrl,
        thumbnail_url: job.thumbnailObjectKey ? await imageService.publicUrl(job.thumbnailObjectKey) : undefined,
        result_object_key: job.resultObjectKey ?? (job.kind === "remove_background" ? job.bgRemovedObjectKey : undefined),
        processing_mode: job.processingMode, quality_notice: job.qualityNotice, error: job.error ? safeApiError(job.errorCode) : undefined, error_code: job.errorCode, credit_cost: job.creditCost,
        credit_refunded: job.creditRefunded, created_at: job.createdAt, updated_at: job.updatedAt
      }))),
      next_cursor: nextCursor
    });
  });

  app.post("/api/images/:jobId/cancel", requireAuth, async (request, response) => {
    const jobId = z.string().uuid().parse(request.params.jobId);
    const userId = (request as AuthenticatedRequest).userId;
    const existing = await store.getJob(jobId);
    if (!existing || existing.userId !== userId) return response.status(404).json({ error: "Görsel işi bulunamadı." });
    const job = await store.requestJobCancellation(jobId, userId);
    if (job?.status === "cancelled") await store.refundJobCredit(jobId);
    response.status(202).json({ id: jobId, status: job?.status, cancellation_requested: true, balance: await store.creditBalance(userId) });
  });

  app.post("/api/copy/generate", rateLimit(10), requireAuth, async (request, response) => {
    const input = copySchema.parse(request.body);
    // Madde 6: bu uç kredi düşmüyor ve öncesinde hiçbir günlük bütçe kapağına
    // tabi değildi — CopyService.generate() yapılandırılıyken (OPENAI_API_KEY
    // varsa) gerçek bir ücretli OpenAI çağrısı yapıyor. Diğer tüm ücretli
    // çağrılarla aynı atomik rezerve/settle/release deseni uygulanır; yapılandırılmamışsa
    // (yerel şablona düşülüyor, ücretsiz) rezervasyon hiç yapılmaz.
    if (!copyService.isConfigured()) {
      return response.json({ text: await copyService.generate(input.product_name, input.features, input.language, input.channel) });
    }
    const reservation = await budgetGuard.reserve("openai", "copy_generation", COPY_GENERATION_ESTIMATED_USD);
    if (!reservation.reserved) throw new BudgetExceededError(`Günlük yapay zekâ bütçesi doldu (openai/copy_generation için ~$${COPY_GENERATION_ESTIMATED_USD} rezerve edilemedi).`);
    try {
      const text = await copyService.generate(input.product_name, input.features, input.language, input.channel);
      if (reservation.reservationId) await budgetGuard.settle(reservation.reservationId, COPY_GENERATION_ESTIMATED_USD);
      response.json({ text });
    } catch (error) {
      if (reservation.reservationId) await budgetGuard.release(reservation.reservationId);
      throw error;
    }
  });

  app.get("/api/iap/products", requireAuth, (_request, response) => {
    response.json({ products: appleIapService.products(), configured: appleIapService.isConfigured() });
  });

  app.get("/api/credits/history", requireAuth, async (request, response) => {
    const userId = (request as AuthenticatedRequest).userId;
    // V10: iş geçmişinden değil, bağımsız kalıcı defterden okunur — 30 günlük
    // saklama temizliği kredi hareketlerini artık silmez. Cursor tabanlı sayfalama.
    const query = z.object({
      limit: z.coerce.number().int().min(1).max(100).default(50),
      cursor: z.string().datetime({ offset: true }).optional()
    }).parse(request.query);
    const page = await store.listCreditLedger(userId, query.limit + 1, query.cursor);
    const hasMore = page.length > query.limit;
    const entries = hasMore ? page.slice(0, query.limit) : page;
    response.json({
      balance: await store.creditBalance(userId),
      transactions: entries.map((entry) => ({
        id: entry.id,
        type: entry.entryType,
        amount: entry.amount,
        balance_after: entry.balanceAfter ?? null,
        reference: entry.reference ?? null,
        note: entry.note ?? null,
        created_at: entry.createdAt
      })),
      next_cursor: hasMore ? entries[entries.length - 1]?.createdAt ?? null : null
    });
  });

  app.post("/api/iap/verify", requireAuth, async (request, response) => {
    const input = iapVerifySchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    const verified = await appleIapService.verify(input.signed_transaction_info, userId);
    const result = await store.grantPurchasedCredits({
      id: randomUUID(), userId, productId: verified.productId, transactionId: verified.transactionId,
      creditsAdded: verified.credits, createdAt: new Date().toISOString()
    });
    response.json({ verified: true, credited: result.credited, credits_added: result.credited ? verified.credits : 0, balance: result.balance, transaction_id: verified.transactionId, environment: verified.environment });
  });

  // V09: App Store Server Notifications V2 — Apple imzalı iade/iptal bildirimleri.
  // Kimlik doğrulama yok; güvenlik JWS imzasıyla sağlanır. Apple 2xx dışında yeniden dener.
  app.post("/api/iap/apple-notifications", rateLimit(60), async (request, response) => {
    const { signedPayload } = z.object({ signedPayload: z.string().min(20).max(200_000) }).parse(request.body);
    const note = await appleIapService.verifyNotification(signedPayload);
    const type = note.notificationType;
    const label = `apple:${type}${note.subtype ? `:${note.subtype}` : ""}`;

    if ((type === "REFUND" || type === "REVOKE") && note.transactionId) {
      const purchase = await store.findPurchaseUserByTransaction(note.transactionId);
      if (purchase) {
        const result = await store.applyAppleRefund(purchase.userId, note.transactionId, Math.abs(purchase.credits), label);
        console.log(JSON.stringify({ event: "apple_refund", type, request_id: (request as Request & { requestId?: string }).requestId, transaction_id: note.transactionId, applied: result.applied, balance: result.balance }));
      } else {
        console.warn(JSON.stringify({ event: "apple_refund_unknown_transaction", type, transaction_id: note.transactionId }));
      }
    } else if (type === "REFUND_REVERSED" && note.transactionId) {
      // Apple iadeyi geri aldı (müşteri tekrar ücretlendirildi) → krediyi geri ver.
      // reference 'reversal:<txn>' + entry_type 'purchase' benzersiz indeksiyle idempotent.
      const purchase = await store.findPurchaseUserByTransaction(note.transactionId);
      if (purchase) {
        await store.addCredits(purchase.userId, Math.abs(purchase.credits), { entryType: "purchase", reference: `reversal:${note.transactionId}`, note: label });
        console.log(JSON.stringify({ event: "apple_refund_reversed", transaction_id: note.transactionId }));
      }
    } else if (type === "ONE_TIME_CHARGE" && note.transactionId && note.productId && note.credits && note.appAccountToken) {
      // İstemci /api/iap/verify çağrısını kaçırırsa yedek yol — grantPurchasedCredits transaction_id ile idempotent.
      const user = await store.findUserById(note.appAccountToken);
      if (user) {
        await store.grantPurchasedCredits({ id: randomUUID(), userId: user.id, productId: note.productId, transactionId: note.transactionId, creditsAdded: note.credits, createdAt: new Date().toISOString() });
      }
    }
    // CONSUMPTION_REQUEST ve diğer türler: yalnız 200 ack.
    response.status(200).json({ received: true });
  });

  if (config.NODE_ENV !== "production") {
    app.post("/api/dev/credits", requireAuth, async (request, response) => {
      const amount = z.object({ amount: z.number().int().min(1).max(100) }).parse(request.body).amount;
      const userId = (request as AuthenticatedRequest).userId;
      response.json({ balance: await store.addCredits(userId, amount) });
    });
  }

  app.use((error: unknown, request: Request, response: Response, _next: NextFunction) => {
    if (error instanceof z.ZodError) return response.status(400).json({ error: "Geçersiz istek.", code: "INVALID_REQUEST", error_code: "INVALID_REQUEST" });
    if (error instanceof BackgroundRemovalError) return response.status(error.statusCode).json({ error: safeApiError(error.code), code: error.code, error_code: error.code });
    if (error instanceof SceneGenerationError) return response.status(error.statusCode).json({ error: safeApiError(error.code), code: error.code, error_code: error.code });
    if (error instanceof PerspectiveCorrectionError) return response.status(error.statusCode).json({ error: error.message, code: "INVALID_PERSPECTIVE_POINTS", error_code: "INVALID_PERSPECTIVE_POINTS" });
    if (error instanceof SocialIdentityError) return response.status(error.statusCode).json({ error: safeApiError(error.code), code: error.code, error_code: error.code });
    if (error instanceof AppleIapError) return response.status(error.statusCode).json({ error: safeApiError(error.code), code: error.code, error_code: error.code });
    // Madde 6: senkron uçlarda (ör. /api/copy/generate) fırlatılan bütçe aşımı — kuyruklu
    // iş yolunda bu zaten jobErrorCode() ile "AI_BUDGET_EXCEEDED" olarak işleniyordu.
    if (error instanceof BudgetExceededError) return response.status(503).json({ error: "Yapay zekâ üretim bütçesi şu anda dolu.", code: "AI_BUDGET_EXCEEDED", error_code: "AI_BUDGET_EXCEEDED" });
    const requestId = (request as Request & { requestId?: string }).requestId;
    // V23: beklenmeyen hata — istek kimliği/kullanıcı/yol ile korele, PII'siz raporla.
    errorReporter.report(error, {
      requestId,
      scope: "unhandled",
      method: request.method,
      path: request.path,
      userId: (request as AuthenticatedRequest).userId
    });
    response.status(500).json({
      error: config.NODE_ENV === "production" ? "Beklenmeyen sunucu hatası." : error instanceof Error ? error.message : "Beklenmeyen sunucu hatası.",
      error_code: "UNEXPECTED_SERVER_ERROR",
      request_id: requestId
    });
  });

  return { app, store, jobWorker };
}

function safeApiError(code?: string) {
  if (code?.startsWith("INPUT_")) return "Gönderilen fotoğraf veya hedef seçimi bu işlem için uygun değil.";
  if (code?.includes("AUTH")) return "Bu işlem için kimlik doğrulaması tamamlanamadı.";
  if (code?.includes("QUOTA") || code === "AI_BUDGET_EXCEEDED") return "Görsel hizmetinin kullanım sınırına ulaşıldı.";
  if (code?.startsWith("BACKGROUND_")) return "Arka plan işlemi tamamlanamadı.";
  if (code?.startsWith("IMAGE_PROVIDER_") || code?.startsWith("SCENE_")) return "Görsel üretim hizmeti geçici olarak kullanılamıyor.";
  if (code === "IDENTITY_VALIDATION_FAILED") return "Sonuç ürün kimliği kontrolünden geçmedi; kredi iade edildi.";
  if (code === "SALES_PACK_HERO_FAILED") return "Satış paketinin ana görseli hazırlanamadı; kredi iade edildi.";
  return "İşlem tamamlanamadı. Lütfen tekrar deneyin.";
}

/**
 * V24: parmak izi başına ömür boyu tek hoş geldin kredisi. `welcome:<userId>`
 * dedup'ı aynı hesapta çift krediyi önler; `claimWelcomeGrant(fingerprint)` ise
 * hesap silinip aynı e-posta / sosyal kimlikle yeniden açılmasını da kapatır.
 */
async function grantWelcomeCredit(store: Store, config: AppConfig, userId: string, fingerprint: string) {
  if (config.WELCOME_CREDIT_AMOUNT <= 0) return;
  if (!(await store.claimWelcomeGrant(fingerprint))) return;
  await store.grantPurchasedCredits({
    id: randomUUID(), userId, productId: "welcome", transactionId: `welcome:${userId}`,
    creditsAdded: config.WELCOME_CREDIT_AMOUNT, createdAt: new Date().toISOString()
  });
}

/** V24: gmail nokta/`+alias` varyantlarını tek kimliğe indirger; ham e-posta saklanmaz (SHA-256). */
function normalizeEmailForFingerprint(email: string): string {
  const [local, domain] = email.toLowerCase().trim().split("@");
  if (!domain) return email.toLowerCase().trim();
  const canonicalDomain = domain === "googlemail.com" ? "gmail.com" : domain;
  const base = (local ?? "").split("+")[0]!;
  const localPart = canonicalDomain === "gmail.com" ? base.replace(/\./g, "") : base;
  return `${localPart}@${canonicalDomain}`;
}

function welcomeFingerprint(kind: "email" | "apple" | "google", value: string): string {
  return createHash("sha256").update(`welcome:${kind}:${value}`).digest("hex");
}

/**
 * V04: istemci-tekrarı idempotency. İş oluşturma endpoint'inin ilk satırında çağrılır.
 * `true` dönerse çağıran hemen `return` etmeli — yanıt (saklı sonuç ya da 409) gönderildi.
 * `Idempotency-Key` başlığı yoksa no-op (`false`).
 */
async function idempotent(request: Request, response: Response, store: Store, path: string): Promise<boolean> {
  const key = request.header("idempotency-key");
  const userId = (request as AuthenticatedRequest).userId;
  if (!key || !/^[A-Za-z0-9_-]{8,128}$/.test(key)) return false;
  const begin = await store.beginIdempotent(userId, key, path);
  if (!begin.fresh) {
    if (begin.pending) {
      response.status(409).json({ error: "Aynı istek hâlâ işleniyor.", code: "IDEMPOTENT_IN_PROGRESS" });
    } else {
      response.status(begin.status ?? 200).json(begin.body ?? {});
    }
    return true;
  }
  const originalJson = response.json.bind(response);
  let settled = false;
  const release = () => { if (!settled) { settled = true; void store.abortIdempotent(userId, key).catch(() => undefined); } };
  response.json = ((body: unknown) => {
    settled = true;
    // Yalnız başarılı yanıt saklanır — geçici 402/404/5xx sonrası gerçek retry yeniden çalışsın.
    if (response.statusCode < 300) void store.finishIdempotent(userId, key, response.statusCode, body).catch(() => undefined);
    else void store.abortIdempotent(userId, key).catch(() => undefined);
    return originalJson(body);
  }) as Response["json"];
  response.on("close", release);
  return false;
}

async function dailyLimitReached(store: Store, userId: string, limit: number) {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  return (await store.countJobsSince(userId, start.toISOString())) >= limit;
}

/** AI_GLOBAL_JOB_LIMIT_PER_DAY tanımsızsa kapak devre dışıdır — mevcut deploy'larda davranış değişmez. */
async function globalDailyLimitReached(store: Store, limit: number | undefined) {
  if (limit === undefined) return false;
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  return (await store.countAllJobsSince(start.toISOString())) >= limit;
}

async function globalDailyLimitExceededBy(store: Store, limit: number | undefined, additionalJobs: number) {
  if (limit === undefined) return false;
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  return (await store.countAllJobsSince(start.toISOString())) + additionalJobs > limit;
}

async function dailyLimitExceededBy(store: Store, userId: string, limit: number, additionalJobs: number) {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  return (await store.countJobsSince(userId, start.toISOString())) + additionalJobs > limit;
}

async function recordCompletedOutput(store: Store, userId: string, sourceObjectKey: string, resultObjectKey: string, processingMode: string) {
  const now = new Date().toISOString();
  await store.saveJob({
    id: randomUUID(), userId, objectKey: sourceObjectKey, resultObjectKey, kind: "compose", status: "completed",
    attempts: 1, maxAttempts: 1, cancellationRequested: false, creditCost: 0, creditRefunded: false,
    processingMode, createdAt: now, updatedAt: now
  });
}

async function createSession(userId: string, store: Store, config: AppConfig) {
  const sessionId = randomUUID();
  const createdAt = new Date().toISOString();
  await store.createSession({ id: sessionId, userId, createdAt, expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() });
  return signAccessToken(userId, sessionId, config);
}

function hashResetToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function issueEmailVerification(userId: string, email: string, store: Store, emailService: PasswordResetService, language: "tr" | "en" = "tr", strictDelivery = false) {
  const token = randomBytes(32).toString("hex");
  await store.createEmailVerificationToken({ id: randomUUID(), userId, tokenHash: hashResetToken(token), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), createdAt: new Date().toISOString() });
  if (emailService.isConfigured()) {
    const delivery = emailService.sendVerification(email, token, language).catch((error) => {
      console.error("[email-verification] e-posta gönderilemedi", error);
      throw error;
    });
    // Madde 4: signup akışı (strictDelivery) teslimatın gerçekten başarılı olduğunu
    // bilmek zorunda, o yüzden bekler. Yeniden gönderme (resend-verification) ise
    // enumeration'a açık bir uç — e-posta gönderimini burada beklemek, hesabın
    // kayıtlı+doğrulanmamış olup olmadığını yanıt süresinden sızdırır. O akışta
    // gönderim arka planda devam eder, hata varsa yalnız loglanır.
    if (strictDelivery) {
      try {
        await delivery;
      } catch {
        throw new Error("Doğrulama e-postası gönderilemedi. Lütfen biraz sonra tekrar deneyin.");
      }
    } else {
      delivery.catch(() => undefined);
    }
  }
  return token;
}
