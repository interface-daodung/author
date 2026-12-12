/**
 * Generation service — pipeline sinh chương bằng AI (kiến trúc 1-model Bonsai).
 *
 * Pipeline:
 *   1. Lấy context: story (title/synopsis/genre) + rolling summaries + cuối chương trước.
 *   2. Pha PLANNING: sinh outline chương (title + scene goals) dạng JSON.
 *   3. Pha WRITING: sinh nội dung từng cảnh (chỉ tiếng Việt, chống lặp).
 *   4. Ghi chapter + scenes (transaction nếu có) — lỗi giữa chừng không để rác.
 *   5. Pha SUMMARIZE: tóm tắt chương → lưu summaries (lỗi tóm tắt không phá chương).
 *   6. Stream progress qua callback (SSE/WS).
 *
 * Mọi output LLM đi qua `cleanLlmOutput()` (bỏ thinking trace + chuẩn hoá khoảng trắng)
 * trước khi lưu. Sampling params + system prompt lấy từ `llmPhases.ts` theo từng pha.
 *
 * Cancellation: runner nhận `AbortSignal`, kiểm tra trước mỗi pha và truyền vào
 * `LlmClient.generate()`. Nếu bị hủy trước khi ghi DB → không tạo chapter rác.
 */
import {
  getLlmClient,
  type ChatMessage,
  type GenerateOptions,
} from './llmClient.js';
import { cleanLlmOutput, countWords } from './textUtils.js';
import { phaseMessages, samplingFor } from './llmPhases.js';
import {
  errorMessage,
  isAbortError,
  type ProgressSink,
} from './progress.js';
import type { StoryRepository } from '../repositories/storyRepository.js';
import type { ChapterRepository } from '../repositories/chapterRepository.js';
import type { SceneRepository } from '../repositories/sceneRepository.js';
import type { SummaryRepository } from '../repositories/summaryRepository.js';
import type { JobRepository } from '../repositories/jobRepository.js';
import type { SettingsRepository } from '../repositories/settingsRepository.js';

export type { ProgressEvent } from './progress.js';

/** Phần tối thiểu của LlmClient mà service cần — cho phép mock trong test. */
export interface LlmLike {
  modelId: string;
  generate(opts: GenerateOptions): Promise<string>;
}

export interface GenerateChapterParams {
  storyId: string;
  chapterTitle?: string;
  sceneCount?: number;
  onProgress?: ProgressSink;
  /** Dùng khi gọi trực tiếp (legacy/tests); jobId do queue truyền vào. */
  jobId?: string;
  signal?: AbortSignal;
}

export interface RunChapterParams extends GenerateChapterParams {
  jobId: string;
}

interface ScenePlan {
  goal: string;
  hint?: string;
}

interface ChapterOutline {
  title: string;
  scenes: ScenePlan[];
}

