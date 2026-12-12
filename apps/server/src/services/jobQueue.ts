/**
 * JobQueue — hàng đợi job trong tiến trình, chạy TUẦN TỰ (concurrency = 1).
 *
 * Lý do: GPU 8GB chỉ chứa vừa 1 model + 1 context. Hai request generate chạy
 * song song sẽ tranh VRAM và có thể OOM. Queue này đảm bảo mỗi lúc chỉ 1 job
 * gọi llama-server.
 *
 * Đặc điểm:
 *  - Persist trạng thái + progress vào bảng `jobs` (sống sót qua reload UI).
 *  - Mỗi job có AbortController → hủy được job đang chạy hoặc đang chờ.
 *  - Giữ history sự kiện để SSE có thể replay khi client reconnect.
 *  - Có pause/resume để phục vụ reload model (V6.9).
 *
 * Giới hạn có chủ đích: queue nằm trong bộ nhớ tiến trình. Nếu server restart,
 * job đang chạy bị đánh dấu `error` (không tự resume). Auto-resume để dành cho
 * task T4.1 khi có worker tách riêng.
 */
import type { Job } from '../repositories/jobRepository.js';
import {
  errorMessage,
  isAbortError,
  isTerminalStage,
  type ProgressEvent,
} from './progress.js';

/**
 * Phần tối thiểu của JobRepository mà queue cần. Khai báo interface để test
 * có thể inject store in-memory mà không phụ thuộc better-sqlite3.
 */
export interface JobStore {
  create(kind: string, storyId?: string, chapterId?: string, payload?: unknown): Promise<Job>;
  get(id: string): Promise<Job | undefined>;
  update(id: string, patch: Partial<Omit<Job, 'created_at' | 'updated_at'>>): Promise<void>;
  listByStatus(status: Job['status'], limit?: number): Promise<Job[]>;
}

export interface JobContext {
  jobId: string;
  signal: AbortSignal;
  /** Báo tiến trình; queue tự gắn jobId + persist vào DB. */
  progress: (evt: Omit<ProgressEvent, 'jobId'>) => void;
}

export interface EnqueueOptions {
  kind: string;
  storyId?: string;
  chapterId?: string;
  payload?: Record<string, unknown>;
  run: (ctx: JobContext) => Promise<void>;
}

interface QueueItem {
  id: string;
  controller: AbortController;
  events: ProgressEvent[];
  listeners: Set<(evt: ProgressEvent) => void>;
  finished: boolean;
  cancelled: boolean;
  run: (ctx: JobContext) => Promise<void>;
}

export interface JobSubscription {
  /** Sự kiện đã xảy ra trước khi subscribe (để replay không mất event). */
  history: ProgressEvent[];
  unsubscribe: () => void;
}

const MAX_HISTORY = 300;
const MAX_ITEMS = 200;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function lastProgress(item: QueueItem): number {
  const last = item.events[item.events.length - 1];
  return last ? last.progress : 0;
}

export class JobQueue {
  private pending: QueueItem[] = [];
  private active: QueueItem | null = null;
  private items = new Map<string, QueueItem>();
  private paused = false;

  constructor(private jobs: JobStore) {}

  /** Tạo job trong DB rồi đưa vào hàng đợi. */
  async enqueue(opts: EnqueueOptions): Promise<Job> {
    const job = await this.jobs.create(opts.kind, opts.storyId, opts.chapterId, opts.payload);

    const item: QueueItem = {
      id: job.id,
      controller: new AbortController(),
      events: [],
      listeners: new Set(),
      finished: false,
      cancelled: false,
      run: opts.run,
    };

    this.items.set(item.id, item);
    this.pruneItems();

    // Job vừa tạo đã ở trạng thái queued trong DB; chỉ emit cho client.
    this.emit(item, { stage: 'queued', message: 'Đã vào hàng đợi...', progress: 0 });

    void this.pump();
    return job;
  }

  /**
   * Hủy job theo id.
   * - Job đang chờ: bỏ khỏi queue, đánh dấu cancelled ngay.
   * - Job đang chạy: abort signal; runner sẽ dừng ở lần gọi LLM kế tiếp.
   * Trả về false nếu job không còn trong queue (đã xong / server restart).
   */
  cancel(jobId: string): boolean {
    const item = this.items.get(jobId);
    if (!item || item.finished) return false;

    item.cancelled = true;

    if (this.active?.id === jobId) {
      item.controller.abort();
      return true;
    }

    const idx = this.pending.findIndex((it) => it.id === jobId);
    if (idx === -1) return false;

    this.pending.splice(idx, 1);
    item.finished = true;
    void this.finishCancelled(item);
    return true;
  }

