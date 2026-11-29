// Vercel service entrypoint (see ../../vercel.json). It must exist in the repo before the build runs.
// The real server is bundled into dist/server.mjs by `pnpm bundle` (the service's buildCommand);
// importing it starts the Fastify server exactly as `node dist/server.mjs` does.
import "./dist/server.mjs";
