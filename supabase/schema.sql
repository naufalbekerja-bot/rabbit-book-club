-- Rabbit (Reading Habit Activity) - Supabase PostgreSQL Schema
-- Note: Rabbit automatically creates these tables and seeds demo accounts on first boot
-- when DATABASE_URL is configured. You can also run this script manually in Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  email TEXT UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student', 'librarian')),
  grade_class TEXT NOT NULL DEFAULT '',
  avatar_color TEXT NOT NULL DEFAULT '#1F4D3A',
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
);

CREATE TABLE IF NOT EXISTS books (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  genre TEXT NOT NULL DEFAULT 'General',
  total_pages INTEGER NOT NULL CHECK (total_pages > 0),
  current_page INTEGER NOT NULL DEFAULT 0 CHECK (current_page >= 0),
  status TEXT NOT NULL DEFAULT 'reading' CHECK (status IN ('want_to_read', 'reading', 'finished')),
  cover_color TEXT NOT NULL DEFAULT '#1F4D3A',
  cover_image TEXT NOT NULL DEFAULT '',
  book_source TEXT NOT NULL DEFAULT 'personal' CHECK (book_source IN ('school_library', 'personal')),
  isbn TEXT NOT NULL DEFAULT '',
  started_at TEXT,
  finished_at TEXT,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
);

CREATE TABLE IF NOT EXISTS reading_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  log_date TEXT NOT NULL,
  page_from INTEGER NOT NULL DEFAULT 0,
  page_to INTEGER NOT NULL DEFAULT 0,
  pages_read INTEGER NOT NULL DEFAULT 0,
  reflection TEXT NOT NULL DEFAULT '',
  tag TEXT NOT NULL DEFAULT 'Reflection',
  librarian_note TEXT NOT NULL DEFAULT '',
  librarian_reaction TEXT NOT NULL DEFAULT '',
  reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  peer_comment TEXT NOT NULL DEFAULT '',
  peer_comment_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  peer_comment_at TEXT,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
);

CREATE INDEX IF NOT EXISTS idx_books_user ON books(user_id);
CREATE INDEX IF NOT EXISTS idx_logs_user_date ON reading_logs(user_id, log_date DESC);
CREATE INDEX IF NOT EXISTS idx_logs_book ON reading_logs(book_id);
