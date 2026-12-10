import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../lib/api';
import type { Story, Chapter, ProgressEvent } from '../types';

export default function Reader() {
  const { storyId, chapterId } = useParams<{ storyId: string; chapterId?: string }>();
  const navigate = useNavigate();

  const [story, setStory] = useState<Story | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [currentChapter, setCurrentChapter] = useState<Chapter | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState<ProgressEvent | null>(null);
  const [showChapterList, setShowChapterList] = useState(false);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [genTitle, setGenTitle] = useState('');
  const [genScenes, setGenScenes] = useState(3);

  // Load story + chapters
  useEffect(() => {
    if (!storyId) return;
    Promise.all([api.getStory(storyId), api.getChapters(storyId)]).then(
      ([s, chs]) => {
        setStory(s);
        setChapters(chs);
        if (chapterId) {
          const ch = chs.find((c) => c.id === chapterId);
          if (ch) setCurrentChapter(ch);
        } else if (chs.length > 0) {
          // Auto-select last chapter
          const last = chs[chs.length - 1]!;
          setCurrentChapter(last);
          navigate(`/story/${storyId}/chapter/${last.id}`, { replace: true });
        }
      }
    ).finally(() => setLoading(false));
  }, [storyId, chapterId, navigate]);

  const handleGenerate = useCallback(async () => {
    if (!storyId) return;
    setGenerating(true);
    setProgress(null);
    setShowGenerateModal(false);

    await api.generateChapter(
      storyId,
      { title: genTitle || undefined, sceneCount: genScenes },
      (evt) => {
        setProgress(evt);
        if (evt.stage === 'done') {
          // Reload chapters
          api.getChapters(storyId).then((chs) => {
            setChapters(chs);
            const newCh = chs[chs.length - 1];
            if (newCh) {
              setCurrentChapter(newCh);
              navigate(`/story/${storyId}/chapter/${newCh.id}`, { replace: true });
            }
          });
          setGenerating(false);
        } else if (evt.stage === 'error') {
          setGenerating(false);
        }
      }
    );
  }, [storyId, genTitle, genScenes, navigate]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <i className="fa-solid fa-spinner fa-spin text-2xl text-primary"></i>
      </div>
    );
  }

  return (
    <div className="flex h-full">
      {/* Chapter sidebar */}
      <div
        className={`${
          showChapterList ? 'w-72' : 'w-0'
        } transition-all duration-300 overflow-hidden border-r bg-surface-alt flex flex-col`}
      >
        <div className="p-4 border-b">
          <h3 className="font-semibold text-sm text-text-muted">Danh sách chương</h3>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {chapters.map((ch, i) => (
            <button
              key={ch.id}
              onClick={() => {
                setCurrentChapter(ch);
                navigate(`/story/${storyId}/chapter/${ch.id}`);
                setShowChapterList(false);
              }}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                ch.id === currentChapter?.id
                  ? 'bg-primary/15 text-primary font-medium'
                  : 'text-text-muted hover:text-text-main hover:bg-surface'
              }`}
            >
              <span className="opacity-50 mr-2">#{i + 1}</span>
              {ch.title || `Chương ${i + 1}`}
              {ch.status === 'generating' && (
                <i className="fa-solid fa-spinner fa-spin ml-2 text-accent"></i>
              )}
            </button>
          ))}
          {chapters.length === 0 && (
            <p className="text-text-muted text-sm text-center py-4">Chưa có chương</p>
          )}
        </div>
      </div>

      {/* Main reader */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top bar */}
        <header className="flex items-center gap-3 px-6 h-14 border-b bg-surface-alt/50 glass">
          <button
            onClick={() => setShowChapterList(!showChapterList)}
            className="btn-ghost p-2"
            title="Danh sách chương"
          >
            <i className="fa-solid fa-list"></i>
          </button>
          <Link to="/" className="btn-ghost p-2" title="Về thư viện">
            <i className="fa-solid fa-arrow-left"></i>
          </Link>
          <div className="flex-1 min-w-0">
            <h2 className="font-semibold truncate">{story?.title}</h2>
          </div>
          <button
            onClick={() => setShowGenerateModal(true)}
            className="btn-primary text-sm"
            disabled={generating}
          >
            <i className="fa-solid fa-wand-magic-sparkles"></i>
            {generating ? 'Đang viết...' : 'Viết chương mới'}
          </button>
        </header>

        {/* Progress bar */}
        {generating && progress && (
          <div className="px-6 py-3 border-b bg-surface-alt/30">
            <div className="flex items-center gap-3 text-sm">
              <i className="fa-solid fa-gear fa-spin text-primary"></i>
              <span className="text-text-muted">{progress.message}</span>
              <div className="flex-1 h-1.5 bg-surface rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-500"
                  style={{ width: `${progress.progress * 100}%` }}
                ></div>
              </div>
              <span className="text-xs text-text-muted font-mono">
                {Math.round(progress.progress * 100)}%
              </span>
            </div>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-8">
          {currentChapter ? (
            <article className="max-w-3xl mx-auto animate-fade-in">
              <h1 className="text-2xl font-bold font-serif mb-2">
                {currentChapter.title || `Chương ${currentChapter.idx}`}
              </h1>
              {currentChapter.summary && (
                <p className="text-text-muted text-sm italic mb-6 border-l-2 border-primary/30 pl-4">
                  {currentChapter.summary}
                </p>
              )}
              <div className="prose-story">
                {currentChapter.content
                  .split('\n\n')
                  .filter((p) => p.trim())
                  .map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
              </div>
              {currentChapter.word_count > 0 && (
                <div className="mt-8 pt-4 border-t text-xs text-text-muted flex items-center gap-4">
                  <span>
                    <i className="fa-solid fa-font mr-1"></i>
                    {currentChapter.word_count} từ
                  </span>
                  <span>
                    <i className="fa-regular fa-clock mr-1"></i>
                    {new Date(currentChapter.updated_at).toLocaleString('vi-VN')}
                  </span>
                </div>
              )}

              {/* Chapter navigation */}
              <div className="flex justify-between mt-12 pt-6 border-t">
                {currentChapter.idx > 1 ? (
                  <button
                    onClick={() => {
                      const prev = chapters.find((c) => c.idx === currentChapter.idx - 1);
                      if (prev) {
                        setCurrentChapter(prev);
                        navigate(`/story/${storyId}/chapter/${prev.id}`);
                      }
                    }}
                    className="btn-ghost"
                  >
                    <i className="fa-solid fa-chevron-left"></i>
                    Chương trước
                  </button>
                ) : (
                  <div></div>
                )}
                {currentChapter.idx < chapters.length && (
                  <button
                    onClick={() => {
                      const next = chapters.find((c) => c.idx === currentChapter.idx + 1);
                      if (next) {
                        setCurrentChapter(next);
                        navigate(`/story/${storyId}/chapter/${next.id}`);
                      }
                    }}
                    className="btn-ghost"
                  >
                    Chương sau
                    <i className="fa-solid fa-chevron-right"></i>
                  </button>
                )}
              </div>
            </article>
          ) : (
            <div className="text-center py-20 text-text-muted">
              <i className="fa-solid fa-book-open text-5xl mb-4 opacity-30"></i>
              <p>Chọn hoặc tạo chương để bắt đầu đọc.</p>
            </div>
          )}
        </div>
      </div>

      {/* Generate modal */}
      {showGenerateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 animate-fade-in">
          <div className="card p-6 w-full max-w-md mx-4 animate-slide-up">
            <h3 className="text-lg font-semibold mb-4">
              <i className="fa-solid fa-wand-magic-sparkles text-primary mr-2"></i>
              Viết chương mới bằng AI
            </h3>
            <div className="space-y-4">
              <div>
                <label className="text-sm text-text-muted block mb-1">Tiêu đề (tùy chọn)</label>
                <input
                  className="input"
                  placeholder="Để trống nếu muốn AI tự đặt..."
                  value={genTitle}
                  onChange={(e) => setGenTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="text-sm text-text-muted block mb-1">
                  Số cảnh: {genScenes}
                </label>
                <input
                  type="range"
                  min={1}
                  max={6}
                  value={genScenes}
                  onChange={(e) => setGenScenes(Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </div>
            </div>
            <div className="flex gap-2 mt-6">
              <button onClick={handleGenerate} className="btn-primary flex-1">
                <i className="fa-solid fa-play"></i> Bắt đầu viết
              </button>
              <button onClick={() => setShowGenerateModal(false)} className="btn-ghost">
                Hủy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
