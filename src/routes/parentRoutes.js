const express = require('express');
const { getSetting, todayISO, validateImageDataUrl, recordActivity } = require('../db');
const { computeStudentStats, POINT_RULES } = require('../stats');

const ALLOWED_MOODS = new Set(['', '😍 5★', '😊 4★', '😐 3★', '😢 2★', '😞 1★', '🤩', '😊', '🤔', '👍']);
const COVER_COLORS = ['#1F4D3A', '#D96B27', '#2E6F95', '#7B4B94', '#B84A39', '#3A7D44', '#8C5E3C'];

function createParentRoutes(db) {
  const router = express.Router();

  async function resolveActiveClassLink(rawToken) {
    const cleanToken = String(rawToken || '').trim();
    if (!cleanToken || cleanToken.length > 80) return null;
    const link = await db.get(
      'SELECT * FROM class_parent_links WHERE LOWER(token) = LOWER(?) LIMIT 1',
      cleanToken
    );
    if (!link || Number(link.is_active) === 0) return null;
    return link;
  }

  // Public GET: load class roster, homeroom teacher, and active books for parent QR scan (zero auth / zero PIN)
  router.get('/:token', async (req, res) => {
    const link = await resolveActiveClassLink(req.params.token);
    if (!link) {
      return res.status(404).json({
        error: 'Link QR kelas tidak ditemukan atau sudah diganti. Silakan minta tautan terbaru kepada Wali Kelas.',
      });
    }

    const demoFlag = Number(link.is_demo) === 1 ? 1 : 0;
    const [school_name, teacher, students, cartBooks] = await Promise.all([
      getSetting(db, 'school_name', 'Labschool Cibubur'),
      db.get(
        `SELECT id, full_name, grade_class
         FROM users
         WHERE role = 'teacher'
           AND LOWER(TRIM(grade_class)) = LOWER(?)
           AND COALESCE(is_demo, 0) = ?
         ORDER BY id ASC
         LIMIT 1`,
        link.grade_class,
        demoFlag
      ),
      db.all(
        `SELECT id, full_name, grade_class, avatar_color
         FROM users
         WHERE role = 'student'
           AND LOWER(TRIM(grade_class)) = LOWER(?)
           AND COALESCE(is_demo, 0) = ?
         ORDER BY LOWER(full_name) ASC`,
        link.grade_class,
        demoFlag
      ),
      db.all(
        `SELECT cb.id, cb.title, cb.author, cb.genre, cb.total_pages, cb.cover_color, cb.cover_image
         FROM cart_books cb
         JOIN book_carts c ON c.id = cb.cart_id
         WHERE LOWER(TRIM(c.assigned_class)) = LOWER(?)
           AND COALESCE(c.is_demo, 0) = ?
         ORDER BY cb.id DESC
         LIMIT 60`,
        link.grade_class,
        demoFlag
      ),
    ]);

    const studentIds = students.map((s) => Number(s.id));
    let activeBooksByStudent = new Map();
    if (studentIds.length > 0) {
      const ph = studentIds.map(() => '?').join(', ');
      const bookRows = await db.all(
        `SELECT id, user_id, title, author, total_pages, current_page, status, cover_color
         FROM books
         WHERE user_id IN (${ph}) AND status = 'reading'
         ORDER BY updated_at DESC, id DESC`,
        ...studentIds
      );
      for (const b of bookRows) {
        const uid = Number(b.user_id);
        if (!activeBooksByStudent.has(uid)) activeBooksByStudent.set(uid, []);
        activeBooksByStudent.get(uid).push(b);
      }
    }

    return res.json({
      school_name,
      class_name: link.grade_class,
      token: link.token,
      teacher_name: teacher ? teacher.full_name : '',
      students: students.map((s) => ({
        id: Number(s.id),
        full_name: s.full_name,
        grade_class: s.grade_class,
        avatar_color: s.avatar_color,
        active_books: activeBooksByStudent.get(Number(s.id)) || [],
      })),
      cart_books: cartBooks,
    });
  });

  // Public POST: parent submits child's home reading directly -> auto-recorded & earns points immediately
  router.post('/:token', async (req, res) => {
    const link = await resolveActiveClassLink(req.params.token);
    if (!link) {
      return res.status(404).json({
        error: 'Link QR kelas tidak ditemukan atau sudah diganti. Silakan minta tautan terbaru kepada Wali Kelas.',
      });
    }

    const demoFlag = Number(link.is_demo) === 1 ? 1 : 0;
    const body = req.body || {};
    const studentId = Number.parseInt(body.student_id, 10);
    const parentName = String(body.parent_name || '').trim().slice(0, 60);
    const bookTitle = String(body.book_title || '').trim().slice(0, 140);
    const bookAuthor = String(body.book_author || '').trim().slice(0, 120);
    const pagesRead = Number.parseInt(body.pages_read, 10);
    const isFinished = Boolean(body.finished);
    const reflection = String(body.reflection || body.note || '').trim().slice(0, 600);
    const cleanMood = ALLOWED_MOODS.has(body.mood_reaction) ? body.mood_reaction : '😍 5★';
    const cleanDate =
      typeof body.log_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.log_date.trim())
        ? body.log_date.trim()
        : todayISO();

    if (!Number.isInteger(studentId) || studentId <= 0) {
      return res.status(400).json({ error: 'Silakan pilih nama siswa terlebih dahulu.' });
    }
    if (parentName.length < 2) {
      return res.status(400).json({ error: 'Silakan tulis nama pelapor (mis. Bunda Arka).' });
    }
    if (bookTitle.length < 1) {
      return res.status(400).json({ error: 'Silakan masukkan judul buku yang dibaca.' });
    }
    if (!Number.isInteger(pagesRead) || pagesRead < 1 || pagesRead > 2000) {
      return res.status(400).json({ error: 'Jumlah halaman dibaca harus antara 1 sampai 2000.' });
    }

    const photoCheck = validateImageDataUrl(body.cover_image);
    if (photoCheck.error) {
      return res.status(400).json({ error: photoCheck.error });
    }
    const validPhoto = photoCheck.provided ? photoCheck.value : '';

    const student = await db.get(
      `SELECT id, username, full_name, grade_class, avatar_color, COALESCE(is_demo, 0) AS is_demo
       FROM users
       WHERE id = ?
         AND role = 'student'
         AND LOWER(TRIM(grade_class)) = LOWER(?)
         AND COALESCE(is_demo, 0) = ?`,
      studentId,
      link.grade_class,
      demoFlag
    );
    if (!student) {
      return res.status(404).json({ error: 'Siswa tidak ditemukan di kelas ini.' });
    }

    // 15-second idempotency guard against accidental double-taps
    const recentDup = await db.get(
      `SELECT l.id AS log_id, l.book_id
       FROM reading_logs l
       JOIN books b ON b.id = l.book_id
       WHERE l.user_id = ?
         AND l.activity_mode = 'parent_report'
         AND l.log_date = ?
         AND l.pages_read = ?
         AND LOWER(TRIM(l.logged_by_parent)) = LOWER(?)
         AND LOWER(TRIM(b.title)) = LOWER(?)
         AND l.created_at >= ?
       ORDER BY l.id DESC
       LIMIT 1`,
      student.id,
      cleanDate,
      pagesRead,
      parentName,
      bookTitle,
      new Date(Date.now() - 15000).toISOString().replace('T', ' ').slice(0, 19)
    );

    if (recentDup) {
      const [bookRow, stats, books, logs] = await Promise.all([
        db.get('SELECT * FROM books WHERE id = ?', recentDup.book_id),
        computeStudentStats(db, student.id),
        db.all('SELECT * FROM books WHERE user_id = ? ORDER BY updated_at DESC, id DESC', student.id),
        db.all(
          `SELECT l.*, b.title AS book_title, b.author AS book_author, b.total_pages AS book_total_pages, b.cover_image AS book_cover_image
           FROM reading_logs l JOIN books b ON b.id = l.book_id
           WHERE l.user_id = ? ORDER BY l.log_date DESC, l.id DESC`,
          student.id
        ),
      ]);
      const pagesPts = pagesRead * POINT_RULES.page;
      const finishedPts = bookRow && bookRow.status === 'finished' ? POINT_RULES.book_finished : 0;
      const reflectionPts = reflection ? POINT_RULES.reflection : 0;
      return res.status(200).json({
        deduplicated: true,
        points_breakdown: {
          pages_pts: pagesPts,
          finished_pts: finishedPts,
          reflection_pts: reflectionPts,
          total_earned: pagesPts + finishedPts + reflectionPts,
        },
        student,
        book: bookRow,
        stats,
        books,
        logs,
      });
    }

    // Check if matching book already exists for student
    let book = await db.get(
      'SELECT * FROM books WHERE user_id = ? AND LOWER(TRIM(title)) = LOWER(?) ORDER BY id DESC LIMIT 1',
      student.id,
      bookTitle
    );

    const parsedTotal = Number.parseInt(body.total_pages, 10);
    let wasAlreadyFinished = book ? book.status === 'finished' : false;

    if (!book) {
      const totalPages = Math.max(
        pagesRead,
        Number.isInteger(parsedTotal) && parsedTotal > 0 ? Math.min(3000, parsedTotal) : isFinished ? pagesRead : Math.max(pagesRead, 32)
      );
      const statusAfter = isFinished || pagesRead >= totalPages ? 'finished' : 'reading';
      const color = COVER_COLORS[Math.floor(Math.random() * COVER_COLORS.length)];
      const bIns = await db.run(
        `INSERT INTO books (
           user_id, title, author, genre, total_pages, current_page, status,
           cover_color, cover_image, book_source, started_at, finished_at
         ) VALUES (?, ?, ?, 'Bacaan Rumah', ?, ?, ?, ?, ?, 'personal', ?, ?)`,
        student.id,
        bookTitle,
        bookAuthor,
        totalPages,
        pagesRead,
        statusAfter,
        color,
        validPhoto,
        cleanDate,
        statusAfter === 'finished' ? cleanDate : null
      );
      book = await db.get('SELECT * FROM books WHERE id = ?', bIns.lastInsertRowid);
    } else {
      const pageFrom = Number(book.current_page) || 0;
      const pageTo = pageFrom + pagesRead;
      const nextTotal = Math.max(Number(book.total_pages) || pagesRead, pageTo);
      const statusAfter = isFinished || pageTo >= nextTotal ? 'finished' : 'reading';
      await db.run(
        `UPDATE books
         SET author = COALESCE(NULLIF(?, ''), author),
             total_pages = ?,
             current_page = ?,
             status = ?,
             cover_image = COALESCE(NULLIF(?, ''), cover_image),
             finished_at = CASE WHEN ? = 'finished' THEN COALESCE(finished_at, ?) ELSE finished_at END,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        bookAuthor,
        nextTotal,
        pageTo,
        statusAfter,
        validPhoto,
        statusAfter,
        cleanDate,
        book.id
      );
      book = await db.get('SELECT * FROM books WHERE id = ?', book.id);
    }

    const pageToAfter = Number(book.current_page) || pagesRead;
    const pageFromBefore = Math.max(0, pageToAfter - pagesRead);
    const finishedNow = book.status === 'finished' && !wasAlreadyFinished;
    const finalReflection = reflection || `Laporan Orang Tua (${parentName}): Membaca "${book.title}" (${pagesRead} halaman)`;

    const logRes = await db.run(
      `INSERT INTO reading_logs (
         user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag,
         logged_by, activity_mode, mood_reaction, logged_by_parent
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 'parent_report', ?, ?)`,
      student.id,
      book.id,
      cleanDate,
      pageFromBefore,
      pageToAfter,
      pagesRead,
      finalReflection,
      book.status === 'finished' ? 'Book Finished' : 'Reflection',
      cleanMood,
      parentName
    );

    const teacherRow = await db.get(
      `SELECT id FROM users
       WHERE role = 'teacher' AND LOWER(TRIM(grade_class)) = LOWER(?) AND COALESCE(is_demo, 0) = ?
       ORDER BY id ASC LIMIT 1`,
      link.grade_class,
      demoFlag
    );

    await recordActivity(db, {
      user: {
        id: student.id,
        full_name: student.full_name,
        role: 'student',
        grade_class: student.grade_class,
        is_demo: demoFlag,
      },
      eventType: book.status === 'finished' ? 'book_finish' : 'reading_log',
      targetId: Number(logRes.lastInsertRowid) || null,
      targetTitle: book.title,
      messageId: `${parentName} melaporkan bacaan ${student.full_name} (${student.grade_class}): "${book.title}" (${pagesRead} hal)`,
      messageEn: `${parentName} reported reading for ${student.full_name} (${student.grade_class}): "${book.title}" (${pagesRead} pages)`,
      pushRecipients: teacherRow ? [teacherRow.id] : null,
      pushTitle: `Rabbit · Laporan Orang Tua (${student.grade_class})`,
      pushTab: 'parent-reports',
    });

    const [log, stats, books, logs] = await Promise.all([
      db.get('SELECT * FROM reading_logs WHERE id = ?', logRes.lastInsertRowid),
      computeStudentStats(db, student.id),
      db.all('SELECT * FROM books WHERE user_id = ? ORDER BY updated_at DESC, id DESC', student.id),
      db.all(
        `SELECT l.*, b.title AS book_title, b.author AS book_author, b.total_pages AS book_total_pages, b.cover_image AS book_cover_image
         FROM reading_logs l JOIN books b ON b.id = l.book_id
         WHERE l.user_id = ? ORDER BY l.log_date DESC, l.id DESC`,
        student.id
      ),
    ]);

    const pagesPts = pagesRead * POINT_RULES.page;
    const finishedPts = finishedNow ? POINT_RULES.book_finished : 0;
    const reflectionPts = reflection ? POINT_RULES.reflection : 0;

    return res.status(201).json({
      log,
      book,
      student,
      stats,
      books,
      logs,
      points_breakdown: {
        pages_pts: pagesPts,
        finished_pts: finishedPts,
        reflection_pts: reflectionPts,
        total_earned: pagesPts + finishedPts + reflectionPts,
      },
    });
  });

  return router;
}

module.exports = { createParentRoutes };
