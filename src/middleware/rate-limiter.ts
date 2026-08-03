import type { NextFunction, Request, Response } from "express";

function rateLimiter(
  request: Request,
  _response: Response,
  next: NextFunction,
): void {
  console.log(`Rate limiter received a request from ${request.ip}`);

  next();
}

export { rateLimiter };
