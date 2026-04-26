import Fastify from 'fastify';
import { z } from 'zod';
import { Mutex } from 'async-mutex';
import { chromium, Page, Browser } from 'playwright';
import 'dotenv/config';

// --- 1. Global State & Locks ---
let page: Page;
let browser: Browser;
const stMutex = new Mutex(); // This prevents race conditions

const ST_URL = process.env.ST_URL ?? "http://localhost:8000";
const app = Fastify({ logger: true });

// --- 5. Boot Sequence ---
async function startServer() {
  try {
    app.log.info("Launching browser...");
    browser = await chromium.launch({
      headless: process.env.HEADLESS !== "false",
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    });

    page = await browser.newPage();
    await page.goto(ST_URL, { waitUntil: "networkidle" });
    app.log.info(`Browser hooked to ${ST_URL}`);

    // Only start listening for API requests AFTER the browser is ready
    await app.listen({ port: 3000, host: '0.0.0.0' });
    app.log.info("API is live on http://localhost:3000");

  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}