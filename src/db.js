const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { hashPassword } = require('./auth');
const { sendPushToLibrarians, sendPushToUsers } = require('./pushService');
const {
  buildDemoStudents,
  buildDemoClans,
  buildClass1BintangDemo,
  buildClass2MatahariDemo,
} = require('./demoSeedData');

const DEFAULT_DB_PATH = path.join(__dirname, '..', 'data', 'rabbit.db');

const AVATAR_COLORS = [
  '#1F4D3A',
  '#D96B27',
  '#2E6F95',
  '#7B4B94',
  '#B84A39',
  '#3A7D44',
  '#8C5E3C',
];

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function daysAgoISO(days) {
  const d = new Date(Date.now() - days * 86400000);
  return d.toISOString().slice(0, 10);
}

/**
 * Convert SQLite `?` placeholders outside single-quoted literals to Postgres `$1, $2, ...`.
 */
function toPgParams(sql) {
  let out = '';
  let idx = 1;
  let inString = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inString && sql[i + 1] === "'") {
        out += "'";
        i++;
      } else {
        inString = !inString;
      }
    } else if (ch === '?' && !inString) {
      out += `$${idx++}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function createSqliteAdapter(dbPath) {
  const { DatabaseSync } = require('node:sqlite');
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const raw = new DatabaseSync(dbPath);
  raw.exec('PRAGMA journal_mode = WAL;');
  raw.exec('PRAGMA foreign_keys = ON;');

  return {
    dialect: 'sqlite',
    async get(sql, ...params) {
      return raw.prepare(sql).get(...params) || null;
    },
    async all(sql, ...params) {
      return raw.prepare(sql).all(...params);
    },
    async run(sql, ...params) {
      const res = raw.prepare(sql).run(...params);
      return {
        changes: res.changes || 0,
        lastInsertRowid: res.lastInsertRowid !== undefined ? Number(res.lastInsertRowid) : null,
      };
    },
    async exec(sql) {
      raw.exec(sql);
    },
    async close() {
      raw.close();
    },
  };
}

const DB_SCHEMA_VERSION = '20261217-4';

function createPostgresAdapter(connectionString) {
  const { Pool } = require('pg');
  const isLocal = /localhost|127\.0\.0\.1/i.test(connectionString);
  const pool = new Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    keepAlive: true,
  });

  return {
    dialect: 'postgres',
    async get(sql, ...params) {
      const pgSql = toPgParams(sql);
      const res = await pool.query(pgSql, params);
      return res.rows[0] || null;
    },
    async all(sql, ...params) {
      const pgSql = toPgParams(sql);
      const res = await pool.query(pgSql, params);
      return res.rows;
    },
    async run(sql, ...params) {
      let pgSql = toPgParams(sql).trim();
      const isInsertWithId =
        /^INSERT\s+INTO\s+(users|books|reading_logs|book_carts|cart_books|classroom_sessions|clans|clan_members|clan_join_requests|activity_events|activity_likes|activity_comments|class_library_visits|class_library_visit_attendees|push_subscriptions)\b/i.test(pgSql) &&
        !/\bRETURNING\b/i.test(pgSql);
      if (isInsertWithId) {
        pgSql = `${pgSql.replace(/;$/, '')} RETURNING id`;
      }
      const res = await pool.query(pgSql, params);
      const insertedId =
        res.rows && res.rows[0] && res.rows[0].id !== undefined ? Number(res.rows[0].id) : null;
      return {
        changes: res.rowCount || 0,
        lastInsertRowid: insertedId,
      };
    },
    async exec(sql) {
      await pool.query(sql);
    },
    async close() {
      await pool.end();
    },
  };
}

async function initSqliteSchema(db) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT UNIQUE COLLATE NOCASE,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('student', 'teacher', 'librarian')),
      grade_class TEXT NOT NULL DEFAULT '',
      avatar_color TEXT NOT NULL DEFAULT '#1F4D3A',
      avatar_image TEXT NOT NULL DEFAULT '',
      monthly_goal_pages INTEGER NOT NULL DEFAULT 200,
      daily_goal_pages INTEGER NOT NULL DEFAULT 15,
      weekly_goal_pages INTEGER NOT NULL DEFAULT 100,
      monthly_goal_books INTEGER NOT NULL DEFAULT 2,
      yearly_goal_books INTEGER NOT NULL DEFAULT 24,
      class_confirmed_epoch TEXT NOT NULL DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 0,
      onboarding_seen INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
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
      rating INTEGER NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
      started_at TEXT,
      finished_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS reading_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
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
      logged_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      activity_mode TEXT NOT NULL DEFAULT 'self',
      mood_reaction TEXT NOT NULL DEFAULT '',
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      session_id INTEGER,
      logged_by_parent TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS book_carts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      assigned_class TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS cart_books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cart_id INTEGER NOT NULL REFERENCES book_carts(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT '',
      genre TEXT NOT NULL DEFAULT 'Cerita Anak',
      total_pages INTEGER NOT NULL DEFAULT 32 CHECK (total_pages > 0),
      cover_color TEXT NOT NULL DEFAULT '#1F4D3A',
      cover_image TEXT NOT NULL DEFAULT '',
      isbn TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS classroom_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      grade_class TEXT NOT NULL,
      session_date TEXT NOT NULL,
      activity_type TEXT NOT NULL DEFAULT 'storytelling',
      book_title TEXT NOT NULL,
      book_author TEXT NOT NULL DEFAULT '',
      cover_color TEXT NOT NULL DEFAULT '#1F4D3A',
      cover_image TEXT NOT NULL DEFAULT '',
      activity_photo TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      present_count INTEGER NOT NULL DEFAULT 0,
      attendee_ids TEXT NOT NULL DEFAULT '',
      librarian_note TEXT NOT NULL DEFAULT '',
      librarian_reaction TEXT NOT NULL DEFAULT '',
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS clans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      description TEXT NOT NULL DEFAULT '',
      badge_color TEXT NOT NULL DEFAULT '#1F4D3A',
      avatar_image TEXT NOT NULL DEFAULT '',
      invite_code TEXT NOT NULL UNIQUE,
      leader_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS clan_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      clan_id INTEGER NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('leader', 'member')),
      joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS clan_join_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      clan_id INTEGER NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS activity_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_name TEXT NOT NULL DEFAULT '',
      actor_role TEXT NOT NULL DEFAULT 'student',
      actor_class TEXT NOT NULL DEFAULT '',
      event_type TEXT NOT NULL,
      target_id INTEGER,
      target_title TEXT NOT NULL DEFAULT '',
      message_id TEXT NOT NULL,
      message_en TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS activity_likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      target_type TEXT NOT NULL CHECK (target_type IN ('reading_log', 'teacher_session')),
      target_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(target_type, target_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS activity_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      target_type TEXT NOT NULL CHECK (target_type IN ('reading_log', 'teacher_session')),
      target_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      comment_text TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(target_type, target_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS class_library_visits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      grade_class TEXT NOT NULL,
      visit_date TEXT NOT NULL,
      visit_time TEXT NOT NULL DEFAULT '',
      recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      teacher_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      notes TEXT NOT NULL DEFAULT '',
      activity_photo TEXT NOT NULL DEFAULT '',
      student_count INTEGER NOT NULL DEFAULT 0,
      points_per_participant INTEGER NOT NULL DEFAULT 15,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS class_library_visit_attendees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visit_id INTEGER NOT NULL REFERENCES class_library_visits(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      attendee_role TEXT NOT NULL DEFAULT 'student',
      points INTEGER NOT NULL DEFAULT 15
    );

    CREATE TABLE IF NOT EXISTS class_reading_targets (
      grade_class TEXT PRIMARY KEY,
      daily_goal_pages INTEGER NOT NULL DEFAULT 10,
      weekly_goal_pages INTEGER NOT NULL DEFAULT 60,
      monthly_goal_books INTEGER NOT NULL DEFAULT 2,
      yearly_goal_books INTEGER NOT NULL DEFAULT 20,
      updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      user_agent TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS class_parent_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      grade_class TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      token TEXT NOT NULL UNIQUE COLLATE NOCASE,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(grade_class, is_demo)
    );

    CREATE INDEX IF NOT EXISTS idx_books_user ON books(user_id);
    CREATE INDEX IF NOT EXISTS idx_logs_user_date ON reading_logs(user_id, log_date DESC);
    CREATE INDEX IF NOT EXISTS idx_logs_book ON reading_logs(book_id);
    CREATE INDEX IF NOT EXISTS idx_cart_books_cart ON cart_books(cart_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_class ON classroom_sessions(grade_class, session_date DESC);
    CREATE INDEX IF NOT EXISTS idx_clan_members_clan ON clan_members(clan_id);
    CREATE INDEX IF NOT EXISTS idx_clan_requests_clan ON clan_join_requests(clan_id, status);
    CREATE INDEX IF NOT EXISTS idx_clan_requests_user ON clan_join_requests(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_activity_events_id ON activity_events(id DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_likes_target ON activity_likes(target_type, target_id);
    CREATE INDEX IF NOT EXISTS idx_activity_comments_target ON activity_comments(target_type, target_id, id ASC);
    CREATE INDEX IF NOT EXISTS idx_class_visits_cls ON class_library_visits(grade_class, visit_date DESC);
    CREATE INDEX IF NOT EXISTS idx_visit_att_user ON class_library_visit_attendees(user_id);
    CREATE INDEX IF NOT EXISTS idx_push_subs_user ON push_subscriptions(user_id);
    CREATE INDEX IF NOT EXISTS idx_parent_links_token ON class_parent_links(token);
  `);

  const userTableDef = await db.get(
    "SELECT sql FROM sqlite_master WHERE type='table' AND name='users'"
  );
  if (userTableDef && userTableDef.sql && !userTableDef.sql.includes("'teacher'")) {
    await db.exec(`
      PRAGMA foreign_keys = OFF;
      CREATE TABLE users_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        email TEXT UNIQUE COLLATE NOCASE,
        full_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('student', 'teacher', 'librarian')),
        grade_class TEXT NOT NULL DEFAULT '',
        avatar_color TEXT NOT NULL DEFAULT '#1F4D3A',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO users_new (id, username, email, full_name, password_hash, role, grade_class, avatar_color, created_at)
      SELECT id, username, email, full_name, password_hash, role, grade_class, avatar_color, created_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
      PRAGMA foreign_keys = ON;
    `);
  }

  const hasCol = async (table, col) => {
    const cols = await db.all(`PRAGMA table_info(${table})`);
    return cols.some((c) => c.name === col);
  };

  if (!(await hasCol('books', 'cover_image'))) {
    await db.exec("ALTER TABLE books ADD COLUMN cover_image TEXT NOT NULL DEFAULT '';");
  }
  if (!(await hasCol('reading_logs', 'peer_comment'))) {
    await db.exec("ALTER TABLE reading_logs ADD COLUMN peer_comment TEXT NOT NULL DEFAULT '';");
  }
  if (!(await hasCol('reading_logs', 'peer_comment_by'))) {
    await db.exec(
      'ALTER TABLE reading_logs ADD COLUMN peer_comment_by INTEGER REFERENCES users(id) ON DELETE SET NULL;'
    );
  }
  if (!(await hasCol('reading_logs', 'peer_comment_at'))) {
    await db.exec('ALTER TABLE reading_logs ADD COLUMN peer_comment_at TEXT;');
  }
  if (!(await hasCol('books', 'book_source'))) {
    await db.exec("ALTER TABLE books ADD COLUMN book_source TEXT NOT NULL DEFAULT 'personal';");
    await db.exec(
      "UPDATE books SET book_source = 'school_library' WHERE title IN ('Laskar Pelangi', 'The Hobbit', 'Negeri 5 Menara');"
    );
  }
  if (!(await hasCol('books', 'isbn'))) {
    await db.exec("ALTER TABLE books ADD COLUMN isbn TEXT NOT NULL DEFAULT '';");
  }
  if (!(await hasCol('reading_logs', 'logged_by'))) {
    await db.exec('ALTER TABLE reading_logs ADD COLUMN logged_by INTEGER REFERENCES users(id) ON DELETE SET NULL;');
  }
  if (!(await hasCol('reading_logs', 'activity_mode'))) {
    await db.exec("ALTER TABLE reading_logs ADD COLUMN activity_mode TEXT NOT NULL DEFAULT 'self';");
  }
  if (!(await hasCol('reading_logs', 'mood_reaction'))) {
    await db.exec("ALTER TABLE reading_logs ADD COLUMN mood_reaction TEXT NOT NULL DEFAULT '';");
  }
  if (!(await hasCol('classroom_sessions', 'cover_color'))) {
    await db.exec("ALTER TABLE classroom_sessions ADD COLUMN cover_color TEXT NOT NULL DEFAULT '#1F4D3A';");
  }
  if (!(await hasCol('classroom_sessions', 'cover_image'))) {
    await db.exec("ALTER TABLE classroom_sessions ADD COLUMN cover_image TEXT NOT NULL DEFAULT '';");
  }
  if (!(await hasCol('classroom_sessions', 'librarian_note'))) {
    await db.exec("ALTER TABLE classroom_sessions ADD COLUMN librarian_note TEXT NOT NULL DEFAULT '';");
  }
  if (!(await hasCol('classroom_sessions', 'librarian_reaction'))) {
    await db.exec("ALTER TABLE classroom_sessions ADD COLUMN librarian_reaction TEXT NOT NULL DEFAULT '';");
  }
  if (!(await hasCol('classroom_sessions', 'reviewed_by'))) {
    await db.exec('ALTER TABLE classroom_sessions ADD COLUMN reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL;');
  }
  if (!(await hasCol('classroom_sessions', 'reviewed_at'))) {
    await db.exec('ALTER TABLE classroom_sessions ADD COLUMN reviewed_at TEXT;');
  }
  if (!(await hasCol('users', 'avatar_image'))) {
    await db.exec("ALTER TABLE users ADD COLUMN avatar_image TEXT NOT NULL DEFAULT '';");
  }
  if (!(await hasCol('users', 'monthly_goal_pages'))) {
    await db.exec('ALTER TABLE users ADD COLUMN monthly_goal_pages INTEGER NOT NULL DEFAULT 200;');
  }
  if (!(await hasCol('clans', 'avatar_image'))) {
    await db.exec("ALTER TABLE clans ADD COLUMN avatar_image TEXT NOT NULL DEFAULT '';");
  }
  if (!(await hasCol('activity_events', 'target_id'))) {
    await db.exec('ALTER TABLE activity_events ADD COLUMN target_id INTEGER;');
  }
  if (!(await hasCol('books', 'rating'))) {
    await db.exec('ALTER TABLE books ADD COLUMN rating INTEGER NOT NULL DEFAULT 0;');
    await db.exec(
      "UPDATE books SET rating = CASE WHEN (id % 3) = 0 THEN 4 ELSE 5 END WHERE status = 'finished' AND rating = 0;"
    );
  }
  if (!(await hasCol('classroom_sessions', 'activity_photo'))) {
    await db.exec("ALTER TABLE classroom_sessions ADD COLUMN activity_photo TEXT NOT NULL DEFAULT '';");
  }
  if (!(await hasCol('class_library_visits', 'visit_time'))) {
    await db.exec("ALTER TABLE class_library_visits ADD COLUMN visit_time TEXT NOT NULL DEFAULT '';");
  }
  if (!(await hasCol('users', 'class_confirmed_epoch'))) {
    await db.exec("ALTER TABLE users ADD COLUMN class_confirmed_epoch TEXT NOT NULL DEFAULT '';");
  }
  if (!(await hasCol('users', 'is_demo'))) {
    await db.exec('ALTER TABLE users ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0;');
  }
  if (!(await hasCol('clans', 'is_demo'))) {
    await db.exec('ALTER TABLE clans ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0;');
  }
  if (!(await hasCol('activity_events', 'is_demo'))) {
    await db.exec('ALTER TABLE activity_events ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0;');
  }
  if (!(await hasCol('class_library_visits', 'is_demo'))) {
    await db.exec('ALTER TABLE class_library_visits ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0;');
  }
  if (!(await hasCol('users', 'onboarding_seen'))) {
    await db.exec('ALTER TABLE users ADD COLUMN onboarding_seen INTEGER NOT NULL DEFAULT 0;');
  }
  if (!(await hasCol('users', 'daily_goal_pages'))) {
    await db.exec('ALTER TABLE users ADD COLUMN daily_goal_pages INTEGER NOT NULL DEFAULT 15;');
  }
  if (!(await hasCol('users', 'weekly_goal_pages'))) {
    await db.exec('ALTER TABLE users ADD COLUMN weekly_goal_pages INTEGER NOT NULL DEFAULT 100;');
  }
  if (!(await hasCol('users', 'monthly_goal_books'))) {
    await db.exec('ALTER TABLE users ADD COLUMN monthly_goal_books INTEGER NOT NULL DEFAULT 2;');
  }
  if (!(await hasCol('users', 'yearly_goal_books'))) {
    await db.exec('ALTER TABLE users ADD COLUMN yearly_goal_books INTEGER NOT NULL DEFAULT 24;');
  }
  if (!(await hasCol('reading_logs', 'duration_seconds'))) {
    await db.exec('ALTER TABLE reading_logs ADD COLUMN duration_seconds INTEGER NOT NULL DEFAULT 0;');
  }
  if (!(await hasCol('book_carts', 'is_demo'))) {
    await db.exec('ALTER TABLE book_carts ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0;');
  }
  if (!(await hasCol('classroom_sessions', 'attendee_ids'))) {
    await db.exec("ALTER TABLE classroom_sessions ADD COLUMN attendee_ids TEXT NOT NULL DEFAULT '';");
  }
  if (!(await hasCol('reading_logs', 'session_id'))) {
    await db.exec('ALTER TABLE reading_logs ADD COLUMN session_id INTEGER;');
  }
  if (!(await hasCol('reading_logs', 'logged_by_parent'))) {
    await db.exec("ALTER TABLE reading_logs ADD COLUMN logged_by_parent TEXT NOT NULL DEFAULT '';");
  }
}

