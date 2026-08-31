import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import type { AppConfig } from "./config.js";
import type { Store } from "./store.js";

export type AuthenticatedRequest = Request & { userId: string; sessionId: string };

export function signAccessToken(userId: string, sessionId: string, config: AppConfig) {
  return jwt.sign({ sub: userId, sid: sessionId }, config.JWT_SECRET, { expiresIn: "30d" });
}

export function authMiddleware(config: AppConfig, store: Store) {
  return async (request: Request, response: Response, next: NextFunction) => {
    const token = request.header("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) {
      response.status(401).json({ error: "Oturum açmanız gerekiyor." });
      return;
    }

    try {
      const payload = jwt.verify(token, config.JWT_SECRET);
      if (typeof payload === "string" || typeof payload.sub !== "string" || typeof payload.sid !== "string") throw new Error("invalid token");
      if (!(await store.isSessionActive(payload.sid, payload.sub))) throw new Error("inactive session");
      (request as AuthenticatedRequest).userId = payload.sub;
      (request as AuthenticatedRequest).sessionId = payload.sid;
      next();
    } catch {
      response.status(401).json({ error: "Oturum süresi geçersiz veya dolmuş." });
    }
  };
}
