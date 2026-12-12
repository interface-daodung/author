import type { DatabaseClient } from '../db/client.js';
import { nanoid } from 'nanoid';

export interface Job {
  id: string;
  kind: string;
  story_id: string | null;
  chapter_id: string | null;
  status: 'queued' | 'running' | 'done' | 'error' | 'cancelled';
  progress: number;
  message: string;
  payload: string;
  error: string | null;
  created_at: string;
  updated_at: string;
}

export class JobRepository {
  constructor(private db: DatabaseClient) {}

  async create(kind: string, storyId?: string, chapterId?: string, payload?: any): Promise<Job> {
    const id = nanoid();
    await this.db.run(
      `INSERT INTO jobs (id, kind, story_id, chapter_id, status, progress, message, payload, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'queued', 0, '', ?, datetime('now'), datetime('now'))`,
      [id, kind, storyId ?? null, chapterId ?? null, JSON.stringify(payload ?? {})]
    );
    return (await this.get(id))!;
  }

  async get(id: string): Promise<Job | undefined> {
    return this.db.get<Job>('SELECT * FROM jobs WHERE id = ?', [id]);
  }

  async update(id: string, patch: Partial<Omit<Job, 'created_at' | 'updated_at'>>): Promise<void> {
    const fields: string[] = [];
    const params: any[] = [];
    for (const [k, v] of Object.entries(patch)) {
      if (v !== undefined) {
        fields.push(`${k} = ?`);
        params.push(v);
      }
    }
    if (fields.length === 0) return;
    fields.push('updated_at = ?');
    params.push(new Date().toISOString(), id);
    await this.db.run(`UPDATE jobs SET ${fields.join(', ')} WHERE id = ?`, params);
  }

  async listRecent(limit = 20): Promise<Job[]> {
    return this.db.all<Job>('SELECT * FROM jobs ORDER BY created_at DESC LIMIT ?', [limit]);
  }

  async listByStory(storyId: string): Promise<Job[]> {
    return this.db.all<Job>('SELECT * FROM jobs WHERE story_id = ? ORDER BY created_at DESC', [storyId]);
  }

  /** Dùng khi server khởi động lại: tìm job dở dang để đánh dấu lỗi. */
  async listByStatus(status: Job['status'], limit = 100): Promise<Job[]> {
    return this.db.all<Job>(
      'SELECT * FROM jobs WHERE status = ? ORDER BY created_at ASC LIMIT ?',
      [status, limit]
    );
  }
}
