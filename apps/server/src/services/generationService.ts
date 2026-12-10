/**
 * Generation service — pipeline sinh chương bằng AI.
 *
 * Chiến lược:
 *   1. Lấy story synopsis + recent summaries (rolling context).
 *   2. Sinh outline chương (title + scene goals) qua LLM.
 *   3. Sinh nội dung từng cảnh.
 *   4. Tóm tắt chương → lưu summaries.
 *   5. Stream progress qua callback (SSE/WS).
 *
 * Tất cả LLM calls đi qua LlmClient (gọi llama-server service riêng).
 */
import { getLlmClient, type ChatMessage } from './llmClient.js';
import type { StoryRepository } from '../repositories/storyRepository.js';
import type { ChapterRepository } from '../repositories/chapterRepository.js';
import type { SceneRepository } from '../repositories/sceneRepository.js';
import type { SummaryRepository } from '../repositories/summaryRepository.js';
import type { JobRepository } from '../repositories/jobRepository.js';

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

export class GenerationService {
  constructor(
    private stories: StoryRepository,
    private chapters: ChapterRepository,
    private scenes: SceneRepository,
    private summaries: SummaryRepository,
    private jobs: JobRepository
  ) {}

  async generateChapter(params: GenerateChapterParams): Promise<void> {
    const { storyId, chapterTitle, sceneCount = 3, onProgress } = params;
    const llm = getLlmClient();

    // Create job
    const job = await this.jobs.create('generate_chapter', storyId, undefined, { chapterTitle, sceneCount });
    await this.jobs.update(job.id, { status: 'running', message: 'Bắt đầu sinh chương...' });
    onProgress?.({ jobId: job.id, stage: 'outline', message: 'Đang tạo outline...', progress: 0.1 });

    try {
      // Gather context
      const story = await this.stories.get(storyId);
      if (!story) throw new Error(`Story ${storyId} not found`);

      const recentSummaries = await this.summaries.listRecent(storyId, 3);
      const summaryContext = recentSummaries.map(s => s.text).join('\n---\n');

      // Step 1: Generate outline
      const outlinePrompt: ChatMessage[] = [
        {
          role: 'system',
          content:
            'Bạn là một biên tập viên truyện chuyên nghiệp. Hãy tạo outline ngắn gọn cho một chương truyện.',
        },
        {
          role: 'user',
          content: `Truyện: "${story.title}"
Thể loại: ${story.genre || 'không xác định'}
Tóm tắt: ${story.synopsis || 'chưa có'}

Các chương trước (tóm tắt):
${summaryContext || 'Chương đầu tiên.'}

${chapterTitle ? `Tiêu đề chương gợi ý: "${chapterTitle}"` : ''}

Hãy tạo outline cho chương ${sceneCount} cảnh với định dạng JSON:
{
  "title": "tiêu đề chương",
  "scenes": [
    { "goal": "mục đích cảnh 1", "hint": "gợi ý nội dung" },
    { "goal": "mục đích cảnh 2", "hint": "gợi ý nội dung" }
  ]
}

CHỈ trả về JSON, không giải thích thêm.`,
        },
      ];

      const outlineText = await llm.generate({
        messages: outlinePrompt,
        temperature: 0.8,
        maxTokens: 1024,
      });

      let outline: { title: string; scenes: { goal: string; hint: string }[] };
      try {
        // Extract JSON from possible markdown fence
        const jsonMatch = outlineText.match(/```(?:json)?\s*([\s\S]*?)```/) ?? [null, outlineText];
        outline = JSON.parse((jsonMatch[1] ?? outlineText).trim());
      } catch {
        // Fallback: simple parse
        outline = {
          title: chapterTitle || `Chương mới`,
          scenes: Array.from({ length: sceneCount }, (_, i) => ({
            goal: `Cảnh ${i + 1}`,
            hint: '',
          })),
        };
      }

      onProgress?.({ jobId: job.id, stage: 'outline', message: `Outline xong: "${outline.title}"`, progress: 0.2, data: outline });

      // Create chapter
      const chapter = await this.chapters.create({
        storyId,
        title: outline.title,
      });
      await this.jobs.update(job.id, { chapter_id: chapter.id });
      onProgress?.({ jobId: job.id, stage: 'scene', message: 'Đang sinh nội dung...', progress: 0.3 });

      // Step 2: Generate each scene
      let fullContent = '';
      for (let i = 0; i < outline.scenes.length; i++) {
        const scene = outline.scenes[i];
        const scenePrompt: ChatMessage[] = [
          {
            role: 'system',
            content:
              'Bạn là một nhà văn sáng tạo. Hãy viết cảnh truyện bằng tiếng Việt, văn phong sống động,chi tiết.',
          },
          {
            role: 'user',
            content: `Chương: "${outline.title}"
Cảnh ${i + 1}/${outline.scenes.length}: ${scene.goal}
${scene.hint ? `Gợi ý: ${scene.hint}` : ''}

Bối cảnh truyện:
${summaryContext || story.synopsis || 'Bắt đầu truyện mới.'}

Viết cảnh này (300-600 từ), CHỈ nội dung truyện, không tiêu đề.`,
          },
        ];

        const sceneContent = await llm.generate({
          messages: scenePrompt,
          temperature: 0.7,
          maxTokens: 1500,
        });

        await this.scenes.create(chapter.id, scene.goal, sceneContent);
        fullContent += (i > 0 ? '\n\n' : '') + sceneContent;

        const progress = 0.3 + (0.5 * (i + 1)) / outline.scenes.length;
        onProgress?.({
          jobId: job.id,
          stage: 'scene',
          message: `Xong cảnh ${i + 1}/${outline.scenes.length}`,
          progress,
        });
      }

      // Update chapter with full content
      const wc = this.chapters.countWords(fullContent);
      await this.chapters.update(chapter.id, { content: fullContent, word_count: wc, status: 'done' });

      onProgress?.({ jobId: job.id, stage: 'summarize', message: 'Đang tóm tắt chương...', progress: 0.85 });

      // Step 3: Summarize chapter
      const summaryPrompt: ChatMessage[] = [
        { role: 'system', content: 'Tóm tắt ngắn gọn nội dung chương truyện bằng tiếng Việt (2-3 câu).' },
        { role: 'user', content: fullContent.slice(0, 3000) },
      ];
      const summaryText = await llm.generate({ messages: summaryPrompt, temperature: 0.5, maxTokens: 200 });
      await this.summaries.upsertChapterSummary(chapter.id, storyId, summaryText);
      await this.chapters.update(chapter.id, { summary: summaryText });

      // Done
      await this.jobs.update(job.id, { status: 'done', progress: 1, message: 'Hoàn thành!' });
      onProgress?.({ jobId: job.id, stage: 'done', message: `Chương "${outline.title}" đã xong (${wc} từ).`, progress: 1 });
    } catch (err: any) {
      await this.jobs.update(job.id, { status: 'error', error: err.message, message: err.message });
      onProgress?.({ jobId: job.id, stage: 'error', message: err.message, progress: 0 });
      throw err;
    }
  }

  /** Standalone: summarize a chapter's content */
  async summarizeChapter(chapterId: string): Promise<string> {
    const chapter = await this.chapters.get(chapterId);
    if (!chapter) throw new Error(`Chapter ${chapterId} not found`);
    const llm = getLlmClient();
    const prompt: ChatMessage[] = [
      { role: 'system', content: 'Tóm tắt ngắn gọn nội dung chương truyện bằng tiếng Việt (2-3 câu).' },
      { role: 'user', content: chapter.content.slice(0, 4000) },
    ];
    const text = await llm.generate({ messages: prompt, temperature: 0.5, maxTokens: 200 });
    await this.chapters.update(chapterId, { summary: text });
    await this.summaries.upsertChapterSummary(chapterId, chapter.story_id, text);
    return text;
  }
}
