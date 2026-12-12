import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { createClient } from './db/client.js';
import { SqliteClient } from './db/sqlite.js';
import { StoryRepository } from './repositories/storyRepository.js';
import { ChapterRepository } from './repositories/chapterRepository.js';
import { SceneRepository } from './repositories/sceneRepository.js';
import { SummaryRepository } from './repositories/summaryRepository.js';
import { JobRepository } from './repositories/jobRepository.js';
import { SettingsRepository } from './repositories/settingsRepository.js';
import { GenerationService } from './services/generationService.js';
import { JobQueue } from './services/jobQueue.js';
import { getLlmClient } from './services/llmClient.js';
import { createStoryRouter } from './routes/stories.js';
import { createSystemRouter } from './routes/system.js';
import { createJobsRouter } from './routes/jobs.js';

async function main() {
  // DB
  const db = await createClient();
  if (db instanceof SqliteClient) {
    db.initSchema();
  }

  // Repos
  const storyRepo = new StoryRepository(db);
  const chapterRepo = new ChapterRepository(db);
  const sceneRepo = new SceneRepository(db);
  const summaryRepo = new SummaryRepository(db);
  const jobRepo = new JobRepository(db);
  const settingsRepo = new SettingsRepository(db);

  // Job queue — 1 job/lần để bảo vệ VRAM 8GB.
  const queue = new JobQueue(jobRepo);
  const recovered = await queue.recoverInterrupted();
  if (recovered > 0) {
    console.warn(`[author] ${recovered} job dở dang được đánh dấu error sau restart.`);
  }

  // LLM client singleton — đồng bộ model active từ settings (BNS-05)
  const llm = getLlmClient();
  llm.attachSettings(settingsRepo);
  await llm.syncModel();

  // Services
  const generationService = new GenerationService(
    storyRepo,
    chapterRepo,
    sceneRepo,
    summaryRepo,
    jobRepo,
    settingsRepo,
    undefined,
    (fn) => db.transaction(fn)
  );

  // Express
  const app = express();
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json());

  // Health
  app.get('/api/health', async (_req, res) => {
    const llmClient = getLlmClient();
    const llmHealth = await llmClient.health();
    const storedModel = await settingsRepo.get('llm_model');
    const activeModel = llmHealth.ok ? await llmClient.activeModel() : config.llm.model;
    res.json({
      ok: true,
      db: config.db.driver,
      llm: {
        ...llmHealth,
        model: activeModel,
        activeModel: storedModel ?? llmClient.modelId,
        endpoint: config.llm.baseUrl,
        reasoningEffort: config.llm.reasoningEffort,
      },
      queue: {
        busy: queue.isBusy(),
        pending: queue.pendingCount(),
        activeJobId: queue.activeJobId(),
      },
      ts: new Date().toISOString(),
    });
  });

  // Stories routes
  app.use(
    '/api/stories',
    createStoryRouter(
      storyRepo,
      chapterRepo,
      sceneRepo,
      summaryRepo,
      jobRepo,
      generationService,
      queue
    )
  );
  // Jobs routes: xem / theo dõi / hủy job
  app.use('/api/jobs', createJobsRouter(jobRepo, queue));
  // System routes: xem/đổi/reload model
  app.use('/api/system', createSystemRouter(settingsRepo, queue));

  // Start
  const server = app.listen(config.port, () => {
    console.log(`[author] API server running at http://localhost:${config.port}`);
    console.log(`[author] DB driver: ${config.db.driver}`);
    console.log(`[author] LLM endpoint: ${config.llm.baseUrl}`);
    console.log(`[author] Job queue: 1 job/lần (cancel: POST /api/jobs/:id/cancel)`);
  });

  // Graceful shutdown — hủy job đang chạy, đóng DB.
  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[author] ${signal}: đang dừng server...`);
    server.close();
    await queue.shutdown();
    await db.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[author] Fatal:', err);
  process.exit(1);
});
