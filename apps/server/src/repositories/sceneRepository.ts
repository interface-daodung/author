import type { DatabaseClient } from '../db/client.js';
import { nanoid } from 'nanoid';

export interface Scene {
  id: string;
  chapter_id: string;
  idx: number;
  goal: string;
  content: string;
  word_count: number;
  status: 'draft' | 'done';
  created_at: string;
}

export class SceneRepository {
  constructor(private db: DatabaseClient) {}

  async listByChapter(chapterId: string): Promise<Scene[]> {
    return this.db.all<Scene>(
      'SELECT * FROM scenes WHERE chapter_id = ? ORDER BY idx ASC',
      [chapterId]
    );
  }

  async create(chapterId: string, goal: string, content: string): Promise<Scene> {
    const id = nanoid();
    const last = await this.db.get<{ max: number }>(
      'SELECT COALESCE(MAX(idx), 0) as max FROM scenes WHERE chapter_id = ?',
      [chapterId]
    );
    const idx = (last?.max ?? 0) + 1;
    const wc = content.trim().split(/\s+/).length;
    await this.db.run(
      `INSERT INTO scenes (id, chapter_id, idx, goal, content, word_count, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'done', datetime('now'))`,
      [id, chapterId, idx, goal, content, wc]
    );
    return (await this.db.get<Scene>('SELECT * FROM scenes WHERE id = ?', [id]))!;
  }

  async delete(chapterId: string): Promise<void> {
    await this.db.run('DELETE FROM scenes WHERE chapter_id = ?', [chapterId]);
  }
}
