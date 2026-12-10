const express = require('express');
const QRCode = require('qrcode');
const { todayISO, recordActivity } = require('../db');
const { computeStudentStats } = require('../stats');
const { getTeacherClassSet, isElementaryClass } = require('../gamification');

const ALLOWED_STATUSES = new Set(['want_to_read', 'reading', 'finished']);
const ALLOWED_SOURCES = new Set(['school_library', 'personal']);
const ALLOWED_TAGS = new Set([
  'Reflection',
  'Favorite Quote',
  'Club Discussion Idea',
  'Plot Twist',
  'New Vocabulary',
  'Book Finished',
]);
const COVER_COLORS = ['#1F4D3A', '#D96B27', '#2E6F95', '#7B4B94', '#B84A39', '#3A7D44', '#8C5E3C'];
const MAX_COVER_IMAGE_CHARS = 700000;

function validateCoverImage(raw) {
  if (raw === undefined) return { provided: false, value: undefined };
  if (raw === null || raw === '') return { provided: true, value: '' };
  if (typeof raw !== 'string') {
    return { error: 'Invalid cover photo format.' };
  }
  const trimmed = raw.trim();
  if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return { error: 'Cover photo must be a JPEG, PNG, or WebP image.' };
  }
  if (trimmed.length > MAX_COVER_IMAGE_CHARS) {
    return { error: 'Cover photo is too large. Please try another photo.' };
  }
  return { provided: true, value: trimmed };
}

function isValidISODate(str) {
  return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str);
}

