import type { FastifyRequest } from "fastify";

export async function audit(req: FastifyRequest, action: string, entity: string, entityId?: string, metadata?: unknown) {
  const { error } = await req.server.db.admin.from("audit_logs").insert({
    actor_id: req.user?.id ?? null, action, entity, entity_id: entityId ?? null, metadata: metadata ?? null, ip: req.ip,
  });
  if (error) req.log.error({ err: error }, "audit log write failed");
}
