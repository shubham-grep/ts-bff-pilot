import { existsSync } from "node:fs";

const envFilePath = ".env";

if (existsSync(envFilePath)) {
  process.loadEnvFile(envFilePath);
}

const config = {
  port: Number(process.env.PORT ?? 3000),
  redisUrl: process.env.REDIS_URL ?? "redis://127.0.0.1:6379",
};

export { config };
