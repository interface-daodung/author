import 'dotenv/config';

function required(key: string, fallback?: string): string {
  const v = process.env[key] ?? fallback;
  if (v === undefined) throw new Error(`Missing required env var: ${key}`);
  return v;
}

function num(key: string, fallback: number): number {
  const v = process.env[key];
  return v ? Number(v) : fallback;
}

export const config = {
  port: num('PORT', 3000),
  nodeEnv: required('NODE_ENV', 'development'),
  corsOrigin: required('CORS_ORIGIN', 'http://localhost:5173'),

  db: {
    driver: required('DB_DRIVER', 'sqlite') as 'sqlite' | 'postgres',
    sqlitePath: required('SQLITE_PATH', './db/author.sqlite'),
    databaseUrl: process.env.DATABASE_URL ?? '',
  },

  llm: {
    baseUrl: required('LLM_BASE_URL', 'http://127.0.0.1:8080'),
    model: required('LLM_MODEL', 'aion-rp-3.1-8b'),
    temperature: num('LLM_TEMPERATURE', 0.7),
    topP: num('LLM_TOP_P', 0.95),
    maxTokens: num('LLM_MAX_TOKENS', 2048),
    ngl: num('LLM_NGL', 99),
    ctx: num('LLM_CTX', 8192),
  },
} as const;

export type Config = typeof config;
