/**
 * Example automation script – demonstrates how the `automation/runner` works.
 *
 * Run it:
 *   npm run automation           (headless – default)
 *   npm run automation:headed    (visible browser for debugging)
 *
 * Or directly with tsx:
 *   npx tsx automation/example.ts
 *
 * NOTE: When using `npx tsx`, environment variables must be set BEFORE `npx`:
 *   HEADLESS=false npx tsx automation/example.ts   ← works on most systems
 *
 * If the browser doesn't appear, use `npm run automation:headed` instead,
 * because `npm run` always passes env vars through the shell correctly.
 */

import { config } from "dotenv";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const _dirname = dirname(fileURLToPath(import.meta.url));

// Load .env so you can put HEADLESS=false in a file instead of the shell.
config({ path: resolve(_dirname, "..", ".env") });

import { runAutomation, type AutomationStep } from "../src/automation/runner.js";

const steps: AutomationStep[] = [
  {
    name: "Check page title",
    execute: async (page) => {
      const title = await page.title();
      console.log(`  → Page title: "${title}"`);
    },
  },
  {
    name: "Take a screenshot",
    execute: async (page) => {
      await page.screenshot({ path: "screenshots/example.png", fullPage: true });
      console.log("  → Screenshot saved to screenshots/example.png");
    },
  },
];

const result = await runAutomation({
  url: "https://playwright.dev",
  steps,
});

console.log("\nResult:", JSON.stringify(result, null, 2));
process.exit(result.success ? 0 : 1);
