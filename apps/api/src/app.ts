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
import { readConfig } from "./config.js";
import { sceneIds, type ImageJob } from "./domain.js";
import { ImageJobWorker } from "./job-worker.js";
import { rateLimit } from "./rate-limit.js";
import { CopyService } from "./services/copy-service.js";
import { BackgroundRemovalError } from "./services/background-removal-service.js";
import { ImageService } from "./services/image-service.js";
import { PasswordResetService } from "./services/password-reset-service.js";
import { SceneGenerationError } from "./services/scene-generation-service.js";
import { createStore, type Store } from "./store.js";

const credentialsSchema = z.object({ email: z.string().email().transform((v) => v.toLowerCase()), password: z.string().min(8).max(128) });
const copySchema = z.object({ product_name: z.string().min(2).max(120), features: z.array(z.string().min(1).max(120)).max(8).default([]) });
const composeSchema = z.object({
  bg_removed_object_key: z.string().min(1),
  scene_id: z.enum(sceneIds),
  mode: z.enum(["hybrid", "perspective"]).default("hybrid")
});
const removeBgSchema = z.object({ object_key: z.string().min(1) });
const forgotPasswordSchema = z.object({ email: z.string().email().transform((value) => value.toLowerCase()) });
const resetPasswordSchema = z.object({ token: z.string().min(32).max(256), password: z.string().min(8).max(128) });
const deleteAccountSchema = z.object({ password: z.string().min(8).max(128) });

