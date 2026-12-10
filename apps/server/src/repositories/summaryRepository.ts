import type { DatabaseClient } from '../db/client.js';
import { nanoid } from 'nanoid';

export interface Summary {
  id: string;
  story_id: string;
  scope: 'story' | 'chapter';
  ref_id: string | null;
  text: string;
  tokens: number;
  created_at: string;
}

export class SummaryRepository {
  constructor(private db: DatabaseClient) {}

  async getStorySummary(storyId: string): Promise<Summary | undefined> {
    return this.db.get<Summary>(
      "SELECT * FROM summaries WHERE story_id = ? AND scope = 'story' ORDER BY created_at DESC LIMIT 1",
      [storyId]
    );
  }

  async getChapterSummary(chapterId: string): Promise<Summary | undefined> {
    return this.db.get<Summary>(
      "SELECT * FROM summaries WHERE scope = 'chapter' AND ref_id = ? ORDER BY created_at DESC LIMIT 1",
      [chapterId]
    );
  }

  async upsertStorySummary(storyId: string, text: string): Promise<Summary> {
    const id = nanoid();
    const tokens = Math.ceil(text.length / 4); // rough estimate
    await this.db.run(
      `INSERT INTO summaries (id, story_id, scope, ref_id, text, tokens, created_at)
       VALUES (?, ?, 'story', NULL, ?, ?, datetime('now'))`,
      [id, storyId, text, tokens]
    );
    return (await this.db.get<Summary>('SELECT * FROM summaries WHERE id = ?', [id]))!;
  }

  async upsertChapterSummary(chapterId: string, storyId: string, text: string): Promise<Summary> {
    const id = nanoid();
    const tokens = Math.ceil(text.length / 4);
    await this.db.run(
      `INSERT INTO summaries (id, story_id, scope, ref_id, text, tokens, created_at)
       VALUES (?, ?, 'chapter', ?, ?, ?, datetime('now'))`,
      [id, storyId, chapterId, text, tokens]
    );
    return (await this.db.get<Summary>('SELECT * FROM summaries WHERE id = ?', [id]))!;
  }

  async listRecent(storyId: string, limit = 5): Promise<Summary[]> {
    return this.db.all<Summary>(
      'SELECT * FROM summaries WHERE story_id = ? ORDER BY created_at DESC LIMIT ?',
      [storyId, limit]
    );
  }
}
