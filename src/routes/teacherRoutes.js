const express = require('express');
const crypto = require('node:crypto');
const { hashPassword } = require('../auth');
const { AVATAR_COLORS, todayISO, validateImageDataUrl, recordActivity, canSeeDemoData, attachSocialToPosts } = require('../db');
const { computeStudentStats, computeStatsForUsers, getUserMedalsMap } = require('../stats');
const { getElementaryClassLeaderboard, getTeacherLeaderboards } = require('../gamification');
const { attachPersonalReadingRoutes } = require('./personalRoutes');

const ALLOWED_SESSION_TYPES = new Set(['storytelling', 'read_together']);
const ALLOWED_MOODS = new Set(['', '😍 5★', '😊 4★', '😐 3★', '😢 2★', '😞 1★', '🤩', '😊', '🤔', '👍']);
const COVER_COLORS = ['#1F4D3A', '#D96B27', '#2E6F95', '#7B4B94', '#B84A39', '#3A7D44', '#8C5E3C'];

function slugUsername(cls, name) {
  const cleanCls = String(cls || 'kelas')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const cleanName = String(name || 'siswa')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 14);
  const rand = crypto.randomBytes(2).toString('hex');
  return `${cleanCls}.${cleanName || 'siswa'}.${rand}`.slice(0, 30);
}

function validateOptionalCover(raw) {
  if (!raw) return '';
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed) &&
    trimmed.length <= 700000
  ) {
    return trimmed;
  }
  return '';
}

