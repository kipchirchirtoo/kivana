import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import fp from "fastify-plugin";
import { AppError, forbidden, unauthorized } from "../utils/errors";
import { endStaffSession, staffIdleExpired, touchStaff } from "../services/staff-session";

export interface AuthUser { id: string; email: string; isAdmin: boolean; isStaff: boolean; aal: "aal1" | "aal2" | null }

/** Reads the authenticator assurance level from a JWT payload. Only called after Supabase has validated the token. */
export function aalOf(token: string): "aal1" | "aal2" | null {
  try {
    const p = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"));
    return p.aal === "aal2" ? "aal2" : p.aal === "aal1" ? "aal1" : null;
  } catch { return null; }
}

declare module "fastify" {
  interface FastifyRequest { user: AuthUser | null; authVia: "bearer" | "cookie" | null }
  interface FastifyInstance {
    requireUser: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireAdmin: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireStaff: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export const ACCESS_COOKIE = "kv_at";
export const REFRESH_COOKIE = "kv_rt";

/** Resolves the caller from a Bearer token or httpOnly cookie by asking Supabase Auth, then loads the role from the DB. */
export const authPlugin = fp(async function authPlugin(app: FastifyInstance) {
  app.decorateRequest("user", null);
  app.decorateRequest("authVia", null);

  app.addHook("onRequest", async (req) => {
    const header = req.headers.authorization;
    let token: string | undefined;
    if (header?.startsWith("Bearer ")) { token = header.slice(7); req.authVia = "bearer"; }
    else if (req.cookies?.[ACCESS_COOKIE]) { token = req.cookies[ACCESS_COOKIE]; req.authVia = "cookie"; }
    if (!token) return;

    const { data, error } = await app.db.admin.auth.getUser(token);
    if (error || !data.user) return;
    const { data: roles } = await app.db.admin.from("user_roles").select("role").eq("user_id", data.user.id);
    const { data: profile } = await app.db.admin.from("profiles").select("is_active").eq("id", data.user.id).maybeSingle();
    if (profile && profile.is_active === false) return; // suspended accounts are treated as signed out
    const isAdmin = !!roles?.some((r) => r.role === "admin");
    req.user = { id: data.user.id, email: data.user.email ?? "", isAdmin, isStaff: isAdmin || !!roles?.some((r) => r.role === "cashier"), aal: aalOf(token) };
  });

  // CSRF defence for cookie-authenticated writes: SameSite=Lax cookies + a strict Origin check.
  app.addHook("preHandler", async (req) => {
    if (req.authVia !== "cookie" || ["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
    const origin = req.headers.origin;
    const allowed = app.env.WEB_ORIGIN.split(",").map((s) => s.trim());
    if (!origin || !allowed.includes(origin)) throw forbidden("Cross-site request blocked.");
  });

  app.decorate("requireUser", async (req: FastifyRequest) => { if (!req.user) throw unauthorized(); });
  /**
   * Back-office gate: signed in, right role, two-step verified (aal2) and not idle. Idle sessions are
   * ended server-side, so closing the laptop lid on an open admin tab can't leave a live session behind.
   */
  const assertStaffSession = async (req: FastifyRequest, reply: FastifyReply) => {
    const u = req.user!;
    if (app.env.REQUIRE_STAFF_MFA && u.aal !== "aal2") throw new AppError(403, "MFA_REQUIRED", "Two-step verification is required for staff accounts.");
    if (await staffIdleExpired(app.db.admin, u.id, app.env.STAFF_IDLE_MINUTES)) {
      const token = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : req.cookies?.[ACCESS_COOKIE];
      await endStaffSession(app.db.admin, u.id, token);
      reply.clearCookie(ACCESS_COOKIE, { path: "/" });
      reply.clearCookie(REFRESH_COOKIE, { path: "/" });
      throw new AppError(401, "SESSION_EXPIRED", "You were signed out after a period of inactivity. Please sign in again.");
    }
    await touchStaff(app.db.admin, u.id);
  };
  app.decorate("requireAdmin", async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.user) throw unauthorized();
    if (!req.user.isAdmin) throw forbidden("Administrator access required.");
    await assertStaffSession(req, reply);
  });
  /** Admins and cashiers: the in-store POS. */
  app.decorate("requireStaff", async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.user) throw unauthorized();
    if (!req.user.isStaff) throw forbidden("Staff access required.");
    await assertStaffSession(req, reply);
  });
});
