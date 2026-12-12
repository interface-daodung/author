import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { StoryRepository } from '../repositories/storyRepository.js';
import type { ChapterRepository } from '../repositories/chapterRepository.js';
import type { SceneRepository } from '../repositories/sceneRepository.js';
import type { SummaryRepository } from '../repositories/summaryRepository.js';
import type { JobRepository } from '../repositories/jobRepository.js';
import { GenerationService, type LlmLike } from './generationService.js';
import type { ProgressEvent } from './progress.js';

const OUTLINE = JSON.stringify({
  title: 'Chương thử',
  scenes: [{ goal: 'Mở đầu' }, { goal: 'Cao trào' }],
});

/** LLM giả — không gọi mạng, không cần model thật. */
function fakeLlm(overrides?: Partial<LlmLike>): LlmLike {
  return {
    modelId: 'fake-model',
    async generate(opts) {
      const system = opts.messages[0]?.content ?? '';
      if (system.includes('biên tập viên và kiến trúc sư')) return OUTLINE;
      if (system.includes('tiểu thuyết gia')) return 'Trời mưa. Nhân vật bước đi.';
      return 'Nhân vật bước đi trong mưa.';
    },
    ...overrides,
  };
}

interface Fixtures {
  service: GenerationService;
  createdChapters: string[];
  deletedChapters: string[];
  createdScenes: string[];
}

function makeFixtures(llm: LlmLike = fakeLlm(), failFinalUpdate = false): Fixtures {
  let chapterSeq = 0;
  const createdChapters: string[] = [];
  const deletedChapters: string[] = [];
  const createdScenes: string[] = [];

  const story = {
    id: 'story-1',
    title: 'Truyện thử',
    synopsis: 'Một người đi trong mưa.',
    genre: 'drama',
    status: 'draft',
    language: 'vi',
    created_at: '2026-01-01',
    updated_at: '2026-01-01',
  };

  const stories = {
    get: async () => story,
  } as unknown as StoryRepository;

  const chapters = {
    listByStory: async () => [],
    create: async () => {
      const id = `chapter-${++chapterSeq}`;
      createdChapters.push(id);
      return {
        id,
        story_id: 'story-1',
        idx: chapterSeq,
        title: 'Chương thử',
        summary: '',
        content: '',
        word_count: 0,
        status: 'draft',
        created_at: '2026-01-01',
        updated_at: '2026-01-01',
      };
    },
    update: async () => {
      if (failFinalUpdate) throw new Error('db write failed');
      return undefined;
    },
    delete: async (id: string) => {
      deletedChapters.push(id);
    },
    get: async () => undefined,
  } as unknown as ChapterRepository;

  const scenes = {
    create: async (_chapterId: string, _goal: string, content: string) => {
      createdScenes.push(content);
      return {
        id: `scene-${createdScenes.length}`,
        chapter_id: 'chapter-1',
        idx: createdScenes.length,
        goal: _goal,
        content,
        word_count: content.split(/\s+/).length,
        status: 'done',
        created_at: '2026-01-01',
      };
    },
    listByChapter: async () => [],
  } as unknown as SceneRepository;

  const summaries = {
    listRecent: async () => [],
    upsertChapterSummary: async () => ({
      id: 'summary-1',
      story_id: 'story-1',
      scope: 'chapter',
      ref_id: 'chapter-1',
      text: 'Tóm tắt.',
      tokens: 5,
      created_at: '2026-01-01',
    }),
  } as unknown as SummaryRepository;

  const jobs = {
    update: async () => undefined,
  } as unknown as JobRepository;

  const service = new GenerationService(
    stories,
    chapters,
    scenes,
    summaries,
    jobs,
    undefined,
    llm
  );

  return { service, createdChapters, deletedChapters, createdScenes };
}

test('GenerationService: chạy đủ pipeline và lưu chapter/scenes', async () => {
  const { service, createdChapters, deletedChapters, createdScenes } = makeFixtures();
  const events: Array<Omit<ProgressEvent, 'jobId'>> = [];

  await service.runChapter({
    storyId: 'story-1',
    jobId: 'job-1',
    sceneCount: 2,
    onProgress: (evt) => events.push(evt),
  });

  assert.equal(createdChapters.length, 1);
  assert.equal(createdScenes.length, 2);
  assert.equal(deletedChapters.length, 0);
  assert.equal(events.at(-1)?.stage, 'done');
  assert.match(events.at(-1)?.message ?? '', /đã xong/);
});

test('GenerationService: abort trước khi chạy → không tạo chapter', async () => {
  const { service, createdChapters } = makeFixtures();
  const controller = new AbortController();
  controller.abort();

  await assert.rejects(
    () =>
      service.runChapter({
        storyId: 'story-1',
        jobId: 'job-abort',
        signal: controller.signal,
      }),
    (err: unknown) => err instanceof Error && err.name === 'AbortError'
  );

  assert.equal(createdChapters.length, 0);
});

test('GenerationService: abort giữa lúc viết → không lưu chapter dở', async () => {
  const controller = new AbortController();
  let writingCalls = 0;

  const llm = fakeLlm({
    async generate(opts) {
      const system = opts.messages[0]?.content ?? '';
      if (system.includes('biên tập viên và kiến trúc sư')) return OUTLINE;
      if (system.includes('tiểu thuyết gia')) {
        writingCalls += 1;
        controller.abort();
        return 'Một câu văn.';
      }
      return 'Tóm tắt.';
    },
  });

  const { service, createdChapters } = makeFixtures(llm);

  await assert.rejects(
    () =>
      service.runChapter({
        storyId: 'story-1',
        jobId: 'job-abort-mid',
        sceneCount: 2,
        signal: controller.signal,
      }),
    (err: unknown) => err instanceof Error && err.name === 'AbortError'
  );

  assert.equal(writingCalls, 1);
  assert.equal(createdChapters.length, 0);
});

test('GenerationService: lỗi ghi DB → xóa chapter đã tạo (không để rác)', async () => {
  const { service, createdChapters, deletedChapters } = makeFixtures(fakeLlm(), true);

  await assert.rejects(
    () =>
      service.runChapter({
        storyId: 'story-1',
        jobId: 'job-db-fail',
        sceneCount: 1,
      }),
    /db write failed/
  );

  assert.equal(createdChapters.length, 1);
  assert.deepEqual(deletedChapters, createdChapters);
});