  /**
   * Theo dõi job. Trả về history để client replay rồi nhận tiếp event live.
   * Trả null nếu job không còn trong bộ nhớ queue.
   */
  subscribe(jobId: string, listener: (evt: ProgressEvent) => void): JobSubscription | null {
    const item = this.items.get(jobId);
    if (!item) return null;

    item.listeners.add(listener);
    return {
      history: [...item.events],
      unsubscribe: () => {
        item.listeners.delete(listener);
      },
    };
  }

  /** Đang có job chạy? (dùng để chặn reload model khi đang sinh). */
  isBusy(): boolean {
    return this.active !== null;
  }

  pendingCount(): number {
    return this.pending.length;
  }

  activeJobId(): string | null {
    return this.active?.id ?? null;
  }

  /** Tạm dừng nhận job mới (job đang chạy vẫn tiếp tục). */
  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
    void this.pump();
  }

  /**
   * Đánh dấu các job dở dang sau khi server restart. Không tự resume vì payload
   * chưa đủ để dựng lại toàn bộ pipeline; UI sẽ thấy lỗi rõ ràng.
   */
  async recoverInterrupted(): Promise<number> {
    let count = 0;
    for (const status of ['running', 'queued'] as const) {
      const rows = await this.jobs.listByStatus(status);
      for (const job of rows) {
        await this.jobs.update(job.id, {
          status: 'error',
          error: 'Server khởi động lại giữa chừng — job bị gián đoạn, hãy chạy lại.',
          message: 'Bị gián đoạn do server restart',
        });
        count += 1;
      }
    }
    return count;
  }

  /** Dừng queue khi shutdown: hủy job chờ, abort job đang chạy. */
  async shutdown(timeoutMs = 5000): Promise<void> {
    this.paused = true;
    for (const item of [...this.pending]) {
      this.cancel(item.id);
    }
    this.active?.controller.abort();

    const deadline = Date.now() + timeoutMs;
    while (this.active && Date.now() < deadline) {
      await sleep(100);
    }
  }

  private async pump(): Promise<void> {
    if (this.paused || this.active || this.pending.length === 0) return;

    const item = this.pending.shift()!;
    this.active = item;

    try {
      await this.jobs.update(item.id, {
        status: 'running',
        progress: 0,
        message: 'Bắt đầu xử lý...',
      });

      const ctx: JobContext = {
        jobId: item.id,
        signal: item.controller.signal,
        progress: (evt) => this.publish(item, evt),
      };

      await item.run(ctx);

      if (item.cancelled) {
        await this.finishCancelled(item);
      } else {
        await this.jobs.update(item.id, {
          status: 'done',
          progress: 1,
          message: 'Hoàn thành!',
          error: null,
        });
        if (!this.hasTerminalEvent(item)) {
          this.emit(item, { stage: 'done', message: 'Hoàn thành!', progress: 1 });
        }
      }
    } catch (err) {
      if (item.cancelled || isAbortError(err)) {
        await this.finishCancelled(item);
      } else {
        const message = errorMessage(err);
        await this.jobs.update(item.id, {
          status: 'error',
          error: message,
          message,
        });
        this.emit(item, { stage: 'error', message, progress: lastProgress(item) });
      }
    } finally {
      item.finished = true;
      this.active = null;
      void this.pump();
    }
  }

  private async finishCancelled(item: QueueItem): Promise<void> {
    const message = 'Đã hủy theo yêu cầu';
    await this.jobs.update(item.id, {
      status: 'cancelled',
      message,
      error: null,
    });
    if (!this.hasTerminalEvent(item)) {
      this.emit(item, {
        stage: 'cancelled',
        message,
        progress: lastProgress(item),
      });
    }
  }

  private publish(item: QueueItem, evt: Omit<ProgressEvent, 'jobId'>): void {
    this.emit(item, evt);
    // Persist không chặn pipeline; lỗi DB chỉ log để không làm chết job.
    void this.jobs
      .update(item.id, { progress: evt.progress, message: evt.message })
      .catch((err: unknown) => {
        console.error('[jobQueue] persist progress failed:', errorMessage(err));
      });
  }

  private emit(item: QueueItem, evt: Omit<ProgressEvent, 'jobId'>): void {
    const full: ProgressEvent = { jobId: item.id, ...evt };
    item.events.push(full);
    if (item.events.length > MAX_HISTORY) item.events.shift();
    for (const listener of item.listeners) {
      try {
        listener(full);
      } catch {
        // Một client lỗi không được làm hỏng job.
      }
    }
  }

  private hasTerminalEvent(item: QueueItem): boolean {
    return item.events.some((evt) => isTerminalStage(evt.stage));
  }

  /** Dọn item đã xong để bộ nhớ không tăng vô hạn. */
  private pruneItems(): void {
    if (this.items.size <= MAX_ITEMS) return;
    for (const [id, item] of this.items) {
      if (item.finished) {
        this.items.delete(id);
        return;
      }
    }
  }
}
