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
  const [jobId, setJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showChapterList, setShowChapterList] = useState(true);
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
    setJobId(null);
    setError(null);
    setShowGenerateModal(false);

    const refreshChapters = () => {
      api.getChapters(storyId).then((chs) => {
        setChapters(chs);
        const newCh = chs[chs.length - 1];
        if (newCh) {
          setCurrentChapter(newCh);
          navigate(`/story/${storyId}/chapter/${newCh.id}`, { replace: true });
        }
      });
    };

    try {
      await api.generateChapter(
        storyId,
        { title: genTitle || undefined, sceneCount: genScenes },
        (evt) => {
          setProgress(evt);
          if (evt.stage === 'done') {
            setGenerating(false);
            setJobId(null);
            refreshChapters();
          } else if (evt.stage === 'error') {
            setGenerating(false);
            setJobId(null);
            setError(evt.message || 'Sinh chương thất bại.');
          } else if (evt.stage === 'cancelled') {
            setGenerating(false);
            setJobId(null);
            setProgress(null);
          }
        },
        (id) => setJobId(id)
      );
    } catch (err) {
      setGenerating(false);
      setJobId(null);
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [storyId, genTitle, genScenes, navigate]);

  const handleCancel = useCallback(async () => {
    if (!jobId) return;
    try {
      await api.cancelJob(jobId);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [jobId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <i className="fa-solid fa-spinner fa-spin text-2xl" style={{ color: 'var(--color-primary)' }}></i>
      </div>
    );
  }

  return (
    <div className="flex h-full">
      {/* Chapter sidebar */}
      <div
        className={`${showChapterList ? 'w-72' : 'w-0'} transition-all duration-300 overflow-hidden border-r flex flex-col`}
        style={{ background: 'var(--color-surface-alt)' }}
      >
        <div className="p-4 border-b">
          <h3 className="font-semibold text-sm" style={{ color: 'var(--color-text-muted)' }}>
            <i className="fa-solid fa-list mr-2"></i>Danh sách chương
          </h3>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {chapters.map((ch, i) => (
            <button
              key={ch.id}
              onClick={() => {
                setCurrentChapter(ch);
                navigate(`/story/${storyId}/chapter/${ch.id}`);
              }}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm transition-all"
              style={{
                background: ch.id === currentChapter?.id
                  ? 'color-mix(in srgb, var(--color-primary) 15%, transparent)'
                  : 'transparent',
                color: ch.id === currentChapter?.id
                  ? 'var(--color-primary)'
                  : 'var(--color-text-muted)',
              }}
            >
              <span className="opacity-50 mr-2">#{i + 1}</span>
              {ch.title || `Chương ${i + 1}`}
              {ch.status === 'generating' && (
                <i className="fa-solid fa-spinner fa-spin ml-2" style={{ color: 'var(--color-accent)' }}></i>
              )}
            </button>
          ))}
          {chapters.length === 0 && (
            <p className="text-sm text-center py-4" style={{ color: 'var(--color-text-muted)' }}>
              Chưa có chương. Bấm "Viết chương mới" để AI tạo.
            </p>
          )}
        </div>
      </div>

      {/* Main reader */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top bar */}
        <header className="flex items-center gap-3 px-6 h-14 border-b glass">
          <button
            onClick={() => setShowChapterList(!showChapterList)}
            className="btn-ghost p-2"
            title="Danh sách chương"
          >
            <i className="fa-solid fa-bars"></i>
          </button>
          <Link to="/" className="btn-ghost p-2" title="Về thư viện">
            <i className="fa-solid fa-house"></i>
          </Link>
          <div className="flex-1 min-w-0">
            <h2 className="font-semibold truncate" style={{ color: 'var(--color-text)' }}>
              {story?.title}
            </h2>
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

        {/* Error banner */}
        {error && (
          <div
            className="px-6 py-3 border-b text-sm flex items-center gap-2"
            style={{
              background: 'color-mix(in srgb, #f87171 10%, var(--color-surface))',
              color: '#f87171',
            }}
          >
            <i className="fa-solid fa-triangle-exclamation"></i>
            <span className="flex-1">{error}</span>
            <button onClick={() => setError(null)} className="btn-ghost text-xs">
              Đóng
            </button>
          </div>
        )}

        {/* Progress bar */}
        {generating && progress && (
          <div className="px-6 py-3 border-b" style={{ background: 'color-mix(in srgb, var(--color-primary) 5%, var(--color-surface))' }}>
            <div className="flex items-center gap-3 text-sm">
              <i className="fa-solid fa-gear fa-spin" style={{ color: 'var(--color-primary)' }}></i>
              <span style={{ color: 'var(--color-text-muted)' }}>{progress.message}</span>
              <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--color-border)' }}>
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${progress.progress * 100}%`,
                    background: 'linear-gradient(90deg, var(--color-primary), var(--color-accent))',
                  }}
                ></div>
              </div>
              <span className="text-xs font-mono" style={{ color: 'var(--color-text-muted)' }}>
                {Math.round(progress.progress * 100)}%
              </span>
              <button
                onClick={handleCancel}
                className="btn-ghost text-xs"
                disabled={!jobId}
                title="Dừng job đang chạy"
              >
                <i className="fa-solid fa-stop"></i> Hủy
              </button>
            </div>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-8">
          {currentChapter ? (
            <article className="max-w-3xl mx-auto" style={{ animation: 'fadeIn 0.4s ease-out' }}>
              <h1
                className="text-3xl font-bold mb-2"
                style={{ fontFamily: "'Noto Serif', Georgia, serif", color: 'var(--color-text)' }}
              >
                {currentChapter.title || `Chương ${currentChapter.idx}`}
              </h1>
              {currentChapter.summary && (
                <p
                  className="text-sm italic mb-8 pl-4 border-l-2"
                  style={{ color: 'var(--color-text-muted)', borderColor: 'var(--color-primary)' }}
                >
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
                {!currentChapter.content && (
                  <p style={{ color: 'var(--color-text-muted)', textIndent: 0 }}>
                    <i className="fa-solid fa-pen-nib mr-2"></i>
                    Nội dung trống. Bấm "Viết chương mới" để AI sinh nội dung.
                  </p>
                )}
              </div>
              {currentChapter.word_count > 0 && (
                <div className="mt-8 pt-4 border-t text-xs flex items-center gap-4" style={{ color: 'var(--color-text-muted)' }}>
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
            <div className="text-center py-20" style={{ color: 'var(--color-text-muted)' }}>
              <i className="fa-solid fa-book-open text-5xl mb-4 block opacity-30"></i>
              <p>Chọn hoặc tạo chương để bắt đầu đọc.</p>
            </div>
          )}
        </div>
      </div>

      {/* Generate modal */}
      {showGenerateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ background: 'rgba(0,0,0,0.6)', animation: 'fadeIn 0.2s ease-out' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowGenerateModal(false); }}
        >
          <div className="card p-6 w-full max-w-md mx-4" style={{ animation: 'slideUp 0.3s ease-out' }}>
            <h3 className="text-lg font-semibold mb-4">
              <i className="fa-solid fa-wand-magic-sparkles mr-2" style={{ color: 'var(--color-primary)' }}></i>
              Viết chương mới bằng AI
            </h3>
            <div className="space-y-4">
              <div>
                <label className="text-sm block mb-1" style={{ color: 'var(--color-text-muted)' }}>
                  Tiêu đề (tùy chọn)
                </label>
                <input
                  className="input"
                  placeholder="Để trống nếu muốn AI tự đặt..."
                  value={genTitle}
                  onChange={(e) => setGenTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="text-sm block mb-1" style={{ color: 'var(--color-text-muted)' }}>
                  Số cảnh: <strong style={{ color: 'var(--color-primary)' }}>{genScenes}</strong>
                </label>
                <input
                  type="range"
                  min={1}
                  max={6}
                  value={genScenes}
                  onChange={(e) => setGenScenes(Number(e.target.value))}
                  className="w-full"
                  style={{ accentColor: 'var(--color-primary)' }}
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
