const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { hashPassword } = require('./auth');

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

function createPostgresAdapter(connectionString) {
  const { Pool } = require('pg');
  const isLocal = /localhost|127\.0\.0\.1/i.test(connectionString);
  const pool = new Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 5,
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
        /^INSERT\s+INTO\s+(users|books|reading_logs)\b/i.test(pgSql) &&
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
      role TEXT NOT NULL CHECK (role IN ('student', 'librarian')),
      grade_class TEXT NOT NULL DEFAULT '',
      avatar_color TEXT NOT NULL DEFAULT '#1F4D3A',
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
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_books_user ON books(user_id);
    CREATE INDEX IF NOT EXISTS idx_logs_user_date ON reading_logs(user_id, log_date DESC);
    CREATE INDEX IF NOT EXISTS idx_logs_book ON reading_logs(book_id);
  `);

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
    await initPostgresSchema(db);
  } else {
    const dbPath = options.dbPath || process.env.RABBIT_DB_PATH || DEFAULT_DB_PATH;
    db = createSqliteAdapter(dbPath);
    await initSqliteSchema(db);
  }

  await ensureDefaultSettings(db);
  if (seedDemo) {
    await seedIfEmpty(db);
  }

  return db;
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
    club_name: 'Friday Book Club',
    club_code: 'FRIDAYBOOK2026',
    session_secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  };

  for (const [key, val] of Object.entries(defaults)) {
    const existing = await db.get('SELECT key FROM settings WHERE key = ?', key);
    if (!existing) {
      await setSetting(db, key, val);
    }
  }
}

async function seedIfEmpty(db) {
  const row = await db.get('SELECT COUNT(*) AS count FROM users');
  if (row && Number(row.count) > 0) return;

  const insertUserSql = `
    INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `;

  const librarianRes = await db.run(
    insertUserSql,
    'librarian',
    'library@labschoolcibubur.sch.id',
    'Ibu Sari (Librarian)',
    hashPassword('rabbit-lib-2026'),
    'librarian',
    'Library Staff',
    '#1F4D3A'
  );
  const librarianId = librarianRes.lastInsertRowid;

  const students = [
    {
      username: 'nadia.putri',
      email: 'nadia.putri@student.labschool.id',
      full_name: 'Nadia Putri',
      grade_class: '8A',
      color: '#D96B27',
      books: [
        {
          title: 'Laskar Pelangi',
          author: 'Andrea Hirata',
          genre: 'Indonesian Literature',
          total_pages: 529,
          current_page: 312,
          status: 'reading',
          cover_color: '#1F4D3A',
          book_source: 'school_library',
          started_at: daysAgoISO(12),
          logs: [
            {
              daysAgo: 6,
              from: 180,
              to: 235,
              tag: 'Club Discussion Idea',
              reflection:
                'Bu Muslimah refusing to close the school even with only ten students really moved me. I want to bring this chapter up on Friday!',
              note: 'Wonderful connection, Nadia! Looking forward to hearing your thoughts at Friday Book Club.',
              reaction: '⭐',
            },
            {
              daysAgo: 1,
              from: 235,
              to: 312,
              tag: 'Favorite Quote',
              reflection:
                'Lintang cycling 80 km round trip just to learn shows how deeply he values education.',
              note: '',
              reaction: '',
            },
          ],
        },
        {
          title: 'Bumi',
          author: 'Tere Liye',
          genre: 'Fantasy',
          total_pages: 440,
          current_page: 440,
          status: 'finished',
          cover_color: '#2E6F95',
          book_source: 'personal',
          started_at: daysAgoISO(40),
          finished_at: daysAgoISO(15),
          logs: [
            {
              daysAgo: 15,
              from: 390,
              to: 440,
              tag: 'Book Finished',
              reflection:
                'Finished Bumi! The world-building of the Moon Clan surprised me—starting the next book soon.',
              note: 'Congrats on finishing Bumi! Your summary last Friday inspired two friends to borrow it.',
              reaction: '👏',
            },
          ],
        },
      ],
    },
    {
      username: 'rafi.pratama',
      email: 'rafi.pratama@student.labschool.id',
      full_name: 'Rafi Pratama',
      grade_class: '7B',
      color: '#2E6F95',
      books: [
        {
          title: 'The Hobbit',
          author: 'J.R.R. Tolkien',
          genre: 'Fantasy',
          total_pages: 310,
          current_page: 145,
          status: 'reading',
          cover_color: '#8C5E3C',
          book_source: 'school_library',
          started_at: daysAgoISO(9),
          logs: [
            {
              daysAgo: 3,
              from: 88,
              to: 120,
              tag: 'Plot Twist',
              reflection:
                'The riddle game with Gollum in the dark caves was so tense! Bilbo is getting braver.',
              note: 'That riddle chapter is a classic! Keep going, Rafi.',
              reaction: '💡',
            },
            {
              daysAgo: 0,
              from: 120,
              to: 145,
              tag: 'Reflection',
              reflection:
                'Read two chapters before homeroom. Excited to see what happens in Mirkwood forest.',
              note: '',
              reaction: '',
            },
          ],
        },
      ],
    },
    {
      username: 'alya.kurnia',
      email: 'alya.kurnia@student.labschool.id',
      full_name: 'Alya Kurnia',
      grade_class: '9C',
      color: '#7B4B94',
      books: [
        {
          title: 'Atomic Habits',
          author: 'James Clear',
          genre: 'Non-Fiction',
          total_pages: 320,
          current_page: 210,
          status: 'reading',
          cover_color: '#D96B27',
          book_source: 'personal',
          started_at: daysAgoISO(20),
          logs: [
            {
              daysAgo: 10,
              from: 165,
              to: 210,
              tag: 'Club Discussion Idea',
              reflection:
                'The 2-minute rule actually helped me start reading every night before bed instead of scrolling.',
              note: '',
              reaction: '',
            },
          ],
        },
        {
          title: 'Negeri 5 Menara',
          author: 'Ahmad Fuadi',
          genre: 'Indonesian Literature',
          total_pages: 423,
          current_page: 423,
          status: 'finished',
          cover_color: '#3A7D44',
          book_source: 'school_library',
          started_at: daysAgoISO(60),
          finished_at: daysAgoISO(25),
          logs: [],
        },
      ],
    },
    {
      username: 'bima.santoso',
      email: 'bima.santoso@student.labschool.id',
      full_name: 'Bima Santoso',
      grade_class: '8A',
      color: '#B84A39',
      books: [
        {
          title: 'Percy Jackson: The Lightning Thief',
          author: 'Rick Riordan',
          genre: 'Mythology & Adventure',
          total_pages: 377,
          current_page: 295,
          status: 'reading',
          cover_color: '#2E6F95',
          book_source: 'personal',
          started_at: daysAgoISO(14),
          logs: [
            {
              daysAgo: 2,
              from: 240,
              to: 295,
              tag: 'Favorite Quote',
              reflection:
                'I like how Rick Riordan blends Greek myths into modern places. Camp Half-Blood sounds awesome.',
              note: 'Great pace this week, Bima!',
              reaction: '📖',
            },
          ],
        },
      ],
    },
  ];

  const insertBookSql = `
    INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, book_source, started_at, finished_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  const insertLogSql = `
    INSERT INTO reading_logs (
      user_id, book_id, log_date, page_from, page_to, pages_read,
      reflection, tag, librarian_note, librarian_reaction, reviewed_by, reviewed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  const demoPassHash = hashPassword('student123');

  for (const s of students) {
    const uRes = await db.run(
      insertUserSql,
      s.username,
      s.email,
      s.full_name,
      demoPassHash,
      'student',
      s.grade_class,
      s.color
    );
    const studentId = uRes.lastInsertRowid;

    for (const b of s.books) {
      const bRes = await db.run(
        insertBookSql,
        studentId,
        b.title,
        b.author,
        b.genre,
        b.total_pages,
        b.current_page,
        b.status,
        b.cover_color,
        b.book_source || 'personal',
        b.started_at || null,
        b.finished_at || null
      );
      const bookId = bRes.lastInsertRowid;

      for (const l of b.logs) {
        const logDate = daysAgoISO(l.daysAgo);
        const hasReview = Boolean(l.note || l.reaction);
        await db.run(
          insertLogSql,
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
      }
    }
  }
}

module.exports = {
  AVATAR_COLORS,
  DEFAULT_DB_PATH,
  initDatabase,
  getSetting,
  setSetting,
  todayISO,
};
