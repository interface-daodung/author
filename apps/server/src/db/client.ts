/**
 * DB abstraction layer.
 *
 * Mọi truy cập DB đi qua interface `DatabaseClient`. Currently chỉ có driver SQLite.
 * Để chuyển sang PostgreSQL:
 *   1. Cài `pg`
 *   2. Viết `PostgresClient implements DatabaseClient` (file mới `db/postgres.ts`)
 *   3. Đổi env `DB_DRIVER=postgres` + `DATABASE_URL=...`
 *   4. KHÔNG cần sửa repository hay code nghiệp vụ.
 */

export interface DatabaseClient {
  /** Execute a query returning rows */
  all<T = any>(sql: string, params?: any[]): Promise<T[]>;
  /** Execute a query returning a single row */
  get<T = any>(sql: string, params?: any[]): Promise<T | undefined>;
  /** Execute a write (INSERT/UPDATE/DELETE) */
  run(sql: string, params?: any[]): Promise<void>;
  /** Run inside a transaction */
  transaction<T>(fn: () => Promise<T>): Promise<T>;
  /** Close connection */
  close(): Promise<void>;
}

/**
 * Driver factory. Change this to switch DB engine.
 */
export async function createClient(): Promise<DatabaseClient> {
  const { config } = await import('../config.js');
  if (config.db.driver === 'postgres') {
    throw new Error(
      'PostgreSQL driver not yet implemented. ' +
        'Write PostgresClient in db/postgres.ts and set DB_DRIVER=postgres.'
    );
  }
  // Default: SQLite
  const { SqliteClient } = await import('./sqlite.js');
  return new SqliteClient(config.db.sqlitePath);
}
