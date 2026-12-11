import type { DatabaseClient } from '../db/client.js';

export interface Setting {
  key: string;
  value: string;
  updated_at: string;
}

/**
 * Settings repository — key-value lưu cấu hình runtime (model active,
 * giọng TTS, v.v.).
 *
 * DB-agnostic: dùng `ON CONFLICT(key) DO UPDATE` (SQLite + Postgres cùng hỗ trợ).
 */
export class SettingsRepository {
  constructor(private db: DatabaseClient) {}

  async get(key: string): Promise<string | undefined> {
    const row = await this.db.get<Setting>('SELECT * FROM settings WHERE key = ?', [key]);
    return row?.value;
  }

  async set(key: string, value: string): Promise<void> {
    await this.db.run(
      `INSERT INTO settings (key, value, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
      [key, value]
    );
  }

  async list(): Promise<Setting[]> {
    return this.db.all<Setting>('SELECT * FROM settings ORDER BY key ASC');
  }
}