const express = require('express');
const { hashPassword } = require('../auth');
const { AVATAR_COLORS, getSetting, setSetting, ensureDemoDataset, todayISO } = require('../db');
const { computeStudentStats, shiftDateISO } = require('../stats');
const { generateClubExcelBuffer } = require('../excelReport');

const ALLOWED_REACTIONS = new Set(['', '👏', '⭐', '💡', '📖', '🎉']);

function csvCell(value) {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function createLibrarianRoutes(db, authMiddleware) {
  const router = express.Router();
  router.use(authMiddleware.requireRole('librarian'));

  router.get('/overview', async (_req, res) => {
    const today = todayISO();
    const weekStart = shiftDateISO(today, -6);

    const students = await db.all(
      `SELECT id, username, email, full_name, grade_class, avatar_color, created_at
       FROM users
       WHERE role = 'student'
       ORDER BY LOWER(full_name) ASC`
    );

    let activeThisWeek = 0;
    let totalPagesLogged = 0;
    let pagesThisWeek = 0;
    let booksReading = 0;
    let booksFinished = 0;
    let logsThisWeek = 0;

    const classSet = new Set();

    const roster = await Promise.all(
      students.map(async (student) => {
        if (student.grade_class) classSet.add(student.grade_class);
        const [stats, currentBook] = await Promise.all([
          computeStudentStats(db, student.id),
          db.get(
            `SELECT id, title, author, total_pages, current_page, status, cover_color, cover_image, updated_at
             FROM books
             WHERE user_id = ?
             ORDER BY CASE status WHEN 'reading' THEN 0 WHEN 'finished' THEN 1 ELSE 2 END, updated_at DESC, id DESC
             LIMIT 1`,
            student.id
          ),
        ]);

        if (stats.logs_this_week > 0) activeThisWeek++;
        totalPagesLogged += stats.total_pages_logged;
        pagesThisWeek += stats.pages_this_week;
        booksReading += stats.books_reading;
        booksFinished += stats.books_finished;
        logsThisWeek += stats.logs_this_week;

        return {
          ...student,
          stats,
          current_book: currentBook || null,
        };
      })
    );

    const recentLogs = await db.all(
      `SELECT l.*,
              u.full_name AS student_name, u.username AS student_username, u.grade_class AS student_class, u.avatar_color AS student_color,
              b.title AS book_title, b.author AS book_author, b.total_pages AS book_total_pages, b.cover_color AS book_cover_color, b.cover_image AS book_cover_image, b.book_source AS book_source,
              p.full_name AS peer_comment_author, p.grade_class AS peer_comment_class
       FROM reading_logs l
       JOIN users u ON u.id = l.user_id
       JOIN books b ON b.id = l.book_id
       LEFT JOIN users p ON p.id = l.peer_comment_by
       WHERE u.role = 'student'
       ORDER BY l.log_date DESC, l.id DESC
       LIMIT 30`
    );

    res.json({
      summary: {
        total_students: students.length,
        active_this_week: activeThisWeek,
        total_pages_logged: totalPagesLogged,
        pages_this_week: pagesThisWeek,
        books_reading: booksReading,
        books_finished: booksFinished,
        logs_this_week: logsThisWeek,
        week_start: weekStart,
      },
      classes: Array.from(classSet).sort((a, b) => a.localeCompare(b)),
      students: roster,
      recent_logs: recentLogs,
    });
  });

  router.get('/students/:id', async (req, res) => {
    const studentId = Number.parseInt(req.params.id, 10);
    const student = await db.get(
      `SELECT id, username, email, full_name, role, grade_class, avatar_color, created_at
       FROM users WHERE id = ? AND role = 'student'`,
      studentId
    );

    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const [stats, books, logs] = await Promise.all([
      computeStudentStats(db, studentId),
      db.all(
        `SELECT * FROM books WHERE user_id = ?
         ORDER BY CASE status WHEN 'reading' THEN 0 WHEN 'want_to_read' THEN 1 ELSE 2 END, updated_at DESC`,
        studentId
      ),
      db.all(
        `SELECT l.*,
                b.title AS book_title, b.author AS book_author, b.total_pages AS book_total_pages,
                b.cover_color AS book_cover_color, b.cover_image AS book_cover_image,
                p.full_name AS peer_comment_author, p.grade_class AS peer_comment_class
         FROM reading_logs l
         JOIN books b ON b.id = l.book_id
         LEFT JOIN users p ON p.id = l.peer_comment_by
         WHERE l.user_id = ?
         ORDER BY l.log_date DESC, l.id DESC`,
        studentId
      ),
    ]);

    res.json({ student, stats, books, logs });
  });

  router.post('/logs/:logId/feedback', async (req, res) => {
    const logId = Number.parseInt(req.params.logId, 10);
    const existing = await db.get('SELECT id FROM reading_logs WHERE id = ?', logId);
    if (!existing) {
      return res.status(404).json({ error: 'Reading journal entry not found.' });
    }

    const { note = '', reaction = '' } = req.body || {};
    const cleanNote = String(note).trim();
    const cleanReaction = String(reaction).trim();

    if (cleanNote.length > 500) {
      return res.status(400).json({ error: 'Feedback note must be under 500 characters.' });
    }
    if (!ALLOWED_REACTIONS.has(cleanReaction)) {
      return res.status(400).json({ error: 'Invalid reaction badge.' });
    }

    await db.run(
      `UPDATE reading_logs
       SET librarian_note = ?, librarian_reaction = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      cleanNote,
      cleanReaction,
      req.user.id,
      logId
    );

    const updated = await db.get('SELECT * FROM reading_logs WHERE id = ?', logId);
    return res.json({ log: updated });
  });

  router.post('/students/:id/reset-password', async (req, res) => {
    const studentId = Number.parseInt(req.params.id, 10);
    const { new_password = '' } = req.body || {};
    if (String(new_password).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }

    const student = await db.get(
      "SELECT id FROM users WHERE id = ? AND role = 'student'",
      studentId
    );
    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    await db.run(
      'UPDATE users SET password_hash = ? WHERE id = ?',
      hashPassword(new_password),
      studentId
    );
    return res.json({ ok: true });
  });

  router.delete('/students/:id', async (req, res) => {
    const studentId = Number.parseInt(req.params.id, 10);
    const result = await db.run(
      "DELETE FROM users WHERE id = ? AND role = 'student'",
      studentId
    );
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Student not found.' });
    }
    return res.json({ ok: true });
  });

  router.get('/settings', async (_req, res) => {
    const [school_name, club_name, club_code, librarians] = await Promise.all([
      getSetting(db, 'school_name', 'Labschool Cibubur'),
      getSetting(db, 'club_name', 'Friday Book Club'),
      getSetting(db, 'club_code', 'FRIDAYBOOK2026'),
      db.all(
        `SELECT id, username, email, full_name, created_at
         FROM users WHERE role = 'librarian' ORDER BY id ASC`
      ),
    ]);

    res.json({
      school_name,
      club_name,
      club_code,
      librarians,
    });
  });

  router.put('/settings', async (req, res) => {
    const { school_name, club_name, club_code } = req.body || {};

    if (school_name !== undefined) {
      const s = String(school_name).trim();
      if (!s || s.length > 80) {
        return res.status(400).json({ error: 'School name must be 1–80 characters.' });
      }
      await setSetting(db, 'school_name', s);
    }
    if (club_name !== undefined) {
      const c = String(club_name).trim();
      if (!c || c.length > 80) {
        return res.status(400).json({ error: 'Club name must be 1–80 characters.' });
      }
      await setSetting(db, 'club_name', c);
    }
    if (club_code !== undefined) {
      const code = String(club_code).trim().toUpperCase();
      if (!/^[A-Z0-9_-]{4,24}$/.test(code)) {
        return res.status(400).json({
          error: 'Join code must be 4–24 characters (letters, numbers, hyphens, underscores).',
        });
      }
      await setSetting(db, 'club_code', code);
    }

    res.json({
      school_name: await getSetting(db, 'school_name'),
      club_name: await getSetting(db, 'club_name'),
      club_code: await getSetting(db, 'club_code'),
    });
  });

  router.post('/librarians', async (req, res) => {
    const { full_name = '', username = '', email = '', password = '' } = req.body || {};
    const cleanName = String(full_name).trim();
    const cleanUsername = String(username).trim().toLowerCase();
    const cleanEmail = String(email).trim().toLowerCase();

    if (cleanName.length < 2 || cleanName.length > 80) {
      return res.status(400).json({ error: 'Librarian name must be 2–80 characters.' });
    }
    if (!/^[a-z0-9._-]{3,30}$/.test(cleanUsername)) {
      return res.status(400).json({ error: 'Invalid username format.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const exists = await db.get('SELECT id FROM users WHERE LOWER(username) = ?', cleanUsername);
    if (exists) {
      return res.status(409).json({ error: 'Username already exists.' });
    }

    const color = AVATAR_COLORS[0];
    const result = await db.run(
      `INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color)
       VALUES (?, ?, ?, ?, 'librarian', 'Library Staff', ?)`,
      cleanUsername,
      cleanEmail || null,
      cleanName,
      hashPassword(password),
      color
    );

    const librarian = await db.get(
      'SELECT id, username, email, full_name, created_at FROM users WHERE id = ?',
      result.lastInsertRowid
    );

    return res.status(201).json({ librarian });
  });

  router.get('/export.csv', async (_req, res) => {
    const students = await db.all(
      `SELECT id, username, full_name, grade_class
       FROM users WHERE role = 'student'
       ORDER BY grade_class ASC, LOWER(full_name) ASC`
    );

    const headers = [
      'Student Name',
      'Username',
      'Class',
      'Current/Latest Book',
      'Book Progress',
      'Books Finished',
      'Books Currently Reading',
      'Total Pages Logged',
      'Pages This Week',
      'Streak (Days)',
      'Last Reading Log',
    ];

    const lines = [headers.map(csvCell).join(',')];

    for (const s of students) {
      const [stats, b] = await Promise.all([
        computeStudentStats(db, s.id),
        db.get(
          `SELECT title, current_page, total_pages, status
           FROM books WHERE user_id = ?
           ORDER BY CASE status WHEN 'reading' THEN 0 WHEN 'finished' THEN 1 ELSE 2 END, updated_at DESC
           LIMIT 1`,
          s.id
        ),
      ]);

      const bookTitle = b ? b.title : '-';
      const pct = b
        ? `${Math.round((b.current_page / b.total_pages) * 100)}% (${b.current_page}/${b.total_pages})`
        : '-';

      lines.push(
        [
          s.full_name,
          s.username,
          s.grade_class,
          bookTitle,
          pct,
          stats.books_finished,
          stats.books_reading,
          stats.total_pages_logged,
          stats.pages_this_week,
          stats.streak_days,
          stats.last_log_date || 'Never',
        ]
          .map(csvCell)
          .join(',')
      );
    }

    const csvContent = '\uFEFF' + lines.join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="rabbit-friday-book-club-${todayISO()}.csv"`
    );
    res.send(csvContent);
  });

  router.get('/export.xlsx', async (_req, res) => {
    const [school_name, club_name] = await Promise.all([
      getSetting(db, 'school_name', 'Labschool Cibubur'),
      getSetting(db, 'club_name', 'Friday Book Club'),
    ]);
    const buffer = await generateClubExcelBuffer(db, { school_name, club_name });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="rabbit-laporan-membaca-${todayISO()}.xlsx"`
    );
    res.send(buffer);
  });

  router.post('/load-demo-november', async (req, res) => {
    const result = await ensureDemoDataset(db, req.user.id);
    res.json({ ok: true, ...result });
  });

  return router;
}

module.exports = { createLibrarianRoutes };
