import type {
  Story,
  Chapter,
  Scene,
  Job,
  ProgressEvent,
  HealthResponse,
  ModelsResponse,
} from '../types';

const BASE = '/api';

async function request<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`${res.status}: ${err}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

function isTerminal(stage: ProgressEvent['stage']): boolean {
  return stage === 'done' || stage === 'error' || stage === 'cancelled';
}

export const api = {
  // Health
  health: () => request<HealthResponse>('/health'),

  // System (BNS-05 / V6.9)
  getModel: () =>
    request<{ active: string; configured: string; runtime: string }>('/system/model'),
  getModels: () => request<ModelsResponse>('/system/models'),
  setModel: (model: string) =>
    request<{ ok: boolean; active: string }>('/system/model', {
      method: 'POST',
      body: JSON.stringify({ model }),
    }),
  reloadModel: (model: string) =>
    request<{ ok: boolean; active: string; runtime: string; message?: string }>(
      '/system/reload-model',
      { method: 'POST', body: JSON.stringify({ model }) }
    ),

  // Stories
  getStories: () => request<Story[]>('/stories'),
  getStory: (id: string) => request<Story>(`/stories/${id}`),
  createStory: (data: { title: string; synopsis?: string; genre?: string }) =>
    request<Story>('/stories', { method: 'POST', body: JSON.stringify(data) }),
  updateStory: (id: string, data: Partial<Story>) =>
    request<Story>(`/stories/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteStory: (id: string) => request<void>(`/stories/${id}`, { method: 'DELETE' }),

  // Chapters
  getChapters: (storyId: string) => request<Chapter[]>(`/stories/${storyId}/chapters`),
  getChapter: (storyId: string, chId: string) =>
    request<Chapter>(`/stories/${storyId}/chapters/${chId}`),
  createChapter: (storyId: string, data?: { title?: string }) =>
    request<Chapter>(`/stories/${storyId}/chapters`, {
      method: 'POST',
      body: JSON.stringify(data ?? {}),
    }),
  updateChapter: (storyId: string, chId: string, data: Partial<Chapter>) =>
    request<Chapter>(`/stories/${storyId}/chapters/${chId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteChapter: (storyId: string, chId: string) =>
    request<void>(`/stories/${storyId}/chapters/${chId}`, { method: 'DELETE' }),

  // Scenes
  getScenes: (storyId: string, chId: string) =>
    request<Scene[]>(`/stories/${storyId}/chapters/${chId}/scenes`),

  // Summarize
  summarizeChapter: (storyId: string, chId: string) =>
    request<{ summary: string }>(`/stories/${storyId}/chapters/${chId}/summarize`, {
      method: 'POST',
    }),

  // Jobs
  getJobs: (storyId: string) => request<Job[]>(`/stories/${storyId}/jobs`),
  getJob: (jobId: string) => request<Job>(`/jobs/${jobId}`),
  cancelJob: (jobId: string) =>
    request<{ ok: boolean; jobId: string; status: string }>(`/jobs/${jobId}/cancel`, {
      method: 'POST',
    }),

  /**
   * Generate chapter (SSE). Server đưa job vào queue và stream tiến trình.
   * - `onProgress`: mọi event tiến trình.
   * - `onJob`: nhận jobId ngay khi server tạo job (để gọi cancel).
   */
  generateChapter: (
    storyId: string,
    data: { title?: string; sceneCount?: number },
    onProgress: (evt: ProgressEvent) => void,
    onJob?: (jobId: string) => void
  ): Promise<void> => {
    return new Promise((resolve, reject) => {
      fetch(`${BASE}/stories/${storyId}/chapters/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
        .then(async (res) => {
          if (!res.ok) {
            const text = await res.text();
            reject(new Error(`${res.status}: ${text}`));
            return;
          }

          const reader = res.body?.getReader();
          if (!reader) {
            reject(new Error('Server không trả stream SSE'));
            return;
          }

          const decoder = new TextDecoder();
          let buffer = '';

          /** Trả true nếu gặp event kết thúc. */
          const handleLine = (line: string): boolean => {
            if (!line.startsWith('data:')) return false;
            const raw = line.slice(5).trim();
            if (!raw) return false;

            let parsed: unknown;
            try {
              parsed = JSON.parse(raw);
            } catch {
              return false;
            }

            const obj = parsed as Partial<ProgressEvent> & { jobId?: string };
            if (obj.jobId && !obj.stage) {
              onJob?.(obj.jobId);
              return false;
            }
            if (!obj.stage) return false;

            const evt = obj as ProgressEvent;
            onProgress(evt);
            return isTerminal(evt.stage);
          };

          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() ?? '';
              for (const line of lines) {
                if (handleLine(line.trim())) {
                  resolve();
                  return;
                }
              }
            }
            if (buffer.trim()) handleLine(buffer.trim());
            resolve();
          } catch (err) {
            reject(err);
          }
        })
        .catch(reject);
    });
  },
};

export default api;