async function initPostgresSchema(db) {
  await db.exec(`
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
      role TEXT NOT NULL CHECK (role IN ('student', 'teacher', 'librarian')),
      grade_class TEXT NOT NULL DEFAULT '',
      avatar_color TEXT NOT NULL DEFAULT '#1F4D3A',
      avatar_image TEXT NOT NULL DEFAULT '',
      monthly_goal_pages INTEGER NOT NULL DEFAULT 200,
      daily_goal_pages INTEGER NOT NULL DEFAULT 15,
      weekly_goal_pages INTEGER NOT NULL DEFAULT 100,
      monthly_goal_books INTEGER NOT NULL DEFAULT 2,
      yearly_goal_books INTEGER NOT NULL DEFAULT 24,
      class_confirmed_epoch TEXT NOT NULL DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 0,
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
      rating INTEGER NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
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
      logged_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      activity_mode TEXT NOT NULL DEFAULT 'self',
      mood_reaction TEXT NOT NULL DEFAULT '',
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      session_id INTEGER,
      logged_by_parent TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
    );

    CREATE TABLE IF NOT EXISTS book_carts (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      assigned_class TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text),
      updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
    );

    CREATE TABLE IF NOT EXISTS cart_books (
      id SERIAL PRIMARY KEY,
      cart_id INTEGER NOT NULL REFERENCES book_carts(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT '',
      genre TEXT NOT NULL DEFAULT 'Cerita Anak',
      total_pages INTEGER NOT NULL DEFAULT 32 CHECK (total_pages > 0),
      cover_color TEXT NOT NULL DEFAULT '#1F4D3A',
      cover_image TEXT NOT NULL DEFAULT '',
      isbn TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
    );

    CREATE TABLE IF NOT EXISTS classroom_sessions (
      id SERIAL PRIMARY KEY,
      teacher_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      grade_class TEXT NOT NULL,
      session_date TEXT NOT NULL,
      activity_type TEXT NOT NULL DEFAULT 'storytelling',
      book_title TEXT NOT NULL,
      book_author TEXT NOT NULL DEFAULT '',
      cover_color TEXT NOT NULL DEFAULT '#1F4D3A',
      cover_image TEXT NOT NULL DEFAULT '',
      activity_photo TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      present_count INTEGER NOT NULL DEFAULT 0,
      attendee_ids TEXT NOT NULL DEFAULT '',
      librarian_note TEXT NOT NULL DEFAULT '',
      librarian_reaction TEXT NOT NULL DEFAULT '',
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
    );

    CREATE TABLE IF NOT EXISTS clans (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      badge_color TEXT NOT NULL DEFAULT '#1F4D3A',
      avatar_image TEXT NOT NULL DEFAULT '',
      invite_code TEXT NOT NULL UNIQUE,
      leader_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text),
      updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
    );

    CREATE TABLE IF NOT EXISTS clan_members (
      id SERIAL PRIMARY KEY,
      clan_id INTEGER NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('leader', 'member')),
      joined_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
    );

    CREATE TABLE IF NOT EXISTS clan_join_requests (
      id SERIAL PRIMARY KEY,
      clan_id INTEGER NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS activity_events (
      id SERIAL PRIMARY KEY,
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_name TEXT NOT NULL DEFAULT '',
      actor_role TEXT NOT NULL DEFAULT 'student',
      actor_class TEXT NOT NULL DEFAULT '',
      event_type TEXT NOT NULL,
      target_id INTEGER,
      target_title TEXT NOT NULL DEFAULT '',
      message_id TEXT NOT NULL,
      message_en TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
    );

    CREATE TABLE IF NOT EXISTS activity_likes (
      id SERIAL PRIMARY KEY,
      target_type TEXT NOT NULL CHECK (target_type IN ('reading_log', 'teacher_session')),
      target_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text),
      UNIQUE(target_type, target_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS activity_comments (
      id SERIAL PRIMARY KEY,
      target_type TEXT NOT NULL CHECK (target_type IN ('reading_log', 'teacher_session')),
      target_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      comment_text TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text),
      updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text),
      UNIQUE(target_type, target_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS class_library_visits (
      id SERIAL PRIMARY KEY,
      grade_class TEXT NOT NULL,
      visit_date TEXT NOT NULL,
      visit_time TEXT NOT NULL DEFAULT '',
      recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      teacher_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      notes TEXT NOT NULL DEFAULT '',
      activity_photo TEXT NOT NULL DEFAULT '',
      student_count INTEGER NOT NULL DEFAULT 0,
      points_per_participant INTEGER NOT NULL DEFAULT 15,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
    );

    CREATE TABLE IF NOT EXISTS class_library_visit_attendees (
      id SERIAL PRIMARY KEY,
      visit_id INTEGER NOT NULL REFERENCES class_library_visits(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      attendee_role TEXT NOT NULL DEFAULT 'student',
      points INTEGER NOT NULL DEFAULT 15
    );

    CREATE TABLE IF NOT EXISTS class_reading_targets (
      grade_class TEXT PRIMARY KEY,
      daily_goal_pages INTEGER NOT NULL DEFAULT 10,
      weekly_goal_pages INTEGER NOT NULL DEFAULT 60,
      monthly_goal_books INTEGER NOT NULL DEFAULT 2,
      yearly_goal_books INTEGER NOT NULL DEFAULT 20,
      updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      user_agent TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text),
      updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
    );

    CREATE TABLE IF NOT EXISTS class_parent_links (
      id SERIAL PRIMARY KEY,
      grade_class TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      token TEXT NOT NULL UNIQUE,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text),
      updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text),
      UNIQUE(grade_class, is_demo)
    );

    CREATE INDEX IF NOT EXISTS idx_books_user ON books(user_id);
    CREATE INDEX IF NOT EXISTS idx_logs_user_date ON reading_logs(user_id, log_date DESC);
    CREATE INDEX IF NOT EXISTS idx_logs_book ON reading_logs(book_id);
    CREATE INDEX IF NOT EXISTS idx_cart_books_cart ON cart_books(cart_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_class ON classroom_sessions(grade_class, session_date DESC);
    CREATE INDEX IF NOT EXISTS idx_clan_members_clan ON clan_members(clan_id);
    CREATE INDEX IF NOT EXISTS idx_clan_requests_clan ON clan_join_requests(clan_id, status);
    CREATE INDEX IF NOT EXISTS idx_clan_requests_user ON clan_join_requests(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_activity_events_id ON activity_events(id DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_likes_target ON activity_likes(target_type, target_id);
    CREATE INDEX IF NOT EXISTS idx_activity_comments_target ON activity_comments(target_type, target_id, id ASC);
    CREATE INDEX IF NOT EXISTS idx_class_visits_cls ON class_library_visits(grade_class, visit_date DESC);
    CREATE INDEX IF NOT EXISTS idx_visit_att_user ON class_library_visit_attendees(user_id);
    CREATE INDEX IF NOT EXISTS idx_push_subs_user ON push_subscriptions(user_id);
    CREATE INDEX IF NOT EXISTS idx_parent_links_token ON class_parent_links(token);
  `);

  await db.exec(`
    ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
    ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('student', 'teacher', 'librarian'));
    ALTER TABLE reading_logs ADD COLUMN IF NOT EXISTS logged_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
    ALTER TABLE reading_logs ADD COLUMN IF NOT EXISTS activity_mode TEXT NOT NULL DEFAULT 'self';
    ALTER TABLE reading_logs ADD COLUMN IF NOT EXISTS mood_reaction TEXT NOT NULL DEFAULT '';
    ALTER TABLE classroom_sessions ADD COLUMN IF NOT EXISTS cover_color TEXT NOT NULL DEFAULT '#1F4D3A';
    ALTER TABLE classroom_sessions ADD COLUMN IF NOT EXISTS cover_image TEXT NOT NULL DEFAULT '';
    ALTER TABLE classroom_sessions ADD COLUMN IF NOT EXISTS librarian_note TEXT NOT NULL DEFAULT '';
    ALTER TABLE classroom_sessions ADD COLUMN IF NOT EXISTS librarian_reaction TEXT NOT NULL DEFAULT '';
    ALTER TABLE classroom_sessions ADD COLUMN IF NOT EXISTS reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
    ALTER TABLE classroom_sessions ADD COLUMN IF NOT EXISTS reviewed_at TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_image TEXT NOT NULL DEFAULT '';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS monthly_goal_pages INTEGER NOT NULL DEFAULT 200;
    ALTER TABLE clans ADD COLUMN IF NOT EXISTS avatar_image TEXT NOT NULL DEFAULT '';
    ALTER TABLE activity_events ADD COLUMN IF NOT EXISTS target_id INTEGER;
    ALTER TABLE books ADD COLUMN IF NOT EXISTS rating INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE classroom_sessions ADD COLUMN IF NOT EXISTS activity_photo TEXT NOT NULL DEFAULT '';
    ALTER TABLE class_library_visits ADD COLUMN IF NOT EXISTS visit_time TEXT NOT NULL DEFAULT '';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS class_confirmed_epoch TEXT NOT NULL DEFAULT '';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS is_demo INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE clans ADD COLUMN IF NOT EXISTS is_demo INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE activity_events ADD COLUMN IF NOT EXISTS is_demo INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE class_library_visits ADD COLUMN IF NOT EXISTS is_demo INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS onboarding_seen INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_goal_pages INTEGER NOT NULL DEFAULT 15;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS weekly_goal_pages INTEGER NOT NULL DEFAULT 100;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS monthly_goal_books INTEGER NOT NULL DEFAULT 2;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS yearly_goal_books INTEGER NOT NULL DEFAULT 24;
    ALTER TABLE reading_logs ADD COLUMN IF NOT EXISTS duration_seconds INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE book_carts ADD COLUMN IF NOT EXISTS is_demo INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE classroom_sessions ADD COLUMN IF NOT EXISTS attendee_ids TEXT NOT NULL DEFAULT '';
    ALTER TABLE reading_logs ADD COLUMN IF NOT EXISTS session_id INTEGER;
    ALTER TABLE reading_logs ADD COLUMN IF NOT EXISTS logged_by_parent TEXT NOT NULL DEFAULT '';
    UPDATE books SET rating = CASE WHEN (id % 3) = 0 THEN 4 ELSE 5 END WHERE status = 'finished' AND rating = 0;
  `);
}

/**
 * Initialize SQLite (local) or PostgreSQL (Supabase / Vercel) database, schema, settings, and demo seed data.
 */
