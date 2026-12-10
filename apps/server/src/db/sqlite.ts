/**
 * SQLite driver for DatabaseClient interface.
 * Uses better-sqlite3 (synchronous) but wrapped in async methods for abstraction.
 */
import Database from 'better-sqlite3';
import type { DatabaseClient } from './client.js';
import { readFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

export class SqliteClient implements DatabaseClient {
  private db: Database.Database;

  constructor(dbPath: string) {
    // Ensure directory exists
    const dir = dirname(dbPath);
    try {
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    } catch {}

    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
  }

  async all<T = any>(sql: string, params: any[] = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    return stmt.all(params) as T[];
  }

  async get<T = any>(sql: string, params: any[] = []): Promise<T | undefined> {
    const stmt = this.db.prepare(sql);
    return stmt.get(params) as T | undefined;
  }

  async run(sql: string, params: any[] = []): Promise<void> {
    const stmt = this.db.prepare(sql);
    stmt.run(params);
  }

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    this.db.prepare('BEGIN').run();
    try {
      const result = await fn();
      this.db.prepare('COMMIT').run();
      return result;
    } catch (err) {
      this.db.prepare('ROLLBACK').run();
      throw err;
    }
  }

  async close(): Promise<void> {
    this.db.close();
  }

  /** Run schema init SQL (one-time setup) */
  initSchema(): void {
    const schemaPath = join(__dirname, '../../db/schema.sqlite.sql');
    const sql = readFileSync(schemaPath, 'utf-8');
    this.db.exec(sql);
  }
}
