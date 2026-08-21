import { createClient } from "redis";
import { config } from "./config.js";

const redisClient = createClient({
  url: config.redisUrl,
});

redisClient.on("error", (error: unknown) => {
  console.error("Redis client error:", error);
});

async function connectRedis(): Promise<void> {
  if (!redisClient.isOpen) {
    await redisClient.connect();
  }

  await redisClient.ping();
  console.log("Connected to Redis");
}

async function disconnectRedis(): Promise<void> {
  if (redisClient.isOpen) {
    await redisClient.quit();
  }
}

export { connectRedis, disconnectRedis, redisClient };
