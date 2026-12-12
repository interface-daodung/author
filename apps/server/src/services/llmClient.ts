/**
 * LLM client — nói chuyện với llama-server (service RIÊNG) qua OpenAI-compatible API.
 *
 * llama-server expose:
 *   POST /v1/chat/completions  (stream + non-stream)
 *   GET  /v1/models            (model đang nạp)
 *   GET  /health
 *
 * Bonsai chạy thinking mode → mọi output non-stream được `stripThinking()` ngay tại đây
 * để tầng nghiệp vụ không bao giờ nhận phần suy luận tiếng Anh.
 */
import { config } from '../config.js';
import { stripThinking } from './textUtils.js';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface GenerateOptions {
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  topK?: number;
  minP?: number;
  presencePenalty?: number;
  /** 'default' | 'low' | 'medium' | 'high' | 'xhigh' */
  reasoningEffort?: string;
  /** Ghi đè model id (BNS-05: model active có thể đổi runtime qua settings). */
  model?: string;
  signal?: AbortSignal;
  /** Timeout cho non-stream request (ms). Mặc định 180s. */
  timeoutMs?: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface StreamChunk {
  content: string;
  done: boolean;
}

export class LlmClient {
  private baseUrl: string;
  private model: string;
  /** Settings repo được inject khi server start (tránh vòng import tuần hoàn). */
  private settingsRepo?: { get(key: string): Promise<string | undefined> };

  constructor(settingsRepo?: { get(key: string): Promise<string | undefined> }) {
    this.baseUrl = config.llm.baseUrl.replace(/\/$/, '');
    this.model = config.llm.model;
    this.settingsRepo = settingsRepo;
  }

  /** Gắn settings repo (dùng khi singleton tạo trước khi có repo). */
  attachSettings(settingsRepo: { get(key: string): Promise<string | undefined> }): void {
    this.settingsRepo = settingsRepo;
  }

  /** Đồng bộ settings.llm_model vào trong bộ nhớ (gọi khi server start). */
  async syncModel(): Promise<string> {
    const stored = await this.settingsRepo?.get('llm_model');
    if (stored) this.model = stored;
    return this.model;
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

  /** Lấy model id thực tế mà llama-server đang nạp (fallback về config nếu lỗi). */
  async activeModel(): Promise<string> {
    try {
      const res = await fetch(`${this.baseUrl}/v1/models`, { signal: AbortSignal.timeout(3000) });
      if (!res.ok) return this.model;
      const data: any = await res.json();
      const id = data?.data?.[0]?.id;
      return typeof id === 'string' && id ? id : this.model;
    } catch {
      return this.model;
    }
  }

  /** Ghi đè model id từ bên ngoài (BNS-05: model active lưu trong settings). */
  setModel(model: string): void {
    if (model) this.model = model;
  }

  /** Model id hiện tại (fallback cho health endpoint). */
  get modelId(): string {
    return this.model;
  }

  /** Tập hợp sampling params từ options + config, chỉ gửi field có giá trị. */
  private samplingBody(opts: GenerateOptions, stream: boolean): Record<string, unknown> {
    const body: Record<string, unknown> = {
      model: opts.model ?? this.model,
      messages: opts.messages,
      temperature: opts.temperature ?? config.llm.temperature,
      max_tokens: opts.maxTokens ?? config.llm.maxTokens,
      top_p: opts.topP ?? config.llm.topP,
      top_k: opts.topK ?? config.llm.topK,
      min_p: opts.minP ?? config.llm.minP,
      presence_penalty: opts.presencePenalty ?? config.llm.presencePenalty,
      stream,
    };
    const effort = opts.reasoningEffort ?? config.llm.reasoningEffort;
    if (effort) {
      // llama-server đọc reasoning_effort từ chat_template_kwargs (Qwen/Bonsai template).
      body.chat_template_kwargs = { reasoning_effort: effort };
    }
    return body;
  }

  /** Non-streaming generation (đã bỏ thinking trace). */
  async generate(opts: GenerateOptions): Promise<string> {
    const res = await this.postChat(
      this.samplingBody(opts, false),
      opts.signal,
      opts.timeoutMs ?? 180_000
    );
    const data: any = await res.json();
    const msg = data.choices?.[0]?.message ?? {};
    // llama-server `--reasoning-format deepseek` tách thinking vào `reasoning_content`;
    // một số backend khác nhét thinking vào content với marker. Ưu tiên content,
    // rồi mới thử reasoning_content, cuối cùng stripThinking() làm lớp chắn an toàn.
    let content: string = msg.content ?? '';
    if (!content && typeof msg.reasoning_content === 'string') content = msg.reasoning_content;
    return stripThinking(content);
  }

  /**
   * POST /v1/chat/completions với timeout + retry/backoff.
   * - Retry khi lỗi mạng/timeout hoặc HTTP 429/5xx (tối đa 3 lần).
   * - Không retry khi caller chủ động abort hoặc HTTP 4xx.
   */
  private async postChat(
    body: Record<string, unknown>,
    signal?: AbortSignal,
    timeoutMs = 0
  ): Promise<Response> {
    const maxAttempts = 3;

    for (let attempt = 1; ; attempt++) {
      const controller = new AbortController();
      let timedOut = false;
      const onAbort = () => controller.abort();
      if (signal) {
        if (signal.aborted) controller.abort();
        else signal.addEventListener('abort', onAbort, { once: true });
      }
      const timer =
        timeoutMs > 0
          ? setTimeout(() => {
              timedOut = true;
              controller.abort();
            }, timeoutMs)
          : null;

      let res: Response;
      try {
        res = await fetch(`${this.baseUrl}/v1/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
      } catch (err) {
        if (signal?.aborted) throw err;
        if (attempt < maxAttempts) {
          await sleep(400 * attempt);
          continue;
        }
        throw timedOut
          ? new Error(`LLM timeout sau ${timeoutMs}ms (${maxAttempts} lần thử)`)
          : err;
      } finally {
        if (timer) clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      }

      if (res.ok) return res;

      if ((res.status >= 500 || res.status === 429) && attempt < maxAttempts) {
        await res.text().catch(() => '');
        await sleep(400 * attempt);
        continue;
      }

      const text = await res.text();
      throw new Error(`LLM API error ${res.status}: ${text.slice(0, 500)}`);
    }
  }

  /**
   * Streaming generation — yields chunks.
   *
   * Lưu ý: thinking trace có thể bị chia nhỏ giữa các chunk nên không thể strip an toàn
   * theo từng chunk. Caller phải gom lại và gọi `stripThinking()` trước khi dùng.
   */
  async *stream(opts: GenerateOptions): AsyncGenerator<StreamChunk> {
    // Streaming có thể kéo dài vài phút; chỉ dựa vào signal của caller,
    // không đặt timeout tổng (timeout sẽ cắt giữa dòng).
    const res = await this.postChat(this.samplingBody(opts, true), opts.signal, 0);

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
        if (!trimmed || !trimmed.startsWith('data:')) continue;
        const data = trimmed.slice(5).trimStart();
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

// Singleton — có thể gắn settings repo sau khi khởi tạo (server start).
let _instance: LlmClient | null = null;
export function getLlmClient(): LlmClient {
  if (!_instance) _instance = new LlmClient();
  return _instance;
}

/** Reset singleton (dùng trong test). */
export function resetLlmClient(): void {
  _instance = null;
}
