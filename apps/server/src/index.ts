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
import { GenerationService } from './services/generationService.js';
import { getLlmClient } from './services/llmClient.js';
import { createStoryRouter } from './routes/stories.js';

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

  // Services
  const generationService = new GenerationService(storyRepo, chapterRepo, sceneRepo, summaryRepo, jobRepo);

  // Express
  const app = express();
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json());

  // Health
  app.get('/api/health', async (_req, res) => {
    const llm = getLlmClient();
    const llmHealth = await llm.health();
    res.json({
      ok: true,
      db: config.db.driver,
      llm: llmHealth,
      ts: new Date().toISOString(),
    });
  });

  // Stories routes
  app.use('/api/stories', createStoryRouter(storyRepo, chapterRepo, sceneRepo, summaryRepo, jobRepo, generationService));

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
