/**
 * Browser automation configuration.
 *
 * All values are **lazily evaluated** so that `dotenv.config()` (called by
 * the entry-point script before imports are resolved in ESM) has a chance to
 * load `.env` before the first access.
 *
 * Usage:
 *   import { getDefaultLaunchOptions } from "./browser.config.js";
 *   await runAutomation({ url, steps, launchOptions: getDefaultLaunchOptions() });
 */

import type { LaunchOptions, BrowserContextOptions } from "playwright";

/**
 * Whether the browser runs headless.
 * Set `HEADLESS=false` in your environment (or `.env` file) to open a visible
 * browser window (useful for debugging / rapid iteration).
 * Defaults to `true` (headless).
 */
export function isHeadless(): boolean {
  return process.env.HEADLESS !== "false";
}

/**
 * When running headed, keep the browser alive this many seconds after the
 * last automation step so you can inspect the page.
 * Default: 5 seconds.  Set `KEEP_OPEN_SECS=0` to close immediately.
 */
export function keepOpenSecs(): number {
  if (isHeadless()) return 0;
  return Math.max(0, parseInt(process.env.KEEP_OPEN_SECS ?? "5", 10));
}

/** Default options passed to `browserType.launch()`. */
export function getDefaultLaunchOptions(): LaunchOptions {
  const headless = isHeadless();
  return {
    headless,
    slowMo: headless ? 0 : 100,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
    ],
  };
}

/** Default options passed to `browser.newContext()`. */
export function getDefaultContextOptions(): BrowserContextOptions {
  return {
    viewport: { width: 1280, height: 720 },
    locale: "en-US",
    timezoneId: "UTC",
    deviceScaleFactor: 1,
  };
}