async function initDatabase(options = {}) {
  const databaseUrl = options.databaseUrl || process.env.DATABASE_URL || '';
  const seedDemo = options.seedDemo !== undefined ? options.seedDemo : true;

  let db;
  if (databaseUrl) {
    db = createPostgresAdapter(databaseUrl);
    // Fast path for serverless cold starts: when this exact schema/migration version was already applied,
    // skip ~100+ DDL/migration round-trips. BUMP DB_SCHEMA_VERSION whenever schema or migrations change.
    let alreadyReady = false;
    try {
      const row = await db.get("SELECT value FROM settings WHERE key = 'schema_ready_version'");
      alreadyReady = Boolean(row && row.value === DB_SCHEMA_VERSION);
    } catch {
      alreadyReady = false;
    }
    if (alreadyReady) return db;
    await initPostgresSchema(db);
  } else {
    const dbPath = options.dbPath || process.env.RABBIT_DB_PATH || DEFAULT_DB_PATH;
    db = createSqliteAdapter(dbPath);
    await initSqliteSchema(db);
  }

  await ensureDefaultSettings(db);
  if (seedDemo) {
    await seedIfEmpty(db);
    await ensureInitialActivityEvents(db);
  }
  await ensureSocialAndDemoState(db, { seedDemo });

  if (databaseUrl) {
    await setSetting(db, 'schema_ready_version', DB_SCHEMA_VERSION);
  }

  return db;
}

function canSeeDemoData(user) {
  return Boolean(user && Number(user.is_demo) === 1);
}

