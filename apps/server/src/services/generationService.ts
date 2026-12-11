/**
 * Generation service — pipeline sinh chương bằng AI (kiến trúc 1-model Bonsai).
 *
 * Pipeline:
 *   1. Lấy context: story (title/synopsis/genre) + rolling summaries + cuối chương trước.
 *   2. Pha PLANNING: sinh outline chương (title + scene goals) dạng JSON.
 *   3. Pha WRITING: sinh nội dung từng cảnh (chỉ tiếng Việt, chống lặp).
 *   4. Pha SUMMARIZE: tóm tắt chương → lưu summaries.
 *   5. Stream progress qua callback (SSE/WS).
 *
 * Mọi output LLM đi qua `cleanLlmOutput()` (bỏ thinking trace + chuẩn hoá khoảng trắng)
 * trước khi lưu. Sampling params + system prompt lấy từ `llmPhases.ts` theo từng pha.
 */
import { getLlmClient, type ChatMessage } from './llmClient.js';
import { cleanLlmOutput, countWords } from './textUtils.js';
import { phaseMessages, samplingFor } from './llmPhases.js';
import type { StoryRepository } from '../repositories/storyRepository.js';
import type { ChapterRepository } from '../repositories/chapterRepository.js';
import type { SceneRepository } from '../repositories/sceneRepository.js';
import type { SummaryRepository } from '../repositories/summaryRepository.js';
import type { JobRepository } from '../repositories/jobRepository.js';
import type { SettingsRepository } from '../repositories/settingsRepository.js';

export interface ProgressEvent {
  jobId: string;
  stage: 'outline' | 'scene' | 'summarize' | 'done' | 'error';
  message: string;
  progress: number; // 0..1
  data?: any;
}

