/**
 * Raw SillyTavern automation – self-contained Playwright script.
 *
 * No runner, no config module, no step abstraction.
 * Launches a browser, talks to ST via `page.evaluate()` and
 * `globalThis.SillyTavern.getContext()` directly.
 *
 * Usage:
 *   npx tsx automation/sillytavern.ts
 *   HEADLESS=false npx tsx automation/sillytavern.ts   # visible browser
 *
 * Environment:
 *   ST_URL      – SillyTavern frontend URL (default: http://localhost:8000)
 *   HEADLESS    – set to "false" for headed mode (default: true)
 */

import { chromium, Page } from "playwright";
// import 'dotenv/config';
// const ST_URL = process.env.ST_URL ?? "http://localhost:8000";

// // ---------------------------------------------------------------------------
// // 1. Launch browser
// // ---------------------------------------------------------------------------
// const browser = await chromium.launch({
//   headless: process.env.HEADLESS !== "false",
//   args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
// });

// // ---------------------------------------------------------------------------
// // 2. Navigate to SillyTavern
// // ---------------------------------------------------------------------------
// const page = await browser.newPage();
// await page.goto(ST_URL, { waitUntil: "networkidle" });
// console.log(`[st] loaded ${ST_URL}`);

// ---------------------------------------------------------------------------
// 3. Raw page.evaluate() – direct access to ST internals
// ---------------------------------------------------------------------------

/** Select a character and send a message, returning the character's reply. */
async function sendMessage(text: string, characterId?: number): Promise<string> {
  return page.evaluate(
    async ({ msg, charId }) => {
      const ctx = globalThis.SillyTavern.getContext();

      if (charId !== undefined) {
        await ctx.selectCharacterById(charId);
      }

      $("#send_textarea").val(msg);
      await ctx.generate("normal");
      return ctx.chat.at(-1).mes as string;
    },
    { msg: text, charId: characterId },
  );
}


async function sendMessage_external(page: Page, text: string, characterId?: number): Promise<string> {
  return page.evaluate(
    async ({ msg, charId }) => {
      const ctx = globalThis.SillyTavern.getContext();

      if (charId !== undefined) {
        await ctx.selectCharacterById(charId);
      }

      $("#send_textarea").val(msg);
      await ctx.generate("normal");
      return ctx.chat.at(-1).mes as string;
    },
    { msg: text, charId: characterId },
  );
}

export {sendMessage_external}

// Example: send a message
// const reply = await sendMessage("Hello! Who are you?", 1);
// console.log("ST reply:", reply);

// ---------------------------------------------------------------------------
// 4. Clean up
// ---------------------------------------------------------------------------
// await browser.close();
