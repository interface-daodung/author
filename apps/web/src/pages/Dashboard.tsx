import { useEffect, useState } from 'react';
import api from '../lib/api';
import type { Story } from '../types';

export default function Dashboard() {
  const [stories, setStories] = useState<Story[]>([]);
  const [health, setHealth] = useState<{ ok: boolean; db: string; llm: { ok: boolean; model?: string; activeModel?: string } } | null>(null);
  const [model, setModel] = useState<{ active: string; configured: string; runtime: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.health(), api.getStories(), api.getModel()])
      .then(([h, s, m]) => {
        setHealth(h);
        setStories(s);
        setModel(m);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <i className="fa-solid fa-spinner fa-spin text-2xl" style={{ color: 'var(--color-primary)' }}></i>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-5xl mx-auto" style={{ animation: 'fadeIn 0.3s ease-out' }}>
      <h1 className="text-3xl font-bold tracking-tight mb-8">
        <i className="fa-solid fa-gauge-high mr-3" style={{ color: 'var(--color-primary)' }}></i>
        Bảng điều khiển
      </h1>

      {/* Status cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="card p-5">
          <div className="flex items-center gap-3 mb-2">
            <i className="fa-solid fa-database" style={{ color: 'var(--color-accent)' }}></i>
            <span className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Database</span>
          </div>
          <p className="text-xl font-semibold capitalize" style={{ color: 'var(--color-text)' }}>
            {health?.db ?? '?'}
          </p>
        </div>

        <div className="card p-5">
          <div className="flex items-center gap-3 mb-2">
            <i
              className={`fa-solid fa-microchip`}
              style={{ color: health?.llm.ok ? '#4ade80' : '#f87171' }}
            ></i>
            <span className="text-sm" style={{ color: 'var(--color-text-muted)' }}>LLM Server</span>
          </div>
          <p className="text-xl font-semibold">
            {health?.llm.ok ? (
              <span style={{ color: '#4ade80' }}>
                <i className="fa-solid fa-check-circle mr-1"></i>Online
              </span>
            ) : (
              <span style={{ color: '#f87171' }}>
                <i className="fa-solid fa-times-circle mr-1"></i>Offline
              </span>
            )}
          </p>
          {health?.llm.ok && (
            <p className="text-xs mt-2 truncate" title={model?.active ?? undefined}>
              <i className="fa-solid fa-cube mr-1" style={{ color: 'var(--color-accent)' }}></i>
              <span style={{ color: 'var(--color-text-muted)' }}>
                Model: {model?.active ?? health.llm.activeModel ?? health.llm.model}
              </span>
            </p>
          )}
        </div>

        <div className="card p-5">
          <div className="flex items-center gap-3 mb-2">
            <i className="fa-solid fa-book" style={{ color: 'var(--color-primary)' }}></i>
            <span className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Truyện</span>
          </div>
          <p className="text-xl font-semibold" style={{ color: 'var(--color-text)' }}>
            {stories.length}
          </p>
        </div>
      </div>

      {/* Stories overview */}
      <h2 className="text-lg font-semibold mb-4">
        <i className="fa-solid fa-list-check mr-2" style={{ color: 'var(--color-accent)' }}></i>
        Truyện đang viết
      </h2>
      {stories.length === 0 ? (
        <div className="card p-8 text-center" style={{ color: 'var(--color-text-muted)' }}>
          <i className="fa-solid fa-inbox text-3xl mb-3 block opacity-30"></i>
          <p>Chưa có truyện nào. Vào thư viện để tạo truyện mới.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {stories.map((story) => (
            <div key={story.id} className="card p-4 flex items-center justify-between">
              <div>
                <h3 className="font-medium" style={{ color: 'var(--color-text)' }}>{story.title}</h3>
                <p className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
                  {story.genre && <span className="mr-3"><i className="fa-solid fa-tag mr-1"></i>{story.genre}</span>}
                  <span><i className="fa-regular fa-clock mr-1"></i>{new Date(story.updated_at).toLocaleDateString('vi-VN')}</span>
                </p>
              </div>
              <span className={story.status === 'done' ? 'badge-accent' : 'badge-primary'}>
                {story.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
