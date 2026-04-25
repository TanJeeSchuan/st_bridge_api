/**
 * src/index.ts – Fastify HTTP server that accepts automation job requests.
 *
 * This is the core daemon that:
 *   - Listens for HTTP requests to enqueue browser-automation jobs.
 *   - Dispatches jobs to BullMQ for queue-based execution.
 *   - Reports job status back to callers.
 */

import Fastify from "fastify";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { runAutomation, type AutomationJob } from "./automation/runner.js";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PORT = parseInt(process.env.PORT ?? "3000", 10);
const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";
const QUEUE_NAME = "st-bridge-automation";

// ---------------------------------------------------------------------------
// Redis / BullMQ setup
// ---------------------------------------------------------------------------

const connection = new Redis(REDIS_URL, { maxRetriesPerRequest: null });

const automationQueue = new Queue<AutomationJob>(QUEUE_NAME, { connection });

new Worker<AutomationJob>(
  QUEUE_NAME,
  async (job) => {
    console.info(`[worker] processing job ${job.id}`);
    const result = await runAutomation(job.data);
    console.info(`[worker] job ${job.id} finished: ${result.success}`);
    return result;
  },
  { connection },
);

// ---------------------------------------------------------------------------
// Server
// ---------------------------------------------------------------------------

const app = Fastify({ logger: true });

/** Request body for enqueuing an automation job. */
interface EnqueueBody {
  url: string;
}

app.post<{ Body: EnqueueBody }>("/automation", async (req, reply) => {
  const { url } = req.body;
  if (!url) {
    return reply.status(400).send({ error: "Missing required field: url" });
  }

  // Simple example: navigate to URL and take a screenshot.
  const job = await automationQueue.add("browser-task", {
    url,
    steps: [
      {
        name: "capture-screenshot",
        execute: async (page) => {
          await page.screenshot({ path: `screenshots/${Date.now()}.png`, fullPage: true });
        },
      },
    ],
  });

  return reply.status(202).send({ jobId: job.id });
});

app.get("/health", async () => ({ status: "ok" }));

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

export async function startServer(): Promise<void> {
  try {
    await app.listen({ port: PORT, host: "0.0.0.0" });
    console.log(`[bridge] daemon listening on http://0.0.0.0:${PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}
