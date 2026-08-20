import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";
import type { Server } from "node:http";
import type { Express } from "express";
import { createApp } from "../src/app.js";
import { createRateLimiter } from "../src/middleware/rate-limiter.js";

function startServer(app: Express): Promise<{ baseUrl: string; server: Server }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const address = server.address() as AddressInfo;
      resolve({
        baseUrl: `http://127.0.0.1:${address.port}`,
        server,
      });
    });

    server.on("error", reject);
  });
}

function stopServer(server: Server): Promise<void> {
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

describe("user API", () => {
  let baseUrl: string;
  let server: Server;

  before(async () => {
    const startedServer = await startServer(
      createApp({
        apiRateLimiter: createRateLimiter({ requestLimit: 100 }),
      }),
    );
    baseUrl = startedServer.baseUrl;
    server = startedServer.server;
  });

  after(async () => {
    await stopServer(server);
  });

  test("reports that the service is healthy", async () => {
    const response = await fetch(`${baseUrl}/health`);
    const body = (await response.json()) as Record<string, unknown>;

    assert.equal(response.status, 200);
    assert.equal(body.status, "ok");
    assert.equal(body.service, "dashboard-bff");
    assert.equal(typeof body.timestamp, "string");
  });

  test("filters users by role", async () => {
    const response = await fetch(`${baseUrl}/api/users?role=admin`);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), [
      { id: 2, name: "Admin User", role: "admin" },
    ]);
  });

  test("rejects an invalid role filter", async () => {
    const response = await fetch(`${baseUrl}/api/users?role=owner`);

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
      error: "role must be either learner or admin",
    });
  });

  test("gets a user by ID and reports a missing user", async () => {
    const foundResponse = await fetch(`${baseUrl}/api/users/1`);
    const missingResponse = await fetch(`${baseUrl}/api/users/999`);

    assert.equal(foundResponse.status, 200);
    assert.deepEqual(await foundResponse.json(), {
      id: 1,
      name: "Shubham",
      role: "learner",
    });
    assert.equal(missingResponse.status, 404);
    assert.deepEqual(await missingResponse.json(), { error: "User not found" });
  });

  test("creates a user after validating the request body", async () => {
    const invalidResponse = await fetch(`${baseUrl}/api/users`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "", role: "learner" }),
    });
    const createdResponse = await fetch(`${baseUrl}/api/users`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "  New Learner  ", role: "learner" }),
    });

    assert.equal(invalidResponse.status, 400);
    assert.deepEqual(await invalidResponse.json(), {
      error: "name must be a non-empty string",
    });
    assert.equal(createdResponse.status, 201);
    assert.deepEqual(await createdResponse.json(), {
      id: 3,
      name: "New Learner",
      role: "learner",
    });
  });
});

describe("rate limiting", () => {
  test("allows five API requests, then returns 429 with Retry-After", async () => {
    const serverState = await startServer(
      createApp({
        apiRateLimiter: createRateLimiter({ now: () => 0 }),
      }),
    );

    try {
      for (let requestNumber = 1; requestNumber <= 5; requestNumber += 1) {
        const response = await fetch(`${serverState.baseUrl}/api/users`);
        assert.equal(response.status, 200, `request ${requestNumber}`);
      }

      const blockedResponse = await fetch(`${serverState.baseUrl}/api/users`);

      assert.equal(blockedResponse.status, 429);
      assert.equal(blockedResponse.headers.get("retry-after"), "60");
      assert.deepEqual(await blockedResponse.json(), {
        error: "Too many requests",
        retryAfterSeconds: 60,
      });
    } finally {
      await stopServer(serverState.server);
    }
  });

  test("does not count health checks toward the API limit", async () => {
    const serverState = await startServer(
      createApp({
        apiRateLimiter: createRateLimiter({
          requestLimit: 1,
          now: () => 0,
        }),
      }),
    );

    try {
      for (let requestNumber = 1; requestNumber <= 3; requestNumber += 1) {
        const response = await fetch(`${serverState.baseUrl}/health`);
        assert.equal(response.status, 200);
      }

      const apiResponse = await fetch(`${serverState.baseUrl}/api/users`);
      assert.equal(apiResponse.status, 200);
    } finally {
      await stopServer(serverState.server);
    }
  });

  test("allows requests again after the fixed window expires", async () => {
    let currentTime = 0;
    const serverState = await startServer(
      createApp({
        apiRateLimiter: createRateLimiter({
          requestLimit: 1,
          windowMs: 1_000,
          now: () => currentTime,
        }),
      }),
    );

    try {
      const firstResponse = await fetch(`${serverState.baseUrl}/api/users`);
      const blockedResponse = await fetch(`${serverState.baseUrl}/api/users`);

      assert.equal(firstResponse.status, 200);
      assert.equal(blockedResponse.status, 429);

      currentTime = 1_000;
      const resetResponse = await fetch(`${serverState.baseUrl}/api/users`);
      assert.equal(resetResponse.status, 200);
    } finally {
      await stopServer(serverState.server);
    }
  });
});
