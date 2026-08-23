import type { NextFunction, Request, RequestHandler, Response } from "express";
import { redisClient } from "../redis.js";

const REQUEST_LIMIT = 5;
const WINDOW_MS = 60_000;
const KEY_PREFIX = "rate-limit";

interface RateLimitResult {
  count: number;
  ttlSeconds: number;
}

interface RateLimitStore {
  increment(key: string, windowSeconds: number): Promise<RateLimitResult>;
}

interface RateLimiterOptions {
  requestLimit?: number;
  windowMs?: number;
  store?: RateLimitStore;
}

const redisRateLimitStore: RateLimitStore = {
  async increment(key, windowSeconds) {
    const [count, , ttlSeconds] = await redisClient
      .multi()
      .incr(key)
      .expire(key, windowSeconds, "NX")
      .ttl(key)
      .execTyped();

    return { count, ttlSeconds };
  },
};

function createRateLimiter({
  requestLimit = REQUEST_LIMIT,
  windowMs = WINDOW_MS,
  store = redisRateLimitStore,
}: RateLimiterOptions = {}): RequestHandler {
  const windowSeconds = Math.max(1, Math.ceil(windowMs / 1_000));

  return async function rateLimiter(
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const clientId = request.ip ?? "unknown";
      const key = `${KEY_PREFIX}:${clientId}`;
      const { count, ttlSeconds } = await store.increment(key, windowSeconds);

      console.log(`Request count for ${clientId}: ${count}`);

      if (count > requestLimit) {
        const retryAfterSeconds = Math.max(1, ttlSeconds);

        response.set("Retry-After", String(retryAfterSeconds));
        response.status(429).json({
          error: "Too many requests",
          retryAfterSeconds,
        });
        return;
      }

      next();
    } catch (error: unknown) {
      next(error);
    }
  };
}

const rateLimiter = createRateLimiter();

export { createRateLimiter, rateLimiter, redisRateLimitStore };
export type { RateLimiterOptions, RateLimitResult, RateLimitStore };
