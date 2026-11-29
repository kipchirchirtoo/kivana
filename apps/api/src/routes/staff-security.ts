import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "../plugins/auth";
import { AppError, badRequest } from "../utils/errors";
import { ok } from "../utils/respond";
import { hasPin, setPin, verifyPin } from "../services/pin";
import { endStaffSession, touchStaff } from "../services/staff-session";
import { audit } from "../services/audit";

/** Till PIN + activity heartbeat. All require a two-step-verified staff session. */
export async function staffSecurityRoutes(app: FastifyInstance) {
  const db = app.db.admin;
  const strict = { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } };

  /** Keeps the server-side idle timer alive while the person is actually using the screen. */
  app.post("/staff/heartbeat", { preHandler: app.requireStaff }, async () => ok({ alive: true }));

  /** Create a PIN, or change it (changing requires the current PIN). */
  app.post("/staff/pin", { ...strict, preHandler: app.requireStaff }, async (req) => {
    const { pin, currentPin } = z.object({ pin: z.string().max(6), currentPin: z.string().max(6).optional() }).parse(req.body);
    const uid = req.user!.id;
    if (await hasPin(db, uid)) {
      if (!currentPin) throw badRequest("Enter your current PIN to change it.");
      const r = await verifyPin(db, uid, currentPin);
      if (!r.ok) throw new AppError(401, "PIN_INVALID", r.locked ? "PIN locked. Please sign in again." : `Current PIN is wrong. ${r.attemptsLeft} attempts left.`);
    }
    await setPin(db, uid, pin);
    await audit(req, "staff.pin_set", "user", uid);
    return ok({ set: true });
  });

  /** Unlock the till screen. Five wrong tries lock the PIN for 15 minutes and end the session. */
  app.post("/staff/pin/verify", { ...strict, preHandler: app.requireStaff }, async (req, reply) => {
    const { pin } = z.object({ pin: z.string().max(6) }).parse(req.body);
    const uid = req.user!.id;
    const r = await verifyPin(db, uid, pin);
    if (r.ok) { await touchStaff(db, uid, true); return ok({ unlocked: true }); }
    if (r.locked) {
      const token = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : req.cookies?.[ACCESS_COOKIE];
      await endStaffSession(db, uid, token);
      reply.clearCookie(ACCESS_COOKIE, { path: "/" });
      reply.clearCookie(REFRESH_COOKIE, { path: "/" });
      await audit(req, "staff.pin_lockout", "user", uid);
      throw new AppError(423, "PIN_LOCKED", "Too many wrong PINs. You've been signed out. Sign in with your password to continue.");
    }
    throw new AppError(401, "PIN_INVALID", `Wrong PIN. ${r.attemptsLeft} ${r.attemptsLeft === 1 ? "attempt" : "attempts"} left.`, { attemptsLeft: r.attemptsLeft });
  });
}
