-- ============================================================
-- author — Schema (SQLite dialect)
--
-- Đây là "nguồn sự thật" cho cấu trúc dữ liệu. Khi chuyển sang
-- PostgreSQL, viết file schema.postgres.sql tương đương (chỉ khác
-- vài kiểu: TEXT->TEXT, INTEGER->SERIAL/BIGSERIAL, v.v.) và chạy
-- initSchema() tương ứng. Repository code KHÔNG đổi.
--
-- Quy ước: id là TEXT (nanoid) để portable giữa các engine.
-- ============================================================

PRAGMA foreign_keys = ON;

-- Truyện: một tác phẩm đang viết
CREATE TABLE IF NOT EXISTS stories (
  id            TEXT PRIMARY KEY,
  title         TEXT NOT NULL,
  synopsis      TEXT NOT NULL DEFAULT '',
  genre         TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'draft',   -- draft | writing | done
  language      TEXT NOT NULL DEFAULT 'vi',
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Chương thuộc một truyện
CREATE TABLE IF NOT EXISTS chapters (
  id            TEXT PRIMARY KEY,
  story_id      TEXT NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  idx           INTEGER NOT NULL,                -- thứ tự chương (1-based)
  title         TEXT NOT NULL DEFAULT '',
  summary       TEXT NOT NULL DEFAULT '',        -- tóm tắt chương (AI sinh)
  content       TEXT NOT NULL DEFAULT '',        -- nội dung full
  word_count    INTEGER NOT NULL DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'draft',   -- draft | generating | done
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(story_id, idx)
);

-- Cảnh (scene) bên trong chương — granular cho pipeline AI
CREATE TABLE IF NOT EXISTS scenes (
  id            TEXT PRIMARY KEY,
  chapter_id    TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  idx           INTEGER NOT NULL,
  goal          TEXT NOT NULL DEFAULT '',        -- mục đích cảnh
  content       TEXT NOT NULL DEFAULT '',
  word_count    INTEGER NOT NULL DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'draft',
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(chapter_id, idx)
);

-- Rolling summary: tóm tắt lũy tiến để giữ mạch trong context ~8k
CREATE TABLE IF NOT EXISTS summaries (
  id            TEXT PRIMARY KEY,
  story_id      TEXT NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  scope         TEXT NOT NULL,                   -- 'story' | 'chapter'
  ref_id        TEXT,                            -- chapter_id nếu scope=chapter
  text          TEXT NOT NULL,
  tokens        INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Job queue: theo dõi tiến trình sinh chương (realtime qua SSE/WS)
CREATE TABLE IF NOT EXISTS jobs (
  id            TEXT PRIMARY KEY,
  kind          TEXT NOT NULL,                   -- 'generate_chapter' | 'summarize' | ...
  story_id      TEXT,
  chapter_id    TEXT,
  status        TEXT NOT NULL DEFAULT 'queued',  -- queued | running | done | error | cancelled
  progress      REAL NOT NULL DEFAULT 0,         -- 0..1
  message       TEXT NOT NULL DEFAULT '',
  payload       TEXT NOT NULL DEFAULT '{}',      -- JSON
  error         TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Cài đặt runtime (key-value) — ví dụ model, prompt template
CREATE TABLE IF NOT EXISTS settings (
  key           TEXT PRIMARY KEY,
  value         TEXT NOT NULL,
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_chapters_story ON chapters(story_id, idx);
CREATE INDEX IF NOT EXISTS idx_scenes_chapter ON scenes(chapter_id, idx);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
