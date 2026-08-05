import express, { type Request, type Response } from "express";
import { rateLimiter } from "./middleware/rate-limiter.js";

const app = express();

app.use(express.json());

interface User {
  id: number;
  name: string;
  role: "learner" | "admin";
}

interface UserRouteParams {
  userId: string;
}

interface UsersQuery {
  role?: string;
}

interface CreateUserBody {
  name?: unknown;
  role?: unknown;
}

const users: User[] = [
  {
    id: 1,
    name: "Shubham",
    role: "learner",
  },
  {
    id: 2,
    name: "Admin User",
    role: "admin",
  },
];


app.get("/health", (_request: Request, response: Response) => {
  response.status(200).json({
    status: "ok",
    service: "dashboard-bff",
    timestamp: new Date().toISOString(),
  });
});

// putting middleware after /health so that /health is unrestricted - order of route handler placement matters in express

app.use("/api", rateLimiter);

app.get(
  "/api/users",
  (
    request: Request<Record<string, never>, unknown, unknown, UsersQuery>,
    response: Response,
  ) => {
    const { role } = request.query;

    if (role === undefined) {
      return response.status(200).json(users);
    }

    if (role !== "learner" && role !== "admin") {
      return response.status(400).json({
        error: "role must be either learner or admin",
      });
    }

    const filteredUsers = users.filter((user) => user.role === role);

    return response.status(200).json(filteredUsers);
  },
);

app.get(
  "/api/users/:userId",
  (request: Request<UserRouteParams>, response: Response) => {
    const userId = Number(request.params.userId);

    if (!Number.isInteger(userId)) {
      return response.status(400).json({
        error: "userId must be an integer",
      });
    }

    const user = users.find((candidate) => candidate.id === userId);

    if (!user) {
      return response.status(404).json({
        error: "User not found",
      });
    }

    return response.status(200).json(user);
  },
);


app.post(
  "/api/users",
  (
    request: Request<
      Record<string, never>,
      unknown,
      CreateUserBody | undefined,
      Record<string, never>
    >,
    response: Response,
  ) => {
    const { name, role } = request.body ?? {};

    if (typeof name !== "string" || name.trim().length === 0) {
      return response.status(400).json({
        error: "name must be a non-empty string",
      });
    }

    if (role !== "learner" && role !== "admin") {
      return response.status(400).json({
        error: "role must be either learner or admin",
      });
    }

    const id = (users.at(-1)?.id ?? 0) + 1;

    const user: User = {
      id,
      name: name.trim(),
      role,
    };

    users.push(user);

    return response.status(201).json(user);
  },
);

export { app };