export interface GenerateChapterParams {
  storyId: string;
  chapterTitle?: string;
  sceneCount?: number;
  onProgress?: (evt: ProgressEvent) => void;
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
  // Bỏ markdown fence nếu có.
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : cleaned;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    // Thử lấy object/array đầu tiên cân bằng ngoặc.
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
    private settings?: SettingsRepository
  ) {}

  /**
   * Model id gửi kèm request. Ưu tiên `settings.llm_model` (đổi runtime qua
   * `POST /api/system/reload-model`), fallback về env `LLM_MODEL`. llama-server
   * chấp nhận mọi tên model trong `/v1/chat/completions`.
   */
  private async resolveModel(): Promise<string> {
    if (this.settings) {
      const stored = await this.settings.get('llm_model');
      if (stored) return stored;
    }
    return getLlmClient().modelId;
  }

  /**
   * Xây context truyện: synopsis + rolling summaries gần nhất + phần cuối chương trước
   * (giữ mạch văn, nhân vật, sự kiện). Giới hạn ký tự để không tràn context 8k.
   */
  private async buildContext(storyId: string, title: string, synopsis: string, genre: string): Promise<string> {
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

  async generateChapter(params: GenerateChapterParams): Promise<void> {
    const { storyId, chapterTitle, sceneCount = 3, onProgress } = params;
    const llm = getLlmClient();

    const job = await this.jobs.create('generate_chapter', storyId, undefined, { chapterTitle, sceneCount });
    await this.jobs.update(job.id, { status: 'running', message: 'Bắt đầu sinh chương...' });
    onProgress?.({ jobId: job.id, stage: 'outline', message: 'Đang tạo outline...', progress: 0.1 });

    try {
      const story = await this.stories.get(storyId);
      if (!story) throw new Error(`Story ${storyId} not found`);

      const context = await this.buildContext(storyId, story.title, story.synopsis, story.genre);

      // ---- Pha PLANNING: outline JSON (có fallback nếu model không trả JSON) ----
      const existingCount = (await this.chapters.listByStory(storyId)).length;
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
        const outlineText = await llm.generate({
          messages: phaseMessages('planning', outlineUser),
          ...samplingFor('planning'),
          model: await this.resolveModel(),
        });
        outline = parseJsonLoose<ChapterOutline>(cleanLlmOutput(outlineText));
        if (!outline && attempt === 0) {
          onProgress?.({ jobId: job.id, stage: 'outline', message: 'Outline chưa đúng JSON, thử lại...', progress: 0.15 });
        }
      }

      const title =
        outline?.title?.trim() || chapterTitle || `Chương ${existingCount + 1}`;
      const scenes: ScenePlan[] =
        outline?.scenes?.length
          ? outline.scenes.slice(0, sceneCount).map((s, i) => ({
              goal: String(s?.goal ?? `Cảnh ${i + 1}`),
              hint: s?.hint ? String(s.hint) : undefined,
            }))
          : Array.from({ length: sceneCount }, (_, i) => ({ goal: `Cảnh ${i + 1}`, hint: undefined }));

      onProgress?.({
        jobId: job.id,
        stage: 'outline',
        message: `Outline xong: "${title}"`,
        progress: 0.2,
        data: { title, scenes },
      });

      // ---- Tạo chapter row ----
      const chapter = await this.chapters.create({ storyId, title });
      await this.jobs.update(job.id, { chapter_id: chapter.id });
      onProgress?.({ jobId: job.id, stage: 'scene', message: 'Đang sinh nội dung...', progress: 0.3 });

      // ---- Pha WRITING: từng cảnh ----
      let fullContent = '';
      for (let i = 0; i < scenes.length; i++) {
        const scene = scenes[i];
        // Ghép phần cuối nội dung đã viết để cảnh sau nối mạch cảnh trước.
        const tailWritten = fullContent ? fullContent.trim().slice(-800) : '';
        const sceneUser = `${context}

Chương: "${title}"
Cảnh ${i + 1}/${scenes.length}: ${scene.goal}
${scene.hint ? `Gợi ý: ${scene.hint}` : ''}
${tailWritten ? `\nPhần văn vừa viết (nối tiếp tự nhiên, không lặp lại):\n...${tailWritten}` : ''}

Viết cảnh này dài 350–650 từ, chỉ nội dung truyện bằng tiếng Việt.`;

        const sceneContent = cleanLlmOutput(
          await llm.generate({
            messages: phaseMessages('writing', sceneUser),
            ...samplingFor('writing'),
            model: await this.resolveModel(),
          })
        );

        await this.scenes.create(chapter.id, scene.goal, sceneContent);
        fullContent += (i > 0 ? '\n\n' : '') + sceneContent;

        const progress = 0.3 + (0.5 * (i + 1)) / scenes.length;
        onProgress?.({
          jobId: job.id,
          stage: 'scene',
          message: `Xong cảnh ${i + 1}/${scenes.length}`,
          progress,
        });
      }

      const wc = countWords(fullContent);
      await this.chapters.update(chapter.id, { content: fullContent, word_count: wc, status: 'done' });

      // ---- Pha SUMMARIZE ----
      onProgress?.({ jobId: job.id, stage: 'summarize', message: 'Đang tóm tắt chương...', progress: 0.85 });
      const summaryText = await this.summarizeText(fullContent);
      await this.summaries.upsertChapterSummary(chapter.id, storyId, summaryText);
      await this.chapters.update(chapter.id, { summary: summaryText });

      await this.jobs.update(job.id, { status: 'done', progress: 1, message: 'Hoàn thành!' });
      onProgress?.({
        jobId: job.id,
        stage: 'done',
        message: `Chương "${title}" đã xong (${wc} từ).`,
        progress: 1,
        data: { chapterId: chapter.id, title, wordCount: wc },
      });
    } catch (err: any) {
      await this.jobs.update(job.id, { status: 'error', error: err.message, message: err.message });
      onProgress?.({ jobId: job.id, stage: 'error', message: err.message, progress: 0 });
      throw err;
    }
  }

  /** Tóm tắt một đoạn văn bản bằng pha summarize (đã làm sạch output). */
  private async summarizeText(content: string): Promise<string> {
    const llm = getLlmClient();
    const messages: ChatMessage[] = phaseMessages(
      'summarize',
      `Tóm tắt chương sau bằng 2–4 câu tiếng Việt, nêu sự kiện chính, tên nhân vật và thay đổi quan trọng:\n\n${content.slice(0, 6000)}`
    );
    const raw = await llm.generate({ messages, ...samplingFor('summarize'), model: await this.resolveModel() });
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
}
