import type { Story, Chapter, Scene, Job, ProgressEvent, HealthResponse } from '../types';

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

export const api = {
  // Health
  health: () => request<HealthResponse>('/health'),

  // System (BNS-05)
  getModel: () => request<{ active: string; configured: string; runtime: string }>('/system/model'),
  setModel: (model: string) =>
    request<{ ok: boolean; active: string }>('/system/model', {
      method: 'POST',
      body: JSON.stringify({ model }),
    }),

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
    request<Chapter>(`/stories/${storyId}/chapters`, { method: 'POST', body: JSON.stringify(data ?? {}) }),
  updateChapter: (storyId: string, chId: string, data: Partial<Chapter>) =>
    request<Chapter>(`/stories/${storyId}/chapters/${chId}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteChapter: (storyId: string, chId: string) =>
    request<void>(`/stories/${storyId}/chapters/${chId}`, { method: 'DELETE' }),

  // Scenes
  getScenes: (storyId: string, chId: string) =>
    request<Scene[]>(`/stories/${storyId}/chapters/${chId}/scenes`),

  // Summarize
  summarizeChapter: (storyId: string, chId: string) =>
    request<{ summary: string }>(`/stories/${storyId}/chapters/${chId}/summarize`, { method: 'POST' }),

  // Jobs
  getJobs: (storyId: string) => request<Job[]>(`/stories/${storyId}/jobs`),

  // Generate chapter (SSE)
  generateChapter: (
    storyId: string,
    data: { title?: string; sceneCount?: number },
    onProgress: (evt: ProgressEvent) => void
  ): Promise<void> => {
    return new Promise((resolve, reject) => {
      fetch(`${BASE}/stories/${storyId}/chapters/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }).then(async (res) => {
        const reader = res.body?.getReader();
        if (!reader) return reject(new Error('No stream'));
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const evt = JSON.parse(line.slice(6)) as ProgressEvent;
                onProgress(evt);
                if (evt.stage === 'done' || evt.stage === 'error') {
                  resolve();
                  return;
                }
              } catch {}
            }
          }
        }
        resolve();
      }).catch(reject);
    });
  },
};

export default api;
