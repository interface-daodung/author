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
import { getLlmClient } from './services/llmClient.js';
import { createStoryRouter } from './routes/stories.js';
import { createSystemRouter } from './routes/system.js';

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

  // LLM client singleton — đồng bộ model active từ settings (BNS-05)
  const llm = getLlmClient();
  llm.attachSettings(settingsRepo);
  await llm.syncModel();

  // Services
  const generationService = new GenerationService(storyRepo, chapterRepo, sceneRepo, summaryRepo, jobRepo, settingsRepo);

  // Express
  const app = express();
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json());

  // Health
  app.get('/api/health', async (_req, res) => {
    const llm = getLlmClient();
    const llmHealth = await llm.health();
    const storedModel = await settingsRepo.get('llm_model');
    const activeModel = llmHealth.ok ? await llm.activeModel() : config.llm.model;
    res.json({
      ok: true,
      db: config.db.driver,
      llm: {
        ...llmHealth,
        model: activeModel,
        activeModel: storedModel ?? llm.modelId,
        endpoint: config.llm.baseUrl,
        reasoningEffort: config.llm.reasoningEffort,
      },
      ts: new Date().toISOString(),
    });
  });

  // Stories routes
  app.use('/api/stories', createStoryRouter(storyRepo, chapterRepo, sceneRepo, summaryRepo, jobRepo, generationService));
  // System routes (BNS-05): xem/đổi model active
  app.use('/api/system', createSystemRouter(settingsRepo));

  // Start
  app.listen(config.port, () => {
    console.log(`[author] API server running at http://localhost:${config.port}`);
    console.log(`[author] DB driver: ${config.db.driver}`);
    console.log(`[author] LLM endpoint: ${config.llm.baseUrl}`);
  });
}

main().catch((err) => {
  console.error('[author] Fatal:', err);
  process.exit(1);
});
