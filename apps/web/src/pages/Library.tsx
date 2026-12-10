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
    <div className="p-8 max-w-6xl mx-auto animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            <i className="fa-solid fa-book-open text-primary mr-3"></i>
            Thư viện truyện
          </h1>
          <p className="text-text-muted mt-1">Quản lý và viết truyện với AI</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn-primary">
          <i className="fa-solid fa-plus"></i>
          Truyện mới
        </button>
      </div>

      {/* Create modal */}
      {showCreate && (
        <div className="card p-6 mb-8 animate-slide-up">
          <h3 className="text-lg font-semibold mb-4">
            <i className="fa-solid fa-feather-pointed text-accent mr-2"></i>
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
              placeholder="Thể loại (vd: fantasy,_romance)..."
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
            <div key={i} className="card p-6 animate-pulse">
              <div className="h-5 bg-surface rounded w-3/4 mb-3"></div>
              <div className="h-3 bg-surface rounded w-1/2"></div>
            </div>
          ))}
        </div>
      ) : stories.length === 0 ? (
        <div className="text-center py-20 text-text-muted">
          <i className="fa-solid fa-book text-5xl mb-4 opacity-30"></i>
          <p className="text-lg">Chưa có truyện nào. Tạo truyện đầu tiên吧!</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {stories.map((story) => (
            <Link key={story.id} to={`/story/${story.id}`} className="card p-6 group">
              <div className="flex items-start justify-between">
                <h3 className="text-lg font-semibold group-hover:text-primary transition-colors">
                  {story.title}
                </h3>
                <span
                  className={`badge-${
                    story.status === 'done' ? 'accent' : 'primary'
                  }`}
                >
                  {story.status === 'draft' ? 'Bản nháp' : story.status === 'writing' ? 'Đang viết' : 'Hoàn thành'}
                </span>
              </div>
              {story.synopsis && (
                <p className="text-text-muted text-sm mt-2 line-clamp-2">{story.synopsis}</p>
              )}
              <div className="flex items-center gap-3 mt-4 text-xs text-text-muted">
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
