/**
 * progress — kiểu sự kiện tiến trình dùng chung giữa generation service,
 * job queue và SSE routes.
 *
 * Tách file riêng để generationService và jobQueue không import vòng lặp nhau.
 */

export type JobStage =
  | 'queued'
  | 'outline'
  | 'scene'
  | 'summarize'
  | 'done'
  | 'error'
  | 'cancelled';

export type LlmPhaseName = 'planning' | 'writing' | 'summarize' | 'review';

export interface ProgressEvent {
  jobId: string;
  stage: JobStage;
  phase?: LlmPhaseName;
  message: string;
  /** 0..1 */
  progress: number;
  data?: unknown;
}

/** Callback mà service dùng để báo tiến trình; queue sẽ gắn thêm jobId. */
export type ProgressSink = (evt: Omit<ProgressEvent, 'jobId'>) => void;

export function isTerminalStage(stage: JobStage): boolean {
  return stage === 'done' || stage === 'error' || stage === 'cancelled';
}

/** Lỗi do AbortController (hủy job) hoặc timeout. */
export function isAbortError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name === 'AbortError' || err.name === 'TimeoutError';
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
