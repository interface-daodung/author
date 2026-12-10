import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import type { Story } from '../types';

export default function Library() {
  const [stories, setStories] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newGenre, setNewGenre] = useState('');

  useEffect(() => {
    api.getStories().then(setStories).finally(() => setLoading(false));
  }, []);

  const handleCreate = async () => {
    if (!newTitle.trim()) return;
    const story = await api.createStory({ title: newTitle.trim(), genre: newGenre.trim() });
    setStories((prev) => [story, ...prev]);
    setNewTitle('');
    setNewGenre('');
    setShowCreate(false);
  };

  return (
    <div className="p-8 max-w-6xl mx-auto" style={{ animation: 'fadeIn 0.3s ease-out' }}>
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight" style={{ color: 'var(--color-text)' }}>
            <i className="fa-solid fa-book-open mr-3" style={{ color: 'var(--color-primary)' }}></i>
            Thư viện truyện
          </h1>
          <p className="mt-1" style={{ color: 'var(--color-text-muted)' }}>Quản lý và viết truyện với AI</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn-primary">
          <i className="fa-solid fa-plus"></i>
          Truyện mới
        </button>
      </div>

      {/* Create modal */}
      {showCreate && (
        <div className="card p-6 mb-8" style={{ animation: 'slideUp 0.3s ease-out' }}>
          <h3 className="text-lg font-semibold mb-4">
            <i className="fa-solid fa-feather-pointed mr-2" style={{ color: 'var(--color-accent)' }}></i>
            Tạo truyện mới
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              className="input"
              placeholder="Tên truyện..."
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
              autoFocus
            />
            <input
              className="input"
              placeholder="Thể loại (vd: fantasy, romance)..."
              value={newGenre}
              onChange={(e) => setNewGenre(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
            />
          </div>
          <div className="flex gap-2 mt-4">
            <button onClick={handleCreate} className="btn-primary">
              <i className="fa-solid fa-check"></i> Tạo
            </button>
            <button onClick={() => setShowCreate(false)} className="btn-ghost">
              Hủy
            </button>
          </div>
        </div>
      )}

      {/* Story grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="card p-6" style={{ animation: 'pulse 2s infinite' }}>
              <div className="h-5 rounded w-3/4 mb-3" style={{ background: 'var(--color-border)' }}></div>
              <div className="h-3 rounded w-1/2" style={{ background: 'var(--color-border)' }}></div>
            </div>
          ))}
        </div>
      ) : stories.length === 0 ? (
        <div className="text-center py-20" style={{ color: 'var(--color-text-muted)' }}>
          <i className="fa-solid fa-book text-5xl mb-4 block opacity-30"></i>
          <p className="text-lg">Chưa có truyện nào. Tạo truyện đầu tiên!</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {stories.map((story) => (
            <Link key={story.id} to={`/story/${story.id}`} className="card p-6 block group">
              <div className="flex items-start justify-between">
                <h3 className="text-lg font-semibold transition-colors" style={{ color: 'var(--color-text)' }}>
                  {story.title}
                </h3>
                <span className={story.status === 'done' ? 'badge-accent' : 'badge-primary'}>
                  {story.status === 'draft' ? 'Bản nháp' : story.status === 'writing' ? 'Đang viết' : 'Hoàn thành'}
                </span>
              </div>
              {story.synopsis && (
                <p className="text-sm mt-2 line-clamp-2" style={{ color: 'var(--color-text-muted)' }}>
                  {story.synopsis}
                </p>
              )}
              <div className="flex items-center gap-3 mt-4 text-xs" style={{ color: 'var(--color-text-muted)' }}>
                {story.genre && (
                  <span>
                    <i className="fa-solid fa-tag mr-1"></i>
                    {story.genre}
                  </span>
                )}
                <span>
                  <i className="fa-regular fa-clock mr-1"></i>
                  {new Date(story.updated_at).toLocaleDateString('vi-VN')}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
