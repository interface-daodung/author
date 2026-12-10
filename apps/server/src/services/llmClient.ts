/**
 * LLM client — nói chuyện với llama-server (service RIÊNG) qua OpenAI-compatible API.
 *
 * llama-server expose:
 *   POST /v1/chat/completions  (stream + non-stream)
 *   GET  /health
 *
 * Model prompt format: __SYSTEM__: ... __USER__: ... __ASSISTANT__: ...
 * Nhưng qua OpenAI API thì dùng messages array chuẩn.
 */
import { config } from '../config.js';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface GenerateOptions {
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  signal?: AbortSignal;
}

export interface StreamChunk {
  content: string;
  done: boolean;
}

export class LlmClient {
  private baseUrl: string;
  private model: string;

  constructor() {
    this.baseUrl = config.llm.baseUrl.replace(/\/$/, '');
    this.model = config.llm.model;
  }

  /** Check if llama-server is alive */
  async health(): Promise<{ ok: boolean; message?: string }> {
    try {
      const res = await fetch(`${this.baseUrl}/health`, { signal: AbortSignal.timeout(3000) });
      if (res.ok) return { ok: true };
      return { ok: false, message: `HTTP ${res.status}` };
    } catch (err: any) {
      return { ok: false, message: err.message };
    }
  }

  /** Non-streaming generation */
  async generate(opts: GenerateOptions): Promise<string> {
    const res = await fetch(`${this.baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        messages: opts.messages,
        temperature: opts.temperature ?? config.llm.temperature,
        max_tokens: opts.maxTokens ?? config.llm.maxTokens,
        top_p: opts.topP ?? config.llm.topP,
        stream: false,
      }),
      signal: opts.signal,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`LLM API error ${res.status}: ${text}`);
    }
    const data = await res.json();
    return data.choices?.[0]?.message?.content ?? '';
  }

  /** Streaming generation — yields chunks */
  async *stream(opts: GenerateOptions): AsyncGenerator<StreamChunk> {
    const res = await fetch(`${this.baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        messages: opts.messages,
        temperature: opts.temperature ?? config.llm.temperature,
        max_tokens: opts.maxTokens ?? config.llm.maxTokens,
        top_p: opts.topP ?? config.llm.topP,
        stream: true,
      }),
      signal: opts.signal,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`LLM API error ${res.status}: ${text}`);
    }

    const reader = res.body?.getReader();
    if (!reader) throw new Error('No response body');

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data: ')) continue;
        const data = trimmed.slice(6);
        if (data === '[DONE]') {
          yield { content: '', done: true };
          return;
        }
        try {
          const parsed = JSON.parse(data);
          const content = parsed.choices?.[0]?.delta?.content ?? '';
          if (content) yield { content, done: false };
        } catch {}
      }
    }
    yield { content: '', done: true };
  }
}

// Singleton
let _instance: LlmClient | null = null;
export function getLlmClient(): LlmClient {
  if (!_instance) _instance = new LlmClient();
  return _instance;
}
