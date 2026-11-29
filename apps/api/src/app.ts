import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import cookie from "@fastify/cookie";
import multipart from "@fastify/multipart";
import { ZodError } from "zod";
import type { Env } from "./env";
import { createDb, type Db } from "./plugins/supabase";
import { authPlugin } from "./plugins/auth";
import { AppError } from "./utils/errors";
import { MpesaClient } from "./services/mpesa";
import { CardClient } from "./services/card";
import { authRoutes } from "./routes/auth";
import { catalogRoutes } from "./routes/catalog";
import { publicRoutes } from "./routes/public";
import { checkoutRoutes } from "./routes/checkout";
import { paymentRoutes } from "./routes/payments";
import { customerRoutes } from "./routes/customers";
import { reviewRoutes } from "./routes/reviews";
import { adminRoutes } from "./routes/admin";
import { posRoutes } from "./routes/pos";
import { staffSecurityRoutes } from "./routes/staff-security";

declare module "fastify" {
  interface FastifyInstance { env: Env; db: Db; mpesa: MpesaClient; card: CardClient }
}

export async function buildApp(env: Env, overrides: Partial<{ db: Db; mpesa: MpesaClient; card: CardClient }> = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: env.NODE_ENV === "test" ? false : {
      level: "info",
      redact: ["req.headers.authorization", "req.headers.cookie"],
    },
    trustProxy: true,
    bodyLimit: 1_048_576,
  });

  app.decorate("env", env);
  app.decorate("db", overrides.db ?? createDb(env));
  app.decorate("mpesa", overrides.mpesa ?? new MpesaClient(env));
  app.decorate("card", overrides.card ?? new CardClient(env));

  await app.register(helmet, { contentSecurityPolicy: false }); // API serves JSON only
  await app.register(cors, {
    origin: env.WEB_ORIGIN.split(",").map((s) => s.trim()), credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
  });
  await app.register(cookie);
  await app.register(rateLimit, { global: true, max: 240, timeWindow: "1 minute" });
  await app.register(multipart, { limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
  await app.register(authPlugin);

  // Envelope: { data, meta? } on success (see utils/respond), { error: { code, message, details? } } on failure.
  app.setErrorHandler((err: any, req, reply) => {
    if (err instanceof ZodError) {
      return reply.status(400).send({ error: { code: "VALIDATION_ERROR", message: "Please check the highlighted fields.", details: err.flatten() } });
    }
    if (err instanceof AppError) {
      return reply.status(err.statusCode).send({ error: { code: err.code, message: err.message, details: err.details } });
    }
    if (err.statusCode === 429) return reply.status(429).send({ error: { code: "RATE_LIMITED", message: "Too many requests. Please slow down." } });
    if (err.statusCode && err.statusCode < 500) {
      return reply.status(err.statusCode).send({ error: { code: err.code ?? "BAD_REQUEST", message: err.message } });
    }
    // Postgres errors raised by our SQL functions carry a stable code/message prefix.
    if (typeof err.message === "string" && err.message.startsWith("OUT_OF_STOCK")) {
      return reply.status(409).send({ error: { code: "OUT_OF_STOCK", message: "An item in your cart just sold out. Please review your bag." } });
    }
    if (err.code === "P0003" || err.message?.startsWith?.("DISCOUNT_UNAVAILABLE")) {
      return reply.status(409).send({ error: { code: "DISCOUNT_UNAVAILABLE", message: "That discount code is no longer available." } });
    }
    req.log.error({ err }, "unhandled error");
    return reply.status(500).send({ error: { code: "INTERNAL", message: "Something went wrong on our side. Please try again." } });
  });
  app.setNotFoundHandler((_req, reply) => reply.status(404).send({ error: { code: "NOT_FOUND", message: "Route not found." } }));

  app.get("/health", async () => ({ data: { status: "ok", time: new Date().toISOString() } }));

  await app.register(async (api) => {
    await api.register(authRoutes);
    await api.register(catalogRoutes);
    await api.register(publicRoutes);
    await api.register(checkoutRoutes);
    await api.register(paymentRoutes);
    await api.register(customerRoutes);
    await api.register(reviewRoutes);
    await api.register(adminRoutes);
    await api.register(posRoutes);
    await api.register(staffSecurityRoutes);
  }, { prefix: "/api" });

  return app;
}
