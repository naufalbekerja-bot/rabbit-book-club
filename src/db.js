const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { hashPassword } = require('./auth');
const { buildDemoStudents } = require('./demoSeedData');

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

  const librarianRes = await db.run(
    `INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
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
        `INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color)
         VALUES (?, ?, ?, ?, 'student', ?, ?)`,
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

  return { students_restored: addedStudents };
}

module.exports = {
  AVATAR_COLORS,
  DEFAULT_DB_PATH,
  initDatabase,
  getSetting,
  setSetting,
  ensureDemoDataset,
  todayISO,
};
