import type { NextFunction, Request, Response } from "express";

const REQUEST_LIMIT = 5;
const WINDOW_MS = 60_000;

interface RateLimitEntry {
  count: number;
  windowStartedAt: number;
}

const requestCounts = new Map<string, RateLimitEntry>();

function rateLimiter(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const clientId = request.ip ?? "unknown";
  const now = Date.now();
  const existingEntry = requestCounts.get(clientId);

  const currentEntry: RateLimitEntry =
    existingEntry === undefined ||
    now - existingEntry.windowStartedAt >= WINDOW_MS
      ? { count: 1, windowStartedAt: now }
      : {
          count: existingEntry.count + 1,
          windowStartedAt: existingEntry.windowStartedAt,
        };

  requestCounts.set(clientId, currentEntry);

  console.log(`Request count for ${clientId}: ${currentEntry.count}`);

  if (currentEntry.count > REQUEST_LIMIT) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil(
        (currentEntry.windowStartedAt + WINDOW_MS - now) / 1_000,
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
}

export { rateLimiter };
