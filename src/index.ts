import type { Server } from "node:http";
import { app } from "./app.js";
import { config } from "./config.js";
import { connectRedis, disconnectRedis } from "./redis.js";

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

async function startServer(): Promise<void> {
  await connectRedis();

  const server = app.listen(config.port, () => {
    console.log(
      `Dashboard BFF is running at http://localhost:${config.port}`,
    );
  });
  let isShuttingDown = false;

  async function shutDown(signal: NodeJS.Signals): Promise<void> {
    if (isShuttingDown) {
      return;
    }

    isShuttingDown = true;
    console.log(`Received ${signal}; shutting down`);

    try {
      await closeServer(server);
      await disconnectRedis();
    } catch (error: unknown) {
      console.error("Shutdown failed:", error);
      process.exitCode = 1;
    }
  }

  process.once("SIGINT", () => void shutDown("SIGINT"));
  process.once("SIGTERM", () => void shutDown("SIGTERM"));
}

void startServer().catch(async (error: unknown) => {
  console.error("Failed to start Dashboard BFF:", error);
  process.exitCode = 1;

  try {
    await disconnectRedis();
  } catch (disconnectError: unknown) {
    console.error("Failed to close Redis client:", disconnectError);
  }
});
