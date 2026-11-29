import type { FastifyInstance } from "fastify";
import { adminReportRoutes } from "./reports";
import { adminProductRoutes } from "./products";
import { adminOrderRoutes } from "./orders";
import { adminInventoryRoutes } from "./inventory";
import { adminCustomerRoutes } from "./customers";
import { adminStoreRoutes } from "./store";
import { adminStaffRoutes } from "./staff";

/** Every route under /api/admin requires an authenticated admin, verified server-side against user_roles. */
export async function adminRoutes(app: FastifyInstance) {
  await app.register(async (admin) => {
    admin.addHook("preHandler", admin.requireAdmin);
    await admin.register(adminReportRoutes);
    await admin.register(adminProductRoutes);
    await admin.register(adminOrderRoutes);
    await admin.register(adminInventoryRoutes);
    await admin.register(adminCustomerRoutes);
    await admin.register(adminStoreRoutes);
    await admin.register(adminStaffRoutes);
  }, { prefix: "/admin" });
}
