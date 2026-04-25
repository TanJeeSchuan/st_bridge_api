/**
 * st-bridge: HTTP/SSE Bridge Daemon for SillyTavern Browser Automation
 *
 * Entry point for the automation daemon.  This process:
 *   - Starts an HTTP server (Fastify) that accepts automation job requests.
 *   - Connects to Redis via BullMQ to queue and dispatch browser-automation tasks.
 *   - Launches Playwright browser instances to execute automation scripts
 *     (e.g., interacting with SillyTavern, scraping, or other web tasks).
 *
 * Usage:
 *   npm run build  &&  npm start
 *   npm run dev    (hot-reload with tsx watch)
 */

import { config } from "dotenv";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// Load environment variables from .env (if present)
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
config({ path: resolve(__dirname, "..", ".env") });

const { startServer } = await import("./src/index.js");

startServer().catch((err: unknown) => {
  console.error("Fatal error starting bridge daemon:", err);
  process.exit(1);
});
