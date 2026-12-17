const path = require('node:path');
const express = require('express');
const { initDatabase, getSetting } = require('./db');
const { createAuthMiddleware } = require('./auth');
const { createAuthRoutes } = require('./routes/authRoutes');
const { createStudentRoutes } = require('./routes/studentRoutes');
const { createLibrarianRoutes } = require('./routes/librarianRoutes');
const { createClubRoutes } = require('./routes/clubRoutes');
const { createTeacherRoutes } = require('./routes/teacherRoutes');
const { createPushRoutes } = require('./routes/pushRoutes');
const { createParentRoutes } = require('./routes/parentRoutes');
const { lookupIsbn } = require('./isbnLookup');

/**
 * Create a configured Express application + database handle (SQLite or Supabase Postgres).
 */
async function createApp(options = {}) {
  const db =
    options.db ||
    (await initDatabase({
      dbPath: options.dbPath,
      databaseUrl: options.databaseUrl,
      seedDemo: options.seedDemo,
    }));

  const sessionSecret =
    options.sessionSecret || (await getSetting(db, 'session_secret')) || 'rabbit-dev-secret';

  const authMiddleware = createAuthMiddleware(db, sessionSecret);
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  app.use(express.json({ limit: '2mb' }));
  app.use(authMiddleware.attachUser);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'Rabbit - Reading Habit Activity', db: db.dialect });
  });

  const isbnLookupFn = options.isbnLookup || lookupIsbn;

  app.get('/api/books/isbn/:isbn', authMiddleware.requireAuth, async (req, res) => {
    const result = await isbnLookupFn(req.params.isbn);
    if (result.error) {
      return res.status(result.status || 404).json({ error: result.error });
    }
    return res.json({ book: result.book });
  });

  app.use('/api/auth', createAuthRoutes(db, sessionSecret, authMiddleware));
  app.use('/api/student', createStudentRoutes(db, authMiddleware));
  app.use('/api/librarian', createLibrarianRoutes(db, authMiddleware));
  app.use('/api/club', createClubRoutes(db, authMiddleware));
  app.use('/api/teacher', createTeacherRoutes(db, authMiddleware));
  app.use('/api/push', createPushRoutes(db, authMiddleware));
  app.use('/api/public/parent-report', createParentRoutes(db));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const publicDir = path.join(__dirname, '..', 'public');
  app.use(express.static(publicDir));

  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    res.sendFile(path.join(publicDir, 'index.html'), { dotfiles: 'allow' });
  });

  app.use((err, _req, res, _next) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  });

  return { app, db };
}

module.exports = { createApp };
