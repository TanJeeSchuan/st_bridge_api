/**
 * src/index.ts – Direct Playwright bridge server.
 *
 * No queue, no job abstraction, no result wrapper.
 * A persistent Playwright browser stays open; HTTP handlers
 * call `page.evaluate()` directly.
 */

import Fastify from "fastify";
import { chromium, type Page } from "playwright";

import { STController } from "../automation/STController.js"
import { sendMessage, sendMessage_external } from '../automation/sillytavern.js' 
// ---------------------------------------------------------------------------
// Config (inlined – read from env directly)
// ---------------------------------------------------------------------------
const PORT = parseInt(process.env.PORT ?? "3000", 10);
const ST_URL = process.env.ST_URL ?? "http://localhost:8000";

// ---------------------------------------------------------------------------
// State – one persistent browser, one page
// ---------------------------------------------------------------------------
let page: Page;

let controller: STController;

const app = Fastify({ logger: true });

app.setErrorHandler((error, request, reply) => {
  app.log.error(error); // Good practice to log it
  const msg = error instanceof Error ? error.message : String(error);
  reply.status(500).send({ error: msg });
});

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

/** Send a message and return the character's raw reply. */
app.post<{ Body: { message?: string; characterId?: number } }>(
  "/chat",
  async (req, reply) => {
    const { message, characterId } = req.body;
    
    if (!message) {
      // 400 errors are client errors, so we still handle this manually
      return reply.status(400).send({ error: "message is required" });
    }

    // No try/catch needed! If this throws, the global handler catches it.
    await controller.selectCharacter(characterId);
    
    // Note: I changed "Hello" to `message` here so it actually uses the user's input
    const result = await controller.sendMessage(message); 

    return { reply: result };
  }
);

app.get<{ Querystring: { characterId?: number } }>(
  "/chat",
  async (req, reply) => {
    const { characterId } = req.query;
    const result = await controller.getChatHistoryForCharacter(characterId);
    return { reply: result };
  }
);

app.get(
  "/characters",
  async (req, reply) => {
    const result = await controller.getCharacters();
    return { reply: result }; 
  }
);

app.get("/health", async () => ({ status: "ok" }));

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

// 1. Launch persistent browser
const browser = await chromium.launch({
  headless: process.env.HEADLESS !== "false",
  args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
});
page = await context.newPage();
await page.goto(ST_URL, { waitUntil: "networkidle" });
console.log(`[bridge] browser ready at ${ST_URL}`);

controller = new STController(page);

// 2. Start HTTP server
try {
  await app.listen({ port: PORT, host: "0.0.0.0" });
  console.log(`[bridge] listening on http://0.0.0.0:${PORT}`);
} catch (err) {
  app.log.error(err);
  await browser.close();
  process.exit(1);
}
