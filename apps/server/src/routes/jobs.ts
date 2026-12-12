/**
 * Jobs routes — xem trạng thái, theo dõi SSE (replay được) và hủy job.
 *
 *   GET  /api/jobs?limit=20
 *   GET  /api/jobs/:id
 *   GET  /api/jobs/:id/events   (SSE, replay history + live)
 *   POST /api/jobs/:id/cancel
 */
import { Router, type Request, type Response } from 'express';
import type { Job, JobRepository } from '../repositories/jobRepository.js';
import type { JobQueue } from '../services/jobQueue.js';
import {
  isTerminalStage,
  type JobStage,
  type ProgressEvent,
} from '../services/progress.js';

const SSE_HEADERS = {
  'Content-Type': 'text/event-stream',
  'Cache-Control': 'no-cache',
  Connection: 'keep-alive',
  'X-Accel-Buffering': 'no',
};

function jobToStage(job: Job): JobStage {
  switch (job.status) {
    case 'done':
      return 'done';
    case 'cancelled':
      return 'cancelled';
    case 'error':
      return 'error';
    case 'running':
      return 'scene';
    case 'queued':
      return 'queued';
    default:
      return 'error';
  }
}

/** Sự kiện tổng hợp từ row DB khi job không còn trong bộ nhớ queue. */
function jobToEvent(job: Job): ProgressEvent {
  return {
    jobId: job.id,
    stage: jobToStage(job),
    message: job.message || job.status,
    progress: job.progress,
    data: job.error ? { error: job.error } : undefined,
  };
}

export function createJobsRouter(jobs: JobRepository, queue: JobQueue): Router {
  const router = Router();

  router.get('/', async (req: Request, res: Response) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
    res.json(await jobs.listRecent(limit));
  });

  router.get('/:id', async (req: Request, res: Response) => {
    const job = await jobs.get(req.params.id);
    if (!job) return res.status(404).json({ error: 'not found' });
    res.json(job);
  });

  /** SSE theo dõi job; có thể gọi lại sau khi reload trang để xem tiếp. */
  router.get('/:id/events', async (req: Request, res: Response) => {
    const job = await jobs.get(req.params.id);
    if (!job) return res.status(404).json({ error: 'not found' });

    res.writeHead(200, SSE_HEADERS);
    res.write(':\n\n');

    let closed = false;
    let unsubscribe: (() => void) | null = null;
    const writeEvent = (evt: ProgressEvent) => {
      if (closed) return;
      res.write(`data: ${JSON.stringify(evt)}\n\n`);
      if (isTerminalStage(evt.stage)) {
        closed = true;
        res.end();
      }
    };

    res.on('close', () => {
      closed = true;
      unsubscribe?.();
    });

    const sub = queue.subscribe(job.id, writeEvent);
    if (!sub) {
      // Job đã kết thúc hoặc server đã restart — trả trạng thái cuối từ DB rồi đóng.
      writeEvent(jobToEvent(job));
      if (!closed) {
        closed = true;
        res.end();
      }
      return;
    }
    unsubscribe = sub.unsubscribe;

    for (const evt of sub.history) {
      writeEvent(evt);
      if (isTerminalStage(evt.stage)) {
        sub.unsubscribe();
        return;
      }
    }
  });

  /** Hủy job đang chạy hoặc đang chờ. */
  router.post('/:id/cancel', async (req: Request, res: Response) => {
    const job = await jobs.get(req.params.id);
    if (!job) return res.status(404).json({ error: 'not found' });

    if (isTerminalStage(jobToStage(job)) && job.status !== 'running') {
      return res.status(409).json({ error: `Job đã kết thúc (${job.status}).` });
    }

    const ok = queue.cancel(job.id);
    if (!ok) {
      return res.status(409).json({
        error: 'Job không còn trong queue (đã xong hoặc server vừa restart).',
      });
    }

    res.status(202).json({ ok: true, jobId: job.id, status: 'cancelling' });
  });

  return router;
}
