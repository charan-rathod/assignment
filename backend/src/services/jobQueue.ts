import { Queue } from 'bullmq';
import { v4 as uuidv4 } from 'uuid';

export interface GenerationJobPayload {
  integrationId: string;
  requestedBy: string;
}

export interface JobStatusInfo {
  jobId: string;
  backend: 'bullmq-redis' | 'in-process-queue';
  state: 'queued' | 'completed' | 'failed';
  queuedAt: string;
}

let bullQueue: Queue | null = null;
let redisAvailable = false;

export async function initJobQueue(): Promise<void> {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl || process.env.USE_IN_MEMORY_DB === 'true') {
    redisAvailable = false;
    return;
  }
  try {
    const parsed = new URL(redisUrl);
    bullQueue = new Queue('integration-generation', {
      connection: {
        host: parsed.hostname,
        port: Number(parsed.port || 6379),
        maxRetriesPerRequest: 1,
        connectTimeout: 1200,
      },
    });
    await bullQueue.waitUntilReady();
    redisAvailable = true;
  } catch {
    bullQueue = null;
    redisAvailable = false;
  }
}

export async function enqueueGenerationJob(
  payload: GenerationJobPayload,
  handler: () => Promise<void>
): Promise<JobStatusInfo> {
  const jobId = `job-${uuidv4().slice(0, 8)}`;
  if (redisAvailable && bullQueue) {
    try {
      await bullQueue.add('generate-integration', payload, { jobId });
      await handler();
      return {
        jobId,
        backend: 'bullmq-redis',
        state: 'completed',
        queuedAt: new Date().toISOString(),
      };
    } catch {
      // Fallback gracefully to in-process async execution
    }
  }

  await handler();
  return {
    jobId,
    backend: 'in-process-queue',
    state: 'completed',
    queuedAt: new Date().toISOString(),
  };
}