/** Trích JSON đầu tiên từ output LLM (chấp nhận bọc markdown fence hoặc lẫn chữ). */
function parseJsonLoose<T>(text: string): T | null {
  const cleaned = text.trim();
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : cleaned;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const start = candidate.search(/[[{]/);
    if (start === -1) return null;
    const open = candidate[start];
    const close = open === '{' ? '}' : ']';
    let depth = 0;
    for (let i = start; i < candidate.length; i++) {
      if (candidate[i] === open) depth++;
      else if (candidate[i] === close) {
        depth--;
        if (depth === 0) {
          try {
            return JSON.parse(candidate.slice(start, i + 1)) as T;
          } catch {
            return null;
          }
        }
      }
    }
    return null;
  }
}

export class GenerationService {
  constructor(
    private stories: StoryRepository,
    private chapters: ChapterRepository,
    private scenes: SceneRepository,
    private summaries: SummaryRepository,
    private jobs: JobRepository,
    private settings?: SettingsRepository,
    private llm: LlmLike = getLlmClient(),
    private transactionFn?: <T>(fn: () => Promise<T>) => Promise<T>
  ) {}

  /**
   * Model id gửi kèm request. Ưu tiên `settings.llm_model`, fallback về env/client.
   * llama-server chấp nhận mọi tên model trong `/v1/chat/completions`.
   */
  private async resolveModel(): Promise<string> {
    if (this.settings) {
      const stored = await this.settings.get('llm_model');
      if (stored) return stored;
    }
    return this.llm.modelId;
  }

  /**
   * Xây context truyện: synopsis + rolling summaries gần nhất + phần cuối chương trước
   * (giữ mạch văn, nhân vật, sự kiện). Giới hạn ký tự để không tràn context 8k.
   */
  private async buildContext(
    storyId: string,
    title: string,
    synopsis: string,
    genre: string
  ): Promise<string> {
    const recentSummaries = await this.summaries.listRecent(storyId, 4);
    const summaryContext = recentSummaries
      .map((s) => s.text.trim())
      .filter(Boolean)
      .join('\n---\n');

    const chapters = await this.chapters.listByStory(storyId);
    const last = chapters[chapters.length - 1];
    const tail = last?.content ? last.content.trim().slice(-1200) : '';

    const parts: string[] = [
      `Truyện: "${title}"`,
      `Thể loại: ${genre || 'không xác định'}`,
      `Tóm tắt truyện: ${synopsis || 'chưa có'}`,
    ];
    if (summaryContext) parts.push(`Tóm tắt các chương trước:\n${summaryContext}`);
    if (tail) parts.push(`Cuối chương trước (để nối mạch):\n...${tail}`);
    return parts.join('\n\n');
  }

  /**
   * Chạy pipeline cho 1 chapter và trả về khi xong. Queue gọi method này.
   * Không tự tạo job — job lifecycle do JobQueue quản lý.
   */
  async runChapter(params: RunChapterParams): Promise<void> {
    const {
      storyId,
      chapterTitle,
      jobId,
      signal,
      onProgress,
    } = params;
    const sceneCount =
      typeof params.sceneCount === 'number' && params.sceneCount > 0
        ? Math.min(Math.floor(params.sceneCount), 12)
        : 3;

    this.throwIfAborted(signal);

    const story = await this.stories.get(storyId);
    if (!story) throw new Error(`Story ${storyId} not found`);

    const context = await this.buildContext(
      storyId,
      story.title,
      story.synopsis,
      story.genre
    );
    const existingCount = (await this.chapters.listByStory(storyId)).length;

    // ---- Pha PLANNING: outline JSON (có fallback nếu model không trả JSON) ----
    const outlineUser = `${context}

Hãy lập outline cho chương tiếp theo gồm đúng ${sceneCount} cảnh.
${chapterTitle ? `Tiêu đề chương gợi ý: "${chapterTitle}"` : ''}
Mỗi cảnh có mục đích rõ ràng, tạo diễn biến tiến triển (không lặp lại cảnh trước).
Trả về JSON đúng schema:
{
  "title": "tiêu đề chương ngắn gọn, hấp dẫn",
  "scenes": [
    { "goal": "mục đích cảnh 1", "hint": "gợi ý chi tiết/hành động" },
    { "goal": "mục đích cảnh 2", "hint": "gợi ý chi tiết/hành động" }
  ]
}`;

    let outline: ChapterOutline | null = null;
    for (let attempt = 0; attempt < 2 && !outline; attempt++) {
      this.throwIfAborted(signal);
      const outlineText = await this.llm.generate({
        messages: phaseMessages('planning', outlineUser),
        ...samplingFor('planning'),
        model: await this.resolveModel(),
        signal,
      });
      outline = parseJsonLoose<ChapterOutline>(cleanLlmOutput(outlineText));
      if (!outline && attempt === 0) {
        onProgress?.({
          stage: 'outline',
          phase: 'planning',
          message: 'Outline chưa đúng JSON, thử lại...',
          progress: 0.15,
        });
      }
    }

    const title =
      outline?.title?.trim() || chapterTitle || `Chương ${existingCount + 1}`;
    const plans: ScenePlan[] =
      outline?.scenes?.length
        ? outline.scenes.slice(0, sceneCount).map((s, i) => ({
            goal: String(s?.goal ?? `Cảnh ${i + 1}`),
            hint: s?.hint ? String(s.hint) : undefined,
          }))
        : Array.from({ length: sceneCount }, (_, i) => ({
            goal: `Cảnh ${i + 1}`,
            hint: undefined,
          }));

    onProgress?.({
      stage: 'outline',
      phase: 'planning',
      message: `Outline xong: "${title}"`,
      progress: 0.2,
      data: { title, scenes: plans },
    });

    // ---- Pha WRITING: từng cảnh, gom trong bộ nhớ (chưa ghi DB) ----
    onProgress?.({
      stage: 'scene',
      phase: 'writing',
      message: 'Đang sinh nội dung...',
      progress: 0.3,
    });

    const sceneTexts: string[] = [];
    let fullContent = '';
    for (let i = 0; i < plans.length; i++) {
      this.throwIfAborted(signal);
      const plan = plans[i]!;
      const tailWritten = fullContent ? fullContent.trim().slice(-800) : '';
      const sceneUser = `${context}

Chương: "${title}"
Cảnh ${i + 1}/${plans.length}: ${plan.goal}
${plan.hint ? `Gợi ý: ${plan.hint}` : ''}
${tailWritten ? `\nPhần văn vừa viết (nối tiếp tự nhiên, không lặp lại):\n...${tailWritten}` : ''}

Viết cảnh này dài 350–650 từ, chỉ nội dung truyện bằng tiếng Việt.`;

      const sceneContent = cleanLlmOutput(
        await this.llm.generate({
          messages: phaseMessages('writing', sceneUser),
          ...samplingFor('writing'),
          model: await this.resolveModel(),
          signal,
        })
      );

      if (!sceneContent.trim()) {
        throw new Error(
          `Model trả về nội dung rỗng ở cảnh ${i + 1}/${plans.length}. Hãy thử lại.`
        );
      }

      sceneTexts.push(sceneContent);
      fullContent += (i > 0 ? '\n\n' : '') + sceneContent;

      const progress = 0.3 + (0.5 * (i + 1)) / plans.length;
      onProgress?.({
        stage: 'scene',
        phase: 'writing',
        message: `Xong cảnh ${i + 1}/${plans.length}`,
        progress,
      });
    }

    this.throwIfAborted(signal);

    const wordCount = countWords(fullContent);
    let createdChapterId: string | undefined;

    const persist = async (): Promise<string> => {
      const chapter = await this.chapters.create({ storyId, title });
      createdChapterId = chapter.id;
      for (let i = 0; i < plans.length; i++) {
        await this.scenes.create(chapter.id, plans[i]!.goal, sceneTexts[i] ?? '');
      }
      await this.chapters.update(chapter.id, {
        content: fullContent,
        word_count: wordCount,
        status: 'done',
      });
      return chapter.id;
    };

    let chapterId: string;
    try {
      chapterId = this.transactionFn
        ? await this.transactionFn(persist)
        : await persist();
    } catch (err) {
      // Không để lại chapter rỗng/dở nếu ghi DB thất bại.
      if (createdChapterId) {
        try {
          await this.chapters.delete(createdChapterId);
        } catch {
          // DB đã rollback hoặc row không còn — bỏ qua.
        }
      }
      throw err;
    }

    await this.jobs.update(jobId, { chapter_id: chapterId });

    // ---- Pha SUMMARIZE: lỗi tóm tắt không phá chương đã viết ----
    onProgress?.({
      stage: 'summarize',
      phase: 'summarize',
      message: 'Đang tóm tắt chương...',
      progress: 0.85,
    });

    let summaryText = '';
    try {
      this.throwIfAborted(signal);
      summaryText = await this.summarizeText(fullContent, signal);
      await this.summaries.upsertChapterSummary(chapterId, storyId, summaryText);
      await this.chapters.update(chapterId, { summary: summaryText });
    } catch (err) {
      if (isAbortError(err)) throw err;
      onProgress?.({
        stage: 'summarize',
        phase: 'summarize',
        message: `Tóm tắt thất bại (bỏ qua): ${errorMessage(err)}`,
        progress: 0.92,
      });
    }

    onProgress?.({
      stage: 'done',
      message: `Chương "${title}" đã xong (${wordCount} từ).`,
      progress: 1,
      data: { chapterId, title, wordCount, summary: summaryText },
    });
  }

  /**
   * Legacy wrapper: tạo job + chạy trực tiếp (không qua queue).
   * Routes hiện dùng JobQueue; giữ method này cho test/CLI cũ.
   */
  async generateChapter(params: GenerateChapterParams): Promise<void> {
    const job = await this.jobs.create('generate_chapter', params.storyId, undefined, {
      chapterTitle: params.chapterTitle,
      sceneCount: params.sceneCount,
    });
    await this.jobs.update(job.id, {
      status: 'running',
      message: 'Bắt đầu sinh chương...',
    });

    try {
      await this.runChapter({
        ...params,
        jobId: job.id,
        onProgress: (evt) => params.onProgress?.({ jobId: job.id, ...evt }),
      });
      await this.jobs.update(job.id, {
        status: 'done',
        progress: 1,
        message: 'Hoàn thành!',
        error: null,
      });
    } catch (err) {
      const cancelled = isAbortError(err);
      const message = errorMessage(err);
      await this.jobs.update(job.id, {
        status: cancelled ? 'cancelled' : 'error',
        error: cancelled ? null : message,
        message,
      });
      throw err;
    }
  }

  /** Tóm tắt một đoạn văn bản bằng pha summarize (đã làm sạch output). */
  private async summarizeText(content: string, signal?: AbortSignal): Promise<string> {
    const messages: ChatMessage[] = phaseMessages(
      'summarize',
      `Tóm tắt chương sau bằng 2–4 câu tiếng Việt, nêu sự kiện chính, tên nhân vật và thay đổi quan trọng:\n\n${content.slice(0, 6000)}`
    );
    const raw = await this.llm.generate({
      messages,
      ...samplingFor('summarize'),
      model: await this.resolveModel(),
      signal,
    });
    return cleanLlmOutput(raw);
  }

  /** Standalone: tóm tắt một chương đã có. */
  async summarizeChapter(chapterId: string): Promise<string> {
    const chapter = await this.chapters.get(chapterId);
    if (!chapter) throw new Error(`Chapter ${chapterId} not found`);
    const text = await this.summarizeText(chapter.content);
    await this.chapters.update(chapterId, { summary: text });
    await this.summaries.upsertChapterSummary(chapterId, chapter.story_id, text);
    return text;
  }

  private throwIfAborted(signal?: AbortSignal): void {
    if (!signal?.aborted) return;
    const err = new Error('Đã hủy theo yêu cầu');
    err.name = 'AbortError';
    throw err;
  }
}