function createTeacherRoutes(db, authMiddleware) {
  const router = express.Router();
  router.use(authMiddleware.requireRole('teacher'));

  async function ensureClassCart(gradeClass) {
    let cart = await db.get(
      'SELECT * FROM book_carts WHERE LOWER(assigned_class) = LOWER(?) ORDER BY id ASC LIMIT 1',
      gradeClass
    );
    if (!cart) {
      const res = await db.run(
        `INSERT INTO book_carts (name, assigned_class, notes) VALUES (?, ?, ?)`,
        `Gerobak Kelas ${gradeClass}`,
        gradeClass,
        `Gerobak buku untuk kegiatan Selasa Literasi kelas ${gradeClass}`
      );
      cart = await db.get('SELECT * FROM book_carts WHERE id = ?', res.lastInsertRowid);
    }
    return cart;
  }

  async function findOrCreateStudentBook(studentId, info) {
    const cleanTitle = String(info.title || '').trim();
    const existing = await db.get(
      'SELECT * FROM books WHERE user_id = ? AND LOWER(title) = LOWER(?) LIMIT 1',
      studentId,
      cleanTitle
    );
    const validCover = validateOptionalCover(info.cover_image);
    if (existing) {
      if (validCover && !existing.cover_image) {
        await db.run('UPDATE books SET cover_image = ? WHERE id = ?', validCover, existing.id);
        existing.cover_image = validCover;
      }
      return existing;
    }

    const totalPages = Math.max(1, Number.parseInt(info.total_pages || '32', 10) || 32);
    const today = todayISO();
    const source = info.book_source === 'personal' ? 'personal' : 'school_library';
    const res = await db.run(
      `INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, cover_image, book_source, started_at)
       VALUES (?, ?, ?, ?, ?, 0, 'reading', ?, ?, ?, ?)`,
      studentId,
      cleanTitle,
      String(info.author || '').trim(),
      String(info.genre || 'Cerita Anak').trim() || 'Cerita Anak',
      totalPages,
      COVER_COLORS.includes(info.cover_color) ? info.cover_color : '#1F4D3A',
      validCover,
      source,
      today
    );
    return db.get('SELECT * FROM books WHERE id = ?', res.lastInsertRowid);
  }

  // Full teacher dashboard for their assigned class
  router.get('/dashboard', async (req, res) => {
    const gradeClass = req.user.grade_class || '1 Bintang';
    const period = req.query.period || 'month';
    const today = todayISO();
    const showDemo = canSeeDemoData(req.user);
    const demoUserClause = showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0';

    const students = await db.all(
      `SELECT id, username, full_name, grade_class, avatar_color, avatar_image, created_at
       FROM users
       WHERE role = 'student' AND LOWER(grade_class) = LOWER(?) ${demoUserClause}
       ORDER BY LOWER(full_name) ASC`,
      gradeClass
    );

    const rosterStatsMap = await computeStatsForUsers(db, students.map((s) => s.id));
    const studentRoster = await Promise.all(
      students.map(async (s) => {
        const [stats, latestLog, todayLogs, latestBook] = await Promise.all([
          Promise.resolve(rosterStatsMap.get(Number(s.id))),
          db.get(
            `SELECT l.log_date, l.mood_reaction, l.activity_mode, l.pages_read, b.title AS book_title
             FROM reading_logs l
             JOIN books b ON b.id = l.book_id
             WHERE l.user_id = ?
             ORDER BY l.log_date DESC, l.id DESC
             LIMIT 1`,
            s.id
          ),
          db.all(
            `SELECT l.id, l.pages_read, l.mood_reaction, l.activity_mode, b.title AS book_title, b.cover_image AS book_cover_image
             FROM reading_logs l
             JOIN books b ON b.id = l.book_id
             WHERE l.user_id = ? AND l.log_date = ?
             ORDER BY l.id DESC`,
            s.id,
            today
          ),
          db.get(
            `SELECT title, current_page, total_pages, status, cover_image
             FROM books
             WHERE user_id = ?
             ORDER BY updated_at DESC, id DESC
             LIMIT 1`,
            s.id
          ),
        ]);

        return {
          ...s,
          stats,
          logged_today: todayLogs.length > 0,
          today_count: todayLogs.length,
          today_logs: todayLogs,
          latest_log: latestLog || null,
          latest_book: latestBook || null,
        };
      })
    );

    const cart = await ensureClassCart(gradeClass);
    const cartBooks = await db.all(
      'SELECT * FROM cart_books WHERE cart_id = ? ORDER BY id DESC',
      cart.id
    );

    const sessions = await db.all(
      `SELECT s.*, 'teacher_session' AS feed_type
       FROM classroom_sessions s
       LEFT JOIN users t ON t.id = s.teacher_id
       WHERE LOWER(s.grade_class) = LOWER(?) ${showDemo ? '' : 'AND COALESCE(t.is_demo, 0) = 0'}
       ORDER BY s.session_date DESC, s.id DESC
       LIMIT 30`,
      gradeClass
    );

    const topBooks = await db.all(
      `SELECT b.title, b.author, b.cover_image, b.cover_color, COUNT(l.id) AS read_count
       FROM reading_logs l
       JOIN users u ON u.id = l.user_id
       JOIN books b ON b.id = l.book_id
       WHERE u.role = 'student' AND LOWER(u.grade_class) = LOWER(?) ${showDemo ? '' : 'AND COALESCE(u.is_demo, 0) = 0'}
       GROUP BY b.title, b.author, b.cover_image, b.cover_color
       ORDER BY read_count DESC, b.title ASC
       LIMIT 5`,
      gradeClass
    );

    const totalPagesClass = studentRoster.reduce((acc, s) => acc + s.stats.total_pages_logged, 0);
    const totalBooksFinished = studentRoster.reduce((acc, s) => acc + s.stats.books_finished, 0);
    const totalLogsClass = studentRoster.reduce((acc, s) => acc + s.stats.total_logs, 0);
    const [medalsMap, myStats, myBooks, myLogs, rawTeacherFeed] = await Promise.all([
      getUserMedalsMap(db),
      computeStudentStats(db, req.user.id),
      db.all(
        `SELECT b.*,
                (SELECT COUNT(*) FROM reading_logs l WHERE l.book_id = b.id) AS log_count,
                (SELECT MIN(l.log_date) FROM reading_logs l WHERE l.book_id = b.id) AS first_log_date,
                (SELECT MAX(l.log_date) FROM reading_logs l WHERE l.book_id = b.id) AS last_log_date
         FROM books b
         WHERE b.user_id = ?
         ORDER BY CASE b.status WHEN 'reading' THEN 0 WHEN 'want_to_read' THEN 1 ELSE 2 END, b.updated_at DESC, b.id DESC`,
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
      db.all(
        `SELECT l.*,
                'teacher_personal' AS feed_type,
                u.full_name AS student_name,
                u.username AS student_username,
                u.grade_class AS student_class,
                u.avatar_color AS student_color,
                u.avatar_image AS student_avatar_image,
                b.title AS book_title,
                b.author AS book_author,
                b.total_pages AS book_total_pages,
                b.current_page AS book_current_page,
                b.cover_color AS book_cover_color,
                b.cover_image AS book_cover_image,
                b.book_source AS book_source,
                p.full_name AS peer_comment_author,
                p.grade_class AS peer_comment_class
         FROM reading_logs l
         JOIN users u ON u.id = l.user_id
         JOIN books b ON b.id = l.book_id
         LEFT JOIN users p ON p.id = l.peer_comment_by
         WHERE u.role = 'teacher' ${showDemo ? '' : 'AND COALESCE(u.is_demo, 0) = 0'}
         ORDER BY l.log_date DESC, l.id DESC
         LIMIT 50`
      ),
    ]);

    const [teacherFeed, myLogsEnriched, sessionsEnriched] = await Promise.all([
      attachSocialToPosts(
        db,
        rawTeacherFeed.map((post) => ({
          ...post,
          student_medal: medalsMap.get(Number(post.user_id)) || null,
          peer_comment_author_medal: post.peer_comment_by ? medalsMap.get(Number(post.peer_comment_by)) || null : null,
        })),
        req.user
      ),
      attachSocialToPosts(db, myLogs, req.user),
      attachSocialToPosts(db, sessions, req.user),
    ]);

    const studentRosterWithMedals = studentRoster.map((s) => ({
      ...s,
      medal: s.stats?.medal || medalsMap.get(Number(s.id)) || null,
    }));

    const topReaders = [...studentRosterWithMedals]
      .sort((a, b) => (b.stats.points || 0) - (a.stats.points || 0) || b.stats.total_pages_logged - a.stats.total_pages_logged)
      .slice(0, 5)
      .map((s) => ({
        id: s.id,
        full_name: s.full_name,
        avatar_color: s.avatar_color,
        avatar_image: s.avatar_image || '',
        medal: s.medal || null,
        points: s.stats.points || 0,
        total_logs: s.stats.total_logs,
        books_finished: s.stats.books_finished,
        total_pages_logged: s.stats.total_pages_logged,
      }));

    const [elemBoard, teacherBoard, libraryVisits, classTargetRow] = await Promise.all([
      getElementaryClassLeaderboard(db, period, req.user),
      getTeacherLeaderboards(db, period, req.user),
      db.all(
        `SELECT v.*, t.full_name AS teacher_name, u.full_name AS recorded_by_name
         FROM class_library_visits v
         LEFT JOIN users t ON t.id = v.teacher_id
         LEFT JOIN users u ON u.id = v.recorded_by
         WHERE (LOWER(TRIM(v.grade_class)) = LOWER(?) OR v.teacher_id = ?) ${showDemo ? '' : 'AND COALESCE(t.is_demo, 0) = 0'}
         ORDER BY v.visit_date DESC, v.id DESC
         LIMIT 25`,
        gradeClass,
        req.user.id
      ),
      db.get(
        `SELECT ct.*, u.full_name AS updated_by_name
         FROM class_reading_targets ct
         LEFT JOIN users u ON u.id = ct.updated_by
         WHERE LOWER(TRIM(ct.grade_class)) = LOWER(TRIM(?))
         LIMIT 1`,
        gradeClass
      ),
    ]);
    const myClassRank = elemBoard.classes.find(
      (c) => c.grade_class.toLowerCase() === gradeClass.trim().toLowerCase()
    );

    const personalTargets = {
      daily_goal_pages: Number(req.user.daily_goal_pages) || 15,
      weekly_goal_pages: Number(req.user.weekly_goal_pages) || 100,
      monthly_goal_books: Number(req.user.monthly_goal_books) || 2,
      yearly_goal_books: Number(req.user.yearly_goal_books) || 24,
      monthly_goal_pages: Number(req.user.monthly_goal_pages) || 200,
    };

    const classTarget = {
      grade_class: classTargetRow ? classTargetRow.grade_class : gradeClass,
      daily_goal_pages: Number(classTargetRow?.daily_goal_pages) || 10,
      weekly_goal_pages: Number(classTargetRow?.weekly_goal_pages) || 60,
      monthly_goal_books: Number(classTargetRow?.monthly_goal_books) || 2,
      yearly_goal_books: Number(classTargetRow?.yearly_goal_books) || 20,
      is_configured: Boolean(classTargetRow),
      updated_by_name: classTargetRow?.updated_by_name || '',
      updated_at: classTargetRow?.updated_at || '',
    };

    const totalRosterCount = studentRosterWithMedals.length;
    const classTargetSummary = {
      total_students: totalRosterCount,
      students_met_daily: studentRosterWithMedals.filter(
        (s) => (Number(s.stats?.pages_today) || 0) >= classTarget.daily_goal_pages
      ).length,
      students_met_weekly: studentRosterWithMedals.filter(
        (s) => (Number(s.stats?.pages_this_week) || 0) >= classTarget.weekly_goal_pages
      ).length,
      students_met_monthly_books: studentRosterWithMedals.filter(
        (s) => (Number(s.stats?.books_finished_this_month) || 0) >= classTarget.monthly_goal_books
      ).length,
      students_met_yearly_books: studentRosterWithMedals.filter(
        (s) => (Number(s.stats?.books_finished_this_year) || 0) >= classTarget.yearly_goal_books
      ).length,
      avg_pages_today: totalRosterCount
        ? Math.round(
            studentRosterWithMedals.reduce((sum, s) => sum + (Number(s.stats?.pages_today) || 0), 0) / totalRosterCount
          )
        : 0,
      avg_pages_week: totalRosterCount
        ? Math.round(
            studentRosterWithMedals.reduce((sum, s) => sum + (Number(s.stats?.pages_this_week) || 0), 0) /
              totalRosterCount
          )
        : 0,
    };

    res.json({
      teacher: {
        ...req.user,
        ...personalTargets,
        medal: myStats.medal || null,
      },
      personal_targets: personalTargets,
      class_target: classTarget,
      class_target_summary: classTargetSummary,
      grade_class: gradeClass,
      summary: {
        total_students: studentRosterWithMedals.length,
        logged_today_count: studentRosterWithMedals.filter((s) => s.logged_today).length,
        total_sessions: sessionsEnriched.length,
        total_pages: totalPagesClass,
        total_books_finished: totalBooksFinished,
        total_logs: totalLogsClass,
        cart_book_count: cartBooks.length,
        my_class_rank: myClassRank ? myClassRank.rank : null,
      },
      students: studentRosterWithMedals,
      cart,
      cart_books: cartBooks,
      sessions: sessionsEnriched,
      library_visits: libraryVisits,
      appreciation: {
        top_books: topBooks.map((b) => ({ ...b, read_count: Number(b.read_count) || 0 })),
        top_readers: topReaders,
      },
      elementary_rankings: elemBoard,
      teacher_rankings: teacherBoard,
      my_stats: myStats,
      my_books: myBooks,
      my_logs: myLogsEnriched,
      teacher_feed: teacherFeed,
    });
  });

  attachPersonalReadingRoutes(router, db, '/personal');

  router.patch('/class-target', async (req, res) => {
    const gradeClass = String(req.user.grade_class || '1 Bintang').trim();
    const body = req.body || {};
    const daily = Number.parseInt(body.daily_goal_pages, 10);
    const weekly = Number.parseInt(body.weekly_goal_pages, 10);
    const monthlyBooks = Number.parseInt(body.monthly_goal_books, 10);
    const yearlyBooks = Number.parseInt(body.yearly_goal_books, 10);

    if (!Number.isInteger(daily) || daily < 1 || daily > 1000) {
      return res.status(400).json({ error: 'Class daily target must be between 1 and 1,000 pages.' });
    }
    if (!Number.isInteger(weekly) || weekly < 5 || weekly > 5000) {
      return res.status(400).json({ error: 'Class weekly target must be between 5 and 5,000 pages.' });
    }
    if (!Number.isInteger(monthlyBooks) || monthlyBooks < 1 || monthlyBooks > 100) {
      return res.status(400).json({ error: 'Class monthly book target must be between 1 and 100 books.' });
    }
    if (!Number.isInteger(yearlyBooks) || yearlyBooks < 1 || yearlyBooks > 500) {
      return res.status(400).json({ error: 'Class yearly book target must be between 1 and 500 books.' });
    }

    const existing = await db.get(
      'SELECT grade_class FROM class_reading_targets WHERE LOWER(TRIM(grade_class)) = LOWER(TRIM(?)) LIMIT 1',
      gradeClass
    );
    if (existing) {
      await db.run(
        `UPDATE class_reading_targets
         SET daily_goal_pages = ?, weekly_goal_pages = ?, monthly_goal_books = ?, yearly_goal_books = ?,
             updated_by = ?, updated_at = CURRENT_TIMESTAMP
         WHERE grade_class = ?`,
        daily,
        weekly,
        monthlyBooks,
        yearlyBooks,
        req.user.id,
        existing.grade_class
      );
    } else {
      await db.run(
        `INSERT INTO class_reading_targets (grade_class, daily_goal_pages, weekly_goal_pages, monthly_goal_books, yearly_goal_books, updated_by)
         VALUES (?, ?, ?, ?, ?, ?)`,
        gradeClass,
        daily,
        weekly,
        monthlyBooks,
        yearlyBooks,
        req.user.id
      );
    }

    const classStudents = await db.all(
      `SELECT id FROM users WHERE role = 'student' AND LOWER(TRIM(grade_class)) = LOWER(TRIM(?)) AND COALESCE(is_demo, 0) = ?`,
      gradeClass,
      Number(req.user.is_demo) === 1 ? 1 : 0
    );

    await recordActivity(db, {
      user: req.user,
      eventType: 'class_target',
      targetTitle: gradeClass,
      messageId: `${req.user.full_name} menetapkan target membaca kelas ${gradeClass}: ${daily} hal/hari · ${monthlyBooks} buku/bulan`,
      messageEn: `${req.user.full_name} set reading targets for ${gradeClass}: ${daily} pages/day · ${monthlyBooks} books/month`,
      pushRecipients: classStudents.map((s) => s.id),
      pushTitle: `Rabbit · Target Kelas ${gradeClass}`,
      pushTab: 'journal',
    });

    return res.json({
      class_target: {
        grade_class: existing ? existing.grade_class : gradeClass,
        daily_goal_pages: daily,
        weekly_goal_pages: weekly,
        monthly_goal_books: monthlyBooks,
        yearly_goal_books: yearlyBooks,
        is_configured: true,
        updated_by_name: req.user.full_name,
      },
    });
  });

  // Add a student to the teacher's class
  router.post('/students', async (req, res) => {
    const cleanName = String((req.body && req.body.full_name) || '').trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      return res.status(400).json({ error: 'Student name must be 2–80 characters.' });
    }

    const gradeClass = req.user.grade_class || '1 Bintang';
    const username = slugUsername(gradeClass, cleanName);
    const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    const randomPass = hashPassword(crypto.randomBytes(8).toString('hex'));

    const result = await db.run(
      `INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color)
       VALUES (?, NULL, ?, ?, 'student', ?, ?)`,
      username,
      cleanName,
      randomPass,
      gradeClass,
      color
    );

    const student = await db.get(
      'SELECT id, username, full_name, grade_class, avatar_color, created_at FROM users WHERE id = ?',
      result.lastInsertRowid
    );
    return res.status(201).json({ student });
  });

  router.get('/students/:id', async (req, res) => {
    const studentId = Number.parseInt(req.params.id, 10);
    const gradeClass = req.user.grade_class || '1 Bintang';
    const student = await db.get(
      `SELECT id, username, full_name, grade_class, avatar_color, created_at
       FROM users
       WHERE id = ? AND role = 'student' AND LOWER(grade_class) = LOWER(?)`,
      studentId,
      gradeClass
    );
    if (!student) {
      return res.status(404).json({ error: 'Student not found in your class.' });
    }

    const [stats, books, logs] = await Promise.all([
      computeStudentStats(db, studentId),
      db.all(
        `SELECT b.*,
                (SELECT COUNT(*) FROM reading_logs l WHERE l.book_id = b.id) AS log_count,
                (SELECT MIN(l.log_date) FROM reading_logs l WHERE l.book_id = b.id) AS first_log_date,
                (SELECT MAX(l.log_date) FROM reading_logs l WHERE l.book_id = b.id) AS last_log_date
         FROM books b
         WHERE b.user_id = ?
         ORDER BY CASE b.status WHEN 'finished' THEN 0 WHEN 'reading' THEN 1 ELSE 2 END, b.updated_at DESC, b.id DESC`,
        studentId
      ),
      db.all(
        `SELECT l.*, b.title AS book_title, b.author AS book_author, b.total_pages AS book_total_pages, b.cover_image AS book_cover_image
         FROM reading_logs l
         JOIN books b ON b.id = l.book_id
         WHERE l.user_id = ?
         ORDER BY l.log_date DESC, l.id DESC`,
        studentId
      ),
    ]);

    return res.json({ student, stats, books, logs });
  });

  // Record a collective Teacher Storytelling / Read Aloud session
  router.post('/sessions', async (req, res) => {
    const {
      session_date,
      activity_type = 'storytelling',
      book_title = '',
      book_author = '',
      total_pages = 32,
      cover_image = '',
      activity_photo = '',
      cover_color = '#1F4D3A',
      notes = '',
      student_ids = [],
    } = req.body || {};

    const cleanTitle = String(book_title).trim();
    if (!cleanTitle || cleanTitle.length > 140) {
      return res.status(400).json({ error: 'Book title is required.' });
    }
    const cleanDate =
      typeof session_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(session_date)
        ? session_date
        : todayISO();
    const cleanType = ALLOWED_SESSION_TYPES.has(activity_type) ? activity_type : 'storytelling';
    const cleanNotes = String(notes || '').trim().slice(0, 1000);
    const pagesNum = Math.max(1, Math.min(2000, Number.parseInt(total_pages, 10) || 32));
    const safeCover = validateOptionalCover(cover_image);
    const safeActivityPhoto = validateOptionalCover(activity_photo);
    const safeColor = COVER_COLORS.includes(cover_color) ? cover_color : '#1F4D3A';
    const gradeClass = req.user.grade_class || '1 Bintang';

    const classStudents = await db.all(
      `SELECT id FROM users WHERE role = 'student' AND LOWER(grade_class) = LOWER(?)`,
      gradeClass
    );
    const allowedIds = new Set(classStudents.map((s) => s.id));
    const selectedIds = Array.isArray(student_ids)
      ? student_ids.map((id) => Number(id)).filter((id) => allowedIds.has(id))
      : [];

    if (selectedIds.length === 0) {
      return res.status(400).json({ error: 'Please select at least one attending student.' });
    }

    const sessRes = await db.run(
      `INSERT INTO classroom_sessions (
         teacher_id, grade_class, session_date, activity_type, book_title, book_author,
         cover_color, cover_image, activity_photo, notes, present_count
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      req.user.id,
      gradeClass,
      cleanDate,
      cleanType,
      cleanTitle,
      String(book_author || '').trim(),
      safeColor,
      safeCover,
      safeActivityPhoto,
      cleanNotes,
      selectedIds.length
    );

    const reflectionText =
      cleanNotes ||
      `Selasa Literasi (Storytelling / Read Aloud Guru): "${cleanTitle}"`;

    for (const sid of selectedIds) {
      const book = await findOrCreateStudentBook(sid, {
        title: cleanTitle,
        author: book_author,
        total_pages: pagesNum,
        cover_image: safeCover,
        cover_color: safeColor,
      });

      const pageFrom = book.current_page;
      const pageTo = book.total_pages;
      const pagesRead = Math.max(1, pageTo - pageFrom);

      await db.run(
        `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, logged_by, activity_mode, mood_reaction)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Club Discussion Idea', ?, ?, '🤩')`,
        sid,
        book.id,
        cleanDate,
        pageFrom,
        pageTo,
        pagesRead,
        reflectionText,
        req.user.id,
        cleanType
      );

      await db.run(
        `UPDATE books SET current_page = ?, status = 'finished', finished_at = COALESCE(finished_at, ?), updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        pageTo,
        cleanDate,
        book.id
      );
    }

    const session = await db.get(
      'SELECT * FROM classroom_sessions WHERE id = ?',
      sessRes.lastInsertRowid
    );
    await recordActivity(db, {
      user: {
        id: req.user.id,
        full_name: req.user.full_name,
        role: 'teacher',
        grade_class: gradeClass,
      },
      eventType: 'selasa_literasi',
      targetId: Number(sessRes.lastInsertRowid) || null,
      targetTitle: cleanTitle,
      messageId: `${req.user.full_name} kelas ${gradeClass} baru saja melakukan Selasa Literasi — "${cleanTitle}"`,
      messageEn: `${req.user.full_name} (Class ${gradeClass}) just ran Selasa Literasi — "${cleanTitle}"`,
    });
    return res.status(201).json({ session, logged_students: selectedIds.length });
  });

  // Record a student's independent reading ("Baca Buku Bersama") — supports camera cover photo, pages read, student-chosen mood, and multiple books per day
  router.patch('/sessions/:id', async (req, res) => {
    const sessionId = Number.parseInt(req.params.id, 10);
    const existing = await db.get(
      'SELECT * FROM classroom_sessions WHERE id = ? AND teacher_id = ?',
      sessionId,
      req.user.id
    );
    if (!existing) {
      return res.status(404).json({ error: 'Literacy session not found.' });
    }

    const body = req.body || {};
    const nextTitle =
      body.book_title !== undefined ? String(body.book_title || '').trim() : existing.book_title;
    if (!nextTitle) {
      return res.status(400).json({ error: 'Book or story title is required.' });
    }
    const nextAuthor =
      body.book_author !== undefined
        ? String(body.book_author || '').trim().slice(0, 120)
        : existing.book_author || '';
    const nextDate =
      body.session_date !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(body.session_date).trim())
        ? String(body.session_date).trim()
        : existing.session_date;
    const nextType =
      body.activity_type === 'storytelling' || body.activity_type === 'read_together'
        ? body.activity_type
        : existing.activity_type;
    const parsedPresent = Number.parseInt(body.present_count, 10);
    const nextPresent =
      body.present_count !== undefined && Number.isFinite(parsedPresent)
        ? Math.max(0, parsedPresent)
        : existing.present_count;
    const nextNotes =
      body.notes !== undefined
        ? String(body.notes || '').trim().slice(0, 600)
        : existing.notes || '';
    const nextColor =
      body.cover_color !== undefined && /^#[0-9a-fA-F]{6}$/.test(String(body.cover_color).trim())
        ? String(body.cover_color).trim()
        : existing.cover_color || '#1F4D3A';

    let nextCoverImage = existing.cover_image || '';
    if (body.cover_image !== undefined) {
      if (body.cover_image === '' || body.cover_image === null) {
        nextCoverImage = '';
      } else {
        const covCheck = validateImageDataUrl(body.cover_image);
        if (covCheck.error) {
          return res.status(400).json({ error: covCheck.error });
        }
        nextCoverImage = covCheck.provided ? covCheck.value : existing.cover_image || '';
      }
    }

    let nextActivityPhoto = existing.activity_photo || '';
    if (body.activity_photo !== undefined) {
      if (body.activity_photo === '' || body.activity_photo === null) {
        nextActivityPhoto = '';
      } else {
        const actCheck = validateImageDataUrl(body.activity_photo);
        if (actCheck.error) {
          return res.status(400).json({ error: actCheck.error });
        }
        nextActivityPhoto = actCheck.provided ? actCheck.value : existing.activity_photo || '';
      }
    }

    await db.run(
      `UPDATE classroom_sessions
       SET session_date = ?, activity_type = ?, book_title = ?, book_author = ?,
           present_count = ?, notes = ?, cover_color = ?, cover_image = ?, activity_photo = ?
       WHERE id = ?`,
      nextDate,
      nextType,
      nextTitle,
      nextAuthor,
      nextPresent,
      nextNotes,
      nextColor,
      nextCoverImage,
      nextActivityPhoto,
      sessionId
    );

    const updated = await db.get('SELECT * FROM classroom_sessions WHERE id = ?', sessionId);
    res.json({ session: updated });
  });

  router.delete('/sessions/:id', async (req, res) => {
    const sessionId = Number.parseInt(req.params.id, 10);
    const existing = await db.get(
      'SELECT id FROM classroom_sessions WHERE id = ? AND teacher_id = ?',
      sessionId,
      req.user.id
    );
    if (!existing) {
      return res.status(404).json({ error: 'Literacy session not found.' });
    }
    await db.run('DELETE FROM classroom_sessions WHERE id = ?', sessionId);
    res.json({ ok: true });
  });

  router.post('/checkin', async (req, res) => {
    const {
      student_id,
      cart_book_id,
      book_title = '',
      book_author = '',
      total_pages = 32,
      pages_read,
      cover_image = '',
      cover_color = '#1F4D3A',
      finished = false,
      mood_reaction = '😊',
      note = '',
      log_date,
    } = req.body || {};

    const gradeClass = req.user.grade_class || '1 Bintang';
    const student = await db.get(
      `SELECT id, full_name FROM users WHERE id = ? AND role = 'student' AND LOWER(grade_class) = LOWER(?)`,
      Number.parseInt(student_id, 10),
      gradeClass
    );
    if (!student) {
      return res.status(404).json({ error: 'Student not found in your class.' });
    }

    let bookMeta = {
      title: String(book_title).trim(),
      author: String(book_author || '').trim(),
      genre: 'Cerita Anak',
      total_pages: Math.max(1, Number.parseInt(total_pages, 10) || 32),
      cover_image: validateOptionalCover(cover_image),
      cover_color,
      book_source: cart_book_id ? 'school_library' : 'personal',
    };

    if (cart_book_id) {
      const cb = await db.get('SELECT * FROM cart_books WHERE id = ?', Number(cart_book_id));
      if (cb) {
        bookMeta = {
          title: cb.title,
          author: cb.author,
          genre: cb.genre,
          total_pages: cb.total_pages,
          cover_image: bookMeta.cover_image || cb.cover_image,
          cover_color: cb.cover_color,
          book_source: 'school_library',
        };
      }
    }

    if (!bookMeta.title) {
      return res.status(400).json({ error: 'Please choose a book from the cart or enter a title.' });
    }

    const cleanDate =
      typeof log_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(log_date)
        ? log_date
        : todayISO();
    const cleanMood = ALLOWED_MOODS.has(mood_reaction) ? mood_reaction : '😊';

    const book = await findOrCreateStudentBook(student.id, bookMeta);
    const pageFrom = book.current_page;
    const isFinished = Boolean(finished);

    const parsedPagesRead =
      pages_read !== undefined && pages_read !== null && pages_read !== ''
        ? Math.max(1, Number.parseInt(pages_read, 10) || 1)
        : null;

    let pageTo;
    let actualPagesRead;
    let nextTotalPages = book.total_pages;

    if (parsedPagesRead !== null) {
      actualPagesRead = parsedPagesRead;
      pageTo = pageFrom + actualPagesRead;
      if (pageTo > nextTotalPages) {
        nextTotalPages = pageTo;
      }
    } else if (isFinished) {
      pageTo = nextTotalPages;
      actualPagesRead = Math.max(1, pageTo - pageFrom);
    } else {
      actualPagesRead = Math.max(1, Math.min(15, nextTotalPages - pageFrom || 10));
      pageTo = Math.min(nextTotalPages, pageFrom + actualPagesRead);
    }

    const statusAfter = isFinished || pageTo >= nextTotalPages ? 'finished' : 'reading';

    const reflection =
      String(note || '').trim() ||
      `Baca Buku Bersama: Membaca "${book.title}" (${actualPagesRead} halaman)`;

    const logRes = await db.run(
      `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, logged_by, activity_mode, mood_reaction)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'cart_checkin', ?)`,
      student.id,
      book.id,
      cleanDate,
      pageFrom,
      pageTo,
      actualPagesRead,
      reflection,
      statusAfter === 'finished' ? 'Book Finished' : 'Reflection',
      req.user.id,
      cleanMood
    );

    await db.run(
      `UPDATE books
       SET total_pages = ?, current_page = ?, status = ?,
           finished_at = CASE WHEN ? = 'finished' THEN COALESCE(finished_at, ?) ELSE finished_at END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      nextTotalPages,
      pageTo,
      statusAfter,
      statusAfter,
      cleanDate,
      book.id
    );

    const log = await db.get('SELECT * FROM reading_logs WHERE id = ?', logRes.lastInsertRowid);
    await recordActivity(db, {
      user: {
        id: req.user.id,
        full_name: req.user.full_name,
        role: 'teacher',
        grade_class: req.user.grade_class || student.grade_class,
      },
      eventType: 'teacher_checkin',
      targetId: Number(student.id) || null,
      targetTitle: book.title,
      messageId: `${req.user.full_name} kelas ${req.user.grade_class || student.grade_class} mencatat bacaan ${student.full_name} ("${book.title}")`,
      messageEn: `${req.user.full_name} (Class ${req.user.grade_class || student.grade_class}) logged reading for ${student.full_name} ("${book.title}")`,
    });
    return res.status(201).json({ log });
  });

  return router;
}

module.exports = { createTeacherRoutes };
