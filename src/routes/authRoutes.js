const express = require('express');
const QRCode = require('qrcode');
const {
  hashPassword,
  verifyPassword,
  createSessionToken,
  setSessionCookie,
  clearSessionCookie,
} = require('../auth');
const { AVATAR_COLORS, getSetting, validateImageDataUrl } = require('../db');

function createAuthRoutes(db, sessionSecret, authMiddleware) {
  const router = express.Router();

  router.get('/club-info', async (_req, res) => {
    const [school_name, club_name] = await Promise.all([
      getSetting(db, 'school_name', 'Labschool Cibubur'),
      getSetting(db, 'club_name', 'Perpustakaan'),
    ]);
    res.json({
      app_name: 'Rabbit',
      app_subtitle: 'Reading Habit Activity',
      school_name,
      club_name,
    });
  });

  router.get('/app-qr', (req, res) => {
    const rawUrl = String((req.query && req.query.url) || '').trim();
    const fallbackOrigin = `${req.protocol || 'https'}://${req.get('host') || 'rabbit-book-club.vercel.app'}`;
    const targetUrl =
      /^https?:\/\/[^\s]{4,200}$/i.test(rawUrl) ? rawUrl : fallbackOrigin;
    const qr = QRCode.create(targetUrl, { errorCorrectionLevel: 'M' });
    return res.json({
      url: targetUrl,
      size: qr.modules.size,
      modules: Array.from(qr.modules.data),
    });
  });

  router.get('/me', (req, res) => {
    if (!req.user) {
      return res.json({ user: null });
    }
    return res.json({ user: req.user });
  });

  router.post('/register', async (req, res) => {
    const {
      full_name = '',
      username = '',
      email = '',
      grade_class = '',
      password = '',
    } = req.body || {};

    const cleanName = String(full_name).trim();
    const cleanUsername = String(username).trim().toLowerCase();
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanClass = String(grade_class).trim();

    if (cleanName.length < 2 || cleanName.length > 80) {
      return res.status(400).json({ error: 'Please enter your full name (2–80 characters).' });
    }
    if (!/^[a-z0-9._-]{3,30}$/.test(cleanUsername)) {
      return res.status(400).json({
        error: 'Username must be 3–30 characters using letters, numbers, dots, underscores, or hyphens.',
      });
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address or leave it blank.' });
    }
    if (!cleanClass || cleanClass.length > 24) {
      return res.status(400).json({ error: 'Please enter your grade/class (e.g. 8A or 10 IPA 1).' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existingUsername = await db.get(
      'SELECT id FROM users WHERE LOWER(username) = ?',
      cleanUsername
    );
    if (existingUsername) {
      return res.status(409).json({ error: 'That username is already taken. Try another one.' });
    }

    if (cleanEmail) {
      const existingEmail = await db.get(
        'SELECT id FROM users WHERE LOWER(email) = ?',
        cleanEmail
      );
      if (existingEmail) {
        return res.status(409).json({ error: 'An account with that email already exists.' });
      }
    }

    const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    const result = await db.run(
      `INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color)
       VALUES (?, ?, ?, ?, 'student', ?, ?)`,
      cleanUsername,
      cleanEmail || null,
      cleanName,
      hashPassword(password),
      cleanClass,
      color
    );

    const newUser = await db.get(
      `SELECT id, username, email, full_name, role, grade_class, avatar_color, avatar_image,
              monthly_goal_pages,
              COALESCE(daily_goal_pages, 15) AS daily_goal_pages,
              COALESCE(weekly_goal_pages, 100) AS weekly_goal_pages,
              COALESCE(monthly_goal_books, 2) AS monthly_goal_books,
              COALESCE(yearly_goal_books, 24) AS yearly_goal_books,
              COALESCE(is_demo, 0) AS is_demo, COALESCE(onboarding_seen, 0) AS onboarding_seen, created_at
       FROM users WHERE id = ?`,
      result.lastInsertRowid
    );
    if (newUser) {
      newUser.monthly_goal_pages = Number(newUser.monthly_goal_pages) || 200;
      newUser.daily_goal_pages = Number(newUser.daily_goal_pages) || 15;
      newUser.weekly_goal_pages = Number(newUser.weekly_goal_pages) || 100;
      newUser.monthly_goal_books = Number(newUser.monthly_goal_books) || 2;
      newUser.yearly_goal_books = Number(newUser.yearly_goal_books) || 24;
      newUser.is_demo = Number(newUser.is_demo) || 0;
      newUser.onboarding_seen = Number(newUser.onboarding_seen) || 0;
    }

    const token = createSessionToken(newUser, sessionSecret);
    setSessionCookie(res, token, req);
    return res.status(201).json({ user: newUser });
  });

  router.post('/login', async (req, res) => {
    const { identifier = '', password = '' } = req.body || {};
    const cleanId = String(identifier).trim().toLowerCase();

    if (!cleanId || !password) {
      return res.status(400).json({ error: 'Please enter your username/email and password.' });
    }

    const userRow = await db.get(
      'SELECT * FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?',
      cleanId,
      cleanId
    );

    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      return res.status(401).json({ error: 'Incorrect username/email or password.' });
    }

    const user = {
      id: userRow.id,
      username: userRow.username,
      email: userRow.email,
      full_name: userRow.full_name,
      role: userRow.role,
      grade_class: userRow.grade_class,
      avatar_color: userRow.avatar_color,
      avatar_image: userRow.avatar_image || '',
      monthly_goal_pages: Number(userRow.monthly_goal_pages) || 200,
      daily_goal_pages: Number(userRow.daily_goal_pages) || 15,
      weekly_goal_pages: Number(userRow.weekly_goal_pages) || 100,
      monthly_goal_books: Number(userRow.monthly_goal_books) || 2,
      yearly_goal_books: Number(userRow.yearly_goal_books) || 24,
      is_demo: Number(userRow.is_demo) || 0,
      onboarding_seen: Number(userRow.onboarding_seen) || 0,
      created_at: userRow.created_at,
    };

    const token = createSessionToken(user, sessionSecret);
    setSessionCookie(res, token, req);
    return res.json({ user });
  });

  router.post('/logout', (req, res) => {
    clearSessionCookie(res, req);
    res.json({ ok: true });
  });

  router.post('/password', authMiddleware.requireAuth, async (req, res) => {
    const { current_password = '', new_password = '' } = req.body || {};
    if (String(new_password).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }
    const row = await db.get('SELECT password_hash FROM users WHERE id = ?', req.user.id);
    if (!row || !verifyPassword(current_password, row.password_hash)) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }
    await db.run(
      'UPDATE users SET password_hash = ? WHERE id = ?',
      hashPassword(new_password),
      req.user.id
    );
    return res.json({ ok: true });
  });

  router.post('/onboarding-complete', authMiddleware.requireAuth, async (req, res) => {
    await db.run('UPDATE users SET onboarding_seen = 1 WHERE id = ?', req.user.id);
    return res.json({ ok: true, onboarding_seen: 1 });
  });

  router.patch('/profile', authMiddleware.requireAuth, async (req, res) => {
    const body = req.body || {};
    const current = await db.get('SELECT * FROM users WHERE id = ?', req.user.id);
    if (!current) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const nextName =
      body.full_name !== undefined ? String(body.full_name).trim() : current.full_name;
    if (nextName.length < 2 || nextName.length > 80) {
      return res.status(400).json({ error: 'Full name must be 2–80 characters.' });
    }

    let nextEmail = current.email;
    if (body.email !== undefined) {
      const cleanEmail = String(body.email || '').trim().toLowerCase();
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({ error: 'Please enter a valid email address or leave it blank.' });
      }
      if (cleanEmail) {
        const dupEmail = await db.get(
          'SELECT id FROM users WHERE LOWER(email) = ? AND id != ?',
          cleanEmail,
          req.user.id
        );
        if (dupEmail) {
          return res.status(409).json({ error: 'Another account already uses that email.' });
        }
      }
      nextEmail = cleanEmail || null;
    }

    let nextClass = current.grade_class;
    if (body.grade_class !== undefined && current.role === 'student') {
      const cleanClass = String(body.grade_class || '').trim();
      if (!cleanClass || cleanClass.length > 24) {
        return res.status(400).json({ error: 'Class must be 1–24 characters.' });
      }
      nextClass = cleanClass;
    }

    const nextColor =
      body.avatar_color && AVATAR_COLORS.includes(body.avatar_color)
        ? body.avatar_color
        : current.avatar_color;

    const photoCheck = validateImageDataUrl(body.avatar_image);
    if (photoCheck.error) {
      return res.status(400).json({ error: photoCheck.error });
    }
    const nextAvatarImg = photoCheck.provided ? photoCheck.value : current.avatar_image || '';

    await db.run(
      `UPDATE users
       SET full_name = ?, email = ?, grade_class = ?, avatar_color = ?, avatar_image = ?
       WHERE id = ?`,
      nextName,
      nextEmail,
      nextClass,
      nextColor,
      nextAvatarImg,
      req.user.id
    );

    const updated = await db.get(
      `SELECT id, username, email, full_name, role, grade_class, avatar_color, avatar_image, created_at
       FROM users WHERE id = ?`,
      req.user.id
    );
    return res.json({ user: updated });
  });

  return router;
}

module.exports = { createAuthRoutes };
