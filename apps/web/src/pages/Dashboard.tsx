import { useEffect, useState } from 'react';
import api from '../lib/api';
import type { HealthResponse, ModelsResponse, Story } from '../types';

type Notice = { type: 'ok' | 'error'; text: string } | null;

export default function Dashboard() {
  const [stories, setStories] = useState<Story[]>([]);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [model, setModel] = useState<{ active: string; configured: string; runtime: string } | null>(null);
  const [models, setModels] = useState<ModelsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyModel, setBusyModel] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  const refreshModelInfo = () => {
    Promise.all([api.health(), api.getModel(), api.getModels()])
      .then(([h, m, list]) => {
        setHealth(h);
        setModel(m);
        setModels(list);
      })
      .catch((err: unknown) => {
        setNotice({ type: 'error', text: err instanceof Error ? err.message : String(err) });
      });
  };

  useEffect(() => {
    Promise.all([api.health(), api.getStories(), api.getModel(), api.getModels()])
      .then(([h, s, m, list]) => {
        setHealth(h);
        setStories(s);
        setModel(m);
        setModels(list);
      })
      .catch((err: unknown) => {
        setNotice({ type: 'error', text: err instanceof Error ? err.message : String(err) });
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSetDefault = async (id: string) => {
    setBusyModel(id);
    setNotice(null);
    try {
      await api.setModel(id);
      refreshModelInfo();
      setNotice({
        type: 'ok',
        text: `Đã đặt "${id}" làm model mặc định. Cần reload để nạp file thật.`,
      });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusyModel(null);
    }
  };

  const handleReload = async (id: string) => {
    if (!window.confirm(`Nạp lại llama-server với model "${id}"? Job đang chạy sẽ bị chặn.`)) {
      return;
    }
    setBusyModel(id);
    setNotice(null);
    try {
      const res = await api.reloadModel(id);
      refreshModelInfo();
      setNotice({ type: 'ok', text: res.message ?? `Đã nạp ${id}.` });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusyModel(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <i className="fa-solid fa-spinner fa-spin text-2xl" style={{ color: 'var(--color-primary)' }}></i>
      </div>
    );
  }

  const queueInfo = health?.queue;

  return (
    <div className="p-8 max-w-5xl mx-auto" style={{ animation: 'fadeIn 0.3s ease-out' }}>
      <h1 className="text-3xl font-bold tracking-tight mb-8">
        <i className="fa-solid fa-gauge-high mr-3" style={{ color: 'var(--color-primary)' }}></i>
        Bảng điều khiển
      </h1>

      {notice && (
        <div
          className="card p-4 mb-6 text-sm flex items-center gap-2"
          style={{
            color: notice.type === 'ok' ? '#4ade80' : '#f87171',
            borderColor: notice.type === 'ok' ? '#4ade80' : '#f87171',
          }}
        >
          <i className={`fa-solid ${notice.type === 'ok' ? 'fa-check-circle' : 'fa-triangle-exclamation'}`}></i>
          <span className="flex-1">{notice.text}</span>
          <button className="btn-ghost text-xs" onClick={() => setNotice(null)}>
            Đóng
          </button>
        </div>
      )}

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
                Model: {model?.active ?? health?.llm.activeModel ?? health?.llm.model}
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
          {queueInfo && (
            <p className="text-xs mt-2" style={{ color: 'var(--color-text-muted)' }}>
              <i className="fa-solid fa-list-check mr-1"></i>
              Queue: {queueInfo.busy ? 'đang chạy' : 'rảnh'}
              {queueInfo.pending > 0 ? ` · ${queueInfo.pending} chờ` : ''}
            </p>
          )}
        </div>
      </div>

      {/* Model Lab */}
      <h2 className="text-lg font-semibold mb-2">
        <i className="fa-solid fa-flask mr-2" style={{ color: 'var(--color-accent)' }}></i>
        Model Lab — test khả năng viết truyện
      </h2>
      <p className="text-xs mb-4" style={{ color: 'var(--color-text-muted)' }}>
        Chỉ 1 model chạy tại một thời điểm (VRAM 8GB). “Đặt mặc định” chỉ đổi tên model gửi kèm
        request; “Nạp” mới thật sự restart llama-server (~30–60s). Chạy{' '}
        <code>make eval-models</code> để chấm cả 3 model trên cùng bộ prompt.
      </p>

      <div className="card p-0 overflow-hidden mb-8">
        {(models?.models ?? []).map((m) => {
          const isActive = m.active || m.id === model?.active;
          return (
            <div
              key={m.id}
              className="flex flex-wrap items-center gap-3 p-4 border-b last:border-b-0"
            >
              <div className="flex-1 min-w-48">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm">{m.id}</span>
                  {isActive && <span className="badge-accent text-xs">active</span>}
                  {!m.exists && (
                    <span className="badge-primary text-xs" style={{ color: '#f87171' }}>
                      chưa tải
                    </span>
                  )}
                </div>
                <p className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
                  {m.relPath}
                </p>
              </div>
              <button
                className="btn-ghost text-xs"
                disabled={busyModel !== null}
                onClick={() => handleSetDefault(m.id)}
              >
                <i className="fa-solid fa-check"></i> Đặt mặc định
              </button>
              <button
                className="btn-primary text-xs"
                disabled={busyModel !== null || !m.exists}
                onClick={() => handleReload(m.id)}
              >
                {busyModel === m.id ? (
                  <i className="fa-solid fa-spinner fa-spin"></i>
                ) : (
                  <i className="fa-solid fa-rotate"></i>
                )}{' '}
                Nạp
              </button>
            </div>
          );
        })}
        {(models?.models ?? []).length === 0 && (
          <p className="p-4 text-sm" style={{ color: 'var(--color-text-muted)' }}>
            Không đọc được model nào từ require.txt.
          </p>
        )}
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
