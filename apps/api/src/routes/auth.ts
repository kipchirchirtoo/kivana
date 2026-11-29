import type { FastifyInstance, FastifyReply } from "fastify";
import { forgotPasswordSchema, loginSchema, registerSchema, updatePasswordSchema } from "@kivana/shared";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "../plugins/auth";
import { z } from "zod";
import { AppError, badRequest, forbidden, unauthorized } from "../utils/errors";
import { aalOf } from "../plugins/auth";
import { hasPin } from "../services/pin";
import { endStaffSession, staffIdleExpired, touchStaff } from "../services/staff-session";
import { ok } from "../utils/respond";

const strict = { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } };

export async function authRoutes(app: FastifyInstance) {
  const setSession = (reply: FastifyReply, s: { access_token: string; refresh_token: string; expires_in: number }) => {
    const base = { httpOnly: true, sameSite: "lax" as const, secure: app.env.COOKIE_SECURE, path: "/" };
    reply.setCookie(ACCESS_COOKIE, s.access_token, { ...base, maxAge: s.expires_in });
    reply.setCookie(REFRESH_COOKIE, s.refresh_token, { ...base, maxAge: 60 * 60 * 24 * 30 });
  };
  const clear = (reply: FastifyReply) => {
    reply.clearCookie(ACCESS_COOKIE, { path: "/" });
    reply.clearCookie(REFRESH_COOKIE, { path: "/" });
  };

  /** Role + two-step status for a user. Staff = admin or cashier. */
  const staffInfo = async (userId: string) => {
    const { data: roles } = await app.db.admin.from("user_roles").select("role").eq("user_id", userId);
    const isAdmin = !!roles?.some((r) => r.role === "admin");
    const isStaff = isAdmin || !!roles?.some((r) => r.role === "cashier");
    let enrolled = false;
    if (isStaff) {
      const { data } = await app.db.admin.auth.admin.mfa.listFactors({ userId });
      enrolled = !!data?.factors?.some((f) => f.factor_type === "totp" && f.status === "verified");
    }
    return { isAdmin, isStaff, enrolled };
  };

  /** A Supabase client acting as the signed-in user (needed for the user-scoped MFA calls). */
  const userClient = async (req: import("fastify").FastifyRequest) => {
    const at = req.cookies?.[ACCESS_COOKIE], rt = req.cookies?.[REFRESH_COOKIE];
    if (!at || !rt) throw unauthorized();
    const c = app.db.anon();
    const { error } = await c.auth.setSession({ access_token: at, refresh_token: rt });
    if (error) throw unauthorized();
    return c;
  };

  app.post("/auth/register", strict, async (req, reply) => {
    const body = registerSchema.parse(req.body);
    const { data, error } = await app.db.anon().auth.signUp({
      email: body.email, password: body.password, options: { data: { full_name: body.fullName, phone: body.phone ?? null } },
    });
    if (error) throw badRequest(error.message);
    if (data.session) setSession(reply, data.session);
    return ok({ needsEmailConfirmation: !data.session, user: data.user ? { id: data.user.id, email: data.user.email } : null });
  });

  app.post("/auth/login", strict, async (req, reply) => {
    const body = loginSchema.parse(req.body);
    const { data, error } = await app.db.anon().auth.signInWithPassword(body);
    if (error?.message && /api key|apikey/i.test(error.message)) throw new AppError(503, "AUTH_NOT_CONFIGURED", "Sign-in is not configured on the server yet (invalid Supabase API key).");
    if (error || !data.session) throw unauthorized("Incorrect email or password.");
    setSession(reply, data.session);
    const s = await staffInfo(data.user.id);
    if (s.isStaff) await touchStaff(app.db.admin, data.user.id, true);
    return ok({
      user: { id: data.user.id, email: data.user.email, isAdmin: s.isAdmin, isStaff: s.isStaff, aal: aalOf(data.session.access_token) },
      mfa: s.isStaff ? { required: app.env.REQUIRE_STAFF_MFA, enrolled: s.enrolled } : null,
    });
  });

  app.post("/auth/refresh", strict, async (req, reply) => {
    const rt = req.cookies?.[REFRESH_COOKIE];
    if (!rt) throw unauthorized();
    const { data, error } = await app.db.anon().auth.refreshSession({ refresh_token: rt });
    if (error || !data.session) { clear(reply); throw unauthorized("Your session has expired."); }
    const s = await staffInfo(data.session.user.id);
    if (s.isStaff && (await staffIdleExpired(app.db.admin, data.session.user.id, app.env.STAFF_IDLE_MINUTES))) {
      await endStaffSession(app.db.admin, data.session.user.id, data.session.access_token);
      clear(reply);
      throw new AppError(401, "SESSION_EXPIRED", "You were signed out after a period of inactivity. Please sign in again.");
    }
    setSession(reply, data.session);
    return ok({ refreshed: true });
  });

  app.post("/auth/logout", async (req, reply) => {
    const token = req.cookies?.[ACCESS_COOKIE];
    if (token) await app.db.admin.auth.admin.signOut(token).catch(() => undefined);
    clear(reply);
    return ok({ loggedOut: true });
  });

  app.get("/auth/me", async (req) => {
    if (!req.user) return ok({ user: null });
    const { data: profile } = await app.db.admin.from("profiles").select("full_name,phone").eq("id", req.user.id).maybeSingle();
    const staff = req.user.isStaff ? await staffInfo(req.user.id) : null;
    return ok({
      user: {
        ...req.user, fullName: profile?.full_name ?? null, phone: profile?.phone ?? null,
        mfaRequired: !!staff && app.env.REQUIRE_STAFF_MFA, mfaEnrolled: staff?.enrolled ?? false,
        hasPin: staff ? await hasPin(app.db.admin, req.user.id) : false, idleMinutes: staff ? app.env.STAFF_IDLE_MINUTES : null,
      },
    });
  });

  /** Step 1 of two-step setup (staff only): create a TOTP factor and return the QR code + secret. */
  app.post("/auth/mfa/enroll", { ...strict, preHandler: app.requireUser }, async (req) => {
    const s = await staffInfo(req.user!.id);
    if (!s.isStaff) throw forbidden("Two-step verification setup is for staff accounts.");
    const c = await userClient(req);
    const { data: list } = await c.auth.mfa.listFactors();
    for (const f of list?.all ?? []) if (f.factor_type === "totp" && f.status === "unverified") await c.auth.mfa.unenroll({ factorId: f.id });
    if (list?.totp?.length) throw badRequest("Two-step verification is already set up on this account.");
    const { data, error } = await c.auth.mfa.enroll({ factorType: "totp", issuer: "Kivana Care", friendlyName: `Kivana ${new Date().toISOString().slice(0, 10)}` });
    if (error || !data) throw badRequest(error?.message ?? "Could not start two-step setup.");
    return ok({ factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
  });

  /** Verifies a 6-digit code. Completes setup (first time) or the sign-in challenge (every time) and upgrades the session to aal2. */
  app.post("/auth/mfa/verify", { ...strict, preHandler: app.requireUser }, async (req, reply) => {
    const { code, factorId } = z.object({ code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code."), factorId: z.string().uuid().optional() }).parse(req.body);
    const s = await staffInfo(req.user!.id);
    if (!s.isStaff) throw forbidden();
    const c = await userClient(req);
    let id = factorId;
    if (!id) {
      const { data: list } = await c.auth.mfa.listFactors();
      id = list?.totp?.[0]?.id;
    }
    if (!id) throw badRequest("Set up two-step verification first.");
    const { data, error } = await c.auth.mfa.challengeAndVerify({ factorId: id, code });
    if (error || !data) throw new AppError(401, "INVALID_CODE", "That code isn't right or has expired. Check your authenticator app and try again.");
    setSession(reply, data);
    await touchStaff(app.db.admin, req.user!.id, true);
    return ok({ verified: true, aal: aalOf(data.access_token) });
  });

  app.post("/auth/forgot-password", strict, async (req) => {
    const { email } = forgotPasswordSchema.parse(req.body);
    const redirectTo = `${app.env.WEB_ORIGIN.split(",")[0].trim()}/account/reset-password`;
    await app.db.anon().auth.resetPasswordForEmail(email, { redirectTo });
    return ok({ sent: true }); // never reveal whether the address exists
  });

  // Used both for logged-in password changes and the recovery-link flow (Bearer = recovery access token).
  app.post("/auth/update-password", { ...strict, preHandler: app.requireUser }, async (req) => {
    const { password } = updatePasswordSchema.parse(req.body);
    const { error } = await app.db.admin.auth.admin.updateUserById(req.user!.id, { password });
    if (error) throw badRequest(error.message);
    return ok({ updated: true });
  });
}
