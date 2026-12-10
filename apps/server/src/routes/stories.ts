import { Router, type Request, type Response } from 'express';
import type { StoryRepository } from '../repositories/storyRepository.js';
import type { ChapterRepository } from '../repositories/chapterRepository.js';
import type { SceneRepository } from '../repositories/sceneRepository.js';
import type { SummaryRepository } from '../repositories/summaryRepository.js';
import type { JobRepository } from '../repositories/jobRepository.js';
import type { GenerationService } from '../services/generationService.js';
import type { ProgressEvent } from '../services/generationService.js';

export function createStoryRouter(
  stories: StoryRepository,
  chapters: ChapterRepository,
  scenes: SceneRepository,
  summaries: SummaryRepository,
  jobs: JobRepository,
  generation: GenerationService
): Router {
  const router = Router();

  // GET /api/stories — list all
  router.get('/', async (_req: Request, res: Response) => {
    const list = await stories.list();
    res.json(list);
  });

  // POST /api/stories — create
  router.post('/', async (req: Request, res: Response) => {
    const { title, synopsis, genre, language } = req.body;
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
    const story = await stories.update(req.params.id, req.body);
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
    const { title, summary } = req.body;
    const chapter = await chapters.create({ storyId: req.params.id, title, summary });
    res.status(201).json(chapter);
  });

  // POST /api/stories/:id/chapters/generate — AI generation (SSE stream)
  router.post('/:id/chapters/generate', async (req: Request, res: Response) => {
    const storyId = req.params.id;
    const { title, sceneCount } = req.body;

    // Set SSE headers
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(':\n\n'); // SSE comment to flush headers

    const onProgress = (evt: ProgressEvent) => {
      res.write(`data: ${JSON.stringify(evt)}\n\n`);
    };

    try {
      await generation.generateChapter({ storyId, chapterTitle: title, sceneCount, onProgress });
    } catch (err: any) {
      res.write(`data: ${JSON.stringify({ stage: 'error', message: err.message, progress: 0 })}\n\n`);
    }
    res.end();
  });

  // GET /api/stories/:id/chapters/:chId — get chapter
  router.get('/:id/chapters/:chId', async (req: Request, res: Response) => {
    const chapter = await chapters.get(req.params.chId);
    if (!chapter) return res.status(404).json({ error: 'not found' });
    res.json(chapter);
  });

  // PATCH /api/stories/:id/chapters/:chId — update chapter
  router.patch('/:id/chapters/:chId', async (req: Request, res: Response) => {
    const chapter = await chapters.update(req.params.chId, req.body);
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

  // POST /api/stories/:id/chapters/:chId/summarize — summarize chapter
  router.post('/:id/chapters/:chId/summarize', async (req: Request, res: Response) => {
    try {
      const text = await generation.summarizeChapter(req.params.chId);
      res.json({ summary: text });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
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
