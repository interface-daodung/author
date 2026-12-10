import { useEffect, useState } from 'react';
import api from '../lib/api';
import type { Story } from '../types';

export default function Dashboard() {
  const [stories, setStories] = useState<Story[]>([]);
  const [health, setHealth] = useState<{ ok: boolean; db: string; llm: { ok: boolean } } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.health(), api.getStories()])
      .then(([h, s]) => {
        setHealth(h);
        setStories(s);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <i className="fa-solid fa-spinner fa-spin text-2xl text-primary"></i>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-5xl mx-auto animate-fade-in">
      <h1 className="text-3xl font-bold tracking-tight mb-8">
        <i className="fa-solid fa-gauge-high text-primary mr-3"></i>
        Bảng điều khiển
      </h1>

      {/* Status cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="card p-5">
          <div className="flex items-center gap-3 mb-2">
            <i className="fa-solid fa-database text-accent"></i>
            <span className="text-sm text-text-muted">Database</span>
          </div>
          <p className="text-xl font-semibold capitalize">{health?.db ?? '?'}</p>
        </div>

        <div className="card p-5">
          <div className="flex items-center gap-3 mb-2">
            <i className={`fa-solid fa-microchip ${health?.llm.ok ? 'text-green-400' : 'text-red-400'}`}></i>
            <span className="text-sm text-text-muted">LLM Server</span>
          </div>
          <p className="text-xl font-semibold">
            {health?.llm.ok ? (
              <span className="text-green-400">
                <i className="fa-solid fa-check-circle mr-1"></i>Online
              </span>
            ) : (
              <span className="text-red-400">
                <i className="fa-solid fa-times-circle mr-1"></i>Offline
              </span>
            )}
          </p>
        </div>

        <div className="card p-5">
          <div className="flex items-center gap-3 mb-2">
            <i className="fa-solid fa-book text-primary"></i>
            <span className="text-sm text-text-muted">Truyện</span>
          </div>
          <p className="text-xl font-semibold">{stories.length}</p>
        </div>
      </div>

      {/* Stories overview */}
      <h2 className="text-lg font-semibold mb-4">
        <i className="fa-solid fa-list-check text-accent mr-2"></i>
        Truyện đang viết
      </h2>
      {stories.length === 0 ? (
        <div className="card p-8 text-center text-text-muted">
          <i className="fa-solid fa-inbox text-3xl mb-3 opacity-30"></i>
          <p>Chưa có truyện nào. Vào thư viện để tạo truyện mới.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {stories.map((story) => (
            <div key={story.id} className="card p-4 flex items-center justify-between">
              <div>
                <h3 className="font-medium">{story.title}</h3>
                <p className="text-xs text-text-muted mt-1">
                  {story.genre && <span className="mr-3"><i className="fa-solid fa-tag mr-1"></i>{story.genre}</span>}
                  <span><i className="fa-regular fa-clock mr-1"></i>{new Date(story.updated_at).toLocaleDateString('vi-VN')}</span>
                </p>
              </div>
              <span className={`badge-${story.status === 'done' ? 'accent' : 'primary'}`}>
                {story.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
