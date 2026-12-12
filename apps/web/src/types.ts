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

export interface Chapter {
  id: string;
  story_id: string;
  idx: number;
  title: string;
  summary: string;
  content: string;
  word_count: number;
  status: 'draft' | 'generating' | 'done';
  created_at: string;
  updated_at: string;
}

export interface Scene {
  id: string;
  chapter_id: string;
  idx: number;
  goal: string;
  content: string;
  word_count: number;
  status: 'draft' | 'done';
  created_at: string;
}

export interface Job {
  id: string;
  kind: string;
  story_id: string | null;
  chapter_id: string | null;
  status: 'queued' | 'running' | 'done' | 'error' | 'cancelled';
  progress: number;
  message: string;
  error: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProgressEvent {
  jobId: string;
  stage:
    | 'queued'
    | 'outline'
    | 'scene'
    | 'summarize'
    | 'done'
    | 'error'
    | 'cancelled';
  phase?: 'planning' | 'writing' | 'summarize' | 'review';
  message: string;
  progress: number;
  data?: any;
}

export interface ModelEntry {
  id: string;
  name: string;
  path: string;
  relPath: string;
  exists: boolean;
  active: boolean;
}

export interface ModelsResponse {
  active: string;
  configured: string;
  runtime: string;
  models: ModelEntry[];
}

export interface HealthResponse {
  ok: boolean;
  db: string;
  llm: {
    ok: boolean;
    message?: string;
    /** Model id llama-server đang nạp thật (từ /v1/models). */
    model: string;
    /** Model active theo settings/env (tên gửi kèm request). */
    activeModel: string;
    endpoint: string;
    reasoningEffort: string;
  };
  queue?: {
    busy: boolean;
    pending: number;
    activeJobId: string | null;
  };
  ts: string;
}
