import { Router, type Request, type Response } from 'express';
import type { StoryRepository } from '../repositories/storyRepository.js';
import type { ChapterRepository } from '../repositories/chapterRepository.js';
import type { SceneRepository } from '../repositories/sceneRepository.js';
import type { SummaryRepository } from '../repositories/summaryRepository.js';
import type { JobRepository } from '../repositories/jobRepository.js';
import type { GenerationService } from '../services/generationService.js';
import type { JobQueue } from '../services/jobQueue.js';
import { isTerminalStage, type ProgressEvent } from '../services/progress.js';

const SSE_HEADERS = {
  'Content-Type': 'text/event-stream',
  'Cache-Control': 'no-cache',
  Connection: 'keep-alive',
  'X-Accel-Buffering': 'no',
};

export function createStoryRouter(
  stories: StoryRepository,
  chapters: ChapterRepository,
  scenes: SceneRepository,
  summaries: SummaryRepository,
  jobs: JobRepository,
  generation: GenerationService,
  queue: JobQueue
): Router {
  const router = Router();

  // GET /api/stories — list all
  router.get('/', async (_req: Request, res: Response) => {
    const list = await stories.list();
    res.json(list);
  });

  // POST /api/stories — create
  router.post('/', async (req: Request, res: Response) => {
    const { title, synopsis, genre, language } = req.body ?? {};
    if (!title) return res.status(400).json({ error: 'title required' });
    const story = await stories.create({ title, synopsis, genre, language });
    res.status(201).json(story);
  });

  // GET /api/stories/:id — get one
  router.get('/:id', async (req: Request, res: Response) => {
    const story = await stories.get(req.params.id);
    if (!story) return res.status(404).json({ error: 'not found' });
    res.json(story);
  });

  // PATCH /api/stories/:id — update
  router.patch('/:id', async (req: Request, res: Response) => {
    const story = await stories.update(req.params.id, req.body ?? {});
    if (!story) return res.status(404).json({ error: 'not found' });
    res.json(story);
  });

  // DELETE /api/stories/:id
  router.delete('/:id', async (req: Request, res: Response) => {
    await stories.delete(req.params.id);
    res.status(204).end();
  });

  // GET /api/stories/:id/chapters — list chapters
  router.get('/:id/chapters', async (req: Request, res: Response) => {
    const list = await chapters.listByStory(req.params.id);
    res.json(list);
  });

  // POST /api/stories/:id/chapters — create empty chapter
  router.post('/:id/chapters', async (req: Request, res: Response) => {
    const { title, summary } = req.body ?? {};
    const chapter = await chapters.create({ storyId: req.params.id, title, summary });
    res.status(201).json(chapter);
  });

  /**
   * POST /api/stories/:id/chapters/generate — đưa job vào queue (concurrency 1)
   * và stream tiến trình qua SSE. Job vẫn tiếp tục nếu client rớt mạng; muốn
   * dừng hẳn thì gọi POST /api/jobs/:id/cancel.
   */
  router.post('/:id/chapters/generate', async (req: Request, res: Response) => {
    const storyId = req.params.id;
    const { title, sceneCount } = req.body ?? {};

    const story = await stories.get(storyId);
    if (!story) return res.status(404).json({ error: 'not found' });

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

    // Client rớt mạng: không hủy job, chỉ ngừng gửi event.
    res.on('close', () => {
      closed = true;
      unsubscribe?.();
    });

    try {
      const job = await queue.enqueue({
        kind: 'generate_chapter',
        storyId,
        payload: { chapterTitle: title, sceneCount },
        run: (ctx) =>
          generation.runChapter({
            storyId,
            chapterTitle: typeof title === 'string' ? title : undefined,
            sceneCount: typeof sceneCount === 'number' ? sceneCount : undefined,
            jobId: ctx.jobId,
            signal: ctx.signal,
            onProgress: ctx.progress,
          }),
      });

      res.write(`event: job\ndata: ${JSON.stringify({ jobId: job.id })}\n\n`);

      const sub = queue.subscribe(job.id, writeEvent);
      if (!sub) {
        writeEvent({
          jobId: job.id,
          stage: 'error',
          message: 'Không theo dõi được job vừa tạo.',
          progress: 0,
        });
        return;
      }
      unsubscribe = sub.unsubscribe;

      // Replay event đã xảy ra trước khi kịp subscribe (tránh mất mốc 0%).
      for (const evt of sub.history) {
        writeEvent(evt);
        if (isTerminalStage(evt.stage)) {
          sub.unsubscribe();
          return;
        }
      }
    } catch (err: any) {
      writeEvent({
        jobId: '',
        stage: 'error',
        message: err?.message ?? String(err),
        progress: 0,
      });
    }
  });

  // GET /api/stories/:id/chapters/:chId — get chapter
  router.get('/:id/chapters/:chId', async (req: Request, res: Response) => {
    const chapter = await chapters.get(req.params.chId);
    if (!chapter) return res.status(404).json({ error: 'not found' });
    res.json(chapter);
  });

  // PATCH /api/stories/:id/chapters/:chId — update chapter
  router.patch('/:id/chapters/:chId', async (req: Request, res: Response) => {
    const chapter = await chapters.update(req.params.chId, req.body ?? {});
    if (!chapter) return res.status(404).json({ error: 'not found' });
    res.json(chapter);
  });

  // DELETE /api/stories/:id/chapters/:chId
  router.delete('/:id/chapters/:chId', async (req: Request, res: Response) => {
    await chapters.delete(req.params.chId);
    res.status(204).end();
  });

  // GET /api/stories/:id/chapters/:chId/scenes — list scenes
  router.get('/:id/chapters/:chId/scenes', async (req: Request, res: Response) => {
    const list = await scenes.listByChapter(req.params.chId);
    res.json(list);
  });

  // POST /api/stories/:id/chapters/:chId/summarize — summarize chapter (blocking, 1 job)
  router.post('/:id/chapters/:chId/summarize', async (req: Request, res: Response) => {
    if (queue.isBusy()) {
      return res.status(409).json({
        error: 'Đang có job generate chạy — chờ xong rồi tóm tắt để tránh tranh VRAM.',
      });
    }
    try {
      const text = await generation.summarizeChapter(req.params.chId);
      res.json({ summary: text });
    } catch (err: any) {
      res.status(500).json({ error: err?.message ?? String(err) });
    }
  });

  // GET /api/stories/:id/summaries — recent summaries
  router.get('/:id/summaries', async (req: Request, res: Response) => {
    const list = await summaries.listRecent(req.params.id);
    res.json(list);
  });

  // GET /api/stories/:id/jobs — list jobs
  router.get('/:id/jobs', async (req: Request, res: Response) => {
    const list = await jobs.listByStory(req.params.id);
    res.json(list);
  });

  return router;
}
