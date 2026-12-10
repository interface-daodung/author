import type { DatabaseClient } from '../db/client.js';
import { nanoid } from 'nanoid';

export interface Story {
  id: string;
  title: string;
  synopsis: string;
  genre: string;
  status: 'draft' | 'writing' | 'done';
  language: string;
  created_at: string;
  updated_at: string;
}

export interface CreateStoryInput {
  title: string;
  synopsis?: string;
  genre?: string;
  language?: string;
}

export class StoryRepository {
  constructor(private db: DatabaseClient) {}

  async list(): Promise<Story[]> {
    return this.db.all<Story>('SELECT * FROM stories ORDER BY updated_at DESC');
  }

  async get(id: string): Promise<Story | undefined> {
    return this.db.get<Story>('SELECT * FROM stories WHERE id = ?', [id]);
  }

  async create(input: CreateStoryInput): Promise<Story> {
    const id = nanoid();
    const now = new Date().toISOString();
    await this.db.run(
      `INSERT INTO stories (id, title, synopsis, genre, status, language, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'draft', ?, ?, ?)`,
      [id, input.title, input.synopsis ?? '', input.genre ?? '', input.language ?? 'vi', now, now]
    );
    return (await this.get(id))!;
  }

  async update(id: string, patch: Partial<CreateStoryInput>): Promise<Story | undefined> {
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
    await this.db.run(`UPDATE stories SET ${fields.join(', ')} WHERE id = ?`, params);
    return this.get(id);
  }

  async delete(id: string): Promise<void> {
    await this.db.run('DELETE FROM stories WHERE id = ?', [id]);
  }
}