async function recordActivity(
  db,
  {
    user = null,
    eventType = 'reading_log',
    targetId = null,
    targetTitle = '',
    messageId = '',
    messageEn = '',
    skipPush = false,
    pushRecipients = null,
    pushTitle = '',
    pushTab = '',
  }
) {
  try {
    const actorName = (user && user.full_name) || 'Rabbit Reader';
    const actorRole = (user && user.role) || 'student';
    const actorClass = (user && user.grade_class) || '';
    const actorId = user && user.id ? Number(user.id) : null;
    const isDemo = user && Number(user.is_demo) === 1 ? 1 : 0;
    const cleanTargetId = targetId !== null && targetId !== undefined && Number.isFinite(Number(targetId))
      ? Number(targetId)
      : null;
    await db.run(
      `INSERT INTO activity_events (actor_user_id, actor_name, actor_role, actor_class, event_type, target_id, target_title, message_id, message_en, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      actorId,
      String(actorName).slice(0, 100),
      String(actorRole).slice(0, 30),
      String(actorClass).slice(0, 40),
      String(eventType).slice(0, 40),
      cleanTargetId,
      String(targetTitle || '').slice(0, 160),
      String(messageId || '').slice(0, 280),
      String(messageEn || '').slice(0, 280),
      isDemo
    );

    if (!skipPush) {
      const pushBody = String(messageId || messageEn || `${actorName} melakukan aktivitas literasi`);
      const dispatches = [];
      if (actorRole !== 'librarian') {
        dispatches.push(
          sendPushToLibrarians(db, user, {
            title: pushTitle || 'Rabbit · Aktivitas Perpustakaan',
            body: pushBody,
            url: '/?tab=feed',
            tab: 'feed',
            event_type: eventType,
            tag: `rabbit-lib-${eventType}`,
          })
        );
      }
      if (Array.isArray(pushRecipients) && pushRecipients.length) {
        const filteredRecipients = pushRecipients
          .map(Number)
          .filter((id) => Number.isFinite(id) && id > 0 && id !== Number(actorId));
        if (filteredRecipients.length) {
          dispatches.push(
            sendPushToUsers(db, filteredRecipients, {
              title: pushTitle || 'Rabbit — Notifikasi Baru',
              body: pushBody,
              url: pushTab ? `/?tab=${encodeURIComponent(pushTab)}` : '/',
              tab: pushTab || 'feed',
              event_type: eventType,
              tag: `rabbit-usr-${eventType}`,
            })
          );
        }
      }
      if (dispatches.length) {
        await Promise.allSettled(dispatches);
      }
    }
  } catch (err) {
    console.error('Failed to record activity event:', err.message);
  }
}

async function ensureInitialActivityEvents(db) {
  const existing = await db.get('SELECT COUNT(*) AS count FROM activity_events');
  if (existing && Number(existing.count) > 0) return;

  const recentLogs = await db.all(
    `SELECT l.id, l.pages_read, l.reflection, b.title AS book_title,
            u.id AS user_id, u.full_name, u.role, u.grade_class
     FROM reading_logs l
     JOIN users u ON u.id = l.user_id
     JOIN books b ON b.id = l.book_id
     WHERE u.role = 'student'
     ORDER BY l.id DESC
     LIMIT 4`
  );

  const recentSessions = await db.all(
    `SELECT s.id, s.book_title, s.grade_class,
            u.id AS user_id, u.full_name, u.role
     FROM classroom_sessions s
     LEFT JOIN users u ON u.id = s.teacher_id
     ORDER BY s.id DESC
     LIMIT 2`
  );

  for (const row of recentLogs.reverse()) {
    const hasReview = Boolean(String(row.reflection || '').trim());
    await recordActivity(db, {
      skipPush: true,
      user: {
        id: row.user_id,
        full_name: row.full_name,
        role: row.role,
        grade_class: row.grade_class,
      },
      eventType: hasReview ? 'book_review' : 'reading_log',
      targetTitle: row.book_title,
      messageId: hasReview
        ? `${row.full_name} baru saja mengirimkan review buku "${row.book_title}"`
        : `${row.full_name} baru saja membaca ${row.pages_read} halaman "${row.book_title}"`,
      messageEn: hasReview
        ? `${row.full_name} just posted a book review for "${row.book_title}"`
        : `${row.full_name} just read ${row.pages_read} pages of "${row.book_title}"`,
    });
  }

  for (const sess of recentSessions.reverse()) {
    const tName = sess.full_name || 'Guru';
    const cls = sess.grade_class || '1 Bintang';
    await recordActivity(db, {
      skipPush: true,
      user: {
        id: sess.user_id || null,
        full_name: tName,
        role: 'teacher',
        grade_class: cls,
      },
      eventType: 'selasa_literasi',
      targetTitle: sess.book_title,
      messageId: `${tName} kelas ${cls} baru saja melakukan Selasa Literasi — "${sess.book_title}"`,
      messageEn: `${tName} (Class ${cls}) just ran Selasa Literasi — "${sess.book_title}"`,
    });
  }
}

async function getSetting(db, key, fallback = '') {
  const row = await db.get('SELECT value FROM settings WHERE key = ?', key);
  return row ? row.value : fallback;
}

async function setSetting(db, key, value) {
  await db.run(
    `INSERT INTO settings (key, value, updated_at)
     VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP`,
    key,
    String(value)
  );
}

async function ensureDefaultSettings(db) {
  const defaults = {
    school_name: 'Labschool Cibubur',
    club_name: 'Perpustakaan',
    club_code: 'FRIDAYBOOK2026',
    session_secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  };

  for (const [key, val] of Object.entries(defaults)) {
    const existing = await db.get('SELECT key, value FROM settings WHERE key = ?', key);
    if (!existing) {
      await setSetting(db, key, val);
    } else if (key === 'club_name' && existing.value === 'Friday Book Club') {
      await setSetting(db, key, val);
    }
  }

  // Clean up legacy Friday Book Club text in seeded demo librarian notes if present
  await db.run(
    `UPDATE reading_logs
     SET librarian_note = REPLACE(librarian_note, 'Friday Book Club', 'Perpustakaan Labschool Cibubur')
     WHERE librarian_note LIKE '%Friday Book Club%'`
  );
}

async function seedIfEmpty(db) {
  const row = await db.get('SELECT COUNT(*) AS count FROM users');
  if (row && Number(row.count) > 0) {
    // On existing live databases (e.g. Supabase), run one-time pack upgrade if demo users exist
    const packFlag = await getSetting(db, 'demo_clans_pack_v2', '');
    if (!packFlag) {
      const hasNadia = await db.get("SELECT id FROM users WHERE LOWER(username) = 'nadia.putri'");
      if (hasNadia) {
        await ensureDemoDataset(db);
      } else {
        await setSetting(db, 'demo_clans_pack_v2', '1');
      }
    }
    const showcaseFlag = await getSetting(db, 'gamification_showcase_v3', '');
    if (!showcaseFlag) {
      const hasNadia = await db.get("SELECT id FROM users WHERE LOWER(username) = 'nadia.putri'");
      if (hasNadia) {
        await ensureGamificationShowcaseData(db);
      } else {
        await db.run(
    "UPDATE books SET rating = CASE WHEN (id % 3) = 0 THEN 4 ELSE 5 END WHERE status = 'finished' AND rating = 0"
  );

  // Seed initial demo class library visits ("Berkunjung ke Perpustakaan")
  const existingVisitsCnt = await db.get('SELECT COUNT(*) AS cnt FROM class_library_visits');
  if (!existingVisitsCnt || Number(existingVisitsCnt.cnt) === 0) {
    const libRow = await db.get("SELECT id FROM users WHERE role = 'librarian' ORDER BY id ASC LIMIT 1");
    const guru1Row = await db.get("SELECT id, grade_class FROM users WHERE username = 'guru.1bintang' LIMIT 1");
    const pakBudiUser = await db.get("SELECT id, grade_class FROM users WHERE username = 'pak.budi' LIMIT 1");
    const seedClasses = [];
    if (guru1Row) {
      seedClasses.push({ cls: '1 Bintang', teacherId: guru1Row.id, date: daysAgoISO(1), time: '08:30', note: 'Kunjungan literasi mingguan bersama kelas 1 Bintang.' });
    }
    if (pakBudiUser) {
      seedClasses.push({ cls: '8A', teacherId: pakBudiUser.id, date: daysAgoISO(2), time: '10:15', note: 'Sesi membaca senyap & eksplorasi koleksi perpustakaan SMP.' });
    }
    for (const sc of seedClasses) {
      const clsStudents = await db.all(
        "SELECT id FROM users WHERE role = 'student' AND LOWER(TRIM(grade_class)) = LOWER(?)",
        sc.cls
      );
      const vRes = await db.run(
        `INSERT INTO class_library_visits (grade_class, visit_date, visit_time, recorded_by, teacher_id, notes, student_count, points_per_participant, is_demo)
         VALUES (?, ?, ?, ?, ?, ?, ?, 15, 1)`,
        sc.cls,
        sc.date,
        sc.time || '09:00',
        libRow ? libRow.id : null,
        sc.teacherId,
        sc.note,
        clsStudents.length
      );
      const vId = vRes.lastInsertRowid;
      for (const st of clsStudents) {
        await db.run(
          "INSERT INTO class_library_visit_attendees (visit_id, user_id, attendee_role, points) VALUES (?, ?, 'student', 15)",
          vId,
          st.id
        );
      }
      if (sc.teacherId) {
        await db.run(
          "INSERT INTO class_library_visit_attendees (visit_id, user_id, attendee_role, points) VALUES (?, ?, 'teacher', 15)",
          vId,
          sc.teacherId
        );
      }
    }
  }

  await setSetting(db, 'gamification_showcase_v3', '1');
      }
    }
    return;
  }

  const librarianRes = await db.run(
    `INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color, is_demo, onboarding_seen)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1)`,
    'librarian',
    'library@labschoolcibubur.sch.id',
    'Naufal (Librarian)',
    hashPassword('rabbit-lib-2026'),
    'librarian',
    'Library Staff',
    '#1F4D3A'
  );
  await ensureDemoDataset(db, librarianRes.lastInsertRowid);
}

/**
 * Insert or restore the 1-month November demo students, camera book covers,
 * reading logs, librarian feedback, and peer comments without overwriting real users.
 */
async function ensureDemoDataset(db, explicitLibrarianId = null) {
  let librarianId = explicitLibrarianId;
  if (!librarianId) {
    const lib = await db.get("SELECT id FROM users WHERE role = 'librarian' ORDER BY id ASC LIMIT 1");
    librarianId = lib ? lib.id : null;
  }

  const demoStudents = buildDemoStudents();
  const demoPassHash = hashPassword('student123');
  const userIdsByUsername = new Map();

  // Pass 1: ensure all demo student users exist
  for (const s of demoStudents) {
    let existing = await db.get('SELECT id FROM users WHERE LOWER(username) = ?', s.username);
    if (!existing) {
      const uRes = await db.run(
        `INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color, is_demo, onboarding_seen)
         VALUES (?, ?, ?, ?, 'student', ?, ?, 1, 1)`,
        s.username,
        s.email,
        s.full_name,
        demoPassHash,
        s.grade_class,
        s.color
      );
      existing = { id: uRes.lastInsertRowid };
    }
    userIdsByUsername.set(s.username, existing.id);
  }

  // Pass 2: insert books and logs for demo students who have 0 books
  const pendingPeers = [];
  let addedStudents = 0;

  for (const s of demoStudents) {
    const studentId = userIdsByUsername.get(s.username);
    const bookCountRow = await db.get('SELECT COUNT(*) AS cnt FROM books WHERE user_id = ?', studentId);
    if (bookCountRow && Number(bookCountRow.cnt) > 0) {
      continue;
    }
    addedStudents++;

    for (const b of s.books) {
      const bRes = await db.run(
        `INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, cover_image, book_source, started_at, finished_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        studentId,
        b.title,
        b.author,
        b.genre,
        b.total_pages,
        b.current_page,
        b.status,
        b.cover_color,
        b.cover_image || '',
        b.book_source || 'personal',
        b.started_at || null,
        b.finished_at || null
      );
      const bookId = bRes.lastInsertRowid;

      for (const l of b.logs) {
        const logDate = l.date || daysAgoISO(l.daysAgo || 0);
        const hasReview = Boolean(l.note || l.reaction);
        const logRes = await db.run(
          `INSERT INTO reading_logs (
             user_id, book_id, log_date, page_from, page_to, pages_read,
             reflection, tag, librarian_note, librarian_reaction, reviewed_by, reviewed_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          studentId,
          bookId,
          logDate,
          l.from,
          l.to,
          Math.max(0, l.to - l.from),
          l.reflection,
          l.tag,
          l.note || '',
          l.reaction || '',
          hasReview ? librarianId : null,
          hasReview ? `${logDate} 15:00:00` : null
        );

        if (l.peerBy && l.peerComment) {
          pendingPeers.push({
            logId: logRes.lastInsertRowid,
            peerUsername: l.peerBy,
            comment: l.peerComment,
            date: logDate,
          });
        }
      }
    }
  }

  // Pass 3: attach peer comments
  for (const p of pendingPeers) {
    const peerId = userIdsByUsername.get(p.peerUsername);
    if (peerId) {
      await db.run(
        `UPDATE reading_logs
         SET peer_comment = ?, peer_comment_by = ?, peer_comment_at = ?
         WHERE id = ?`,
        p.comment,
        peerId,
        `${p.date} 18:30:00`,
        p.logId
      );
    }
  }

  // Pass 4: ensure Class 1 Bintang teacher, Gerobak Buku, 15 students, and Tuesday literacy logs
  const c1 = buildClass1BintangDemo();
  let teacherRow = await db.get(
    'SELECT id FROM users WHERE LOWER(username) = ?',
    c1.teacher.username
  );
  if (!teacherRow) {
    const tRes = await db.run(
      `INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color, is_demo, onboarding_seen)
       VALUES (?, ?, ?, ?, 'teacher', ?, ?, 1, 1)`,
      c1.teacher.username,
      c1.teacher.email,
      c1.teacher.full_name,
      hashPassword('guru123'),
      c1.teacher.grade_class,
      c1.teacher.color
    );
    teacherRow = { id: tRes.lastInsertRowid };
    addedStudents++;
  }
  const teacherId = teacherRow.id;

  let cartRow = await db.get(
    'SELECT id FROM book_carts WHERE assigned_class = ? AND COALESCE(is_demo, 0) = 1 LIMIT 1',
    c1.teacher.grade_class
  );
  if (!cartRow) {
    const cRes = await db.run(
      `INSERT INTO book_carts (name, assigned_class, notes, is_demo)
       VALUES (?, ?, ?, 1)`,
      c1.cartName,
      c1.teacher.grade_class,
      'Gerobak buku bergambar untuk kegiatan Selasa Literasi Kelas 1 Bintang'
    );
    cartRow = { id: cRes.lastInsertRowid };

    for (const cb of c1.cartBooks) {
      await db.run(
        `INSERT INTO cart_books (cart_id, title, author, genre, total_pages, cover_color, cover_image)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        cartRow.id,
        cb.title,
        cb.author,
        cb.genre,
        cb.total_pages,
        cb.cover_color,
        cb.cover_image || ''
      );
    }
  }

  const c1StudentIds = [];
  for (const st of c1.students) {
    let existing = await db.get('SELECT id FROM users WHERE LOWER(username) = ?', st.username);
    if (!existing) {
      const sRes = await db.run(
        `INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color, is_demo, onboarding_seen)
         VALUES (?, ?, ?, ?, 'student', ?, ?, 1, 1)`,
        st.username,
        null,
        st.full_name,
        demoPassHash,
        c1.teacher.grade_class,
        st.color
      );
      existing = { id: sRes.lastInsertRowid };
      addedStudents++;
    }
    c1StudentIds.push({ ...st, id: existing.id });
  }

  // Seed classroom sessions & reading logs for 1 Bintang if not yet present
  const existingSessions = await db.get(
    'SELECT COUNT(*) AS cnt FROM classroom_sessions WHERE grade_class = ?',
    c1.teacher.grade_class
  );
  if (!existingSessions || Number(existingSessions.cnt) === 0) {
    const libRow = await db.get("SELECT id FROM users WHERE role = 'librarian' ORDER BY id ASC LIMIT 1");
    const libId = libRow ? libRow.id : null;
    for (let si = 0; si < c1.sessions.length; si++) {
      const sess = c1.sessions[si];
      const hasNote = si === 1 && libId;
      await db.run(
        `INSERT INTO classroom_sessions (
           teacher_id, grade_class, session_date, activity_type, book_title, book_author,
           cover_color, cover_image, notes, present_count, librarian_note, librarian_reaction, reviewed_by, reviewed_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        teacherId,
        c1.teacher.grade_class,
        sess.session_date,
        sess.activity_type,
        sess.book_title,
        sess.book_author,
        sess.cover_color || '#1F4D3A',
        sess.cover_image || '',
        sess.notes,
        c1StudentIds.length,
        hasNote ? 'Kegiatan read aloud yang seru sekali, Bu Rina! Anak-anak kelas 1 Bintang jadi makin percaya diri.' : '',
        hasNote ? '⭐' : '',
        hasNote ? libId : null,
        hasNote ? `${sess.session_date} 15:00:00` : null
      );
    }

    // Add independent cart check-ins + storytelling logs per student across Nov & early Dec
    const checkInDates = ['2026-11-03', '2026-11-17', '2026-12-01'];
    for (let idx = 0; idx < c1StudentIds.length; idx++) {
      const st = c1StudentIds[idx];
      const bookCount = await db.get('SELECT COUNT(*) AS cnt FROM books WHERE user_id = ?', st.id);
      if (bookCount && Number(bookCount.cnt) > 0) continue;

      const favBook = c1.cartBooks[st.favIdx % c1.cartBooks.length];
      const secondBook = c1.cartBooks[(st.favIdx + 1) % c1.cartBooks.length];

      const b1Res = await db.run(
        `INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, cover_image, book_source, started_at, finished_at)
         VALUES (?, ?, ?, ?, ?, ?, 'finished', ?, ?, 'school_library', ?, ?)`,
        st.id,
        favBook.title,
        favBook.author,
        favBook.genre,
        favBook.total_pages,
        favBook.total_pages,
        favBook.cover_color,
        favBook.cover_image,
        '2026-11-03',
        '2026-11-17'
      );

      await db.run(
        `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, logged_by, activity_mode, mood_reaction)
         VALUES (?, ?, ?, 0, ?, ?, ?, 'Reflection', ?, 'cart_checkin', ?)`,
        st.id,
        b1Res.lastInsertRowid,
        checkInDates[0],
        Math.floor(favBook.total_pages / 2),
        Math.floor(favBook.total_pages / 2),
        `Selasa Literasi: Memilih "${favBook.title}" dari Gerobak Kelas 1 Bintang.`,
        teacherId,
        st.mood
      );

      await db.run(
        `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, logged_by, activity_mode, mood_reaction)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Book Finished', ?, 'cart_checkin', ?)`,
        st.id,
        b1Res.lastInsertRowid,
        checkInDates[1],
        Math.floor(favBook.total_pages / 2),
        favBook.total_pages,
        favBook.total_pages - Math.floor(favBook.total_pages / 2),
        `Selesai membaca "${favBook.title}" di Selasa Literasi!`,
        teacherId,
        st.mood
      );

      // Storytelling session log
      const storySess = c1.sessions[1];
      const bStoryRes = await db.run(
        `INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, cover_image, book_source, started_at, finished_at)
         VALUES (?, ?, ?, 'Cerita Karakter', ?, ?, 'finished', ?, ?, 'school_library', ?, ?)`,
        st.id,
        storySess.book_title,
        storySess.book_author,
        storySess.total_pages,
        storySess.total_pages,
        storySess.cover_color,
        storySess.cover_image,
        storySess.session_date,
        storySess.session_date
      );

      await db.run(
        `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, logged_by, activity_mode, mood_reaction)
         VALUES (?, ?, ?, 0, ?, ?, ?, 'Club Discussion Idea', ?, 'storytelling', '🤩')`,
        st.id,
        bStoryRes.lastInsertRowid,
        storySess.session_date,
        storySess.total_pages,
        storySess.total_pages,
        storySess.notes,
        teacherId
      );

      // Early December check-in for most students
      if (idx < 12) {
        const b2Res = await db.run(
          `INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, cover_image, book_source, started_at)
           VALUES (?, ?, ?, ?, ?, ?, 'reading', ?, ?, 'school_library', ?)`,
          st.id,
          secondBook.title,
          secondBook.author,
          secondBook.genre,
          secondBook.total_pages,
          Math.min(secondBook.total_pages, 18),
          secondBook.cover_color,
          secondBook.cover_image,
          checkInDates[2]
        );

        await db.run(
          `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, logged_by, activity_mode, mood_reaction)
           VALUES (?, ?, ?, 0, ?, ?, ?, 'Reflection', ?, 'cart_checkin', ?)`,
          st.id,
          b2Res.lastInsertRowid,
          checkInDates[2],
          Math.min(secondBook.total_pages, 18),
          Math.min(secondBook.total_pages, 18),
          `Selasa Literasi Desember: Mulai membaca "${secondBook.title}" dari gerobak.`,
          teacherId,
          st.mood
        );
      }
    }
  }

  // Seed Class 2 Matahari (companion SD class so multi-class rankings are immediately active)
  const c2 = buildClass2MatahariDemo();
  const tc2Row = await db.get('SELECT id FROM users WHERE LOWER(username) = ?', c2.teacher.username);
  let teacher2Id = tc2Row ? tc2Row.id : null;
  if (!teacher2Id) {
    const t2Res = await db.run(
      `INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color, is_demo, onboarding_seen)
       VALUES (?, ?, ?, ?, 'teacher', ?, ?, 1, 1)`,
      c2.teacher.username,
      c2.teacher.email,
      c2.teacher.full_name,
      hashPassword('guru123'),
      c2.teacher.grade_class,
      c2.teacher.color
    );
    teacher2Id = t2Res.lastInsertRowid;
  }
  const existingCart2 = await db.get(
    'SELECT id FROM book_carts WHERE LOWER(assigned_class) = LOWER(?) AND COALESCE(is_demo, 0) = 1 LIMIT 1',
    c2.teacher.grade_class
  );
  if (!existingCart2) {
    const cart2Res = await db.run(
      `INSERT INTO book_carts (name, assigned_class, notes, is_demo) VALUES (?, ?, ?, 1)`,
      c2.cartName,
      c2.teacher.grade_class,
      'Rotasi gerobak buku Selasa Literasi kelas 2 Matahari'
    );
    for (const cb of c2.cartBooks) {
      await db.run(
        `INSERT INTO cart_books (cart_id, title, author, genre, total_pages, cover_color, cover_image)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        cart2Res.lastInsertRowid,
        cb.title,
        cb.author,
        cb.genre,
        cb.total_pages,
        cb.cover_color,
        cb.cover_image || ''
      );
    }
  }
  const c2StudentIds = [];
  for (const st of c2.students) {
    let existing = await db.get('SELECT id FROM users WHERE LOWER(username) = ?', st.username);
    if (!existing) {
      const sRes = await db.run(
        `INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color, is_demo, onboarding_seen)
         VALUES (?, NULL, ?, ?, 'student', ?, ?, 1, 1)`,
        st.username,
        st.full_name,
        demoPassHash,
        c2.teacher.grade_class,
        st.color
      );
      existing = { id: sRes.lastInsertRowid };
      addedStudents++;
    }
    c2StudentIds.push({ ...st, id: existing.id });
  }
  const existingSess2 = await db.get(
    'SELECT COUNT(*) AS cnt FROM classroom_sessions WHERE grade_class = ?',
    c2.teacher.grade_class
  );
  if (!existingSess2 || Number(existingSess2.cnt) === 0) {
    await db.run(
      `INSERT INTO classroom_sessions (
         teacher_id, grade_class, session_date, activity_type, book_title, book_author,
         cover_color, cover_image, notes, present_count
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      teacher2Id,
      c2.teacher.grade_class,
      c2.session.session_date,
      c2.session.activity_type,
      c2.session.book_title,
      c2.session.book_author,
      c2.session.cover_color,
      c2.session.cover_image || '',
      c2.session.notes,
      c2StudentIds.length
    );
    for (let idx = 0; idx < c2StudentIds.length; idx++) {
      const st = c2StudentIds[idx];
      const bookCount = await db.get('SELECT COUNT(*) AS cnt FROM books WHERE user_id = ?', st.id);
      if (bookCount && Number(bookCount.cnt) > 0) continue;
      const fav = c2.cartBooks[st.favIdx % c2.cartBooks.length];
      const pagesDone = idx < 4 ? fav.total_pages : 14;
      const isFin = pagesDone >= fav.total_pages;
      const bRes = await db.run(
        `INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, cover_image, book_source, started_at, finished_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'school_library', '2026-12-01', ?)`,
        st.id,
        fav.title,
        fav.author,
        fav.genre,
        fav.total_pages,
        pagesDone,
        isFin ? 'finished' : 'reading',
        fav.cover_color,
        fav.cover_image,
        isFin ? '2026-12-03' : null
      );
      await db.run(
        `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, logged_by, activity_mode, mood_reaction)
         VALUES (?, ?, '2026-12-02', 0, ?, ?, ?, ?, ?, 'cart_checkin', ?)`,
        st.id,
        bRes.lastInsertRowid,
        pagesDone,
        pagesDone,
        `Selasa Literasi Kelas 2 Matahari: Membaca "${fav.title}".`,
        isFin ? 'Book Finished' : 'Reflection',
        teacher2Id,
        st.mood
      );
    }
  }

  await setSetting(db, 'demo_clans_pack_v2', '1');
  await ensureGamificationShowcaseData(db);

  return {
    students_restored: addedStudents,
    teacher_ready: Boolean(teacherId),
    class_1_bintang_students: c1StudentIds.length,
  };
}

