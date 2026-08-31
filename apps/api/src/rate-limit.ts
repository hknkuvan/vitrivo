import type { NextFunction, Request, Response } from "express";

export function rateLimit(limit: number, windowMs = 60_000) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
  }, windowMs);
  cleanup.unref();

  return (request: Request, response: Response, next: NextFunction) => {
    const key = request.ip || request.socket.remoteAddress || "unknown";
    const now = Date.now();
    const current = buckets.get(key);
    const bucket = !current || current.resetAt <= now ? { count: 0, resetAt: now + windowMs } : current;
    bucket.count += 1;
    buckets.set(key, bucket);
    response.setHeader("RateLimit-Limit", limit);
    response.setHeader("RateLimit-Remaining", Math.max(0, limit - bucket.count));
    response.setHeader("RateLimit-Reset", Math.ceil(bucket.resetAt / 1_000));
    if (bucket.count > limit) return response.status(429).json({ error: "Çok fazla istek gönderildi. Lütfen biraz bekleyin.", code: "RATE_LIMITED" });
    next();
  };
}
