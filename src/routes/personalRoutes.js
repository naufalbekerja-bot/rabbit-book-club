const { todayISO, recordActivity } = require('../db');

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

/**
 * Insert a reading_logs row and matching activity_events entry for new books or continued reading.
 */
async function recordBookProgressLog(
  db,
  { user, book, logDate, pageFrom, pageTo, pagesRead, reflection = '', tag = 'Reflection', isNewBook = false, durationSeconds = 0 }
) {
  const activityMode = isNewBook ? 'new_book' : 'self';
  const cleanDurationSec = Math.max(0, Math.min(86400, Math.round(Number(durationSeconds) || 0)));
  const insertLogRes = await db.run(
    `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, activity_mode, duration_seconds)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    user.id,
    book.id,
    logDate,
    pageFrom,
    pageTo,
    pagesRead,
    reflection,
    tag,
    activityMode,
    cleanDurationSec
  );
  const log = await db.get(
    `SELECT l.*, b.title AS book_title, b.author AS book_author, b.total_pages AS book_total_pages, b.cover_color AS book_cover_color
     FROM reading_logs l
     JOIN books b ON b.id = l.book_id
     WHERE l.id = ?`,
    insertLogRes.lastInsertRowid
  );
  const hasReview = Boolean(reflection);
  let messageId;
  let messageEn;
  if (isNewBook) {
    messageId = hasReview
      ? `${user.full_name} mulai membaca buku baru "${book.title}" (${pagesRead} hal) dan menulis review`
      : `${user.full_name} mulai membaca buku baru "${book.title}" sebanyak ${pagesRead} halaman`;
    messageEn = hasReview
      ? `${user.full_name} started reading a new book "${book.title}" (${pagesRead} pages) and wrote a review`
      : `${user.full_name} started reading a new book "${book.title}" (${pagesRead} pages)`;
  } else if (pagesRead > 0) {
    messageId = hasReview
      ? `${user.full_name} baru saja melanjutkan bacaan "${book.title}" (+${pagesRead} hal) dan menulis review`
      : `${user.full_name} baru saja melanjutkan bacaan "${book.title}" (+${pagesRead} hal)`;
    messageEn = hasReview
      ? `${user.full_name} just continued reading "${book.title}" (+${pagesRead} pages) and wrote a review`
      : `${user.full_name} just continued reading "${book.title}" (+${pagesRead} pages)`;
  } else {
    messageId = `${user.full_name} baru saja mengirimkan review buku "${book.title}"`;
    messageEn = `${user.full_name} just submitted a book review for "${book.title}"`;
  }
  await recordActivity(db, {
    user,
    eventType: hasReview ? 'book_review' : 'reading_log',
    targetId: Number(insertLogRes.lastInsertRowid) || Number(book.id) || null,
    targetTitle: book.title,
    messageId,
    messageEn,
  });
  return log;
}

/**
 * Attach personal bookshelf, reading logs, and monthly target CRUD routes for a reader (Student or Teacher).
 */
function attachPersonalReadingRoutes(router, db, prefix = '') {
  router.post(`${prefix}/books`, async (req, res) => {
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
      rating = 0,
      reflection = '',
      tag = '',
      duration_seconds = 0,
    } = req.body || {};

    const cleanSource = ALLOWED_SOURCES.has(book_source) ? book_source : 'personal';
    const cleanIsbn = String(isbn || '').replace(/[^0-9xX]/g, '').toUpperCase().slice(0, 13);
    const parsedRating = Number.parseInt(rating, 10);
    const cleanRating = Number.isInteger(parsedRating) ? Math.max(0, Math.min(5, parsedRating)) : 0;
    const cleanReflection = String(reflection || '').trim();
    if (cleanReflection.length > 2000) {
      return res.status(400).json({ error: 'Reflection must be under 2,000 characters.' });
    }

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

    // Idempotency guard against accidental double-clicks or retries within 15 seconds
    const recentDup = await db.get(
      `SELECT * FROM books
       WHERE user_id = ? AND LOWER(TRIM(title)) = LOWER(?) AND total_pages = ? AND current_page = ?
       ORDER BY id DESC LIMIT 1`,
      req.user.id,
      cleanTitle,
      totalPagesNum,
      currentPageNum
    );
    if (recentDup) {
      const rawTs = String(recentDup.created_at || '').trim();
      const isoTs = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(rawTs)
        ? `${rawTs.replace(' ', 'T')}Z`
        : rawTs;
      const dupAgeMs = Date.now() - Date.parse(isoTs);
      if (Number.isFinite(dupAgeMs) && dupAgeMs >= 0 && dupAgeMs <= 15000) {
        const existingLog = await db.get(
          'SELECT * FROM reading_logs WHERE book_id = ? ORDER BY id ASC LIMIT 1',
          recentDup.id
        );
        return res.status(201).json({ book: recentDup, initial_log: existingLog || null, deduplicated: true });
      }
    }

    const result = await db.run(
      `INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, cover_image, book_source, isbn, rating, started_at, finished_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      cleanRating,
      startedAt,
      finishedAt
    );

    const book = await db.get('SELECT * FROM books WHERE id = ?', result.lastInsertRowid);
    let initialLog = null;
    if (currentPageNum > 0 || cleanReflection) {
      const logTag =
        finalStatus === 'finished'
          ? 'Book Finished'
          : ALLOWED_TAGS.has(tag)
            ? tag
            : 'Reflection';
      initialLog = await recordBookProgressLog(db, {
        user: req.user,
        book,
        logDate: today,
        pageFrom: 0,
        pageTo: currentPageNum,
        pagesRead: currentPageNum,
        reflection: cleanReflection,
        tag: logTag,
        isNewBook: true,
        durationSeconds: duration_seconds,
      });
    } else {
      await recordActivity(db, {
        user: req.user,
        eventType: 'add_book',
        targetId: Number(book.id) || null,
        targetTitle: book.title,
        messageId: `${req.user.full_name} baru saja menambahkan buku "${book.title}"`,
        messageEn: `${req.user.full_name} just added "${book.title}" to their shelf`,
      });
    }
    return res.status(201).json({ book, initial_log: initialLog });
  });

  router.patch(`${prefix}/books/:id`, async (req, res) => {
    const bookId = Number.parseInt(req.params.id, 10);
    const existing = await db.get(
      'SELECT * FROM books WHERE id = ? AND user_id = ?',
      bookId,
      req.user.id
    );

    if (!existing) {
      return res.status(404).json({ error: 'Book not found.' });
    }

    const { title, author, genre, total_pages, current_page, status, cover_color, cover_image, book_source, isbn, rating, reflection, tag } = req.body || {};
    const cleanReflection = reflection !== undefined ? String(reflection || '').trim() : '';
    if (cleanReflection.length > 2000) {
      return res.status(400).json({ error: 'Reflection must be under 2,000 characters.' });
    }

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
    const nextRating =
      rating !== undefined && rating !== null && rating !== ''
        ? Math.max(0, Math.min(5, Number.parseInt(rating, 10) || 0))
        : Number(existing.rating) || 0;

    await db.run(
      `UPDATE books
       SET title = ?, author = ?, genre = ?, total_pages = ?, current_page = ?, status = ?,
           cover_color = ?, cover_image = ?, book_source = ?, isbn = ?, rating = ?, started_at = ?, finished_at = ?, updated_at = CURRENT_TIMESTAMP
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
      nextRating,
      nextStarted,
      nextFinished,
      bookId,
      req.user.id
    );

    const book = await db.get('SELECT * FROM books WHERE id = ?', bookId);
    const prevPage = Number(existing.current_page) || 0;
    const pagesDelta = Math.max(0, nextCurrent - prevPage);
    if (pagesDelta > 0 || cleanReflection) {
      const logTag =
        nextStatus === 'finished'
          ? 'Book Finished'
          : ALLOWED_TAGS.has(tag)
            ? tag
            : 'Reflection';
      await recordBookProgressLog(db, {
        user: req.user,
        book,
        logDate: today,
        pageFrom: prevPage,
        pageTo: nextCurrent,
        pagesRead: pagesDelta,
        reflection: cleanReflection,
        tag: logTag,
        isNewBook: prevPage === 0 && pagesDelta > 0,
      });
    }
    return res.json({ book });
  });

  router.delete(`${prefix}/books/:id`, async (req, res) => {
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

  router.post(`${prefix}/logs`, async (req, res) => {
    const {
      book_id,
      page_to,
      pages_read: explicitPagesRead,
      log_date,
      reflection = '',
      tag = 'Reflection',
      rating,
      duration_seconds = 0,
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

    const existingLogsForBook = await db.get(
      'SELECT COUNT(*) AS cnt FROM reading_logs WHERE book_id = ?',
      bookId
    );
    const isNewBookStart = pageFrom === 0 && pagesRead > 0 && Number(existingLogsForBook && existingLogsForBook.cnt) === 0;

    const newCurrent = Math.max(book.current_page, targetPageTo);
    const isFinished = newCurrent >= book.total_pages;
    const newStatus = isFinished
      ? 'finished'
      : book.status === 'want_to_read'
        ? 'reading'
        : book.status;

    const parsedLogRating = Number.parseInt(rating, 10);
    const updatedRating =
      Number.isInteger(parsedLogRating) && parsedLogRating >= 1 && parsedLogRating <= 5
        ? parsedLogRating
        : Number(book.rating) || 0;

    const bookUpdateSql =
      pagesRead > 0
        ? `UPDATE books
           SET current_page = ?,
               status = ?,
               rating = ?,
               started_at = CASE WHEN started_at IS NULL OR ? < started_at THEN ? ELSE started_at END,
               finished_at = CASE WHEN ? = 'finished' THEN COALESCE(finished_at, ?) ELSE finished_at END,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = ? AND current_page = ?`
        : `UPDATE books
           SET current_page = ?,
               status = ?,
               rating = ?,
               started_at = CASE WHEN started_at IS NULL OR ? < started_at THEN ? ELSE started_at END,
               finished_at = CASE WHEN ? = 'finished' THEN COALESCE(finished_at, ?) ELSE finished_at END,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`;
    const bookUpdateParams =
      pagesRead > 0
        ? [newCurrent, newStatus, updatedRating, cleanDate, cleanDate, newStatus, cleanDate, bookId, pageFrom]
        : [newCurrent, newStatus, updatedRating, cleanDate, cleanDate, newStatus, cleanDate, bookId];

    const updBook = await db.run(bookUpdateSql, ...bookUpdateParams);
    if (pagesRead > 0 && Number(updBook && updBook.changes) === 0) {
      return res.status(409).json({
        error: 'Reading progress was already saved. Please refresh your shelf.',
      });
    }

    const log = await recordBookProgressLog(db, {
      user: req.user,
      book,
      logDate: cleanDate,
      pageFrom,
      pageTo: targetPageTo,
      pagesRead,
      reflection: cleanReflection,
      tag: cleanTag,
      isNewBook: isNewBookStart,
      durationSeconds: duration_seconds,
    });

    return res.status(201).json({ log });
  });

  router.patch(`${prefix}/logs/:id`, async (req, res) => {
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

  router.delete(`${prefix}/logs/:id`, async (req, res) => {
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

  router.patch(`${prefix}/goal`, async (req, res) => {
    const body = req.body || {};
    const hasNewFields =
      body.daily_goal_pages !== undefined ||
      body.weekly_goal_pages !== undefined ||
      body.monthly_goal_books !== undefined ||
      body.yearly_goal_books !== undefined;

    if (!hasNewFields) {
      const rawGoal = body.monthly_goal_pages;
      const goal = Number.parseInt(rawGoal, 10);
      if (!Number.isInteger(goal) || goal < 50 || goal > 5000) {
        return res.status(400).json({ error: 'Monthly reading target must be between 50 and 5,000 pages.' });
      }
      await db.run('UPDATE users SET monthly_goal_pages = ? WHERE id = ?', goal, req.user.id);
      return res.json({ monthly_goal_pages: goal });
    }

    const daily =
      body.daily_goal_pages !== undefined
        ? Number.parseInt(body.daily_goal_pages, 10)
        : Number(req.user.daily_goal_pages) || 15;
    const weekly =
      body.weekly_goal_pages !== undefined
        ? Number.parseInt(body.weekly_goal_pages, 10)
        : Number(req.user.weekly_goal_pages) || 100;
    const monthlyBooks =
      body.monthly_goal_books !== undefined
        ? Number.parseInt(body.monthly_goal_books, 10)
        : Number(req.user.monthly_goal_books) || 2;
    const yearlyBooks =
      body.yearly_goal_books !== undefined
        ? Number.parseInt(body.yearly_goal_books, 10)
        : Number(req.user.yearly_goal_books) || 24;

    if (!Number.isInteger(daily) || daily < 1 || daily > 1000) {
      return res.status(400).json({ error: 'Daily target must be between 1 and 1,000 pages.' });
    }
    if (!Number.isInteger(weekly) || weekly < 5 || weekly > 5000) {
      return res.status(400).json({ error: 'Weekly target must be between 5 and 5,000 pages.' });
    }
    if (!Number.isInteger(monthlyBooks) || monthlyBooks < 1 || monthlyBooks > 100) {
      return res.status(400).json({ error: 'Monthly book target must be between 1 and 100 books.' });
    }
    if (!Number.isInteger(yearlyBooks) || yearlyBooks < 1 || yearlyBooks > 500) {
      return res.status(400).json({ error: 'Yearly book target must be between 1 and 500 books.' });
    }

    let monthlyPages = Number(req.user.monthly_goal_pages) || 200;
    if (body.monthly_goal_pages !== undefined) {
      const parsedMonthly = Number.parseInt(body.monthly_goal_pages, 10);
      if (Number.isInteger(parsedMonthly) && parsedMonthly >= 50 && parsedMonthly <= 5000) {
        monthlyPages = parsedMonthly;
      }
    } else if (body.weekly_goal_pages !== undefined) {
      monthlyPages = Math.min(5000, Math.max(50, weekly * 4));
    }

    await db.run(
      `UPDATE users
       SET daily_goal_pages = ?,
           weekly_goal_pages = ?,
           monthly_goal_books = ?,
           yearly_goal_books = ?,
           monthly_goal_pages = ?
       WHERE id = ?`,
      daily,
      weekly,
      monthlyBooks,
      yearlyBooks,
      monthlyPages,
      req.user.id
    );

    const targets = {
      daily_goal_pages: daily,
      weekly_goal_pages: weekly,
      monthly_goal_books: monthlyBooks,
      yearly_goal_books: yearlyBooks,
      monthly_goal_pages: monthlyPages,
    };
    return res.json({ ...targets, targets });
  });
}

module.exports = { attachPersonalReadingRoutes };
