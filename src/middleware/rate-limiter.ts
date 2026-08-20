import type { NextFunction, Request, RequestHandler, Response } from "express";

const REQUEST_LIMIT = 5;
const WINDOW_MS = 60_000;

interface RateLimitEntry {
  count: number;
  windowStartedAt: number;
}

interface RateLimiterOptions {
  requestLimit?: number;
  windowMs?: number;
  now?: () => number;
}

function createRateLimiter({
  requestLimit = REQUEST_LIMIT,
  windowMs = WINDOW_MS,
  now = Date.now,
}: RateLimiterOptions = {}): RequestHandler {
  const requestCounts = new Map<string, RateLimitEntry>();

  return function rateLimiter(
    request: Request,
    response: Response,
    next: NextFunction,
  ): void {
    const clientId = request.ip ?? "unknown";
    const currentTime = now();
    const existingEntry = requestCounts.get(clientId);

    const currentEntry: RateLimitEntry =
      existingEntry === undefined ||
      currentTime - existingEntry.windowStartedAt >= windowMs
        ? { count: 1, windowStartedAt: currentTime }
        : {
            count: existingEntry.count + 1,
            windowStartedAt: existingEntry.windowStartedAt,
          };

    requestCounts.set(clientId, currentEntry);

    console.log(`Request count for ${clientId}: ${currentEntry.count}`);

    if (currentEntry.count > requestLimit) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(
          (currentEntry.windowStartedAt + windowMs - currentTime) / 1_000,
        ),
      );

      response.set("Retry-After", String(retryAfterSeconds));
      response.status(429).json({
        error: "Too many requests",
        retryAfterSeconds,
      });
      return;
    }

    next();
  };
}

const rateLimiter = createRateLimiter();

export { createRateLimiter, rateLimiter };
export type { RateLimiterOptions };
