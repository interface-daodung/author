import 'dotenv/config';

function required(key: string, fallback?: string): string {
  const v = process.env[key] ?? fallback;
  if (v === undefined) throw new Error(`Missing required env var: ${key}`);
  return v;
}

function num(key: string, fallback: number): number {
  const v = process.env[key];
  return v !== undefined && v !== '' ? Number(v) : fallback;
}

function str(key: string, fallback: string): string {
  const v = process.env[key];
  return v !== undefined && v !== '' ? v : fallback;
}

/**
 * Cấu hình runtime.
 *
 * Mặc định nhắm Bonsai 2.5 27B Q2_0 (model DUY NHẤT làm writer + orchestrator + reviewer,
 * xem AGENTS/MODELS.md). Sampling mặc định theo model card của Bonsai
 * (instruct: temp 0.7 / top_p 0.80 / top_k 20 / min_p 0 / presence_penalty 1.5).
 */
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
    baseUrl: str('LLM_BASE_URL', 'http://127.0.0.1:8080'),
    model: str('LLM_MODEL', 'Ternary-Bonsai-2.5-27B-Q2_0.gguf'),
    temperature: num('LLM_TEMPERATURE', 0.7),
    topP: num('LLM_TOP_P', 0.8),
    topK: num('LLM_TOP_K', 20),
    minP: num('LLM_MIN_P', 0),
    presencePenalty: num('LLM_PRESENCE_PENALTY', 1.5),
    maxTokens: num('LLM_MAX_TOKENS', 2048),
    /** 'default' | 'low' | 'medium' | 'high' | 'xhigh' — gửi qua chat_template_kwargs. */
    reasoningEffort: str('LLM_REASONING_EFFORT', 'medium'),
    ngl: num('LLM_NGL', 99),
    ctx: num('LLM_CTX', 8192),
    /** Thời gian chờ tối đa khi backend yêu cầu reload llama-server (V6.9). */
    reloadTimeoutMs: num('LLM_RELOAD_TIMEOUT_MS', 120_000),
  },
} as const;

export type Config = typeof config;
