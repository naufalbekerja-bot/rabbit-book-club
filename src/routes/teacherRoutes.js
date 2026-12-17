const express = require('express');
const crypto = require('node:crypto');
const { hashPassword } = require('../auth');
const { AVATAR_COLORS, todayISO, validateImageDataUrl, recordActivity, canSeeDemoData, attachSocialToPosts, ensureClassParentLink } = require('../db');
const { computeStudentStats, computeStatsForUsers, getUserMedalsMap, POINT_RULES } = require('../stats');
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

  async function ensureClassCart(gradeClass, isDemo = 0) {
    const demoFlag = isDemo ? 1 : 0;
    let cart = await db.get(
      'SELECT * FROM book_carts WHERE LOWER(assigned_class) = LOWER(?) AND COALESCE(is_demo, 0) = ? ORDER BY id ASC LIMIT 1',
      gradeClass,
      demoFlag
    );
    if (!cart) {
      const res = await db.run(
        `INSERT INTO book_carts (name, assigned_class, notes, is_demo) VALUES (?, ?, ?, ?)`,
        `Gerobak Kelas ${gradeClass}`,
        gradeClass,
        `Gerobak buku untuk kegiatan Selasa Literasi kelas ${gradeClass}`,
        demoFlag
      );
      cart = await db.get('SELECT * FROM book_carts WHERE id = ?', res.lastInsertRowid);
    }
    return cart;
  }

  function parseAttendeeIdsRaw(raw) {
    if (Array.isArray(raw)) {
      return raw.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0);
    }
    const str = String(raw || '').trim();
    if (!str) return null;
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        return parsed.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0);
      }
    } catch {
      // ignore malformed json
    }
    return null;
  }

  async function resolveSessionAttendeeIds(sess) {
    const parsed = parseAttendeeIdsRaw(sess.attendee_ids);
    if (parsed !== null) return parsed;
    const linked = await db.all(
      'SELECT DISTINCT user_id FROM reading_logs WHERE session_id = ? ORDER BY user_id ASC',
      sess.id
    );
    if (linked.length > 0) {
      return linked.map((r) => Number(r.user_id));
    }
    const fallback = await db.all(
      `SELECT DISTINCT rl.user_id
       FROM reading_logs rl
       JOIN books b ON b.id = rl.book_id
       WHERE rl.logged_by = ?
         AND rl.log_date = ?
         AND rl.activity_mode = ?
         AND LOWER(TRIM(b.title)) = LOWER(TRIM(?))
       ORDER BY rl.user_id ASC`,
      sess.teacher_id,
      sess.session_date,
      sess.activity_type || 'storytelling',
      sess.book_title || ''
    );
    return fallback.map((r) => Number(r.user_id));
  }

  async function removeStudentSessionLogs(studentId, prevSession) {
    const bySession = await db.all(
      'SELECT id, book_id FROM reading_logs WHERE session_id = ? AND user_id = ?',
      prevSession.id,
      studentId
    );
    let targetLogs = bySession;
    if (targetLogs.length === 0) {
      targetLogs = await db.all(
        `SELECT rl.id, rl.book_id
         FROM reading_logs rl
         JOIN books b ON b.id = rl.book_id
         WHERE rl.user_id = ?
           AND rl.logged_by = ?
           AND rl.log_date = ?
           AND rl.activity_mode = ?
           AND LOWER(TRIM(b.title)) = LOWER(TRIM(?))`,
        studentId,
        prevSession.teacher_id,
        prevSession.session_date,
        prevSession.activity_type || 'storytelling',
        prevSession.book_title || ''
      );
    }
    const affectedBookIds = Array.from(new Set(targetLogs.map((l) => Number(l.book_id))));
    for (const lg of targetLogs) {
      await db.run('DELETE FROM reading_logs WHERE id = ?', lg.id);
    }
    for (const bid of affectedBookIds) {
      const rem = await db.get(
        'SELECT COUNT(*) AS cnt, COALESCE(MAX(page_to), 0) AS max_page FROM reading_logs WHERE book_id = ?',
        bid
      );
      if (!rem || Number(rem.cnt) === 0) {
        await db.run('DELETE FROM books WHERE id = ?', bid);
      } else {
        const bk = await db.get('SELECT id, total_pages FROM books WHERE id = ?', bid);
        if (bk) {
          const maxP = Math.min(bk.total_pages, Number(rem.max_page) || 0);
          await db.run(
            `UPDATE books SET current_page = ?, status = ?, finished_at = CASE WHEN ? = 'finished' THEN finished_at ELSE NULL END, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
            maxP,
            maxP >= bk.total_pages ? 'finished' : 'reading',
            maxP >= bk.total_pages ? 'finished' : 'reading',
            bid
          );
        }
      }
    }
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

    const cart = await ensureClassCart(gradeClass, req.user.is_demo);
    const cartBooks = await db.all(
      'SELECT * FROM cart_books WHERE cart_id = ? ORDER BY id DESC',
      cart.id
    );

    const rawSessions = await db.all(
      `SELECT s.*, 'teacher_session' AS feed_type
       FROM classroom_sessions s
       LEFT JOIN users t ON t.id = s.teacher_id
       WHERE LOWER(s.grade_class) = LOWER(?) ${showDemo ? '' : 'AND COALESCE(t.is_demo, 0) = 0'}
       ORDER BY s.session_date DESC, s.id DESC
       LIMIT 30`,
      gradeClass
    );
    const sessions = await Promise.all(
      rawSessions.map(async (s) => ({
        ...s,
        attendee_ids: await resolveSessionAttendeeIds(s),
      }))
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

    const [elemBoard, teacherBoard, libraryVisits, classTargetRow, parentLink, parentReports] = await Promise.all([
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
      ensureClassParentLink(db, gradeClass, req.user.is_demo),
      db.all(
        `SELECT l.*,
                u.full_name AS student_name,
                u.grade_class AS student_class,
                u.avatar_color AS student_color,
                b.title AS book_title,
                b.author AS book_author,
                b.total_pages AS book_total_pages,
                b.current_page AS book_current_page,
                b.status AS book_status,
                b.cover_color AS book_cover_color,
                b.cover_image AS book_cover_image,
                b.finished_at AS book_finished_at
         FROM reading_logs l
         JOIN users u ON u.id = l.user_id
         JOIN books b ON b.id = l.book_id
         WHERE u.role = 'student'
           AND LOWER(TRIM(u.grade_class)) = LOWER(TRIM(?))
           AND COALESCE(u.is_demo, 0) = ?
           AND l.activity_mode = 'parent_report'
         ORDER BY l.log_date DESC, l.id DESC
         LIMIT 100`,
        gradeClass,
        Number(req.user.is_demo) === 1 ? 1 : 0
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
      parent_link: parentLink
        ? {
            grade_class: parentLink.grade_class,
            token: parentLink.token,
            is_active: Number(parentLink.is_active) !== 0,
            url_path: `/lapor/${parentLink.token}`,
          }
        : null,
      parent_reports: parentReports.map((pr) => {
        const hasRefl = Boolean(pr.reflection && !String(pr.reflection).startsWith('Laporan Orang Tua ('));
        const pts =
          (Number(pr.pages_read) || 0) * POINT_RULES.page +
          (pr.book_status === 'finished' ? POINT_RULES.book_finished : 0) +
          (hasRefl ? POINT_RULES.reflection : 0);
        return { ...pr, estimated_points: pts };
      }),
    });
  });

  // Reset unique parent QR link for this teacher's class (old link becomes inactive immediately)
  router.post('/parent-link/reset', async (req, res) => {
    const gradeClass = String(req.user.grade_class || '1 Bintang').trim();
    const link = await ensureClassParentLink(db, gradeClass, req.user.is_demo, { reset: true });
    return res.json({
      parent_link: link
        ? {
            grade_class: link.grade_class,
            token: link.token,
            is_active: Number(link.is_active) !== 0,
            url_path: `/lapor/${link.token}`,
          }
        : null,
    });
  });

  // Teacher edits a parent-submitted reading log (fix typos / pages / finished status)
  router.patch('/parent-reports/:logId', async (req, res) => {
    const logId = Number.parseInt(req.params.logId, 10);
    const gradeClass = String(req.user.grade_class || '1 Bintang').trim();
    const demoFlag = Number(req.user.is_demo) === 1 ? 1 : 0;
    const existing = await db.get(
      `SELECT l.*, b.title AS book_title, b.total_pages AS book_total_pages, b.status AS book_status
       FROM reading_logs l
       JOIN users u ON u.id = l.user_id
       JOIN books b ON b.id = l.book_id
       WHERE l.id = ?
         AND l.activity_mode = 'parent_report'
         AND LOWER(TRIM(u.grade_class)) = LOWER(TRIM(?))
         AND COALESCE(u.is_demo, 0) = ?`,
      logId,
      gradeClass,
      demoFlag
    );
    if (!existing) {
      return res.status(404).json({ error: 'Parent reading report not found in your class.' });
    }

    const body = req.body || {};
    const nextTitle =
      body.book_title !== undefined ? String(body.book_title || '').trim().slice(0, 140) : existing.book_title;
    if (!nextTitle) {
      return res.status(400).json({ error: 'Book title is required.' });
    }
    const nextPages =
      body.pages_read !== undefined ? Number.parseInt(body.pages_read, 10) : Number(existing.pages_read) || 1;
    if (!Number.isInteger(nextPages) || nextPages < 1 || nextPages > 2000) {
      return res.status(400).json({ error: 'Pages read must be between 1 and 2000.' });
    }
    const nextReflection =
      body.reflection !== undefined
        ? String(body.reflection || '').trim().slice(0, 600)
        : existing.reflection || '';
    const markFinished =
      body.finished !== undefined ? Boolean(body.finished) : existing.book_status === 'finished';

    const pageTo = Number(existing.page_from || 0) + nextPages;
    await db.run(
      `UPDATE reading_logs
       SET page_to = ?, pages_read = ?, reflection = ?, tag = ?
       WHERE id = ?`,
      pageTo,
      nextPages,
      nextReflection,
      markFinished ? 'Book Finished' : 'Reflection',
      logId
    );

    const maxLog = await db.get(
      'SELECT COALESCE(MAX(page_to), 0) AS max_page FROM reading_logs WHERE book_id = ?',
      existing.book_id
    );
    const nextBookPage = Math.max(pageTo, Number(maxLog?.max_page) || 0);
    const nextTotalPages = Math.max(Number(existing.book_total_pages) || nextBookPage, nextBookPage);
    const nextStatus = markFinished || nextBookPage >= nextTotalPages ? 'finished' : 'reading';
    await db.run(
      `UPDATE books
       SET title = ?,
           total_pages = ?,
           current_page = ?,
           status = ?,
           finished_at = CASE WHEN ? = 'finished' THEN COALESCE(finished_at, ?) ELSE NULL END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      nextTitle,
      markFinished ? nextBookPage : nextTotalPages,
      nextBookPage,
      nextStatus,
      nextStatus,
      existing.log_date,
      existing.book_id
    );

    const updated = await db.get('SELECT * FROM reading_logs WHERE id = ?', logId);
    return res.json({ report: updated });
  });

  // Teacher deletes an erroneous parent-submitted reading log and cleanly recalculates book progress
  router.delete('/parent-reports/:logId', async (req, res) => {
    const logId = Number.parseInt(req.params.logId, 10);
    const gradeClass = String(req.user.grade_class || '1 Bintang').trim();
    const demoFlag = Number(req.user.is_demo) === 1 ? 1 : 0;
    const existing = await db.get(
      `SELECT l.id, l.book_id
       FROM reading_logs l
       JOIN users u ON u.id = l.user_id
       WHERE l.id = ?
         AND l.activity_mode = 'parent_report'
         AND LOWER(TRIM(u.grade_class)) = LOWER(TRIM(?))
         AND COALESCE(u.is_demo, 0) = ?`,
      logId,
      gradeClass,
      demoFlag
    );
    if (!existing) {
      return res.status(404).json({ error: 'Parent reading report not found in your class.' });
    }

    await db.run('DELETE FROM reading_logs WHERE id = ?', logId);
    const rem = await db.get(
      'SELECT COUNT(*) AS cnt, COALESCE(MAX(page_to), 0) AS max_page FROM reading_logs WHERE book_id = ?',
      existing.book_id
    );
    if (!rem || Number(rem.cnt) === 0) {
      await db.run('DELETE FROM books WHERE id = ?', existing.book_id);
    } else {
      const bk = await db.get('SELECT id, total_pages FROM books WHERE id = ?', existing.book_id);
      if (bk) {
        const nextPage = Math.min(bk.total_pages, Number(rem.max_page) || 0);
        const nextStatus = nextPage >= bk.total_pages ? 'finished' : 'reading';
        await db.run(
          `UPDATE books SET current_page = ?, status = ?, finished_at = CASE WHEN ? = 'finished' THEN finished_at ELSE NULL END, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          nextPage,
          nextStatus,
          nextStatus,
          bk.id
        );
      }
    }
    return res.json({ ok: true });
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
         cover_color, cover_image, activity_photo, notes, present_count, attendee_ids
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      selectedIds.length,
      JSON.stringify(selectedIds)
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
        `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, logged_by, activity_mode, mood_reaction, session_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Club Discussion Idea', ?, ?, '🤩', ?)`,
        sid,
        book.id,
        cleanDate,
        pageFrom,
        pageTo,
        pagesRead,
        reflectionText,
        req.user.id,
        cleanType,
        sessRes.lastInsertRowid
      );

      await db.run(
        `UPDATE books SET current_page = ?, status = 'finished', finished_at = COALESCE(finished_at, ?), updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        pageTo,
        cleanDate,
        book.id
      );
    }

    const sessionRow = await db.get(
      'SELECT * FROM classroom_sessions WHERE id = ?',
      sessRes.lastInsertRowid
    );
    const session = sessionRow ? { ...sessionRow, attendee_ids: selectedIds } : null;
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
    let nextPresent =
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

    let nextAttendeeIdsJson = existing.attendee_ids || '';
    let resolvedAttendeeIds = null;

    if (Array.isArray(body.student_ids)) {
      const classStudents = await db.all(
        `SELECT id FROM users WHERE role = 'student' AND LOWER(grade_class) = LOWER(?)`,
        existing.grade_class
      );
      const allowedSet = new Set(classStudents.map((s) => Number(s.id)));
      const selectedIds = Array.from(
        new Set(body.student_ids.map((id) => Number(id)).filter((id) => allowedSet.has(id)))
      );
      if (selectedIds.length === 0) {
        return res.status(400).json({ error: 'Please select at least one attending student.' });
      }

      const prevIds = await resolveSessionAttendeeIds(existing);
      const prevSet = new Set(prevIds);
      const nextSet = new Set(selectedIds);
      const removedIds = prevIds.filter((id) => !nextSet.has(id));
      const addedIds = selectedIds.filter((id) => !prevSet.has(id));
      const keptIds = selectedIds.filter((id) => prevSet.has(id));

      for (const sid of removedIds) {
        await removeStudentSessionLogs(sid, existing);
      }

      const reflectionText =
        nextNotes || `Selasa Literasi (Storytelling / Read Aloud Guru): "${nextTitle}"`;
      for (const sid of addedIds) {
        const book = await findOrCreateStudentBook(sid, {
          title: nextTitle,
          author: nextAuthor,
          total_pages: 32,
          cover_image: nextCoverImage,
          cover_color: nextColor,
        });
        const pageFrom = book.current_page;
        const pageTo = book.total_pages;
        const pagesRead = Math.max(1, pageTo - pageFrom);
        await db.run(
          `INSERT INTO reading_logs (user_id, book_id, log_date, page_from, page_to, pages_read, reflection, tag, logged_by, activity_mode, mood_reaction, session_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'Club Discussion Idea', ?, ?, '🤩', ?)`,
          sid,
          book.id,
          nextDate,
          pageFrom,
          pageTo,
          pagesRead,
          reflectionText,
          req.user.id,
          nextType,
          sessionId
        );
        await db.run(
          `UPDATE books SET current_page = ?, status = 'finished', finished_at = COALESCE(finished_at, ?), updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          pageTo,
          nextDate,
          book.id
        );
      }

      if (nextDate !== existing.session_date) {
        for (const sid of keptIds) {
          await db.run(
            'UPDATE reading_logs SET log_date = ? WHERE session_id = ? AND user_id = ?',
            nextDate,
            sessionId,
            sid
          );
        }
      }

      nextPresent = selectedIds.length;
      nextAttendeeIdsJson = JSON.stringify(selectedIds);
      resolvedAttendeeIds = selectedIds;
    }

    await db.run(
      `UPDATE classroom_sessions
       SET session_date = ?, activity_type = ?, book_title = ?, book_author = ?,
           present_count = ?, attendee_ids = ?, notes = ?, cover_color = ?, cover_image = ?, activity_photo = ?
       WHERE id = ?`,
      nextDate,
      nextType,
      nextTitle,
      nextAuthor,
      nextPresent,
      nextAttendeeIdsJson,
      nextNotes,
      nextColor,
      nextCoverImage,
      nextActivityPhoto,
      sessionId
    );

    const updatedRow = await db.get('SELECT * FROM classroom_sessions WHERE id = ?', sessionId);
    const updated = updatedRow
      ? {
          ...updatedRow,
          attendee_ids:
            resolvedAttendeeIds !== null
              ? resolvedAttendeeIds
              : await resolveSessionAttendeeIds(updatedRow),
        }
      : null;
    res.json({ session: updated });
  });

  router.delete('/sessions/:id', async (req, res) => {
    const sessionId = Number.parseInt(req.params.id, 10);
    const existing = await db.get(
      'SELECT * FROM classroom_sessions WHERE id = ? AND teacher_id = ?',
      sessionId,
      req.user.id
    );
    if (!existing) {
      return res.status(404).json({ error: 'Literacy session not found.' });
    }
    const prevIds = await resolveSessionAttendeeIds(existing);
    for (const sid of prevIds) {
      await removeStudentSessionLogs(sid, existing);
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

    const [log, updatedBook, studentFull, stuStats, stuBooks, stuLogs] = await Promise.all([
      db.get('SELECT * FROM reading_logs WHERE id = ?', logRes.lastInsertRowid),
      db.get(
        `SELECT b.*,
                (SELECT COUNT(*) FROM reading_logs l WHERE l.book_id = b.id) AS log_count,
                (SELECT MIN(l.log_date) FROM reading_logs l WHERE l.book_id = b.id) AS first_log_date,
                (SELECT MAX(l.log_date) FROM reading_logs l WHERE l.book_id = b.id) AS last_log_date
         FROM books b WHERE b.id = ?`,
        book.id
      ),
      db.get('SELECT id, username, full_name, grade_class, avatar_color FROM users WHERE id = ?', student.id),
      computeStudentStats(db, student.id),
      db.all('SELECT * FROM books WHERE user_id = ? ORDER BY updated_at DESC, id DESC', student.id),
      db.all(
        `SELECT l.*, b.title AS book_title, b.author AS book_author, b.total_pages AS book_total_pages, b.cover_image AS book_cover_image
         FROM reading_logs l
         JOIN books b ON b.id = l.book_id
         WHERE l.user_id = ?
         ORDER BY l.log_date DESC, l.id DESC`,
        student.id
      ),
    ]);
    await recordActivity(db, {
      user: {
        id: req.user.id,
        full_name: req.user.full_name,
        role: 'teacher',
        grade_class: req.user.grade_class || studentFull.grade_class,
      },
      eventType: 'teacher_checkin',
      targetId: Number(student.id) || null,
      targetTitle: book.title,
      messageId: `${req.user.full_name} kelas ${req.user.grade_class || studentFull.grade_class} mencatat bacaan ${student.full_name} ("${book.title}")`,
      messageEn: `${req.user.full_name} (Class ${req.user.grade_class || studentFull.grade_class}) logged reading for ${student.full_name} ("${book.title}")`,
    });
    return res.status(201).json({
      log,
      book: updatedBook,
      student: studentFull,
      stats: stuStats,
      books: stuBooks,
      logs: stuLogs,
    });
  });

  return router;
}

module.exports = { createTeacherRoutes };
