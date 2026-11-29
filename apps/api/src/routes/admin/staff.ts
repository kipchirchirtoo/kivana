import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { badRequest, notFound } from "../../utils/errors";
import { ok } from "../../utils/respond";
import { audit } from "../../services/audit";
import { endStaffSession } from "../../services/staff-session";

/** Staff access: who can use the POS (cashier) or the admin area (admin). Roles live in user_roles. */
export async function adminStaffRoutes(app: FastifyInstance) {
  const db = app.db.admin;

  app.get("/staff", async () => {
    const { data: roles, error } = await db.from("user_roles").select("user_id,role").in("role", ["admin", "cashier"]);
    if (error) throw error;
    const ids = [...new Set((roles ?? []).map((r) => r.user_id))];
    const { data: profiles } = ids.length ? await db.from("profiles").select("id,email,full_name,is_active").in("id", ids) : { data: [] as any[] };
    const { data: pins } = ids.length ? await db.from("staff_pins").select("user_id").in("user_id", ids) : { data: [] as any[] };
    const mfa = new Map<string, boolean>();
    for (const id of ids) {
      const { data } = await db.auth.admin.mfa.listFactors({ userId: id });
      mfa.set(id, !!data?.factors?.some((f) => f.factor_type === "totp" && f.status === "verified"));
    }
    return ok(ids.map((id) => {
      const p = (profiles ?? []).find((x: any) => x.id === id);
      return {
        userId: id, email: p?.email ?? null, fullName: p?.full_name ?? null, isActive: p?.is_active ?? true,
        roles: (roles ?? []).filter((r) => r.user_id === id).map((r) => r.role),
        twoStep: mfa.get(id) ?? false, hasPin: (pins ?? []).some((x: any) => x.user_id === id),
      };
    }));
  });

  /** Grants a role to someone who already has an account (they register on the storefront first). */
  app.post("/staff", async (req) => {
    const { email, role } = z.object({ email: z.string().email(), role: z.enum(["cashier", "admin"]) }).parse(req.body);
    const { data: profile } = await db.from("profiles").select("id,email").ilike("email", email.trim()).maybeSingle();
    if (!profile) throw notFound("No account with that email. Ask them to create an account first, then add them here.");
    const { error } = await db.from("user_roles").upsert({ user_id: profile.id, role }, { onConflict: "user_id,role" });
    if (error) throw error;
    await audit(req, "staff.grant", "user", profile.id, { role });
    return ok({ userId: profile.id, role });
  });

  /** Lost phone? Clears a staff member's authenticator and PIN so they can set both up again at next sign-in. */
  app.post("/staff/:userId/reset-security", async (req) => {
    const { userId } = z.object({ userId: z.string().uuid() }).parse(req.params);
    const { data } = await db.auth.admin.mfa.listFactors({ userId });
    for (const f of data?.factors ?? []) await db.auth.admin.mfa.deleteFactor({ id: f.id, userId });
    await db.from("staff_pins").delete().eq("user_id", userId);
    await endStaffSession(db, userId);
    await audit(req, "staff.reset_security", "user", userId);
    return ok({ reset: true });
  });

  app.delete("/staff/:userId/:role", async (req) => {
    const { userId, role } = z.object({ userId: z.string().uuid(), role: z.enum(["cashier", "admin"]) }).parse(req.params);
    if (userId === req.user!.id && role === "admin") throw badRequest("You can't remove your own administrator access.");
    const { error } = await db.from("user_roles").delete().eq("user_id", userId).eq("role", role);
    if (error) throw error;
    await audit(req, "staff.revoke", "user", userId, { role });
    return ok({ removed: true });
  });
}
