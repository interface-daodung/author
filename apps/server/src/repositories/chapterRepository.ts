import type { DatabaseClient } from '../db/client.js';
import { nanoid } from 'nanoid';

export interface Chapter {
  id: string;
  story_id: string;
  idx: number;
  title: string;
  summary: string;
  content: string;
  word_count: number;
  status: 'draft' | 'generating' | 'done';
  created_at: string;
  updated_at: string;
}

export interface CreateChapterInput {
  storyId: string;
  title?: string;
  summary?: string;
  content?: string;
}

export class ChapterRepository {
  constructor(private db: DatabaseClient) {}

  async listByStory(storyId: string): Promise<Chapter[]> {
    return this.db.all<Chapter>(
      'SELECT * FROM chapters WHERE story_id = ? ORDER BY idx ASC',
      [storyId]
    );
  }

  async get(id: string): Promise<Chapter | undefined> {
    return this.db.get<Chapter>('SELECT * FROM chapters WHERE id = ?', [id]);
  }

  async create(input: CreateChapterInput): Promise<Chapter> {
    const id = nanoid();
    const now = new Date().toISOString();
    // Auto-increment idx
    const last = await this.db.get<{ max: number }>(
      'SELECT COALESCE(MAX(idx), 0) as max FROM chapters WHERE story_id = ?',
      [input.storyId]
    );
    const idx = (last?.max ?? 0) + 1;
    await this.db.run(
      `INSERT INTO chapters (id, story_id, idx, title, summary, content, word_count, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)`,
      [id, input.storyId, idx, input.title ?? '', input.summary ?? '', input.content ?? '', 0, now, now]
    );
    return (await this.get(id))!;
  }

  async update(id: string, patch: Partial<Omit<Chapter, 'id' | 'story_id' | 'idx' | 'created_at'>>): Promise<Chapter | undefined> {
    const fields: string[] = [];
    const params: any[] = [];
    for (const [k, v] of Object.entries(patch)) {
      if (v !== undefined) {
        fields.push(`${k} = ?`);
        params.push(v);
      }
    }
    if (fields.length === 0) return this.get(id);
    fields.push('updated_at = ?');
    params.push(new Date().toISOString(), id);
    await this.db.run(`UPDATE chapters SET ${fields.join(', ')} WHERE id = ?`, params);
    return this.get(id);
  }

  async delete(id: string): Promise<void> {
    await this.db.run('DELETE FROM chapters WHERE id = ?', [id]);
  }

  countWords(content: string): number {
    return content.trim().split(/\s+/).length;
  }
}