function shiftIsoLocal(baseIso, deltaDays) {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

/**
 * Seed showcase Gold, Silver, and Bronze readers (students + teachers) and Clans
 * using relative recent dates so tiered badges and medals appear immediately.
 */
async function ensureGamificationShowcaseData(db) {
  const today = todayISO();
  const demoPass = hashPassword('student123');
  const teacherPass = hashPassword('guru123');

  async function ensureUser(spec) {
    const existing = await db.get('SELECT id FROM users WHERE LOWER(username) = ?', spec.username.toLowerCase());
    if (existing) return existing.id;
    const res = await db.run(
      `INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color)
       VALUES (?, NULL, ?, ?, ?, ?, ?)`,
      spec.username,
      spec.full_name,
      spec.role === 'teacher' ? teacherPass : demoPass,
      spec.role,
      spec.grade_class,
      spec.color || '#147A55'
    );
    return res.lastInsertRowid;
  }

  async function seedReaderTier(userId, { booksTarget, finishedTarget, streakDays, sessionsTarget, pagesTotalTarget, monthPagesTarget, booksPrefix, peerAuthorId = null }) {
    const existingBooks = await db.all('SELECT id, title, total_pages, status FROM books WHERE user_id = ?', userId);
    const existingLogs = await db.get('SELECT COUNT(*) AS cnt, COALESCE(SUM(pages_read), 0) AS pages FROM reading_logs WHERE user_id = ?', userId);
    const haveBooks = existingBooks.length;
    const haveFinished = existingBooks.filter((b) => b.status === 'finished').length;
    const haveLogs = Number(existingLogs?.cnt) || 0;

    if (haveFinished >= finishedTarget && haveLogs >= sessionsTarget) {
      return;
    }

    const bookIds = existingBooks.map((b) => b.id);
    const bookTitles = [
      'Negeri 5 Menara', 'Laskar Pelangi', 'Sang Pemimpi', 'Bumi', 'Bulan', 'Matahari',
      'Perahu Kertas', 'Filosofi Teras', 'Laut Bercerita', 'Pulang', 'Hujan', 'Rindu',
      'Edensor', 'Ayah', 'Komet', 'Selena',
    ];
    for (let i = haveBooks; i < booksTarget; i++) {
      const title = `${booksPrefix ? `${booksPrefix}: ` : ''}${bookTitles[i % bookTitles.length]}`;
      const isFin = i < finishedTarget;
      const tot = 180 + (i % 4) * 30;
      const bRes = await db.run(
        `INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, book_source, started_at, finished_at)
         VALUES (?, ?, 'Penulis Nusantara', 'Fiksi', ?, ?, ?, '#147A55', 'school_library', ?, ?)`,
        userId,
        title,
        tot,
        isFin ? tot : Math.round(tot * 0.6),
        isFin ? 'finished' : 'reading',
        shiftIsoLocal(today, -14),
        isFin ? today : null
      );
      bookIds.push(bRes.lastInsertRowid);
    }

    // Also mark enough existing books as finished if needed
    const allBooksNow = await db.all('SELECT id, total_pages, status FROM books WHERE user_id = ? ORDER BY id ASC', userId);
    let finCount = allBooksNow.filter((b) => b.status === 'finished').length;
    for (const bk of allBooksNow) {
      if (finCount >= finishedTarget) break;
      if (bk.status !== 'finished') {
        await db.run(
          "UPDATE books SET status = 'finished', current_page = total_pages, finished_at = COALESCE(finished_at, ?) WHERE id = ?",
          today,
          bk.id
        );
        finCount++;
      }
    }

    const targetBookId = bookIds[0] || (allBooksNow[0] && allBooksNow[0].id);
    if (!targetBookId) return;

    const neededLogs = Math.max(streakDays, sessionsTarget - haveLogs);
    const pagesPerLog = Math.max(25, Math.ceil(Math.max(pagesTotalTarget, monthPagesTarget) / Math.max(1, neededLogs)));
    for (let i = 0; i < neededLogs; i++) {
      const dayOffset = i % streakDays;
      const logDate = shiftIsoLocal(today, -dayOffset);
      const bkId = bookIds[i % bookIds.length] || targetBookId;
      const withPeer = peerAuthorId && i === 0;
      await db.run(
        `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, mood_reaction, peer_comment, peer_comment_by)
         VALUES (?, ?, ?, 0, ?, ?, ?, 'Reflection', '😍 5★', ?, ?)`,
        userId,
        bkId,
        logDate,
        pagesPerLog,
        pagesPerLog,
        i === 0 ? 'Cerita yang sangat menginspirasi dan membuat ingin terus membaca setiap hari!' : 'Sesi membaca rutin yang menyenangkan.',
        withPeer ? 'Keren banget progres membacanya, terus pertahankan!' : '',
        withPeer ? peerAuthorId : null
      );
    }
  }

  const [nadiaRow, bimaRow, alyaRow, rinaRow, mataRow] = await Promise.all([
    db.get("SELECT id FROM users WHERE LOWER(username) = 'nadia.putri'"),
    db.get("SELECT id FROM users WHERE LOWER(username) = 'bima.8a'"),
    db.get("SELECT id FROM users WHERE LOWER(username) = 'alya.9c'"),
    db.get("SELECT id FROM users WHERE LOWER(username) = 'guru.1bintang'"),
    db.get("SELECT id FROM users WHERE LOWER(username) = 'guru.2matahari'"),
  ]);

  const rafaId = await ensureUser({
    username: 'rafa.9a',
    full_name: 'Rafa Ramadhan',
    role: 'student',
    grade_class: '9A',
    color: '#0E6042',
  });
  const pakBudiId = await ensureUser({
    username: 'pak.budi',
    full_name: 'Pak Budi (Guru 3 Ceria)',
    role: 'teacher',
    grade_class: '3 Ceria',
    color: '#2E6F95',
  });
  const kevinId = await ensureUser({
    username: 'kevin.8b',
    full_name: 'Kevin Pratama',
    role: 'student',
    grade_class: '8B',
    color: '#7B4B94',
  });

  // Add Rafa & Kevin into existing Klans so Clans show Gold / Silver / Bronze badges
  const penjelajahClan = await db.get("SELECT id FROM clans WHERE LOWER(name) = 'penjelajah kata'");
  const laskarClan = await db.get("SELECT id FROM clans WHERE LOWER(name) = 'laskar aksara'");
  const pelangiClan = await db.get("SELECT id FROM clans WHERE LOWER(name) = 'klub pelangi'");

  const addMemberSafe = async (clanRow, uid) => {
    if (!clanRow || !uid) return;
    const has = await db.get('SELECT id FROM clan_members WHERE user_id = ?', uid);
    if (!has) {
      await db.run("INSERT INTO clan_members (clan_id, user_id, role) VALUES (?, ?, 'member')", clanRow.id, uid);
    }
  };
  await addMemberSafe(penjelajahClan, rafaId);
  await addMemberSafe(laskarClan, kevinId);

  // Gold Student (Rafa Ramadhan) -> unlocks all 6 Gold challenges
  await seedReaderTier(rafaId, {
    booksTarget: 12,
    finishedTarget: 12,
    streakDays: 14,
    sessionsTarget: 46,
    pagesTotalTarget: 2200,
    monthPagesTarget: 1150,
    booksPrefix: '',
    peerAuthorId: nadiaRow ? nadiaRow.id : null,
  });

  // Silver Student (Nadia Putri)
  if (nadiaRow) {
    await seedReaderTier(nadiaRow.id, {
      booksTarget: 6,
      finishedTarget: 5,
      streakDays: 7,
      sessionsTarget: 22,
      pagesTotalTarget: 850,
      monthPagesTarget: 450,
      booksPrefix: '',
      peerAuthorId: bimaRow ? bimaRow.id : rafaId,
    });
  }

  // Bronze Student (Bima Santoso) & Kevin & Alya
  if (bimaRow) {
    await seedReaderTier(bimaRow.id, {
      booksTarget: 3,
      finishedTarget: 2,
      streakDays: 4,
      sessionsTarget: 8,
      pagesTotalTarget: 260,
      monthPagesTarget: 210,
      booksPrefix: '',
      peerAuthorId: nadiaRow ? nadiaRow.id : null,
    });
  }
  if (alyaRow) {
    await seedReaderTier(alyaRow.id, {
      booksTarget: 4,
      finishedTarget: 3,
      streakDays: 5,
      sessionsTarget: 12,
      pagesTotalTarget: 520,
      monthPagesTarget: 260,
      booksPrefix: '',
      peerAuthorId: kevinId,
    });
  }
  await seedReaderTier(kevinId, {
    booksTarget: 6,
    finishedTarget: 5,
    streakDays: 7,
    sessionsTarget: 20,
    pagesTotalTarget: 820,
    monthPagesTarget: 430,
    booksPrefix: '',
    peerAuthorId: alyaRow ? alyaRow.id : null,
  });

  // Teacher Personal Reading Showcase: Ibu Rina (Bronze Medal) + Pak Budi (reflection ready for Ibu Rina's comment!)
  if (rinaRow) {
    await seedReaderTier(rinaRow.id, {
      booksTarget: 2,
      finishedTarget: 1,
      streakDays: 3,
      sessionsTarget: 5,
      pagesTotalTarget: 220,
      monthPagesTarget: 180,
      booksPrefix: '',
      peerAuthorId: null,
    });
  }
  if (mataRow) {
    await seedReaderTier(mataRow.id, {
      booksTarget: 2,
      finishedTarget: 1,
      streakDays: 3,
      sessionsTarget: 5,
      pagesTotalTarget: 210,
      monthPagesTarget: 170,
      booksPrefix: '',
      peerAuthorId: null,
    });
  }
  // Ensure Pak Budi has 1 fresh personal reflection WITHOUT a peer comment yet so teachers can test commenting
  const budiBooks = await db.get('SELECT id FROM books WHERE user_id = ? LIMIT 1', pakBudiId);
  if (!budiBooks) {
    const bb = await db.run(
      `INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, book_source, started_at)
       VALUES (?, 'Mengajar dengan Hati', 'Munif Chatib', 'Pendidikan', 240, 120, 'reading', '#2E6F95', 'personal', ?)`,
      pakBudiId,
      today
    );
    await db.run(
      `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag)
       VALUES (?, ?, ?, 60, 120, 60, 'Buku ini mengingatkan bahwa setiap anak memiliki cara belajar yang unik. Sangat cocok dibagikan ke sesama guru!', 'Favorite Quote')`,
      pakBudiId,
      bb.lastInsertRowid,
      today
    );
  }

  // Ensure Penjelajah Kata clan hits Gold threshold cleanly (8+ active members, books, pages, 20+ peer comments) without touching solo Bagas
  if (penjelajahClan) {
    const extraClanMembers = [
      { username: 'dina.9a', full_name: 'Dina Maharani', grade_class: '9A', color: '#147A55' },
      { username: 'reno.8b', full_name: 'Reno Wijaya', grade_class: '8B', color: '#D96B27' },
      { username: 'tasya.10a', full_name: 'Tasya Putri', grade_class: '10A', color: '#2E6F95' },
      { username: 'sinta.11a', full_name: 'Sinta Kirana', grade_class: '11A', color: '#7B4B94' },
      { username: 'fajar.12a', full_name: 'Fajar Nugroho', grade_class: '12A', color: '#3A7D44' },
    ];
    for (const em of extraClanMembers) {
      const uid = await ensureUser({ ...em, role: 'student' });
      await addMemberSafe(penjelajahClan, uid);
      await seedReaderTier(uid, {
        booksTarget: 3,
        finishedTarget: 2,
        streakDays: 3,
        sessionsTarget: 5,
        pagesTotalTarget: 240,
        monthPagesTarget: 180,
        booksPrefix: '',
        peerAuthorId: rafaId,
      });
    }
    await db.run(
      `UPDATE reading_logs SET peer_comment = COALESCE(NULLIF(peer_comment, ''), 'Mantap Klan Penjelajah Kata!')
       WHERE user_id = ?
         AND id IN (SELECT id FROM reading_logs WHERE user_id = ? ORDER BY id DESC LIMIT 22)`,
      rafaId,
      rafaId
    );
  }
  if (laskarClan && alyaRow) {
    await db.run(
      `UPDATE reading_logs SET peer_comment = COALESCE(NULLIF(peer_comment, ''), 'Keren Laskar Aksara!')
       WHERE user_id = ?
         AND id IN (SELECT id FROM reading_logs WHERE user_id = ? ORDER BY id DESC LIMIT 8)`,
      kevinId,
      kevinId
    );
  }
  if (pelangiClan) {
    await db.run(
      `UPDATE reading_logs SET peer_comment = COALESCE(NULLIF(peer_comment, ''), 'Bagus sekali ulasannya!')
       WHERE user_id IN (SELECT user_id FROM clan_members WHERE clan_id = ?)
         AND id IN (SELECT id FROM reading_logs WHERE user_id IN (SELECT user_id FROM clan_members WHERE clan_id = ?) LIMIT 3)`,
      pelangiClan.id,
      pelangiClan.id
    );
  }

  await db.run(
    "UPDATE books SET rating = CASE WHEN (id % 3) = 0 THEN 4 ELSE 5 END WHERE status = 'finished' AND rating = 0"
  );

  // Seed initial demo class library visits ("Berkunjung ke Perpustakaan")
  const existingVisitsCnt = await db.get('SELECT COUNT(*) AS cnt FROM class_library_visits');
  if (!existingVisitsCnt || Number(existingVisitsCnt.cnt) === 0) {
    const libRow = await db.get("SELECT id FROM users WHERE role = 'librarian' ORDER BY id ASC LIMIT 1");
    const guru1Row = await db.get("SELECT id, grade_class FROM users WHERE username = 'guru.1bintang' LIMIT 1");
    const pakBudiUser = await db.get("SELECT id, grade_class FROM users WHERE username = 'pak.budi' LIMIT 1");
    const seedClasses = [];
    if (guru1Row) {
      seedClasses.push({ cls: '1 Bintang', teacherId: guru1Row.id, date: daysAgoISO(1), time: '08:30', note: 'Kunjungan literasi mingguan bersama kelas 1 Bintang.' });
    }
    if (pakBudiUser) {
      seedClasses.push({ cls: '8A', teacherId: pakBudiUser.id, date: daysAgoISO(2), time: '10:15', note: 'Sesi membaca senyap & eksplorasi koleksi perpustakaan SMP.' });
    }
    for (const sc of seedClasses) {
      const clsStudents = await db.all(
        "SELECT id FROM users WHERE role = 'student' AND LOWER(TRIM(grade_class)) = LOWER(?)",
        sc.cls
      );
      const vRes = await db.run(
        `INSERT INTO class_library_visits (grade_class, visit_date, visit_time, recorded_by, teacher_id, notes, student_count, points_per_participant, is_demo)
         VALUES (?, ?, ?, ?, ?, ?, ?, 15, 1)`,
        sc.cls,
        sc.date,
        sc.time || '09:00',
        libRow ? libRow.id : null,
        sc.teacherId,
        sc.note,
        clsStudents.length
      );
      const vId = vRes.lastInsertRowid;
      for (const st of clsStudents) {
        await db.run(
          "INSERT INTO class_library_visit_attendees (visit_id, user_id, attendee_role, points) VALUES (?, ?, 'student', 15)",
          vId,
          st.id
        );
      }
      if (sc.teacherId) {
        await db.run(
          "INSERT INTO class_library_visit_attendees (visit_id, user_id, attendee_role, points) VALUES (?, ?, 'teacher', 15)",
          vId,
          sc.teacherId
        );
      }
    }
  }

  await setSetting(db, 'gamification_showcase_v3', '1');
}

async function ensureSocialAndDemoState(db, { seedDemo = true } = {}) {
  // 1. Migrate any legacy single peer comments from reading_logs into activity_comments
  const legacyFlag = await getSetting(db, 'social_comments_migrated_v1', '');
  if (!legacyFlag) {
    const legacyRows = await db.all(
      `SELECT id, peer_comment_by, peer_comment, peer_comment_at
       FROM reading_logs
       WHERE peer_comment_by IS NOT NULL AND TRIM(peer_comment) != ''`
    );
    for (const r of legacyRows) {
      await db.run(
        `INSERT INTO activity_comments (target_type, target_id, user_id, comment_text, created_at)
         VALUES ('reading_log', ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP))
         ON CONFLICT(target_type, target_id, user_id) DO NOTHING`,
        r.id,
        r.peer_comment_by,
        String(r.peer_comment).trim().slice(0, 400),
        r.peer_comment_at || null
      );
    }
    await setSetting(db, 'social_comments_migrated_v1', '1');
  }

  async function claimMigrationOnce(migrationKey) {
    const res = await db.run(
      `INSERT INTO settings (key, value) VALUES (?, '1') ON CONFLICT(key) DO NOTHING`,
      migrationKey
    );
    return Number(res && res.changes) === 1;
  }

  // Real-user migrations (always run idempotently regardless of seedDemo flag)
  // v2 migration: Ensure only username 'librarian' remains demo (fixes accounts named e.g. 'Pak Naufal' / 'labbi')
  if (await claimMigrationOnce('demo_librarian_split_v2')) {
    await db.run(
      `UPDATE users
       SET is_demo = 1, onboarding_seen = 1
       WHERE role = 'librarian' AND LOWER(username) = 'librarian'`
    );
    await db.run(
      `UPDATE users
       SET is_demo = 0
       WHERE role = 'librarian' AND LOWER(username) != 'librarian'`
    );
  }

  // Backfill reading_logs for real users who entered current_page > 0 when adding a book
  if (await claimMigrationOnce('backfill_book_progress_logs_v1')) {
    const missingBooks = await db.all(
      `SELECT b.id, b.user_id, b.current_page, b.status, b.started_at, b.created_at
       FROM books b
       JOIN users u ON u.id = b.user_id
       WHERE COALESCE(u.is_demo, 0) = 0
         AND b.current_page > 0
         AND NOT EXISTS (SELECT 1 FROM reading_logs rl WHERE rl.book_id = b.id)`
    );
    for (const b of missingBooks) {
      const rawStarted = String(b.started_at || '').trim();
      let logDate = /^\d{4}-\d{2}-\d{2}$/.test(rawStarted) ? rawStarted : '';
      if (!logDate && b.created_at) {
        const parsed = new Date(b.created_at);
        if (!Number.isNaN(parsed.getTime())) logDate = parsed.toISOString().slice(0, 10);
      }
      if (!logDate) logDate = todayISO();
      await db.run(
        `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, activity_mode)
         VALUES (?, ?, ?, 0, ?, ?, '', ?, 'new_book')`,
        b.user_id,
        b.id,
        logDate,
        b.current_page,
        b.current_page,
        b.status === 'finished' ? 'Book Finished' : 'Reflection'
      );
    }
  }

  // Deduplicate accidental double book inserts / concurrent backfill reading_logs rows
  if (await claimMigrationOnce('dedup_book_progress_logs_v1')) {
    const parseDbTs = (val) => {
      const s = String(val || '').trim();
      if (!s) return NaN;
      const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s) ? `${s.replace(' ', 'T')}Z` : s;
      return Date.parse(iso);
    };

    const realBooks = await db.all(
      `SELECT b.id, b.user_id, b.title, b.total_pages, b.current_page, b.created_at
       FROM books b
       JOIN users u ON u.id = b.user_id
       WHERE COALESCE(u.is_demo, 0) = 0
       ORDER BY b.user_id ASC, LOWER(TRIM(b.title)) ASC, b.id ASC`
    );
    const seenBookByKey = new Map();
    for (const b of realBooks) {
      const bKey = `${b.user_id}|${String(b.title || '').trim().toLowerCase()}|${b.total_pages}|${b.current_page}`;
      const ts = parseDbTs(b.created_at);
      const prev = seenBookByKey.get(bKey);
      if (prev && Number.isFinite(ts) && Number.isFinite(prev.ts) && Math.abs(ts - prev.ts) <= 60000) {
        await db.run('DELETE FROM books WHERE id = ?', b.id);
      } else {
        seenBookByKey.set(bKey, { id: b.id, ts });
      }
    }

    const realLogs = await db.all(
      `SELECT l.id, l.user_id, l.book_id, l.log_date, l.page_from, l.page_to, l.pages_read, l.reflection, l.activity_mode
       FROM reading_logs l
       JOIN users u ON u.id = l.user_id
       WHERE COALESCE(u.is_demo, 0) = 0
         AND l.pages_read > 0
         AND COALESCE(l.activity_mode, 'self') NOT IN ('storytelling', 'library_visit')
       ORDER BY l.id ASC`
    );
    const seenLogKeys = new Set();
    const dupLogIds = [];
    for (const r of realLogs) {
      const key = `${r.user_id}|${r.book_id}|${r.log_date}|${r.page_from}|${r.page_to}|${r.pages_read}|${String(r.reflection || '').trim()}`;
      if (seenLogKeys.has(key)) {
        dupLogIds.push(r.id);
      } else {
        seenLogKeys.add(key);
      }
    }
    for (const dupId of dupLogIds) {
      await db.run('DELETE FROM reading_logs WHERE id = ?', dupId);
    }
  }

  // v2 dedup: also deduplicate accidental duplicate review-only entries (pages_read = 0 with reflection) so review bonus points (+5) never double
  if (await claimMigrationOnce('dedup_book_progress_logs_v2')) {
    const realReviewOrPageLogs = await db.all(
      `SELECT l.id, l.user_id, l.book_id, l.log_date, l.page_from, l.page_to, l.pages_read, l.reflection, l.activity_mode
       FROM reading_logs l
       JOIN users u ON u.id = l.user_id
       WHERE COALESCE(u.is_demo, 0) = 0
         AND (l.pages_read > 0 OR LENGTH(TRIM(COALESCE(l.reflection, ''))) > 0)
         AND COALESCE(l.activity_mode, 'self') NOT IN ('storytelling', 'library_visit')
       ORDER BY l.id ASC`
    );
    const seenKeysV2 = new Set();
    const dupIdsV2 = [];
    for (const r of realReviewOrPageLogs) {
      const key = `${r.user_id}|${r.book_id}|${r.log_date}|${r.page_from}|${r.page_to}|${r.pages_read}|${String(r.reflection || '').trim()}`;
      if (seenKeysV2.has(key)) {
        dupIdsV2.push(r.id);
      } else {
        seenKeysV2.add(key);
      }
    }
    for (const dupId of dupIdsV2) {
      await db.run('DELETE FROM reading_logs WHERE id = ?', dupId);
    }
  }

  // Clear Klans (including Nadia Putri's & demo/test klans) when switching to Open SMP/SMA Feed mode
  if (await claimMigrationOnce('remove_klans_mode_v1')) {
    await db.run('DELETE FROM clan_join_requests');
    await db.run('DELETE FROM clan_members');
    await db.run('DELETE FROM clans');
    await db.run("DELETE FROM activity_events WHERE event_type IN ('clan_create', 'clan_join', 'clan_request')");
  }

  if (!seedDemo) return;

  // 2. Mark all seeded demo accounts, demo clans, and demo ticker events with is_demo = 1
  const demoFlag = await getSetting(db, 'demo_isolation_v2', '');
  if (!demoFlag) {
    const c1 = buildClass1BintangDemo();
    const c2 = buildClass2MatahariDemo();
    const demoUsernames = Array.from(
      new Set([
        ...buildDemoStudents().map((s) => s.username.toLowerCase()),
        ...c1.students.map((s) => s.username.toLowerCase()),
        c1.teacher.username.toLowerCase(),
        ...c2.students.map((s) => s.username.toLowerCase()),
        c2.teacher.username.toLowerCase(),
        'rafa.9a',
        'kevin.8b',
        'pak.budi',
        'dina.9a',
        'reno.8b',
        'tasya.10a',
        'sinta.11a',
        'fajar.12a',
      ])
    );
    for (const uname of demoUsernames) {
      await db.run('UPDATE users SET is_demo = 1 WHERE LOWER(username) = ?', uname);
    }

    const demoClanNames = buildDemoClans().map((c) => c.name.toLowerCase());
    for (const cname of demoClanNames) {
      await db.run('UPDATE clans SET is_demo = 1 WHERE LOWER(name) = ?', cname);
    }

    await db.run(
      `UPDATE activity_events
       SET is_demo = 1
       WHERE actor_user_id IN (SELECT id FROM users WHERE COALESCE(is_demo, 0) = 1)`
    );
    await setSetting(db, 'demo_isolation_v2', '1');
  }

  // 2b. Designate ONLY default username 'librarian' (Naufal) as Demo Librarian (is_demo = 1),
  // while keeping all personal librarian accounts (Indira, Pak Naufal / labbi, etc.) on real data only (is_demo = 0).
  const libSplitFlag = await getSetting(db, 'demo_librarian_split_v1', '');
  if (!libSplitFlag) {
    await db.run(
      `UPDATE users
       SET is_demo = 1, onboarding_seen = 1
       WHERE role = 'librarian' AND LOWER(username) = 'librarian'`
    );
    await db.run(
      `UPDATE users
       SET is_demo = 0
       WHERE role = 'librarian' AND LOWER(username) != 'librarian'`
    );
    await db.run(
      `UPDATE users
       SET onboarding_seen = 1
       WHERE COALESCE(is_demo, 0) = 1`
    );
    await db.run(
      `UPDATE class_library_visits
       SET is_demo = 1
       WHERE teacher_id IN (SELECT id FROM users WHERE COALESCE(is_demo, 0) = 1)`
    );
    await setSetting(db, 'demo_librarian_split_v1', '1');
  }

  // 3. Seed sample likes & 7 comments on a Penjelajah Kata demo log so showcase/presentation demonstrates +5 expand
  const socialShowcaseFlag = await getSetting(db, 'demo_social_showcase_v1', '');
  if (!socialShowcaseFlag) {
    const nadia = await db.get("SELECT id FROM users WHERE LOWER(username) = 'nadia.putri'");
    if (nadia) {
      const targetLog = await db.get(
        `SELECT id FROM reading_logs
         WHERE user_id = ? AND LENGTH(TRIM(reflection)) >= 15
         ORDER BY log_date DESC, id DESC
         LIMIT 1`,
        nadia.id
      );
      if (targetLog) {
        const clanCommenters = [
          { uname: 'rafi.pratama', text: 'Keren banget ulasannya, Nadia! Bagian Klan Bulan bikin merinding.' },
          { uname: 'bima.santoso', text: 'Setuju banget! Aku juga lagi lanjut baca seri Bumi nih.' },
          { uname: 'raka.maulana', text: 'Ali memang jenius banget karakter favoritku.' },
          { uname: 'kirana.dewi', text: 'Langsung masuk daftar bacaan minggu ini!' },
          { uname: 'alya.kurnia', text: 'Semangat menamatkan seri berikutnya ya Nadia!' },
          { uname: 'siti.rahma', text: 'Plot twist-nya memang tidak ketebak dari awal.' },
          { uname: 'fajar.ramadhan', text: 'Jadi kangen baca Bumi lagi dari bab satu.' },
        ];
        for (const item of clanCommenters) {
          const u = await db.get('SELECT id FROM users WHERE LOWER(username) = ?', item.uname);
          if (!u) continue;
          await db.run(
            `INSERT INTO activity_comments (target_type, target_id, user_id, comment_text)
             VALUES ('reading_log', ?, ?, ?)
             ON CONFLICT(target_type, target_id, user_id) DO NOTHING`,
            targetLog.id,
            u.id,
            item.text
          );
          await db.run(
            `INSERT INTO activity_likes (target_type, target_id, user_id)
             VALUES ('reading_log', ?, ?)
             ON CONFLICT(target_type, target_id, user_id) DO NOTHING`,
            targetLog.id,
            u.id
          );
        }
      }
    }
    await setSetting(db, 'demo_social_showcase_v1', '1');
  }

  // 4. SD Presentation Showcase (strictly is_demo = 1 for username 'librarian' ONLY; never leaks into 'labbi' or 'Indira')
  if (await claimMigrationOnce('sd_presentation_showcase_v1')) {
    const demoLib = await db.get(
      "SELECT id FROM users WHERE role = 'librarian' AND LOWER(username) = 'librarian' AND COALESCE(is_demo, 0) = 1"
    );
    if (demoLib) {
      await db.run(
        `UPDATE book_carts
         SET is_demo = 1
         WHERE LOWER(name) IN ('gerobak kelas 1 bintang', 'gerobak kelas 2 matahari')`
      );

      // Ensure 1 Bintang & 2 Matahari users/visits stay tagged as is_demo = 1
      await db.run(
        `UPDATE users SET is_demo = 1, onboarding_seen = 1
         WHERE LOWER(username) IN ('guru.1bintang', 'guru.2matahari')
            OR LOWER(username) LIKE '1bintang.%'
            OR LOWER(username) LIKE '2matahari.%'`
      );
      await db.run(
        `UPDATE class_library_visits SET is_demo = 1
         WHERE teacher_id IN (SELECT id FROM users WHERE COALESCE(is_demo, 0) = 1)`
      );

      const recentToday = todayISO();
      const d1 = daysAgoISO(1);
      const d2 = daysAgoISO(2);
      const d3 = daysAgoISO(3);
      const d4 = daysAgoISO(4);

      const guru1Row = await db.get("SELECT id FROM users WHERE LOWER(username) = 'guru.1bintang' AND COALESCE(is_demo, 0) = 1");
      if (guru1Row) {
        const recentSess1B = await db.get(
          "SELECT id FROM classroom_sessions WHERE teacher_id = ? AND session_date >= ?",
          guru1Row.id,
          daysAgoISO(5)
        );
        if (!recentSess1B) {
          await db.run(
            `INSERT INTO classroom_sessions (
               teacher_id, grade_class, session_date, activity_type, book_title, book_author,
               cover_color, notes, present_count, librarian_note, librarian_reaction, reviewed_by, reviewed_at
             ) VALUES (?, '1 Bintang', ?, 'storytelling', 'Ensiklopedia Sains Anak', 'Tim Sains SD', '#3F37C9', ?, 15, ?, '🎉', ?, ?)`,
            guru1Row.id,
            d2,
            'Selasa Literasi kelas 1 Bintang minggu ini: membaca nyaring tentang tata surya dan tanya jawab antusias!',
            'Luar biasa Bu Rina, anak-anak 1 Bintang aktif berdiskusi dan langsung mencatat bacaan.',
            demoLib.id,
            `${d2} 10:30:00`
          );
        }
        await db.run(
          `INSERT INTO class_reading_targets (grade_class, daily_goal_pages, weekly_goal_pages, monthly_goal_books, yearly_goal_books, updated_by)
           VALUES ('1 Bintang', 15, 90, 2, 24, ?)
           ON CONFLICT(grade_class) DO NOTHING`,
          guru1Row.id
        );
      }

      // Enrich selected 1 Bintang & 2 Matahari demo students with recent current-week logs + duration_seconds (for Strava Time preview)
      const recentBoosterSpecs = [
        { username: '1bintang.arka', title: 'Petualangan Kancil Cerdik', author: 'Pustaka Cilik', total: 40, from: 0, to: 28, date: d1, dur: 1500, refl: 'Aku suka saat Kancil membantu kura-kura menyeberangi sungai dengan ide cerdik.', note: 'Refleksi sangat ekspresif, Arka!', rx: '⭐' },
        { username: '1bintang.arka', title: 'Petualangan Kancil Cerdik', author: 'Pustaka Cilik', total: 40, from: 28, to: 40, date: recentToday, dur: 960, refl: 'Yeay selesai membaca buku! Pesannya tidak boleh sombong.', note: '', rx: '' },
        { username: '1bintang.bilqis', title: 'Mengenal Rasi Bintang', author: 'Kak Dira', total: 36, from: 0, to: 36, date: d2, dur: 1800, refl: 'Seru sekali belajar rasi bintang Orion sambil menggambar langit malam.', note: 'Bagus sekali Bilqis!', rx: '👏' },
        { username: '1bintang.candra', title: 'Sahabat Pohon Hijau', author: 'Pustaka Hijau', total: 32, from: 0, to: 24, date: d1, dur: 1200, refl: 'Sekarang aku rajin menyiram tanaman di depan kelas 1 Bintang.', note: '', rx: '' },
        { username: '1bintang.elsa', title: 'Kisah Semut & Belalang', author: 'Fabel Nusantara', total: 28, from: 0, to: 28, date: d3, dur: 1080, refl: 'Kita harus rajin menabung dan bersiap seperti semut.', note: 'Pesan moralnya mantap!', rx: '💡' },
        { username: '2matahari.adit', title: 'Eksperimen Air & Pelangi', author: 'Tim Sains SD', total: 44, from: 0, to: 44, date: d1, dur: 1920, refl: 'Belajar pembiasan cahaya membentuk pelangi dengan gelas air!', note: 'Suka rasa ingin tahumu, Adit!', rx: '🎉' },
        { username: '2matahari.clara', title: 'Dongeng Nusantara Indah', author: 'Clara Ng', total: 48, from: 0, to: 32, date: recentToday, dur: 1320, refl: 'Ceritanya hangat dan membuatku ingin bercerita di depan kelas.', note: '', rx: '' },
      ];
      for (const spec of recentBoosterSpecs) {
        const stu = await db.get(
          'SELECT id, full_name, role, grade_class, is_demo FROM users WHERE LOWER(username) = ? AND COALESCE(is_demo, 0) = 1',
          spec.username
        );
        if (!stu) continue;
        let book = await db.get('SELECT id, total_pages FROM books WHERE user_id = ? AND LOWER(title) = ?', stu.id, spec.title.toLowerCase());
        const isFin = spec.to >= spec.total;
        if (!book) {
          const bRes = await db.run(
            `INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, book_source, rating, started_at, finished_at)
             VALUES (?, ?, ?, 'Cerita Anak', ?, ?, ?, '#1F4D3A', 'school_library', ?, ?, ?)`,
            stu.id,
            spec.title,
            spec.author,
            spec.total,
            spec.to,
            isFin ? 'finished' : 'reading',
            isFin ? 5 : 0,
            d4,
            isFin ? spec.date : null
          );
          book = { id: bRes.lastInsertRowid };
        } else if (isFin) {
          await db.run(
            `UPDATE books SET current_page = ?, status = 'finished', rating = 5, finished_at = ? WHERE id = ?`,
            spec.total,
            spec.date,
            book.id
          );
        }
        const logRes = await db.run(
          `INSERT INTO reading_logs (
             user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag,
             librarian_note, librarian_reaction, reviewed_by, reviewed_at, duration_seconds
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          stu.id,
          book.id,
          spec.date,
          spec.from,
          spec.to,
          Math.max(0, spec.to - spec.from),
          spec.refl,
          isFin ? 'Book Finished' : 'Reflection',
          spec.note || '',
          spec.rx || '',
          spec.note ? demoLib.id : null,
          spec.note ? `${spec.date} 14:00:00` : null,
          spec.dur
        );
        await recordActivity(db, {
          skipPush: true,
          user: stu,
          eventType: isFin ? 'book_finish' : 'reading_log',
          targetId: logRes.lastInsertRowid,
          targetTitle: spec.title,
          messageId: `${stu.full_name} baru saja membaca ${spec.to - spec.from} halaman "${spec.title}"`,
          messageEn: `${stu.full_name} just read ${spec.to - spec.from} pages of "${spec.title}"`,
        });
      }

      // Companion SD demo classes across Grades 1–6 (strictly is_demo = 1) so Peringkat Kelas SD per angkatan is vibrant
      const demoPass = hashPassword('student123');
      const teacherPass = hashPassword('guru123');
      const sdGradesPack = [
        {
          cls: '1 Pelangi',
          teacher: { uname: 'guru.1pelangi', name: 'Ibu Sari (Guru 1 Pelangi)', color: '#D96B27' },
          book: { title: 'Berani Bicara Baik', author: 'Pustaka Cilik', pages: 32, color: '#D96B27' },
          students: [
            { uname: '1pelangi.nara', name: 'Nara Kirana', color: '#D96B27', pages: 32, fin: true, dur: 1100 },
            { uname: '1pelangi.alvaro', name: 'Alvaro Putra', color: '#1F4D3A', pages: 28, fin: false, dur: 900 },
            { uname: '1pelangi.hana', name: 'Hana Safitri', color: '#2E6F95', pages: 24, fin: false, dur: 780 },
          ],
          visit: false,
        },
        {
          cls: '2 Pelangi',
          teacher: { uname: 'guru.2pelangi', name: 'Ibu Maya (Guru 2 Pelangi)', color: '#2E6F95' },
          book: { title: 'Misteri Taman Sekolah', author: 'Kak Dira', pages: 40, color: '#2E6F95' },
          students: [
            { uname: '2pelangi.kevin', name: 'Kevin Pratama', color: '#2E6F95', pages: 40, fin: true, dur: 1400 },
            { uname: '2pelangi.salsa', name: 'Salsa Aurelia', color: '#7B4B94', pages: 34, fin: false, dur: 1050 },
            { uname: '2pelangi.bagus', name: 'Bagus Setiawan', color: '#3A7D44', pages: 30, fin: false, dur: 840 },
          ],
          visit: true,
        },
        {
          cls: '3 Nusantara',
          teacher: { uname: 'guru.3nusantara', name: 'Pak Dimas (Guru 3 Nusantara)', color: '#1F4D3A' },
          book: { title: 'Kisah Penjelajah Laut Nusantara', author: 'Maritim Muda', pages: 64, color: '#1F4D3A' },
          students: [
            { uname: '3nusantara.nadira', name: 'Nadira Zahra', color: '#1F4D3A', pages: 64, fin: true, dur: 1860 },
            { uname: '3nusantara.rafi', name: 'Rafi Habibi', color: '#D96B27', pages: 56, fin: false, dur: 1560 },
            { uname: '3nusantara.keyla', name: 'Keyla Putri', color: '#2E6F95', pages: 48, fin: false, dur: 1200 },
          ],
          visit: true,
        },
        {
          cls: '3 Merapi',
          teacher: { uname: 'guru.3merapi', name: 'Ibu Tari (Guru 3 Merapi)', color: '#7B4B94' },
          book: { title: 'Legenda Gunung & Rimba', author: 'Cerita Nusantara', pages: 56, color: '#7B4B94' },
          students: [
            { uname: '3merapi.faris', name: 'Faris Maulana', color: '#7B4B94', pages: 56, fin: true, dur: 1440 },
            { uname: '3merapi.amira', name: 'Amira Larasati', color: '#B84A39', pages: 38, fin: false, dur: 1020 },
            { uname: '3merapi.galih', name: 'Galih Prasetyo', color: '#3A7D44', pages: 30, fin: false, dur: 900 },
          ],
          visit: false,
        },
        {
          cls: '4 Garuda',
          teacher: { uname: 'guru.4garuda', name: 'Ibu Dewi (Guru 4 Garuda)', color: '#3A7D44' },
          book: { title: 'Atlas Sains & Antariksa SD', author: 'Pustaka Sains', pages: 88, color: '#3A7D44' },
          students: [
            { uname: '4garuda.fiona', name: 'Fiona Kusuma', color: '#3A7D44', pages: 88, fin: true, dur: 2220 },
            { uname: '4garuda.ilham', name: 'Ilham Saputra', color: '#1F4D3A', pages: 72, fin: false, dur: 1740 },
            { uname: '4garuda.melati', name: 'Melati Anjani', color: '#D96B27', pages: 65, fin: false, dur: 1500 },
          ],
          visit: true,
        },
        {
          cls: '5 Kartini',
          teacher: { uname: 'guru.5kartini', name: 'Pak Bagas (Guru 5 Kartini)', color: '#8C5E3C' },
          book: { title: 'Biografi Pahlawan Muda Indonesia', author: 'Balai Pustaka', pages: 112, color: '#8C5E3C' },
          students: [
            { uname: '5kartini.aqila', name: 'Aqila Maharani', color: '#8C5E3C', pages: 112, fin: true, dur: 2580 },
            { uname: '5kartini.raihan', name: 'Raihan Hakim', color: '#1F4D3A', pages: 94, fin: false, dur: 2040 },
            { uname: '5kartini.tasya', name: 'Tasya Nabila', color: '#2E6F95', pages: 80, fin: false, dur: 1620 },
          ],
          visit: true,
        },
        {
          cls: '6 Angkasa',
          teacher: { uname: 'guru.6angkasa', name: 'Ibu Lilis (Guru 6 Angkasa)', color: '#2E6F95' },
          book: { title: 'Bumi & Bintang: Pengantar Astronomi', author: 'Lapan Muda', pages: 128, color: '#2E6F95' },
          students: [
            { uname: '6angkasa.danendra', name: 'Danendra Wira', color: '#2E6F95', pages: 128, fin: true, dur: 2880 },
            { uname: '6angkasa.aurel', name: 'Aurel Permata', color: '#7B4B94', pages: 110, fin: false, dur: 2160 },
            { uname: '6angkasa.hafiz', name: 'Hafiz Akbar', color: '#D96B27', pages: 96, fin: false, dur: 1800 },
          ],
          visit: true,
        },
      ];

      for (const pack of sdGradesPack) {
        let tRow = await db.get('SELECT id FROM users WHERE LOWER(username) = ?', pack.teacher.uname);
        if (!tRow) {
          const tIns = await db.run(
            `INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color, is_demo, onboarding_seen)
             VALUES (?, NULL, ?, ?, 'teacher', ?, ?, 1, 1)`,
            pack.teacher.uname,
            pack.teacher.name,
            teacherPass,
            pack.cls,
            pack.teacher.color
          );
          tRow = { id: tIns.lastInsertRowid };
        }
        const tId = tRow.id;
        await db.run(
          `INSERT INTO class_reading_targets (grade_class, daily_goal_pages, weekly_goal_pages, monthly_goal_books, yearly_goal_books, updated_by)
           VALUES (?, 15, 90, 2, 24, ?)
           ON CONFLICT(grade_class) DO NOTHING`,
          pack.cls,
          tId
        );

        const existingCart = await db.get(
          'SELECT id FROM book_carts WHERE LOWER(assigned_class) = LOWER(?) AND COALESCE(is_demo, 0) = 1 LIMIT 1',
          pack.cls
        );
        if (!existingCart) {
          const cRes = await db.run(
            `INSERT INTO book_carts (name, assigned_class, notes, is_demo) VALUES (?, ?, ?, 1)`,
            `Gerobak Kelas ${pack.cls}`,
            pack.cls,
            `Koleksi Selasa Literasi kelas ${pack.cls}`
          );
          await db.run(
            `INSERT INTO cart_books (cart_id, title, author, genre, total_pages, cover_color)
             VALUES (?, ?, ?, 'Cerita & Sains SD', ?, ?)`,
            cRes.lastInsertRowid,
            pack.book.title,
            pack.book.author,
            pack.book.pages,
            pack.book.color
          );
        }

        await db.run(
          `INSERT INTO classroom_sessions (teacher_id, grade_class, session_date, activity_type, book_title, book_author, cover_color, notes, present_count)
           VALUES (?, ?, ?, 'storytelling', ?, ?, ?, ?, ?)`,
          tId,
          pack.cls,
          d2,
          pack.book.title,
          pack.book.author,
          pack.book.color,
          `Selasa Literasi kelas ${pack.cls}: diskusi interaktif buku "${pack.book.title}".`,
          pack.students.length
        );

        const stuIds = [];
        for (const st of pack.students) {
          let sRow = await db.get('SELECT id FROM users WHERE LOWER(username) = ?', st.uname);
          if (!sRow) {
            const sIns = await db.run(
              `INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color, is_demo, onboarding_seen)
               VALUES (?, NULL, ?, ?, 'student', ?, ?, 1, 1)`,
              st.uname,
              st.name,
              demoPass,
              pack.cls,
              st.color
            );
            sRow = { id: sIns.lastInsertRowid };
          }
          stuIds.push(sRow.id);
          const hasBooks = await db.get('SELECT COUNT(*) AS cnt FROM books WHERE user_id = ?', sRow.id);
          if (!hasBooks || Number(hasBooks.cnt) === 0) {
            const bIns = await db.run(
              `INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, book_source, rating, started_at, finished_at)
               VALUES (?, ?, ?, 'Literasi SD', ?, ?, ?, ?, 'school_library', ?, ?, ?)`,
              sRow.id,
              pack.book.title,
              pack.book.author,
              pack.book.pages,
              st.pages,
              st.fin ? 'finished' : 'reading',
              pack.book.color,
              st.fin ? 5 : 0,
              d4,
              st.fin ? d1 : null
            );
            await db.run(
              `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, logged_by, activity_mode, mood_reaction, duration_seconds)
               VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, 'cart_checkin', '🤩', ?)`,
              sRow.id,
              bIns.lastInsertRowid,
              d1,
              st.pages,
              st.pages,
              `Membaca "${pack.book.title}" di kelas ${pack.cls} sangat menyenangkan!`,
              st.fin ? 'Book Finished' : 'Reflection',
              tId,
              st.dur
            );
          }
        }

        if (pack.visit) {
          const vIns = await db.run(
            `INSERT INTO class_library_visits (grade_class, visit_date, visit_time, recorded_by, teacher_id, notes, student_count, points_per_participant, is_demo)
             VALUES (?, ?, '09:15', ?, ?, ?, ?, 15, 1)`,
            pack.cls,
            d3,
            demoLib.id,
            tId,
            `Kunjungan jadwal perpustakaan kelas ${pack.cls}.`,
            stuIds.length
          );
          for (const sid of stuIds) {
            await db.run(
              "INSERT INTO class_library_visit_attendees (visit_id, user_id, attendee_role, points) VALUES (?, ?, 'student', 15)",
              vIns.lastInsertRowid,
              sid
            );
          }
          await db.run(
            "INSERT INTO class_library_visit_attendees (visit_id, user_id, attendee_role, points) VALUES (?, ?, 'teacher', 15)",
            vIns.lastInsertRowid,
            tId
          );
        }
      }
    }
  }

  // 5. Parent QR & Sample Parent Reports Showcase (strictly is_demo = 1 for 'librarian' presentation only; never touches 'labbi' or 'Indira')
  if (await claimMigrationOnce('parent_reports_showcase_v1')) {
    const demoLib = await db.get(
      "SELECT id FROM users WHERE role = 'librarian' AND LOWER(username) = 'librarian' AND COALESCE(is_demo, 0) = 1"
    );
    if (demoLib) {
      const demoSdClasses = [
        '1 Bintang', '1 Pelangi', '2 Matahari', '2 Pelangi',
        '3 Nusantara', '3 Merapi', '4 Garuda', '5 Kartini', '6 Angkasa',
      ];
      for (const clsName of demoSdClasses) {
        await ensureClassParentLink(db, clsName, 1);
      }

      const todayIso = todayISO();
      const yestIso = daysAgoISO(1);
      const demoParentSpecs = [
        {
          username: '1bintang.arka',
          parent_name: 'Bunda Arka',
          title: 'Petualangan Kancil & Buaya',
          author: 'Dongeng Nusantara',
          total: 24,
          pages: 24,
          finished: true,
          mood: '😍 5★',
          refl: 'Arka semangat membaca sebelum tidur dan menceritakan kembali pesan cerdik si Kancil.',
          date: todayIso,
        },
        {
          username: '1bintang.bilqis',
          parent_name: 'Ayah Bilqis',
          title: 'Rumah Jadul',
          author: 'Pustaka Cilik',
          total: 20,
          pages: 20,
          finished: true,
          mood: '😍 5★',
          refl: 'Bilqis antusias melihat gambar rumah tradisional Nusantara bersama keluarga.',
          date: todayIso,
        },
        {
          username: '1bintang.candra',
          parent_name: 'Ibu Candra',
          title: 'Ensiklopedia Hewan Laut',
          author: 'Tim Sains SD',
          total: 32,
          pages: 16,
          finished: false,
          mood: '😊 4★',
          refl: 'Membaca bab lumba-lumba dan paus biru bersama di ruang keluarga.',
          date: yestIso,
        },
        {
          username: '2matahari.adit',
          parent_name: 'Mama Adit',
          title: 'Kisah Sahabat Rimba',
          author: 'Clara Ng',
          total: 28,
          pages: 28,
          finished: true,
          mood: '🤩',
          refl: 'Adit membaca nyaring 2 bab penuh sambil menirukan suara tokoh cerita!',
          date: todayIso,
        },
      ];

      for (const sp of demoParentSpecs) {
        const stu = await db.get(
          'SELECT id, full_name, grade_class FROM users WHERE LOWER(username) = ? AND COALESCE(is_demo, 0) = 1',
          sp.username
        );
        if (!stu) continue;
        let bk = await db.get('SELECT id, current_page, total_pages FROM books WHERE user_id = ? AND LOWER(title) = LOWER(?) LIMIT 1', stu.id, sp.title);
        if (!bk) {
          const bIns = await db.run(
            `INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, book_source, rating, started_at, finished_at)
             VALUES (?, ?, ?, 'Bacaan Rumah', ?, ?, ?, '#147A55', 'personal', ?, ?, ?)`,
            stu.id,
            sp.title,
            sp.author,
            sp.total,
            sp.pages,
            sp.finished ? 'finished' : 'reading',
            sp.finished ? 5 : 0,
            sp.date,
            sp.finished ? sp.date : null
          );
          bk = { id: bIns.lastInsertRowid };
        }
        const logRes = await db.run(
          `INSERT INTO reading_logs (
             user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag,
             logged_by, activity_mode, mood_reaction, logged_by_parent
           ) VALUES (?, ?, ?, 0, ?, ?, ?, ?, NULL, 'parent_report', ?, ?)`,
          stu.id,
          bk.id,
          sp.date,
          sp.pages,
          sp.pages,
          sp.refl,
          sp.finished ? 'Book Finished' : 'Reflection',
          sp.mood,
          sp.parent_name
        );
        await recordActivity(db, {
          skipPush: true,
          user: {
            id: stu.id,
            full_name: stu.full_name,
            role: 'student',
            grade_class: stu.grade_class,
            is_demo: 1,
          },
          eventType: sp.finished ? 'book_finish' : 'reading_log',
          targetId: Number(logRes.lastInsertRowid) || null,
          targetTitle: sp.title,
          messageId: `${sp.parent_name} melaporkan bacaan ${stu.full_name} (${stu.grade_class}): "${sp.title}" (${sp.pages} hal)`,
          messageEn: `${sp.parent_name} reported reading for ${stu.full_name} (${stu.grade_class}): "${sp.title}" (${sp.pages} pages)`,
        });
      }
    }
  }
}

async function attachSocialToPosts(db, posts = [], viewerUser = null) {
  if (!posts || posts.length === 0) return [];
  const logIds = [];
  const sessionIds = [];
  for (const p of posts) {
    const targetType = p.feed_type === 'teacher_session' ? 'teacher_session' : 'reading_log';
    const pid = Number(p.id);
    if (!Number.isFinite(pid)) continue;
    if (targetType === 'teacher_session') sessionIds.push(pid);
    else logIds.push(pid);
  }

  const showDemo = canSeeDemoData(viewerUser);
  const viewerId = viewerUser && viewerUser.id ? Number(viewerUser.id) : 0;
  const likesMap = new Map();
  const likedByMeSet = new Set();
  const commentsMap = new Map();

  async function fetchSocialForType(targetType, ids) {
    if (!ids.length) return;
    const uniqueIds = Array.from(new Set(ids));
    const placeholders = uniqueIds.map(() => '?').join(', ');
    const demoClause = showDemo ? '' : 'AND COALESCE(u.is_demo, 0) = 0';

    const [likeRows, commentRows] = await Promise.all([
      db.all(
        `SELECT l.target_id, l.user_id
         FROM activity_likes l
         JOIN users u ON u.id = l.user_id
         WHERE l.target_type = ? AND l.target_id IN (${placeholders}) ${demoClause}`,
        targetType,
        ...uniqueIds
      ),
      db.all(
        `SELECT c.id, c.target_id, c.user_id, c.comment_text, c.created_at, c.updated_at,
                u.full_name AS author_name, u.grade_class AS author_class, u.role AS author_role,
                u.avatar_color AS author_color, u.avatar_image AS author_avatar_image
         FROM activity_comments c
         JOIN users u ON u.id = c.user_id
         WHERE c.target_type = ? AND c.target_id IN (${placeholders}) ${demoClause}
         ORDER BY c.created_at ASC, c.id ASC`,
        targetType,
        ...uniqueIds
      ),
    ]);

    for (const lr of likeRows) {
      const key = `${targetType}:${lr.target_id}`;
      likesMap.set(key, (likesMap.get(key) || 0) + 1);
      if (viewerId && Number(lr.user_id) === viewerId) {
        likedByMeSet.add(key);
      }
    }
    for (const cr of commentRows) {
      const key = `${targetType}:${cr.target_id}`;
      if (!commentsMap.has(key)) commentsMap.set(key, []);
      commentsMap.get(key).push({
        id: Number(cr.id),
        user_id: Number(cr.user_id),
        author_name: cr.author_name,
        author_class: cr.author_class || '',
        author_role: cr.author_role || 'student',
        author_color: cr.author_color || '#147A55',
        author_avatar_image: cr.author_avatar_image || '',
        comment_text: cr.comment_text,
        created_at: cr.created_at,
      });
    }
  }

  await Promise.all([
    fetchSocialForType('reading_log', logIds),
    fetchSocialForType('teacher_session', sessionIds),
  ]);

  return posts.map((p) => {
    const targetType = p.feed_type === 'teacher_session' ? 'teacher_session' : 'reading_log';
    const key = `${targetType}:${p.id}`;
    const list = commentsMap.get(key) ? [...commentsMap.get(key)] : [];
    // Backward-compatibility if legacy peer_comment exists on reading_logs but wasn't in commentsMap
    if (
      targetType === 'reading_log' &&
      list.length === 0 &&
      p.peer_comment &&
      p.peer_comment_by
    ) {
      list.push({
        id: 0,
        user_id: Number(p.peer_comment_by),
        author_name: p.peer_comment_author || 'Anggota',
        author_class: p.peer_comment_class || '',
        author_role: 'student',
        author_color: '#147A55',
        author_avatar_image: '',
        comment_text: p.peer_comment,
        created_at: p.peer_comment_at || p.created_at,
      });
    }
    const myComment = viewerId
      ? list.find((c) => Number(c.user_id) === viewerId) || null
      : null;
    return {
      ...p,
      social_target_type: targetType,
      likes_count: likesMap.get(key) || 0,
      liked_by_me: likedByMeSet.has(key),
      comments: list,
      comments_count: list.length,
      my_comment: myComment ? { id: myComment.id, comment_text: myComment.comment_text } : null,
    };
  });
}

function validateImageDataUrl(raw) {
  if (raw === undefined) return { provided: false, value: undefined };
  if (raw === null || raw === '') return { provided: true, value: '' };
  if (typeof raw !== 'string') {
    return { error: 'Invalid photo format.' };
  }
  const trimmed = raw.trim();
  if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return { error: 'Photo must be a JPEG, PNG, or WebP image.' };
  }
  if (trimmed.length > 700000) {
    return { error: 'Photo is too large. Please try a smaller photo.' };
  }
  return { provided: true, value: trimmed };
}

function generateParentToken(gradeClass) {
  const slug = String(gradeClass || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 10) || 'kelas';
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `${slug}-${suffix}`;
}

/**
 * Ensure a unique, persistent QR token exists for (gradeClass, isDemo).
 * Guarantees every class receives its own distinct parent portal URL.
 */
async function ensureClassParentLink(db, gradeClass, isDemo = 0, { reset = false } = {}) {
  const cleanClass = String(gradeClass || '').trim();
  if (!cleanClass) return null;
  const demoFlag = Number(isDemo) === 1 ? 1 : 0;

  let existing = await db.get(
    `SELECT * FROM class_parent_links
     WHERE LOWER(TRIM(grade_class)) = LOWER(?) AND COALESCE(is_demo, 0) = ?
     LIMIT 1`,
    cleanClass,
    demoFlag
  );

  if (existing && !reset) {
    if (Number(existing.is_active) === 0) {
      await db.run(
        'UPDATE class_parent_links SET is_active = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        existing.id
      );
      existing.is_active = 1;
    }
    return existing;
  }

  for (let attempt = 0; attempt < 15; attempt++) {
    const candidate = generateParentToken(cleanClass);
    const taken = await db.get('SELECT id FROM class_parent_links WHERE LOWER(token) = LOWER(?)', candidate);
    if (taken) continue;

    if (existing && reset) {
      await db.run(
        'UPDATE class_parent_links SET token = ?, is_active = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        candidate,
        existing.id
      );
      return await db.get('SELECT * FROM class_parent_links WHERE id = ?', existing.id);
    }

    await db.run(
      `INSERT INTO class_parent_links (grade_class, is_demo, token, is_active)
       VALUES (?, ?, ?, 1)
       ON CONFLICT(grade_class, is_demo) DO NOTHING`,
      cleanClass,
      demoFlag,
      candidate
    );
    existing = await db.get(
      `SELECT * FROM class_parent_links
       WHERE LOWER(TRIM(grade_class)) = LOWER(?) AND COALESCE(is_demo, 0) = ?
       LIMIT 1`,
      cleanClass,
      demoFlag
    );
    if (existing) return existing;
  }
  return existing || null;
}

module.exports = {
  AVATAR_COLORS,
  DEFAULT_DB_PATH,
  initDatabase,
  getSetting,
  setSetting,
  ensureDemoDataset,
  todayISO,
  validateImageDataUrl,
  recordActivity,
  canSeeDemoData,
  attachSocialToPosts,
  ensureClassParentLink,
};