export function createApp(options: { config?: AppConfig; store?: Store; startWorker?: boolean } = {}) {
  const config = options.config ?? readConfig();
  const store = options.store ?? createStore(config);
  const copyService = new CopyService(config);
  const imageService = new ImageService(config);
  const jobWorker = new ImageJobWorker(store, imageService);
  const passwordResetService = new PasswordResetService(config);
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024 } });
  const requireAuth = authMiddleware(config, store);
  const app = express();
  const workerEnabled = options.startWorker ?? true;
  if (workerEnabled) jobWorker.start();

  app.set("trust proxy", 1);
  const allowedOrigins = config.CORS_ORIGINS.split(",").map((value) => value.trim()).filter(Boolean);
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(cors({ origin: (origin, callback) => callback(null, !origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) }));
  app.use(express.json({ limit: "1mb" }));
  app.use("/api", rateLimit(config.GLOBAL_RATE_LIMIT_PER_MINUTE));
  app.use("/api/auth", rateLimit(config.AUTH_RATE_LIMIT_PER_MINUTE));
  app.use("/storage", express.static(path.resolve(process.cwd(), "storage"), { maxAge: "1h" }));

  app.get("/health", (_request, response) => response.json({
    ok: true,
    service: "vitrivo-api",
    background_removal: imageService.backgroundRemovalMode(),
    scene_generation: imageService.compositionMode(),
    scene_quality: imageService.compositionMode() === "hybrid" ? config.OPENAI_BACKGROUND_QUALITY : imageService.compositionMode() === "openai" ? config.OPENAI_IMAGE_QUALITY : "local",
    copy_generation: config.OPENAI_API_KEY ? "openai" : "local-template",
    database: config.DATABASE_URL ? "supabase-postgres" : "memory",
    storage: imageService.storageMode()
  }));

  app.post("/api/auth/signup", async (request, response) => {
    const input = credentialsSchema.parse(request.body);
    if (await store.findUserByEmail(input.email)) return response.status(409).json({ error: "Bu e-posta zaten kayıtlı." });
    const user = { id: randomUUID(), email: input.email, passwordHash: await bcrypt.hash(input.password, 12), createdAt: new Date().toISOString() };
    await store.createUser(user);
    const accessToken = await createSession(user.id, store, config);
    return response.status(201).json({ user: { id: user.id, email: user.email, created_at: user.createdAt }, access_token: accessToken, token_type: "bearer" });
  });

  app.post("/api/auth/login", async (request, response) => {
    const input = credentialsSchema.parse(request.body);
    const user = await store.findUserByEmail(input.email);
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) return response.status(401).json({ error: "E-posta veya şifre hatalı." });
    return response.json({ access_token: await createSession(user.id, store, config), token_type: "bearer" });
  });

  app.post("/api/auth/forgot-password", async (request, response) => {
    const input = forgotPasswordSchema.parse(request.body);
    if (config.NODE_ENV === "production" && !passwordResetService.isConfigured()) {
      return response.status(503).json({ error: "Şifre sıfırlama e-posta servisi henüz yapılandırılmamış." });
    }
    const user = await store.findUserByEmail(input.email);
    let developmentToken: string | undefined;
    if (user) {
      const token = randomBytes(32).toString("hex");
      await store.createPasswordResetToken({
        id: randomUUID(),
        userId: user.id,
        tokenHash: hashResetToken(token),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        createdAt: new Date().toISOString()
      });
      if (passwordResetService.isConfigured()) await passwordResetService.send(user.email, token);
      else developmentToken = token;
    }
    return response.status(202).json({
      message: "Bu e-posta kayıtlıysa şifre yenileme bağlantısı gönderildi.",
      ...(config.NODE_ENV !== "production" && developmentToken ? { reset_token: developmentToken } : {})
    });
  });

  app.post("/api/auth/reset-password", async (request, response) => {
    const input = resetPasswordSchema.parse(request.body);
    const userId = await store.consumePasswordResetToken(hashResetToken(input.token));
    if (!userId) return response.status(400).json({ error: "Şifre yenileme bağlantısı geçersiz veya süresi dolmuş." });
    await store.updatePassword(userId, await bcrypt.hash(input.password, 12));
    await store.revokeAllSessions(userId);
    return response.json({ message: "Şifreniz yenilendi. Yeni şifrenizle giriş yapabilirsiniz." });
  });

  app.get("/api/auth/me", requireAuth, async (request, response) => {
    const user = await store.findUserById((request as AuthenticatedRequest).userId);
    if (!user) return response.status(404).json({ error: "Kullanıcı bulunamadı." });
    return response.json({ id: user.id, email: user.email, created_at: user.createdAt });
  });

  app.post("/api/auth/logout", requireAuth, async (request, response) => {
    const authRequest = request as AuthenticatedRequest;
    await store.revokeSession(authRequest.sessionId, authRequest.userId);
    return response.status(204).send();
  });

  app.delete("/api/account", requireAuth, async (request, response) => {
    const input = deleteAccountSchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    const user = await store.findUserById(userId);
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
      return response.status(401).json({ error: "Şifre hatalı." });
    }
    const objectKeys = await store.listObjectsForUser(userId);
    await Promise.all(objectKeys.map((objectKey) => imageService.delete(objectKey)));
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
    const objectKey = await imageService.saveUpload(request.file.buffer, extension, userId);
    await store.registerObject(objectKey, userId);
    response.json({ object_key: objectKey, upload_url: await imageService.publicUrl(objectKey) });
  });

  app.post("/api/images/remove-bg", requireAuth, async (request, response) => {
    const input = removeBgSchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    if (await dailyLimitReached(store, userId, config.AI_JOB_LIMIT_PER_DAY)) return response.status(429).json({ error: "Günlük yapay zekâ işlem sınırına ulaştınız.", code: "DAILY_AI_LIMIT" });
    if (!(await store.ownsObject(input.object_key, userId))) return response.status(404).json({ error: "Görsel bulunamadı." });
    const jobId = randomUUID();
    const now = new Date().toISOString();
    const job: ImageJob = {
      id: jobId, userId, objectKey: input.object_key, kind: "remove_background", status: "pending",
      attempts: 0, maxAttempts: 3, cancellationRequested: false, creditCost: 0, creditRefunded: false,
      createdAt: now, updatedAt: now
    };
    await store.saveJob(job);
    if (workerEnabled) jobWorker.wake();
    response.status(202).json({ job_id: jobId, status: "pending" });
  });

  app.post("/api/images/compose", requireAuth, async (request, response) => {
    const input = composeSchema.parse(request.body);
    const userId = (request as AuthenticatedRequest).userId;
    const creditCost = input.mode === "perspective" ? 3 : 1;
    if (await dailyLimitReached(store, userId, config.AI_JOB_LIMIT_PER_DAY)) return response.status(429).json({ error: "Günlük yapay zekâ işlem sınırına ulaştınız.", code: "DAILY_AI_LIMIT" });
    if ((await store.creditBalance(userId)) < creditCost) return response.status(402).json({ error: `Bu işlem için en az ${creditCost} kredi gerekiyor.`, code: "INSUFFICIENT_CREDITS" });
    if (!(await store.ownsObject(input.bg_removed_object_key, userId))) return response.status(404).json({ error: "Görsel bulunamadı." });
    if (!(await store.consumeCredits(userId, creditCost))) return response.status(402).json({ error: `Bu işlem için en az ${creditCost} kredi gerekiyor.`, code: "INSUFFICIENT_CREDITS" });
    const jobId = randomUUID();
    const now = new Date().toISOString();
    await store.saveJob({
      id: jobId, userId, objectKey: input.bg_removed_object_key, sceneId: input.scene_id,
      kind: "compose", status: "pending", attempts: 0, maxAttempts: 3,
      cancellationRequested: false, creditCost, creditRefunded: false, processingMode: input.mode,
      createdAt: now, updatedAt: now
    });
    if (workerEnabled) jobWorker.wake();
    response.status(202).json({ job_id: jobId, status: "pending", balance: await store.creditBalance(userId) });
  });

  app.get("/api/images/:jobId", requireAuth, async (request, response) => {
    const jobId = z.string().uuid().parse(request.params.jobId);
    const job = await store.getJob(jobId);
    const userId = (request as AuthenticatedRequest).userId;
    if (!job || job.userId !== userId) return response.status(404).json({ error: "Görsel işi bulunamadı." });
    const finalUrl = job.resultObjectKey ? await imageService.publicUrl(job.resultObjectKey) : job.finalUrl;
    const bgRemovedUrl = job.bgRemovedObjectKey ? await imageService.publicUrl(job.bgRemovedObjectKey) : undefined;
    response.json({
      id: job.id, kind: job.kind, status: job.status, attempts: job.attempts, max_attempts: job.maxAttempts,
      scene_id: job.sceneId, bg_removed_object_key: job.bgRemovedObjectKey, bg_removed_url: bgRemovedUrl,
      final_url: finalUrl, processing_mode: job.processingMode, quality_notice: job.qualityNotice,
      cancellation_requested: job.cancellationRequested, credit_refunded: job.creditRefunded,
      error: job.error, created_at: job.createdAt, updated_at: job.updatedAt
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

  app.post("/api/copy/generate", requireAuth, async (request, response) => {
    const input = copySchema.parse(request.body);
    response.json({ text: await copyService.generate(input.product_name, input.features) });
  });

  app.post("/api/iap/verify", requireAuth, (_request, response) => {
    response.status(501).json({ error: "App Store Server API anahtarları eklenmeden gerçek satın alma doğrulaması etkinleştirilemez.", code: "IAP_NOT_CONFIGURED" });
  });

  if (config.NODE_ENV !== "production") {
    app.post("/api/dev/credits", requireAuth, async (request, response) => {
      const amount = z.object({ amount: z.number().int().min(1).max(100) }).parse(request.body).amount;
      const userId = (request as AuthenticatedRequest).userId;
      response.json({ balance: await store.addCredits(userId, amount) });
    });
  }

  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    if (error instanceof z.ZodError) return response.status(400).json({ error: "Geçersiz istek.", details: error.issues });
    if (error instanceof BackgroundRemovalError) return response.status(error.statusCode).json({ error: error.message, code: error.code });
    if (error instanceof SceneGenerationError) return response.status(error.statusCode).json({ error: error.message, code: error.code });
    console.error(error);
    response.status(500).json({ error: config.NODE_ENV === "production" ? "Beklenmeyen sunucu hatası." : error instanceof Error ? error.message : "Beklenmeyen sunucu hatası." });
  });

  return { app, store, jobWorker };
}

async function dailyLimitReached(store: Store, userId: string, limit: number) {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  return (await store.countJobsSince(userId, start.toISOString())) >= limit;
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
