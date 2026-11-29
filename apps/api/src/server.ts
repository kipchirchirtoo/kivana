import { loadEnv } from "./env";
import { buildApp } from "./app";

const env = loadEnv();
const app = await buildApp(env);

try {
  await app.listen({ port: env.PORT, host: "0.0.0.0" });
  app.log.info(`M-PESA ${app.mpesa.configured ? "configured" : "NOT configured"} · Card ${app.card.configured ? "configured" : "NOT configured"}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
