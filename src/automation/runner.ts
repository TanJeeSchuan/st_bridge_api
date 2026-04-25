/**
 * Automation runner – executes Playwright-based browser automation tasks.
 *
 * This module uses Playwright's **library API** (not the test runner) to
 * launch browser instances, navigate pages, and perform automation steps.
 *
 * Usage:
 *   import { runAutomation } from "./runner.js";
 *   await runAutomation({ url: "http://localhost:8000", actions: [...] });
 */

import { chromium, type Browser, type Page, type BrowserContext } from "playwright";
import {
  getDefaultLaunchOptions,
  getDefaultContextOptions,
  isHeadless,
  keepOpenSecs,
} from "./browser.config.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Wait for `ms` milliseconds. */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AutomationStep {
  /** Human-readable label for logging. */
  name: string;
  /** Step handler.  Receives the active Page, may mutate it at will. */
  execute: (page: Page) => Promise<void>;
}

export interface AutomationJob {
  /** Target URL for the first navigation. */
  url: string;
  /** Ordered list of steps to run. */
  steps: AutomationStep[];
  /** Browser launch options (headless, viewport, …).  Merged with defaults. */
  launchOptions?: Parameters<typeof chromium.launch>[0];
}

export interface AutomationResult {
  success: boolean;
  job: string;
  durationMs: number;
  error?: string;
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

/**
 * Launch a Chromium instance and execute the given automation steps.
 *
 * @param job - Describes what to automate.
 * @returns A result summary with success/failure status and elapsed time.
 */
export async function runAutomation(job: AutomationJob): Promise<AutomationResult> {
  const start = performance.now();
  let browser: Browser | null = null;
  let context: BrowserContext | null = null;

  try {
    browser = await chromium.launch({
      ...getDefaultLaunchOptions(),
      ...job.launchOptions,
    });

    context = await browser.newContext({
      ...getDefaultContextOptions(),
    });

    const page = await context.newPage();
    console.info(`[automation] navigating to ${job.url}`);
    await page.goto(job.url, { waitUntil: "networkidle" });

    for (const step of job.steps) {
      console.info(`[automation] step: ${step.name}`);
      await step.execute(page);
    }

    // Keep the window alive so the user can inspect the page.
    const headless = isHeadless();
    const keepSecs = keepOpenSecs();
    if (!headless && keepSecs > 0) {
      console.info(`[automation] headed mode – keeping browser open for ${keepSecs}s (Ctrl+C to skip)`);
      await sleep(keepSecs * 1000);
    }

    const durationMs = Math.round(performance.now() - start);
    console.info(`[automation] completed in ${durationMs}ms`);

    return { success: true, job: job.url, durationMs };
  } catch (error) {
    const durationMs = Math.round(performance.now() - start);
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[automation] failed after ${durationMs}ms: ${message}`);
    return { success: false, job: job.url, durationMs, error: message };
  } finally {
    // Always clean up browser resources.
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
  }
}