function createStudentRoutes(db, authMiddleware) {
  const router = express.Router();
  router.use(authMiddleware.requireRole('student'));

  router.get('/dashboard', async (req, res) => {
    const [books, logs, stats, teacherClassSet] = await Promise.all([
      db.all(
        `SELECT b.*,
                (SELECT COUNT(*) FROM reading_logs l WHERE l.book_id = b.id) AS log_count
         FROM books b
         WHERE b.user_id = ?
         ORDER BY
           CASE b.status WHEN 'reading' THEN 0 WHEN 'want_to_read' THEN 1 ELSE 2 END,
           b.updated_at DESC,
           b.id DESC`,
        req.user.id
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
         ORDER BY l.log_date DESC, l.id DESC
         LIMIT 100`,
        req.user.id
      ),
      computeStudentStats(db, req.user.id),
      getTeacherClassSet(db),
    ]);

    const isElementary = isElementaryClass(req.user.grade_class, teacherClassSet);
    const monthlyGoal = Number(req.user.monthly_goal_pages) || 200;

    res.json({
      user: {
        ...req.user,
        monthly_goal_pages: monthlyGoal,
        is_elementary: isElementary,
      },
      stats,
      books,
      logs,
    });
  });

  router.post('/books', async (req, res) => {
    const {
      title = '',
      author = '',
      genre = 'General',
      total_pages,
      current_page = 0,
      status = 'reading',
      cover_color = '',
      cover_image = '',
      book_source = 'personal',
      isbn = '',
    } = req.body || {};

    const cleanSource = ALLOWED_SOURCES.has(book_source) ? book_source : 'personal';
    const cleanIsbn = String(isbn || '').replace(/[^0-9xX]/g, '').toUpperCase().slice(0, 13);

    const coverCheck = validateCoverImage(cover_image);
    if (coverCheck.error) {
      return res.status(400).json({ error: coverCheck.error });
    }

    const cleanTitle = String(title).trim();
    const cleanAuthor = String(author).trim();
    const cleanGenre = String(genre).trim() || 'General';
    const totalPagesNum = Number.parseInt(total_pages, 10);
    let currentPageNum = Number.parseInt(current_page, 10);
    if (Number.isNaN(currentPageNum) || currentPageNum < 0) currentPageNum = 0;

    if (cleanTitle.length < 1 || cleanTitle.length > 140) {
      return res.status(400).json({ error: 'Book title is required (up to 140 characters).' });
    }
    if (!Number.isInteger(totalPagesNum) || totalPagesNum < 1 || totalPagesNum > 20000) {
      return res.status(400).json({ error: 'Total pages must be a number between 1 and 20,000.' });
    }
    if (currentPageNum > totalPagesNum) {
      currentPageNum = totalPagesNum;
    }

    let finalStatus = ALLOWED_STATUSES.has(status) ? status : 'reading';
    if (currentPageNum >= totalPagesNum) {
      finalStatus = 'finished';
    } else if (finalStatus === 'finished') {
      currentPageNum = totalPagesNum;
    }

    const chosenColor = COVER_COLORS.includes(cover_color)
      ? cover_color
      : COVER_COLORS[Math.floor(Math.random() * COVER_COLORS.length)];

    const today = todayISO();
    const startedAt = finalStatus === 'want_to_read' ? null : today;
    const finishedAt = finalStatus === 'finished' ? today : null;

    const result = await db.run(
      `INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, cover_image, book_source, isbn, started_at, finished_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      req.user.id,
      cleanTitle,
      cleanAuthor,
      cleanGenre,
      totalPagesNum,
      currentPageNum,
      finalStatus,
      chosenColor,
      coverCheck.value || '',
      cleanSource,
      cleanIsbn,
      startedAt,
      finishedAt
    );

    const book = await db.get('SELECT * FROM books WHERE id = ?', result.lastInsertRowid);
    await recordActivity(db, {
      user: req.user,
      eventType: 'add_book',
      targetTitle: book.title,
      messageId: `${req.user.full_name} baru saja menambahkan buku "${book.title}"`,
      messageEn: `${req.user.full_name} just added "${book.title}" to their shelf`,
    });
    return res.status(201).json({ book });
  });

  router.patch('/books/:id', async (req, res) => {
    const bookId = Number.parseInt(req.params.id, 10);
    const existing = await db.get(
      'SELECT * FROM books WHERE id = ? AND user_id = ?',
      bookId,
      req.user.id
    );

    if (!existing) {
      return res.status(404).json({ error: 'Book not found.' });
    }

    const { title, author, genre, total_pages, current_page, status, cover_color, cover_image, book_source, isbn } = req.body || {};

    const coverCheck = validateCoverImage(cover_image);
    if (coverCheck.error) {
      return res.status(400).json({ error: coverCheck.error });
    }

    const nextTitle = title !== undefined ? String(title).trim() : existing.title;
    const nextAuthor = author !== undefined ? String(author).trim() : existing.author;
    const nextGenre = genre !== undefined ? String(genre).trim() || 'General' : existing.genre;
    const nextTotal =
      total_pages !== undefined ? Number.parseInt(total_pages, 10) : existing.total_pages;
    let nextCurrent =
      current_page !== undefined ? Number.parseInt(current_page, 10) : existing.current_page;

    if (!nextTitle || nextTitle.length > 140) {
      return res.status(400).json({ error: 'Book title must be 1–140 characters.' });
    }
    if (!Number.isInteger(nextTotal) || nextTotal < 1 || nextTotal > 20000) {
      return res.status(400).json({ error: 'Total pages must be between 1 and 20,000.' });
    }
    if (!Number.isInteger(nextCurrent) || nextCurrent < 0) {
      nextCurrent = 0;
    }
    if (nextCurrent > nextTotal) {
      nextCurrent = nextTotal;
    }

    let nextStatus =
      status !== undefined && ALLOWED_STATUSES.has(status) ? status : existing.status;

    if (nextCurrent >= nextTotal) {
      nextStatus = 'finished';
    } else if (nextStatus === 'finished' && status === 'finished') {
      nextCurrent = nextTotal;
    }

    const nextColor =
      cover_color && COVER_COLORS.includes(cover_color) ? cover_color : existing.cover_color;
    const nextCoverImage = coverCheck.provided ? coverCheck.value : existing.cover_image;
    const nextSource =
      book_source !== undefined && ALLOWED_SOURCES.has(book_source)
        ? book_source
        : existing.book_source || 'personal';
    const nextIsbn =
      isbn !== undefined
        ? String(isbn || '').replace(/[^0-9xX]/g, '').toUpperCase().slice(0, 13)
        : existing.isbn || '';

    const today = todayISO();
    const nextStarted =
      existing.started_at || (nextStatus !== 'want_to_read' ? today : null);
    const nextFinished =
      nextStatus === 'finished' ? existing.finished_at || today : null;

    await db.run(
      `UPDATE books
       SET title = ?, author = ?, genre = ?, total_pages = ?, current_page = ?, status = ?,
           cover_color = ?, cover_image = ?, book_source = ?, isbn = ?, started_at = ?, finished_at = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND user_id = ?`,
      nextTitle,
      nextAuthor,
      nextGenre,
      nextTotal,
      nextCurrent,
      nextStatus,
      nextColor,
      nextCoverImage,
      nextSource,
      nextIsbn,
      nextStarted,
      nextFinished,
      bookId,
      req.user.id
    );

    const book = await db.get('SELECT * FROM books WHERE id = ?', bookId);
    return res.json({ book });
  });

  router.delete('/books/:id', async (req, res) => {
    const bookId = Number.parseInt(req.params.id, 10);
    const result = await db.run(
      'DELETE FROM books WHERE id = ? AND user_id = ?',
      bookId,
      req.user.id
    );
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Book not found.' });
    }
    return res.json({ ok: true });
  });

  router.post('/logs', async (req, res) => {
    const {
      book_id,
      page_to,
      pages_read: explicitPagesRead,
      log_date,
      reflection = '',
      tag = 'Reflection',
    } = req.body || {};

    const bookId = Number.parseInt(book_id, 10);
    const book = await db.get(
      'SELECT * FROM books WHERE id = ? AND user_id = ?',
      bookId,
      req.user.id
    );

    if (!book) {
      return res.status(404).json({ error: 'Selected book was not found on your shelf.' });
    }

    const cleanDate = isValidISODate(log_date) ? log_date : todayISO();
    const cleanReflection = String(reflection).trim();
    const cleanTag = ALLOWED_TAGS.has(tag) ? tag : 'Reflection';

    if (cleanReflection.length > 2000) {
      return res.status(400).json({ error: 'Reflection must be under 2,000 characters.' });
    }

    const pageFrom = book.current_page;
    let targetPageTo;

    if (page_to !== undefined && page_to !== null && page_to !== '') {
      targetPageTo = Number.parseInt(page_to, 10);
    } else if (explicitPagesRead !== undefined && explicitPagesRead !== null && explicitPagesRead !== '') {
      const delta = Number.parseInt(explicitPagesRead, 10);
      if (!Number.isInteger(delta) || delta < 0) {
        return res.status(400).json({ error: 'Pages read must be 0 or greater.' });
      }
      targetPageTo = Math.min(book.total_pages, pageFrom + delta);
    } else {
      return res.status(400).json({ error: 'Please enter the page number you reached.' });
    }

    if (!Number.isInteger(targetPageTo) || targetPageTo < 0 || targetPageTo > book.total_pages) {
      return res.status(400).json({
        error: `Page reached must be between 0 and ${book.total_pages}.`,
      });
    }

    const pagesRead = Math.max(0, targetPageTo - pageFrom);
    if (pagesRead === 0 && !cleanReflection) {
      return res.status(400).json({
        error: 'Please advance your page number or write a short reflection for your journal.',
      });
    }

    const insertRes = await db.run(
      `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      req.user.id,
      bookId,
      cleanDate,
      pageFrom,
      targetPageTo,
      pagesRead,
      cleanReflection,
      cleanTag
    );

    const newCurrent = Math.max(book.current_page, targetPageTo);
    const isFinished = newCurrent >= book.total_pages;
    const newStatus = isFinished
      ? 'finished'
      : book.status === 'want_to_read'
        ? 'reading'
        : book.status;

    await db.run(
      `UPDATE books
       SET current_page = ?,
           status = ?,
           started_at = COALESCE(started_at, ?),
           finished_at = CASE WHEN ? = 'finished' THEN COALESCE(finished_at, ?) ELSE finished_at END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      newCurrent,
      newStatus,
      cleanDate,
      newStatus,
      cleanDate,
      bookId
    );

    const log = await db.get(
      `SELECT l.*, b.title AS book_title, b.author AS book_author, b.total_pages AS book_total_pages, b.cover_color AS book_cover_color
       FROM reading_logs l
       JOIN books b ON b.id = l.book_id
       WHERE l.id = ?`,
      insertRes.lastInsertRowid
    );

    const hasReview = Boolean(cleanReflection);
    await recordActivity(db, {
      user: req.user,
      eventType: hasReview ? 'book_review' : 'reading_log',
      targetId: Number(insertRes.lastInsertRowid) || bookId,
      targetTitle: book.title,
      messageId: hasReview
        ? `${req.user.full_name} baru saja mengirimkan review buku "${book.title}"`
        : `${req.user.full_name} baru saja membaca ${pagesRead} halaman "${book.title}"`,
      messageEn: hasReview
        ? `${req.user.full_name} just submitted a book review for "${book.title}"`
        : `${req.user.full_name} just read ${pagesRead} pages of "${book.title}"`,
    });

    return res.status(201).json({ log });
  });

  router.patch('/logs/:id', async (req, res) => {
    const logId = Number.parseInt(req.params.id, 10);
    const existing = await db.get(
      'SELECT * FROM reading_logs WHERE id = ? AND user_id = ?',
      logId,
      req.user.id
    );

    if (!existing) {
      return res.status(404).json({ error: 'Reading journal entry not found.' });
    }

    const { reflection, tag, log_date } = req.body || {};
    const nextReflection =
      reflection !== undefined ? String(reflection).trim() : existing.reflection;
    const nextTag = tag !== undefined && ALLOWED_TAGS.has(tag) ? tag : existing.tag;
    const nextDate =
      log_date !== undefined && isValidISODate(log_date) ? log_date : existing.log_date;

    if (nextReflection.length > 2000) {
      return res.status(400).json({ error: 'Reflection must be under 2,000 characters.' });
    }

    await db.run(
      `UPDATE reading_logs SET reflection = ?, tag = ?, log_date = ? WHERE id = ? AND user_id = ?`,
      nextReflection,
      nextTag,
      nextDate,
      logId,
      req.user.id
    );

    const updated = await db.get(
      `SELECT l.*, b.title AS book_title, b.author AS book_author, b.total_pages AS book_total_pages, b.cover_color AS book_cover_color
       FROM reading_logs l
       JOIN books b ON b.id = l.book_id
       WHERE l.id = ?`,
      logId
    );

    return res.json({ log: updated });
  });

  router.delete('/logs/:id', async (req, res) => {
    const logId = Number.parseInt(req.params.id, 10);
    const existing = await db.get(
      'SELECT * FROM reading_logs WHERE id = ? AND user_id = ?',
      logId,
      req.user.id
    );

    if (!existing) {
      return res.status(404).json({ error: 'Reading journal entry not found.' });
    }

    await db.run('DELETE FROM reading_logs WHERE id = ? AND user_id = ?', logId, req.user.id);

    const book = await db.get('SELECT * FROM books WHERE id = ?', existing.book_id);
    if (book && existing.page_to === book.current_page) {
      const maxRow = await db.get(
        'SELECT COALESCE(MAX(page_to), 0) AS max_page FROM reading_logs WHERE book_id = ?',
        book.id
      );
      const nextPage = Math.min(book.total_pages, Number(maxRow?.max_page) || 0);
      const nextStatus =
        nextPage >= book.total_pages
          ? 'finished'
          : book.status === 'finished'
            ? 'reading'
            : book.status;

      await db.run(
        `UPDATE books SET current_page = ?, status = ?, finished_at = CASE WHEN ? = 'finished' THEN finished_at ELSE NULL END, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        nextPage,
        nextStatus,
        nextStatus,
        book.id
      );
    }

    return res.json({ ok: true });
  });

  router.patch('/goal', async (req, res) => {
    const rawGoal = req.body && req.body.monthly_goal_pages;
    const goal = Number.parseInt(rawGoal, 10);
    if (!Number.isInteger(goal) || goal < 50 || goal > 5000) {
      return res.status(400).json({ error: 'Monthly reading target must be between 50 and 5,000 pages.' });
    }
    await db.run('UPDATE users SET monthly_goal_pages = ? WHERE id = ?', goal, req.user.id);
    return res.json({ monthly_goal_pages: goal });
  });

  router.get('/member-card', async (req, res) => {
    const teacherClassSet = await getTeacherClassSet(db);
    if (isElementaryClass(req.user.grade_class, teacherClassSet)) {
      return res.status(403).json({
        error: 'Digital library card and QR code are only available for SMP and SMA students.',
      });
    }

    const code = `RABBIT:STUDENT:${req.user.id}`;
    const qrSvg = await QRCode.toString(code, {
      type: 'svg',
      margin: 1,
      width: 210,
      color: {
        dark: '#0B5E3E',
        light: '#FFFFFF',
      },
    });

    return res.json({
      card: {
        code,
        qr_svg: qrSvg,
        school_name: 'Perpustakaan Labschool Cibubur',
        student: {
          id: req.user.id,
          full_name: req.user.full_name,
          username: req.user.username,
          grade_class: req.user.grade_class,
          avatar_color: req.user.avatar_color,
          avatar_image: req.user.avatar_image || '',
        },
      },
    });
  });

  return router;
}

module.exports = { createStudentRoutes };
