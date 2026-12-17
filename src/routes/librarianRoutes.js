const express = require('express');
const crypto = require('node:crypto');
const ExcelJS = require('exceljs');
const { hashPassword } = require('../auth');
const { AVATAR_COLORS, getSetting, setSetting, ensureDemoDataset, todayISO, validateImageDataUrl, recordActivity, attachSocialToPosts, canSeeDemoData, ensureClassParentLink } = require('../db');
const { sendPushToUsers } = require('../pushService');
const { computeStudentStats, computeStatsForUsers, shiftDateISO, getUserMedalsMap } = require('../stats');
const { generateClubExcelBuffer } = require('../excelReport');
const {
  getSchoolLeaderboards,
  getElementaryClassLeaderboard,
  getAllClassesStudentRankings,
  getTeacherLeaderboards,
  removeMemberFromClan,
  getTeacherClassSet,
  isElementaryClass,
  classifySchoolUnit,
} = require('../gamification');

const ALLOWED_REACTIONS = new Set(['', '👏', '⭐', '💡', '📖', '🎉']);
const ALLOWED_MOODS = new Set(['', '😍 5★', '😊 4★', '😐 3★', '😢 2★', '😞 1★', '🤩', '😊', '🤔', '👍']);
const COVER_COLORS = ['#1F4D3A', '#D96B27', '#2E6F95', '#7B4B94', '#B84A39', '#3A7D44', '#8C5E3C'];

function validateCartCover(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed) &&
    trimmed.length <= 700000
  ) {
    return trimmed;
  }
  return '';
}

function csvCell(value) {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function createLibrarianRoutes(db, authMiddleware) {
  const router = express.Router();
  router.use(authMiddleware.requireRole('librarian'));

  router.get('/overview', async (req, res) => {
    const today = todayISO();
    const weekStart = shiftDateISO(today, -6);
    const period = req.query.period || 'month';
    const showDemo = canSeeDemoData(req.user);

    const [students, teacherClassSet, allClanMembers] = await Promise.all([
      db.all(
        `SELECT id, username, email, full_name, grade_class, avatar_color, avatar_image, created_at
         FROM users
         WHERE role = 'student' ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}
         ORDER BY LOWER(full_name) ASC`
      ),
      getTeacherClassSet(db, req.user),
      db.all(
        `SELECT cm.clan_id, cm.role AS clan_role, cm.joined_at,
                c.name AS clan_name, c.badge_color AS clan_badge_color,
                u.id AS user_id, u.full_name, u.username, u.grade_class, u.avatar_color, u.avatar_image
         FROM clan_members cm
         JOIN clans c ON c.id = cm.clan_id
         JOIN users u ON u.id = cm.user_id
         ${showDemo ? '' : 'WHERE COALESCE(u.is_demo, 0) = 0 AND COALESCE(c.is_demo, 0) = 0'}
         ORDER BY CASE cm.role WHEN 'leader' THEN 0 ELSE 1 END, cm.joined_at ASC, u.full_name ASC`
      ),
    ]);

    const clanInfoByStudent = new Map();
    const membersByClan = new Map();
    for (const m of allClanMembers) {
      const cid = Number(m.clan_id);
      if (!membersByClan.has(cid)) membersByClan.set(cid, []);
      membersByClan.get(cid).push(m);
      clanInfoByStudent.set(Number(m.user_id), {
        clan_id: cid,
        clan_name: m.clan_name,
        clan_badge_color: m.clan_badge_color,
        clan_role: m.clan_role,
      });
    }

    let activeThisWeek = 0;
    let totalPagesLogged = 0;
    let pagesThisWeek = 0;
    let booksReading = 0;
    let booksFinished = 0;
    let logsThisWeek = 0;

    const classSet = new Set();

    // Batch-load stats + current book for ALL students in a few grouped queries (instead of ~6 queries per student)
    const studentIds = students.map((s) => s.id);
    const [statsMap, currentBookRows] = await Promise.all([
      computeStatsForUsers(db, studentIds),
      studentIds.length
        ? db.all(
            `SELECT user_id, id, title, author, total_pages, current_page, status, cover_color, cover_image, updated_at
             FROM books
             WHERE user_id IN (${studentIds.map(() => '?').join(',')})
             ORDER BY user_id ASC, CASE status WHEN 'reading' THEN 0 WHEN 'finished' THEN 1 ELSE 2 END, updated_at DESC, id DESC`,
            ...studentIds
          )
        : Promise.resolve([]),
    ]);
    const currentBookByUser = new Map();
    for (const bk of currentBookRows) {
      const uid = Number(bk.user_id);
      if (!currentBookByUser.has(uid)) {
        const { user_id: _omit, ...bookFields } = bk;
        currentBookByUser.set(uid, bookFields);
      }
    }

    const roster = await Promise.all(
      students.map(async (student) => {
        if (student.grade_class) classSet.add(student.grade_class);
        const stats = statsMap.get(Number(student.id));
        const currentBook = currentBookByUser.get(Number(student.id)) || null;

        if (stats.logs_this_week > 0) activeThisWeek++;
        totalPagesLogged += stats.total_pages_logged;
        pagesThisWeek += stats.pages_this_week;
        booksReading += stats.books_reading;
        booksFinished += stats.books_finished;
        logsThisWeek += stats.logs_this_week;

        const isElem = isElementaryClass(student.grade_class, teacherClassSet);
        const schoolUnit = classifySchoolUnit(student.grade_class, teacherClassSet);
        const cInfo = clanInfoByStudent.get(Number(student.id)) || null;

        return {
          ...student,
          is_elementary: isElem,
          school_unit: schoolUnit,
          clan_id: cInfo ? cInfo.clan_id : null,
          clan_name: cInfo ? cInfo.clan_name : null,
          clan_badge_color: cInfo ? cInfo.clan_badge_color : null,
          medal: stats.medal || null,
          stats,
          current_book: currentBook || null,
        };
      })
    );

    const soloSecondaryStudents = roster
      .filter((st) => !st.is_elementary && !st.clan_id)
      .sort(
        (a, b) =>
          (b.stats.points || 0) - (a.stats.points || 0) ||
          (b.stats.total_pages_logged || 0) - (a.stats.total_pages_logged || 0) ||
          String(a.full_name).localeCompare(String(b.full_name))
      );

    const studentLogs = await db.all(
      `SELECT l.*,
              'student_log' AS feed_type,
              u.role AS student_role,
              u.full_name AS student_name, u.username AS student_username, u.grade_class AS student_class, u.avatar_color AS student_color, u.avatar_image AS student_avatar_image,
              b.title AS book_title, b.author AS book_author, b.total_pages AS book_total_pages, b.cover_color AS book_cover_color, b.cover_image AS book_cover_image, b.book_source AS book_source,
              p.full_name AS peer_comment_author, p.grade_class AS peer_comment_class
       FROM reading_logs l
       JOIN users u ON u.id = l.user_id
       JOIN books b ON b.id = l.book_id
       LEFT JOIN users p ON p.id = l.peer_comment_by
       WHERE u.role IN ('student', 'teacher') AND l.activity_mode != 'storytelling' ${showDemo ? '' : 'AND COALESCE(u.is_demo, 0) = 0'}
       ORDER BY l.log_date DESC, l.id DESC
       LIMIT 60`
    );

    const teacherSessions = await db.all(
      `SELECT s.*,
              'teacher_session' AS feed_type,
              s.session_date AS log_date,
              COALESCE(t.full_name, 'Guru Kelas') AS student_name,
              COALESCE(t.username, 'teacher') AS student_username,
              s.grade_class AS student_class,
              COALESCE(t.avatar_color, '#1F4D3A') AS student_color,
              s.cover_color AS book_cover_color,
              s.cover_image AS book_cover_image,
              'school_library' AS book_source,
              s.notes AS reflection,
              'Storytelling / Read Aloud' AS tag
       FROM classroom_sessions s
       LEFT JOIN users t ON t.id = s.teacher_id
       ${showDemo ? '' : 'WHERE COALESCE(t.is_demo, 0) = 0'}
       ORDER BY s.session_date DESC, s.id DESC
       LIMIT 30`
    );

    const medalsMap = await getUserMedalsMap(db);
    const mergedRecentLogs = [...studentLogs, ...teacherSessions]
      .sort((a, b) => String(b.log_date).localeCompare(String(a.log_date)) || b.id - a.id)
      .slice(0, 60)
      .map((l) => ({
        ...l,
        student_medal: l.feed_type === 'teacher_session'
          ? medalsMap.get(Number(l.teacher_id)) || null
          : medalsMap.get(Number(l.user_id)) || null,
      }));
    const recentLogs = await attachSocialToPosts(db, mergedRecentLogs, req.user);

    const [schoolRank, sdRank, classBreakdown, teacherRank] = await Promise.all([
      getSchoolLeaderboards(db, { period, limit: 10, viewerUser: req.user }),
      getElementaryClassLeaderboard(db, period, req.user),
      getAllClassesStudentRankings(db, period, req.user),
      getTeacherLeaderboards(db, period, req.user),
    ]);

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
      solo_secondary_students: soloSecondaryStudents,
      recent_logs: recentLogs,
      rankings: {
        period: schoolRank.period,
        school_top_books: schoolRank.top_by_books,
        school_top_pages: schoolRank.top_by_pages,
        school_top_points: schoolRank.top_by_points,
        clan_rankings: [],
        elementary_classes: sdRank.classes,
        elementary_by_grade: sdRank.by_grade || [],
        class_rankings: classBreakdown.classes,
        teacher_rankings: teacherRank.teachers,
      },
      clans: [],
    });
  });

  // Download editable Excel template for SD new students or shuffled class division
  router.get('/students/class-template.xlsx', async (req, res) => {
    const gradeFilter = String((req.query && req.query.grade) || 'new_sd').trim().toLowerCase();
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Rabbit - Perpustakaan Labschool Cibubur';

    if (gradeFilter === 'new_sd') {
      const ws = wb.addWorksheet('Pembagian Kelas Baru', {
        views: [{ state: 'frozen', ySplit: 1 }],
      });
      const headRow = ws.getRow(1);
      headRow.values = ['ID (Kosongkan jika baru)', 'Username (Opsional)', 'Nama Lengkap', 'Kelas Baru'];
      headRow.height = 24;
      headRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4D3A' } };
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      });
      const sampleRow = ws.getRow(2);
      sampleRow.values = ['CONTOH (hapus baris ini)', 'contoh.user', 'Ahmad Zaki', '1 Bintang'];
      sampleRow.eachCell((cell) => {
        cell.font = { italic: true, color: { argb: 'FF6B7280' }, size: 10.5 };
      });
      ws.columns = [
        { width: 24 },
        { width: 22 },
        { width: 32 },
        { width: 20 },
      ];
    } else {
      const showDemo = canSeeDemoData(req.user);
      const [teacherClassSet, allStudents] = await Promise.all([
        getTeacherClassSet(db, req.user),
        db.all(
          `SELECT id, username, full_name, grade_class
           FROM users
           WHERE role = 'student' ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}
           ORDER BY grade_class ASC, LOWER(full_name) ASC`
        ),
      ]);
      const filtered =
        gradeFilter === 'sd'
          ? allStudents.filter((s) => isElementaryClass(s.grade_class, teacherClassSet))
          : gradeFilter && gradeFilter !== 'all'
            ? allStudents.filter((s) => {
                const m = String(s.grade_class || '').trim().match(/^(\d{1,2})/);
                return m && m[1] === gradeFilter;
              })
            : allStudents;

      const ws = wb.addWorksheet('Pembagian Kelas Baru', {
        views: [{ state: 'frozen', ySplit: 1 }],
      });
      const headRow = ws.getRow(1);
      headRow.values = ['ID', 'Username', 'Nama Lengkap', 'Kelas Sekarang', 'Kelas Baru'];
      headRow.height = 24;
      headRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4D3A' } };
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      });

      filtered.forEach((st, idx) => {
        const r = ws.getRow(idx + 2);
        r.values = [st.id, st.username, st.full_name, st.grade_class, ''];
      });
      ws.columns = [
        { width: 10 },
        { width: 22 },
        { width: 30 },
        { width: 18 },
        { width: 20 },
      ];
    }

    const guide = wb.addWorksheet('Petunjuk');
    guide.getCell('A1').value = 'Petunjuk Pengisian Template Siswa SD (Rabbit)';
    guide.getCell('A1').font = { bold: true, size: 13, color: { argb: 'FF1F4D3A' } };
    guide.getCell('A3').value = '1. Untuk SISWA BARU: cukup isi kolom "Nama Lengkap" dan "Kelas Baru" (kosongkan ID & Username, sistem akan membuatkan akunnya otomatis).';
    guide.getCell('A4').value = '2. Untuk SISWA LAMA NAIK / PINDAH KELAS: pertahankan kolom ID/Username lalu isi kolom "Kelas Baru" (mis. 2 Singa, 2 Teluk, 3 Harimau).';
    guide.getCell('A5').value = '3. Baris dengan "Kelas Baru" kosong akan dilewati.';
    guide.getCell('A6').value = '4. Simpan file (.xlsx) lalu unggah kembali di Pengaturan Perpustakaan.';
    guide.columns = [{ width: 92 }];

    const buffer = await wb.xlsx.writeBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="rabbit-template-siswa-${gradeFilter || 'sd'}-${todayISO()}.xlsx"`
    );
    return res.send(Buffer.from(buffer));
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
    const existing = await db.get(
      `SELECT l.id, l.user_id, b.title AS book_title, u.role AS owner_role
       FROM reading_logs l
       JOIN books b ON b.id = l.book_id
       JOIN users u ON u.id = l.user_id
       WHERE l.id = ?`,
      logId
    );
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

    if ((cleanNote || cleanReaction) && Number(existing.user_id) !== Number(req.user.id)) {
      await sendPushToUsers(db, [existing.user_id], {
        title: 'Rabbit · Apresiasi Pustakawan',
        body: `Pustakawan memberi apresiasi ${cleanReaction || '⭐'} pada bacaan "${existing.book_title}"`,
        url: existing.owner_role === 'teacher' ? '/?tab=my-reading' : '/?tab=journal',
        tab: existing.owner_role === 'teacher' ? 'my-reading' : 'logs',
        event_type: 'book_review',
        tag: `rabbit-fb-${logId}`,
      });
    }

    const updated = await db.get('SELECT * FROM reading_logs WHERE id = ?', logId);
    return res.json({ log: updated });
  });

  // Librarian feedback on a teacher's Storytelling / Read Aloud session
  router.post('/sessions/:sessionId/feedback', async (req, res) => {
    const sessionId = Number.parseInt(req.params.sessionId, 10);
    const existing = await db.get(
      'SELECT id, teacher_id, book_title FROM classroom_sessions WHERE id = ?',
      sessionId
    );
    if (!existing) {
      return res.status(404).json({ error: 'Classroom session not found.' });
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
      `UPDATE classroom_sessions
       SET librarian_note = ?, librarian_reaction = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      cleanNote,
      cleanReaction,
      req.user.id,
      sessionId
    );

    if ((cleanNote || cleanReaction) && existing.teacher_id && Number(existing.teacher_id) !== Number(req.user.id)) {
      await sendPushToUsers(db, [existing.teacher_id], {
        title: 'Rabbit · Apresiasi Pustakawan',
        body: `Pustakawan mengapresiasi ${cleanReaction || '⭐'} sesi Selasa Literasi "${existing.book_title}"`,
        url: '/?tab=selasa',
        tab: 'selasa',
        event_type: 'selasa_literasi',
        tag: `rabbit-sfb-${sessionId}`,
      });
    }

    const updated = await db.get('SELECT * FROM classroom_sessions WHERE id = ?', sessionId);
    return res.json({ session: updated });
  });

  // Record a student's in-library reading visit (book, pages read, and student reaction)
  router.post('/library-reading', async (req, res) => {
    const {
      student_id,
      book_title = '',
      book_author = '',
      total_pages = 60,
      pages_read,
      finished = false,
      mood_reaction = '😊',
      note = '',
      log_date,
      cover_image = '',
      isbn = '',
    } = req.body || {};

    const student = await db.get(
      "SELECT id, full_name FROM users WHERE id = ? AND role = 'student'",
      Number.parseInt(student_id, 10)
    );
    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const cleanTitle = String(book_title).trim();
    if (!cleanTitle || cleanTitle.length > 140) {
      return res.status(400).json({ error: 'Book title is required (up to 140 characters).' });
    }

    const cleanDate =
      typeof log_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(log_date)
        ? log_date
        : todayISO();
    const cleanMood = ALLOWED_MOODS.has(mood_reaction) ? mood_reaction : '😊';
    const validCover = validateCartCover(cover_image);
    const cleanIsbn = String(isbn || '').replace(/[^0-9xX]/g, '').toUpperCase().slice(0, 13);

    let book = await db.get(
      'SELECT * FROM books WHERE user_id = ? AND LOWER(title) = LOWER(?) LIMIT 1',
      student.id,
      cleanTitle
    );

    if (!book) {
      const estPages = Math.max(1, Number.parseInt(total_pages, 10) || 60);
      const bRes = await db.run(
        `INSERT INTO books (user_id, title, author, genre, total_pages, current_page, status, cover_color, cover_image, book_source, isbn, started_at)
         VALUES (?, ?, ?, 'Perpustakaan', ?, 0, 'reading', ?, ?, 'school_library', ?, ?)`,
        student.id,
        cleanTitle,
        String(book_author || '').trim(),
        estPages,
        COVER_COLORS[Math.floor(Math.random() * COVER_COLORS.length)],
        validCover,
        cleanIsbn,
        cleanDate
      );
      book = await db.get('SELECT * FROM books WHERE id = ?', bRes.lastInsertRowid);
    } else if (validCover && !book.cover_image) {
      await db.run('UPDATE books SET cover_image = ? WHERE id = ?', validCover, book.id);
      book.cover_image = validCover;
    }

    const pageFrom = book.current_page;
    const isFinished = Boolean(finished);
    const parsedPages =
      pages_read !== undefined && pages_read !== null && pages_read !== ''
        ? Math.max(1, Number.parseInt(pages_read, 10) || 1)
        : null;

    let actualPagesRead;
    let pageTo;
    let nextTotalPages = book.total_pages;

    if (parsedPages !== null) {
      actualPagesRead = parsedPages;
      pageTo = pageFrom + actualPagesRead;
      if (pageTo > nextTotalPages) {
        nextTotalPages = pageTo;
      }
    } else if (isFinished) {
      pageTo = nextTotalPages;
      actualPagesRead = Math.max(1, pageTo - pageFrom);
    } else {
      actualPagesRead = 10;
      pageTo = Math.min(nextTotalPages, pageFrom + actualPagesRead);
    }

    const statusAfter = isFinished || pageTo >= nextTotalPages ? 'finished' : 'reading';
    const reflection =
      String(note || '').trim() ||
      `Membaca di perpustakaan: "${book.title}" (${actualPagesRead} halaman)`;

    const logRes = await db.run(
      `INSERT INTO reading_logs (
         user_id, book_id, log_date, page_from, page_to, pages_read,
         reflection, tag, logged_by, activity_mode, mood_reaction
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'library_visit', ?)`,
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
      user: student,
      eventType: 'library_reading',
      targetTitle: book.title,
      messageId: `${student.full_name} baru saja membaca "${book.title}" di perpustakaan`,
      messageEn: `${student.full_name} just read "${book.title}" in the library`,
    });
    return res.status(201).json({ log });
  });

  router.patch('/students/:id', async (req, res) => {
    const studentId = Number.parseInt(req.params.id, 10);
    const existing = await db.get(
      "SELECT id, username, email, full_name, grade_class, avatar_color, avatar_image FROM users WHERE id = ? AND role = 'student'",
      studentId
    );
    if (!existing) {
      return res.status(404).json({ error: 'Student not found.' });
    }
    const body = req.body || {};
    const nextName =
      body.full_name !== undefined ? String(body.full_name || '').trim() : existing.full_name;
    const nextClass =
      body.grade_class !== undefined ? String(body.grade_class || '').trim() : existing.grade_class;
    if (nextName.length < 2 || nextName.length > 80) {
      return res.status(400).json({ error: 'Student name must be 2–80 characters.' });
    }
    if (!nextClass || nextClass.length > 40) {
      return res.status(400).json({ error: 'Class name is required (max 40 characters).' });
    }
    await db.run(
      'UPDATE users SET full_name = ?, grade_class = ? WHERE id = ?',
      nextName,
      nextClass,
      studentId
    );
    const updated = await db.get(
      'SELECT id, username, email, role, full_name, grade_class, avatar_color, avatar_image FROM users WHERE id = ?',
      studentId
    );
    return res.json({ student: updated });
  });

  router.post('/classes/promote', async (req, res) => {
    const body = req.body || {};
    const fromClass = String(body.from_class || '').trim();
    const toClass = String(body.to_class || '').trim();
    const updateTeachers = Boolean(body.update_teachers);
    if (!fromClass || !toClass) {
      return res.status(400).json({ error: 'Source class and destination class are required.' });
    }
    if (fromClass.toLowerCase() === toClass.toLowerCase()) {
      return res.status(400).json({ error: 'Destination class must be different from source class.' });
    }
    const stuRes = await db.run(
      `UPDATE users SET grade_class = ? WHERE role = 'student' AND LOWER(TRIM(grade_class)) = LOWER(?)`,
      toClass,
      fromClass
    );
    if (stuRes.changes === 0) {
      return res.status(404).json({ error: `No students found in class "${fromClass}".` });
    }
    let movedTeachers = 0;
    if (updateTeachers) {
      const tcRes = await db.run(
        `UPDATE users SET grade_class = ? WHERE role = 'teacher' AND LOWER(TRIM(grade_class)) = LOWER(?)`,
        toClass,
        fromClass
      );
      movedTeachers = tcRes.changes || 0;
    }
    return res.json({
      ok: true,
      from_class: fromClass,
      to_class: toClass,
      moved_students: stuRes.changes,
      moved_teachers: movedTeachers,
    });
  });

  // Preview or apply class moves from uploaded Excel (.xlsx)
  router.post('/students/import-classes', async (req, res) => {
    const body = req.body || {};
    const rawB64 = String(body.file_base64 || '');
    const dryRun = body.dry_run !== false;
    if (!rawB64) {
      return res.status(400).json({ error: 'Please select an .xlsx file first.' });
    }
    const cleanB64 = rawB64.replace(/^data:[^;]+;base64,/, '').trim();
    const buf = Buffer.from(cleanB64, 'base64');
    if (buf.length === 0 || buf.length > 6 * 1024 * 1024) {
      return res.status(400).json({ error: 'Invalid Excel file size (must be under 6 MB).' });
    }

    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(buf);
    } catch {
      return res.status(400).json({ error: 'Could not read Excel (.xlsx) file. Please upload a valid .xlsx workbook.' });
    }
    const ws =
      wb.getWorksheet('Pembagian Kelas Baru') ||
      wb.getWorksheet('Data Siswa SD') ||
      wb.worksheets[0];
    if (!ws) {
      return res.status(400).json({ error: 'No worksheet found inside the uploaded Excel file.' });
    }

    const cellText = (val) => {
      if (val === null || val === undefined) return '';
      if (typeof val === 'object') {
        if (Array.isArray(val.richText)) return val.richText.map((r) => r.text || '').join('').trim();
        if (val.text !== undefined) return String(val.text).trim();
        if (val.result !== undefined) return String(val.result).trim();
      }
      return String(val).trim();
    };

    const headerRow = ws.getRow(1);
    const colIdx = { id: 0, username: 0, fullName: 0, newClass: 0, fallbackClass: 0 };
    headerRow.eachCell((cell, colNumber) => {
      const h = cellText(cell.value).toLowerCase();
      if (h === 'id' || h.startsWith('id ')) colIdx.id = colNumber;
      else if (h === 'username' || h.startsWith('username ')) colIdx.username = colNumber;
      else if (h.includes('nama') || h === 'name' || h === 'full name') colIdx.fullName = colNumber;
      else if (h.includes('kelas baru') || h === 'new class' || h === 'kelas tujuan') {
        colIdx.newClass = colNumber;
      } else if (h === 'kelas' || h === 'class') {
        colIdx.fallbackClass = colNumber;
      }
    });
    if (!colIdx.newClass && colIdx.fallbackClass) {
      colIdx.newClass = colIdx.fallbackClass;
    }
    if (!colIdx.newClass || (!colIdx.id && !colIdx.username && !colIdx.fullName)) {
      return res.status(400).json({
        error: 'Header columns ("Nama Lengkap" or "ID"/"Username") and "Kelas Baru" are required on row 1.',
      });
    }

    const showDemo = canSeeDemoData(req.user);
    const [allStudents, allUsernames] = await Promise.all([
      db.all(
        `SELECT id, username, full_name, grade_class FROM users WHERE role = 'student' ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}`
      ),
      db.all('SELECT username FROM users'),
    ]);
    const byId = new Map(allStudents.map((s) => [Number(s.id), s]));
    const byUsername = new Map(allStudents.map((s) => [String(s.username || '').toLowerCase(), s]));
    const byName = new Map();
    for (const s of allStudents) {
      const key = String(s.full_name || '').trim().toLowerCase();
      if (!byName.has(key)) byName.set(key, []);
      byName.get(key).push(s);
    }
    const usedUsernames = new Set(allUsernames.map((u) => String(u.username || '').toLowerCase()));

    const makeUniqueUsername = (fullName, preferredUser = '') => {
      const cleanPref = String(preferredUser || '')
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, '');
      if (cleanPref.length >= 3 && !usedUsernames.has(cleanPref)) {
        usedUsernames.add(cleanPref);
        return cleanPref;
      }
      const baseSlug =
        String(fullName || 'siswa')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '.')
          .replace(/^\.+|\.+$/g, '')
          .slice(0, 18) || 'siswa';
      let candidate = baseSlug.length >= 3 ? baseSlug : `sd.${baseSlug}`;
      let counter = 1;
      while (usedUsernames.has(candidate)) {
        counter += 1;
        candidate = `${baseSlug}${counter}`;
      }
      usedUsernames.add(candidate);
      return candidate;
    };

    const moves = [];
    const creates = [];
    const errors = [];
    let unchanged = 0;
    let skippedBlank = 0;
    let totalRows = 0;

    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const rawId = colIdx.id ? cellText(row.getCell(colIdx.id).value) : '';
      const rawUser = colIdx.username ? cellText(row.getCell(colIdx.username).value).toLowerCase() : '';
      const rawFullName = colIdx.fullName ? cellText(row.getCell(colIdx.fullName).value) : '';
      const rawNewCls = cellText(row.getCell(colIdx.newClass).value);
      if (!rawId && !rawUser && !rawFullName && !rawNewCls) return;
      if (rawId.toUpperCase().startsWith('CONTOH') || rawUser === 'contoh.user') return;
      totalRows += 1;

      if (!rawNewCls) {
        skippedBlank += 1;
        return;
      }
      if (rawNewCls.length > 40) {
        errors.push({ row: rowNumber, error: `Class "${rawNewCls}" exceeds 40 characters.` });
        return;
      }

      const idNum = Number.parseInt(rawId, 10);
      let stu = (Number.isFinite(idNum) && byId.get(idNum)) || (rawUser && byUsername.get(rawUser)) || null;
      if (!stu && !rawId && !rawUser && rawFullName) {
        const nameMatches = byName.get(rawFullName.toLowerCase()) || [];
        if (nameMatches.length === 1) {
          stu = nameMatches[0];
        }
      }

      if (stu) {
        if (rawNewCls === stu.grade_class) {
          unchanged += 1;
          return;
        }
        moves.push({
          action: 'move',
          id: stu.id,
          username: stu.username,
          full_name: stu.full_name,
          from_class: stu.grade_class,
          to_class: rawNewCls,
        });
        return;
      }

      // If no ID provided and full_name is filled -> create new SD student!
      if (!rawId && rawFullName.length >= 2 && rawFullName.length <= 80) {
        const newUsername = makeUniqueUsername(rawFullName, rawUser);
        creates.push({
          action: 'create',
          username: newUsername,
          full_name: rawFullName,
          from_class: '-',
          to_class: rawNewCls,
        });
        return;
      }

      errors.push({
        row: rowNumber,
        error: `Row invalid or student not found (ID=${rawId || '-'}, Name=${rawFullName || '-'}).`,
      });
    });

    const previewAll = [...creates, ...moves];
    if (dryRun) {
      return res.json({
        dry_run: true,
        total_rows: totalRows,
        moves_count: moves.length,
        creates_count: creates.length,
        changes_count: previewAll.length,
        unchanged,
        skipped_blank: skippedBlank,
        errors,
        preview: previewAll.slice(0, 60),
      });
    }

    for (const ch of moves) {
      await db.run('UPDATE users SET grade_class = ? WHERE id = ?', ch.to_class, ch.id);
    }
    for (const nc of creates) {
      const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
      const pwHash = hashPassword(crypto.randomBytes(8).toString('hex'));
      await db.run(
        `INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color)
         VALUES (?, NULL, ?, ?, 'student', ?, ?)`,
        nc.username,
        nc.full_name,
        pwHash,
        nc.to_class,
        color
      );
    }

    return res.json({
      dry_run: false,
      updated_count: moves.length,
      created_count: creates.length,
      total_applied: moves.length + creates.length,
      unchanged,
      skipped_blank: skippedBlank,
      errors,
    });
  });

  // Batch update multiple shuffled students to new classes directly from UI board
  router.post('/students/batch-classes', async (req, res) => {
    const updates = Array.isArray(req.body && req.body.updates) ? req.body.updates : [];
    if (updates.length === 0) {
      return res.status(400).json({ error: 'No student class changes provided.' });
    }
    if (updates.length > 600) {
      return res.status(400).json({ error: 'Maximum 600 students per batch.' });
    }

    let updatedCount = 0;
    for (const item of updates) {
      const idNum = Number.parseInt(item && item.id, 10);
      const nextCls = String((item && item.grade_class) || '').trim();
      if (!Number.isFinite(idNum) || !nextCls || nextCls.length > 40) continue;
      const r = await db.run(
        "UPDATE users SET grade_class = ? WHERE id = ? AND role = 'student'",
        nextCls,
        idNum
      );
      updatedCount += r.changes || 0;
    }

    return res.json({ ok: true, updated_count: updatedCount });
  });

  // Enable / reset / disable SMP & SMA student mandatory class update popup
  router.post('/class-update-prompt', async (req, res) => {
    const body = req.body || {};
    const action = String(body.action || 'enable').toLowerCase();
    if (body.allowed_classes !== undefined) {
      const cleanedList = String(body.allowed_classes || '')
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && s.length <= 40)
        .join(', ');
      await setSetting(db, 'class_update_allowed_classes', cleanedList);
    }

    let enabled = await getSetting(db, 'class_update_prompt_enabled', '0');
    let epoch = await getSetting(db, 'class_update_prompt_epoch', '');

    if (action === 'disable') {
      enabled = '0';
      await setSetting(db, 'class_update_prompt_enabled', '0');
    } else if (action === 'reset' || (action === 'enable' && !epoch)) {
      enabled = '1';
      epoch = String(Date.now());
      await setSetting(db, 'class_update_prompt_enabled', '1');
      await setSetting(db, 'class_update_prompt_epoch', epoch);
    } else if (action === 'enable') {
      enabled = '1';
      await setSetting(db, 'class_update_prompt_enabled', '1');
    }

    const showDemo = canSeeDemoData(req.user);
    const [teacherClassSet, students] = await Promise.all([
      getTeacherClassSet(db, req.user),
      db.all(
        `SELECT id, grade_class, class_confirmed_epoch
         FROM users
         WHERE role = 'student' ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}`
      ),
    ]);
    const secStudents = students.filter((s) => !isElementaryClass(s.grade_class, teacherClassSet));
    const confirmedCount = secStudents.filter(
      (s) => epoch && String(s.class_confirmed_epoch || '') === String(epoch)
    ).length;

    return res.json({
      enabled: enabled === '1',
      epoch,
      allowed_classes: await getSetting(db, 'class_update_allowed_classes', ''),
      total_secondary_students: secStudents.length,
      confirmed_count: confirmedCount,
      pending_count: Math.max(0, secStudents.length - confirmedCount),
    });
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

  router.get('/settings', async (req, res) => {
    const showDemo = canSeeDemoData(req.user);
    const [
      school_name,
      club_name,
      club_code,
      promptEnabled,
      promptEpoch,
      promptAllowedClasses,
      teacherClassSet,
      allStudents,
      librarians,
      teachers,
      carts,
    ] = await Promise.all([
      getSetting(db, 'school_name', 'Labschool Cibubur'),
      getSetting(db, 'club_name', 'Perpustakaan'),
      getSetting(db, 'club_code', 'FRIDAYBOOK2026'),
      getSetting(db, 'class_update_prompt_enabled', '0'),
      getSetting(db, 'class_update_prompt_epoch', ''),
      getSetting(db, 'class_update_allowed_classes', ''),
      getTeacherClassSet(db, req.user),
      db.all(
        `SELECT id, grade_class, class_confirmed_epoch
         FROM users
         WHERE role = 'student' ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}`
      ),
      db.all(
        `SELECT id, username, email, full_name, COALESCE(is_demo, 0) AS is_demo, created_at
         FROM users WHERE role = 'librarian' ORDER BY id ASC`
      ),
      db.all(
        `SELECT id, username, email, full_name, grade_class, created_at
         FROM users WHERE role = 'teacher' ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'} ORDER BY grade_class ASC, id ASC`
      ),
      db.all(
        `SELECT c.*, (SELECT COUNT(*) FROM cart_books cb WHERE cb.cart_id = c.id) AS book_count
         FROM book_carts c
         ${showDemo ? '' : 'WHERE COALESCE(c.is_demo, 0) = 0'}
         ORDER BY c.id ASC`
      ),
    ]);

    const secStudents = allStudents.filter((s) => !isElementaryClass(s.grade_class, teacherClassSet));
    const confirmedCount = secStudents.filter(
      (s) => promptEpoch && String(s.class_confirmed_epoch || '') === String(promptEpoch)
    ).length;

    res.json({
      school_name,
      club_name,
      club_code,
      class_update_prompt: {
        enabled: promptEnabled === '1',
        epoch: promptEpoch,
        allowed_classes: promptAllowedClasses,
        total_secondary_students: secStudents.length,
        confirmed_count: confirmedCount,
        pending_count: Math.max(0, secStudents.length - confirmedCount),
      },
      librarians,
      teachers,
      carts: carts.map((c) => ({ ...c, book_count: Number(c.book_count) || 0 })),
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
    const isDemoLib = cleanUsername === 'librarian' ? 1 : 0;
    const result = await db.run(
      `INSERT INTO users (username, email, full_name, password_hash, role, grade_class, avatar_color, is_demo)
       VALUES (?, ?, ?, ?, 'librarian', 'Library Staff', ?, ?)`,
      cleanUsername,
      cleanEmail || null,
      cleanName,
      hashPassword(password),
      color,
      isDemoLib
    );

    const librarian = await db.get(
      'SELECT id, username, email, full_name, COALESCE(is_demo, 0) AS is_demo, created_at FROM users WHERE id = ?',
      result.lastInsertRowid
    );

    return res.status(201).json({ librarian });
  });

  // Create a Teacher account (only librarian can create teacher accounts)
  router.post('/teachers', async (req, res) => {
    const { full_name = '', username = '', grade_class = '', password = '' } = req.body || {};
    const cleanName = String(full_name).trim();
    const cleanUsername = String(username).trim().toLowerCase();
    const cleanClass = String(grade_class).trim();

    if (cleanName.length < 2 || cleanName.length > 80) {
      return res.status(400).json({ error: 'Teacher name must be 2–80 characters.' });
    }
    if (!/^[a-z0-9._-]{3,30}$/.test(cleanUsername)) {
      return res.status(400).json({ error: 'Invalid username format.' });
    }
    if (!cleanClass || cleanClass.length > 30) {
      return res.status(400).json({ error: 'Assigned class is required (e.g. 1 Bintang).' });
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
       VALUES (?, NULL, ?, ?, 'teacher', ?, ?)`,
      cleanUsername,
      cleanName,
      hashPassword(password),
      cleanClass,
      color
    );

    const teacher = await db.get(
      'SELECT id, username, full_name, grade_class, created_at FROM users WHERE id = ?',
      result.lastInsertRowid
    );
    return res.status(201).json({ teacher });
  });

  router.delete('/teachers/:id', async (req, res) => {
    const teacherId = Number.parseInt(req.params.id, 10);
    const result = await db.run(
      "DELETE FROM users WHERE id = ? AND role = 'teacher'",
      teacherId
    );
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Teacher account not found.' });
    }
    return res.json({ ok: true });
  });

  // Rotate / reassign a Book Cart to another class
  router.patch('/carts/:id', async (req, res) => {
    const cartId = Number.parseInt(req.params.id, 10);
    const nextClass = String((req.body && req.body.assigned_class) || '').trim();
    if (!nextClass) {
      return res.status(400).json({ error: 'Class name is required.' });
    }
    const result = await db.run(
      'UPDATE book_carts SET assigned_class = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      nextClass,
      cartId
    );
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Book cart not found.' });
    }
    const cart = await db.get('SELECT * FROM book_carts WHERE id = ?', cartId);
    return res.json({ cart });
  });

  // Create a new Book Cart
  router.post('/carts', async (req, res) => {
    const name = String((req.body && req.body.name) || '').trim();
    const assigned_class = String((req.body && req.body.assigned_class) || '').trim();
    const notes = String((req.body && req.body.notes) || '').trim();
    if (!name || !assigned_class) {
      return res.status(400).json({ error: 'Cart name and assigned class are required.' });
    }
    const isDemo = canSeeDemoData(req.user) ? 1 : 0;
    const resIns = await db.run(
      'INSERT INTO book_carts (name, assigned_class, notes, is_demo) VALUES (?, ?, ?, ?)',
      name,
      assigned_class,
      notes,
      isDemo
    );
    const cart = await db.get('SELECT * FROM book_carts WHERE id = ?', resIns.lastInsertRowid);
    return res.status(201).json({ cart });
  });

  // List books inside a specific Book Cart (Librarian only)
  router.get('/carts/:cartId/books', async (req, res) => {
    const cartId = Number.parseInt(req.params.cartId, 10);
    const cart = await db.get('SELECT * FROM book_carts WHERE id = ?', cartId);
    if (!cart) {
      return res.status(404).json({ error: 'Book cart not found.' });
    }
    const books = await db.all('SELECT * FROM cart_books WHERE cart_id = ? ORDER BY id DESC', cartId);
    return res.json({ cart, books });
  });

  // Add a book to a Book Cart (Librarian only)
  router.post('/carts/:cartId/books', async (req, res) => {
    const cartId = Number.parseInt(req.params.cartId, 10);
    const cart = await db.get('SELECT * FROM book_carts WHERE id = ?', cartId);
    if (!cart) {
      return res.status(404).json({ error: 'Book cart not found.' });
    }

    const {
      title = '',
      author = '',
      genre = 'Cerita Anak',
      total_pages = 32,
      cover_color = '#1F4D3A',
      cover_image = '',
      isbn = '',
    } = req.body || {};

    const cleanTitle = String(title).trim();
    if (!cleanTitle || cleanTitle.length > 140) {
      return res.status(400).json({ error: 'Book title is required (up to 140 characters).' });
    }
    const pagesNum = Math.max(1, Math.min(2000, Number.parseInt(total_pages, 10) || 32));
    const chosenColor = COVER_COLORS.includes(cover_color) ? cover_color : '#1F4D3A';
    const cleanCover = validateCartCover(cover_image);
    const cleanIsbn = String(isbn || '').replace(/[^0-9xX]/g, '').toUpperCase().slice(0, 13);

    const ins = await db.run(
      `INSERT INTO cart_books (cart_id, title, author, genre, total_pages, cover_color, cover_image, isbn)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      cartId,
      cleanTitle,
      String(author || '').trim(),
      String(genre || 'Cerita Anak').trim() || 'Cerita Anak',
      pagesNum,
      chosenColor,
      cleanCover,
      cleanIsbn
    );
    const book = await db.get('SELECT * FROM cart_books WHERE id = ?', ins.lastInsertRowid);
    return res.status(201).json({ book });
  });

  // Remove a book from a Book Cart (Librarian only)
  router.delete('/carts/:cartId/books/:bookId', async (req, res) => {
    const cartId = Number.parseInt(req.params.cartId, 10);
    const bookId = Number.parseInt(req.params.bookId, 10);
    const result = await db.run(
      'DELETE FROM cart_books WHERE id = ? AND cart_id = ?',
      bookId,
      cartId
    );
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Book not found in this cart.' });
    }
    return res.json({ ok: true });
  });

  router.get('/export.csv', async (req, res) => {
    const period = String((req.query && req.query.period) || 'all').toLowerCase();
    const rawFrom = /^\d{4}-\d{2}-\d{2}$/.test(String((req.query && req.query.from) || '')) ? String(req.query.from) : '';
    const rawTo = /^\d{4}-\d{2}-\d{2}$/.test(String((req.query && req.query.to) || '')) ? String(req.query.to) : '';
    const today = todayISO();
    const fromDate = rawFrom
      || (period === 'month' ? `${today.slice(0, 7)}-01` : period === 'semester' ? `${today.slice(0, 4)}-${Number.parseInt(today.slice(5, 7), 10) <= 6 ? '01' : '07'}-01` : '');
    const toDate = rawTo || (fromDate ? today : '');

    const showDemo = canSeeDemoData(req.user);
    const students = await db.all(
      `SELECT id, username, full_name, grade_class
       FROM users WHERE role = 'student' ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}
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
      'Pages in Selected Period',
      'Streak (Days)',
      'Last Reading Log',
    ];

    const lines = [headers.map(csvCell).join(',')];

    for (const s of students) {
      const conds = ['user_id = ?'];
      const pParams = [s.id];
      if (fromDate) {
        conds.push('log_date >= ?');
        pParams.push(fromDate);
      }
      if (toDate) {
        conds.push('log_date <= ?');
        pParams.push(toDate);
      }
      const [stats, b, periodRow] = await Promise.all([
        computeStudentStats(db, s.id),
        db.get(
          `SELECT title, current_page, total_pages, status
           FROM books WHERE user_id = ?
           ORDER BY CASE status WHEN 'reading' THEN 0 WHEN 'finished' THEN 1 ELSE 2 END, updated_at DESC
           LIMIT 1`,
          s.id
        ),
        db.get(`SELECT COALESCE(SUM(pages_read), 0) AS pages FROM reading_logs WHERE ${conds.join(' AND ')}`, ...pParams),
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
          Number(periodRow && periodRow.pages) || 0,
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
      `attachment; filename="rabbit-perpustakaan-labschool-${todayISO()}.csv"`
    );
    res.send(csvContent);
  });

  router.get('/export.xlsx', async (req, res) => {
    const period = req.query && req.query.period ? String(req.query.period) : 'all';
    const from = req.query && req.query.from ? String(req.query.from) : '';
    const to = req.query && req.query.to ? String(req.query.to) : '';
    const [school_name, club_name] = await Promise.all([
      getSetting(db, 'school_name', 'Labschool Cibubur'),
      getSetting(db, 'club_name', 'Perpustakaan'),
    ]);
    const buffer = await generateClubExcelBuffer(db, { school_name, club_name, period, from, to, viewerUser: req.user });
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

  // Librarian Clan Moderation (rename, delete, remove member)
  router.patch('/clans/:clanId', async (req, res) => {
    const clanId = Number.parseInt(req.params.clanId, 10);
    const existing = await db.get('SELECT * FROM clans WHERE id = ?', clanId);
    if (!existing) {
      return res.status(404).json({ error: 'Klan not found.' });
    }

    const nextName =
      req.body && req.body.name !== undefined ? String(req.body.name).trim() : existing.name;
    const nextDesc =
      req.body && req.body.description !== undefined
        ? String(req.body.description).trim()
        : existing.description;

    if (nextName.length < 3 || nextName.length > 40) {
      return res.status(400).json({ error: 'Klan name must be 3–40 characters.' });
    }
    if (nextDesc.length > 200) {
      return res.status(400).json({ error: 'Description must be under 200 characters.' });
    }

    const dup = await db.get(
      'SELECT id FROM clans WHERE LOWER(name) = ? AND id != ?',
      nextName.toLowerCase(),
      clanId
    );
    if (dup) {
      return res.status(409).json({ error: 'Another Klan already uses that name.' });
    }

    await db.run(
      'UPDATE clans SET name = ?, description = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      nextName,
      nextDesc,
      clanId
    );
    const updated = await db.get('SELECT * FROM clans WHERE id = ?', clanId);
    return res.json({ clan: updated });
  });

  router.delete('/clans/:clanId', async (req, res) => {
    const clanId = Number.parseInt(req.params.clanId, 10);
    const result = await db.run('DELETE FROM clans WHERE id = ?', clanId);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Klan not found.' });
    }
    return res.json({ ok: true });
  });

  router.delete('/clans/:clanId/members/:userId', async (req, res) => {
    const clanId = Number.parseInt(req.params.clanId, 10);
    const targetUserId = Number.parseInt(req.params.userId, 10);
    const member = await db.get(
      'SELECT id FROM clan_members WHERE clan_id = ? AND user_id = ?',
      clanId,
      targetUserId
    );
    if (!member) {
      return res.status(404).json({ error: 'Member not found in this Klan.' });
    }
    const outcome = await removeMemberFromClan(db, clanId, targetUserId);
    return res.json({ ok: true, ...outcome });
  });

  // Librarian notifications feed + unread dot tracking (excludes actions performed by the viewer themself)
  router.get('/notifications', async (req, res) => {
    const showDemo = canSeeDemoData(req.user);
    const uid = Number(req.user.id);
    const seenKey = `librarian_notif_seen_${uid}`;
    const seenId = Number.parseInt(await getSetting(db, seenKey, '0'), 10) || 0;
    const rows = await db.all(
      `SELECT id, actor_user_id, actor_name, actor_role, actor_class, event_type, target_id, target_title, message_id, message_en, created_at
       FROM activity_events
       WHERE COALESCE(actor_user_id, 0) != ?
         ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}
       ORDER BY id DESC
       LIMIT 30`,
      uid
    );
    const latestId = rows.length ? Number(rows[0].id) : seenId;
    const notifications = rows.map((r) => ({
      ...r,
      is_unread: Number(r.id) > seenId,
    }));
    const unread_count = notifications.filter((n) => n.is_unread).length;

    return res.json({
      notifications,
      unread_count,
      seen_id: seenId,
      latest_id: latestId,
    });
  });

  router.post('/notifications/read', async (req, res) => {
    const showDemo = canSeeDemoData(req.user);
    const uid = Number(req.user.id);
    const seenKey = `librarian_notif_seen_${uid}`;
    const maxRow = await db.get(
      `SELECT MAX(id) AS latest_id
       FROM activity_events
       WHERE COALESCE(actor_user_id, 0) != ?
         ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}`,
      uid
    );
    const latestId = Number(maxRow && maxRow.latest_id) || 0;
    const requestedId = Number.parseInt((req.body && req.body.last_id) || '0', 10) || latestId;
    const nextSeen = Math.min(latestId, Math.max(0, requestedId));
    await setSetting(db, seenKey, String(nextSeen));
    return res.json({ ok: true, seen_id: nextSeen, unread_count: 0 });
  });

  // Single teacher session formatted for immediate librarian appreciation modal
  router.get('/sessions/:sessionId', async (req, res) => {
    const sessionId = Number.parseInt(req.params.sessionId, 10);
    const row = await db.get(
      `SELECT s.*,
              'teacher_session' AS feed_type,
              s.session_date AS log_date,
              COALESCE(t.full_name, 'Guru Kelas') AS student_name,
              COALESCE(t.username, 'teacher') AS student_username,
              s.grade_class AS student_class,
              COALESCE(t.avatar_color, '#1F4D3A') AS student_color,
              s.cover_color AS book_cover_color,
              s.cover_image AS book_cover_image,
              'school_library' AS book_source,
              s.notes AS reflection,
              'Storytelling / Read Aloud' AS tag
       FROM classroom_sessions s
       LEFT JOIN users t ON t.id = s.teacher_id
       WHERE s.id = ?`,
      sessionId
    );
    if (!row) {
      return res.status(404).json({ error: 'Classroom session not found.' });
    }
    return res.json({ session: row });
  });

  // Class directory & activity monitor (SD Wali Kelas + SMP/SMA active students & Clans)
  router.get('/classes', async (req, res) => {
    const today = todayISO();
    const weekStart = shiftDateISO(today, -6);
    const showDemo = canSeeDemoData(req.user);

    const [teachers, students, sessionStats, weekLogsRows, teacherClassSet] = await Promise.all([
      db.all(
        `SELECT id, username, full_name, grade_class, avatar_color, avatar_image
         FROM users
         WHERE role = 'teacher' AND TRIM(grade_class) != '' ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}
         ORDER BY LOWER(full_name) ASC`
      ),
      db.all(
        `SELECT id, full_name, grade_class
         FROM users
         WHERE role = 'student' AND TRIM(grade_class) != '' ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}`
      ),
      db.all(
        `SELECT LOWER(TRIM(s.grade_class)) AS cls_key,
                MAX(TRIM(s.grade_class)) AS cls_name,
                COUNT(*) AS sessions_total,
                SUM(CASE WHEN s.session_date >= ? THEN 1 ELSE 0 END) AS sessions_week,
                MAX(s.session_date) AS last_session_date
         FROM classroom_sessions s
         LEFT JOIN users t ON t.id = s.teacher_id
         WHERE TRIM(s.grade_class) != '' ${showDemo ? '' : 'AND COALESCE(t.is_demo, 0) = 0'}
         GROUP BY LOWER(TRIM(s.grade_class))`,
        weekStart
      ),
      db.all(
        `SELECT LOWER(TRIM(u.grade_class)) AS cls_key,
                COUNT(*) AS logs_week,
                COALESCE(SUM(l.pages_read), 0) AS pages_week,
                COUNT(DISTINCT l.user_id) AS active_students_week,
                MAX(l.log_date) AS last_log_date
         FROM reading_logs l
         JOIN users u ON u.id = l.user_id
         WHERE u.role = 'student' AND TRIM(u.grade_class) != '' AND l.log_date >= ? ${showDemo ? '' : 'AND COALESCE(u.is_demo, 0) = 0'}
         GROUP BY LOWER(TRIM(u.grade_class))`,
        weekStart
      ),
      getTeacherClassSet(db, req.user),
    ]);

    const allTimeLastLogRows = await db.all(
      `SELECT LOWER(TRIM(u.grade_class)) AS cls_key, MAX(l.log_date) AS last_log_all
       FROM reading_logs l
       JOIN users u ON u.id = l.user_id
       WHERE u.role = 'student' AND TRIM(u.grade_class) != '' ${showDemo ? '' : 'AND COALESCE(u.is_demo, 0) = 0'}
       GROUP BY LOWER(TRIM(u.grade_class))`
    );

    const classMap = new Map();
    const ensureClass = (rawName) => {
      const clean = String(rawName || '').trim();
      if (!clean) return null;
      const key = clean.toLowerCase();
      if (!classMap.has(key)) {
        classMap.set(key, {
          grade_class: clean,
          is_elementary: isElementaryClass(clean, teacherClassSet),
          teachers: [],
          student_count: 0,
          active_students_week: 0,
          logs_week: 0,
          pages_week: 0,
          sessions_total: 0,
          sessions_week: 0,
          last_session_date: null,
          last_log_date: null,
        });
      }
      return classMap.get(key);
    };

    for (const tc of teachers) {
      const entry = ensureClass(tc.grade_class);
      if (entry) entry.teachers.push(tc);
    }
    for (const st of students) {
      const entry = ensureClass(st.grade_class);
      if (entry) entry.student_count += 1;
    }
    for (const sr of sessionStats) {
      const entry = ensureClass(sr.cls_name);
      if (entry) {
        entry.sessions_total = Number(sr.sessions_total) || 0;
        entry.sessions_week = Number(sr.sessions_week) || 0;
        entry.last_session_date = sr.last_session_date || null;
      }
    }
    const lastLogMap = new Map(allTimeLastLogRows.map((r) => [r.cls_key, r.last_log_all || null]));
    const weekLogMap = new Map(weekLogsRows.map((r) => [r.cls_key, r]));

    for (const [key, entry] of classMap.entries()) {
      const wl = weekLogMap.get(key);
      if (wl) {
        entry.logs_week = Number(wl.logs_week) || 0;
        entry.pages_week = Number(wl.pages_week) || 0;
        entry.active_students_week = Number(wl.active_students_week) || 0;
      }
      entry.last_log_date = lastLogMap.get(key) || null;
      const candidates = [entry.last_session_date, entry.last_log_date].filter(Boolean).sort();
      entry.last_activity_date = candidates.length ? candidates[candidates.length - 1] : null;
      entry.is_active = entry.logs_week > 0 || entry.sessions_week > 0;
    }

    const gradeRank = (clsName, isElem) => {
      const m = String(clsName).match(/\d+/);
      const num = m ? Number.parseInt(m[0], 10) : (isElem ? 1 : 99);
      return (isElem ? 0 : 1000) + num;
    };

    const classesList = Array.from(classMap.values()).sort(
      (a, b) =>
        gradeRank(a.grade_class, a.is_elementary) - gradeRank(b.grade_class, b.is_elementary) ||
        a.grade_class.localeCompare(b.grade_class)
    );

    const visitAggRows = await db.all(
      `SELECT LOWER(TRIM(grade_class)) AS cls_key,
              COUNT(*) AS visits_total,
              MAX(visit_date) AS last_visit_date,
              SUM(CASE WHEN visit_date >= ? THEN 1 ELSE 0 END) AS visits_week
       FROM class_library_visits
       ${showDemo ? '' : 'WHERE COALESCE(is_demo, 0) = 0'}
       GROUP BY LOWER(TRIM(grade_class))`,
      weekStart
    );
    const visitMap = new Map(visitAggRows.map((v) => [v.cls_key, v]));
    const allTeachersList = await db.all(
      `SELECT id, full_name, username, grade_class
       FROM users
       WHERE role = 'teacher' ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}
       ORDER BY full_name ASC`
    );
    for (const c of classesList) {
      const vRow = visitMap.get(String(c.grade_class || '').trim().toLowerCase());
      c.visits_total = vRow ? Number(vRow.visits_total) || 0 : 0;
      c.visits_week = vRow ? Number(vRow.visits_week) || 0 : 0;
      if (vRow && vRow.last_visit_date && (!c.last_activity_date || vRow.last_visit_date > c.last_activity_date)) {
        c.last_activity_date = vRow.last_visit_date;
      }
      if (c.visits_week > 0) c.is_active = true;
    }

    return res.json({ classes: classesList, teachers_list: allTeachersList });
  });

  // Class detail drilldown: SD Selter sessions + student reading progress; SMP/SMA active students + Clans
  router.get('/classes/:gradeClass', async (req, res) => {
    const rawClass = decodeURIComponent(req.params.gradeClass || '').trim();
    if (!rawClass) {
      return res.status(400).json({ error: 'Class name is required.' });
    }
    const showDemo = canSeeDemoData(req.user);
    const teacherClassSet = await getTeacherClassSet(db, req.user);

    const [teachers, studentsRaw, sessions, carts, clanRows] = await Promise.all([
      db.all(
        `SELECT id, username, full_name, grade_class, avatar_color, avatar_image
         FROM users
         WHERE role = 'teacher' AND LOWER(TRIM(grade_class)) = LOWER(?) ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}
         ORDER BY LOWER(full_name) ASC`,
        rawClass
      ),
      db.all(
        `SELECT id, username, email, full_name, grade_class, avatar_color, avatar_image, created_at
         FROM users
         WHERE role = 'student' AND LOWER(TRIM(grade_class)) = LOWER(?) ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}
         ORDER BY LOWER(full_name) ASC`,
        rawClass
      ),
      db.all(
        `SELECT s.*,
                'teacher_session' AS feed_type,
                s.session_date AS log_date,
                COALESCE(t.full_name, 'Guru Kelas') AS student_name,
                COALESCE(t.username, 'teacher') AS student_username,
                s.grade_class AS student_class,
                COALESCE(t.avatar_color, '#1F4D3A') AS student_color,
                s.cover_color AS book_cover_color,
                s.cover_image AS book_cover_image,
                'school_library' AS book_source,
                s.notes AS reflection,
                'Storytelling / Read Aloud' AS tag
         FROM classroom_sessions s
         LEFT JOIN users t ON t.id = s.teacher_id
         WHERE LOWER(TRIM(s.grade_class)) = LOWER(?) ${showDemo ? '' : 'AND COALESCE(t.is_demo, 0) = 0'}
         ORDER BY s.session_date DESC, s.id DESC
         LIMIT 50`,
        rawClass
      ),
      db.all(
        `SELECT c.*, (SELECT COUNT(*) FROM cart_books cb WHERE cb.cart_id = c.id) AS book_count
         FROM book_carts c
         WHERE LOWER(TRIM(c.assigned_class)) = LOWER(?) ${showDemo ? '' : 'AND COALESCE(c.is_demo, 0) = 0'}
         ORDER BY c.id ASC`,
        rawClass
      ),
      db.all(
        `SELECT cm.user_id, cm.role AS clan_role, c.id AS clan_id, c.name AS clan_name, c.badge_color AS clan_badge_color
         FROM clan_members cm
         JOIN clans c ON c.id = cm.clan_id
         ${showDemo ? '' : 'WHERE COALESCE(c.is_demo, 0) = 0'}`
      ),
    ]);

    const clanByUser = new Map(clanRows.map((r) => [Number(r.user_id), r]));

    const canonicalName =
      (teachers[0] && teachers[0].grade_class) ||
      (studentsRaw[0] && studentsRaw[0].grade_class) ||
      (sessions[0] && sessions[0].grade_class) ||
      rawClass;

    const isElementary = isElementaryClass(canonicalName, teacherClassSet);

    const classStatsMap = await computeStatsForUsers(db, studentsRaw.map((st) => st.id));
    const students = await Promise.all(
      studentsRaw.map(async (st) => {
        const [stats, currentBook] = await Promise.all([
          Promise.resolve(classStatsMap.get(Number(st.id))),
          db.get(
            `SELECT id, title, author, total_pages, current_page, status, cover_color, cover_image
             FROM books
             WHERE user_id = ?
             ORDER BY CASE status WHEN 'reading' THEN 0 WHEN 'finished' THEN 1 ELSE 2 END, updated_at DESC, id DESC
             LIMIT 1`,
            st.id
          ),
        ]);
        const clanInfo = clanByUser.get(Number(st.id)) || null;
        return {
          ...st,
          medal: stats.medal || null,
          stats,
          current_book: currentBook || null,
          clan: clanInfo
            ? {
                id: clanInfo.clan_id,
                name: clanInfo.clan_name,
                badge_color: clanInfo.clan_badge_color,
                role: clanInfo.clan_role,
              }
            : null,
        };
      })
    );

    const recentLogs = await db.all(
      `SELECT l.*,
              'student_log' AS feed_type,
              u.full_name AS student_name, u.username AS student_username, u.grade_class AS student_class,
              u.avatar_color AS student_color, u.avatar_image AS student_avatar_image,
              b.title AS book_title, b.author AS book_author, b.total_pages AS book_total_pages,
              b.cover_color AS book_cover_color, b.cover_image AS book_cover_image, b.book_source AS book_source
       FROM reading_logs l
       JOIN users u ON u.id = l.user_id
       JOIN books b ON b.id = l.book_id
       WHERE u.role = 'student' AND LOWER(TRIM(u.grade_class)) = LOWER(?) AND l.activity_mode != 'storytelling' ${showDemo ? '' : 'AND COALESCE(u.is_demo, 0) = 0'}
       ORDER BY l.log_date DESC, l.id DESC
       LIMIT 35`,
      rawClass
    );

    const libraryVisits = await db.all(
      `SELECT v.*, t.full_name AS teacher_name, u.full_name AS recorded_by_name
       FROM class_library_visits v
       LEFT JOIN users t ON t.id = v.teacher_id
       LEFT JOIN users u ON u.id = v.recorded_by
       WHERE LOWER(TRIM(v.grade_class)) = LOWER(?) ${showDemo ? '' : 'AND COALESCE(v.is_demo, 0) = 0'}
       ORDER BY v.visit_date DESC, v.id DESC
       LIMIT 30`,
      rawClass
    );
    const allTeachersList = await db.all(
      `SELECT id, full_name, username, grade_class
       FROM users
       WHERE role = 'teacher' ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}
       ORDER BY full_name ASC`
    );

    const hasDemoEntity = await db.get(
      `SELECT 1 AS hit FROM users
       WHERE LOWER(TRIM(grade_class)) = LOWER(?) AND COALESCE(is_demo, 0) = 1
       LIMIT 1`,
      canonicalName
    );
    const parentLinkDemoFlag = showDemo && hasDemoEntity ? 1 : 0;
    const parentLink = isElementary
      ? await ensureClassParentLink(db, canonicalName, parentLinkDemoFlag)
      : null;

    return res.json({
      grade_class: canonicalName,
      is_elementary: isElementary,
      teachers,
      all_teachers: allTeachersList,
      carts: carts.map((c) => ({ ...c, book_count: Number(c.book_count) || 0 })),
      sessions,
      library_visits: libraryVisits,
      students,
      recent_logs: recentLogs,
      parent_link: parentLink
        ? {
            grade_class: parentLink.grade_class,
            token: parentLink.token,
            is_active: Number(parentLink.is_active) !== 0,
            url_path: `/lapor/${parentLink.token}`,
          }
        : null,
    });
  });

  router.post('/classes/:gradeClass/parent-link/reset', async (req, res) => {
    const rawClass = decodeURIComponent(req.params.gradeClass || '').trim();
    if (!rawClass) {
      return res.status(400).json({ error: 'Class name is required.' });
    }
    const showDemo = canSeeDemoData(req.user);
    const hasDemoEntity = await db.get(
      `SELECT 1 AS hit FROM users
       WHERE LOWER(TRIM(grade_class)) = LOWER(?) AND COALESCE(is_demo, 0) = 1
       LIMIT 1`,
      rawClass
    );
    const demoFlag = showDemo && hasDemoEntity ? 1 : 0;
    const link = await ensureClassParentLink(db, rawClass, demoFlag, { reset: true });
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

  router.post('/classes/:gradeClass/library-visit', async (req, res) => {
    const gradeClass = decodeURIComponent(req.params.gradeClass || '').trim();
    if (!gradeClass) {
      return res.status(400).json({ error: 'Class name is required.' });
    }
    const body = req.body || {};
    const showDemo = canSeeDemoData(req.user);
    const students = await db.all(
      `SELECT id, full_name, grade_class
       FROM users
       WHERE role = 'student' AND LOWER(TRIM(grade_class)) = LOWER(?) ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}
       ORDER BY full_name ASC`,
      gradeClass
    );
    let teacher = null;
    if (body.teacher_id) {
      const tid = Number.parseInt(body.teacher_id, 10);
      if (Number.isFinite(tid)) {
        teacher = await db.get(
          `SELECT id, full_name, grade_class FROM users WHERE id = ? AND role = 'teacher' ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}`,
          tid
        );
      }
    } else {
      teacher = await db.get(
        `SELECT id, full_name, grade_class FROM users
         WHERE role = 'teacher' AND LOWER(TRIM(grade_class)) = LOWER(?) ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}
         ORDER BY id ASC LIMIT 1`,
        gradeClass
      );
    }

    if (students.length === 0 && !teacher) {
      return res.status(404).json({ error: 'Class has no registered students or homeroom teacher.' });
    }

    const visitDate =
      body.visit_date && /^\d{4}-\d{2}-\d{2}$/.test(String(body.visit_date).trim())
        ? String(body.visit_date).trim()
        : todayISO();
    const rawTime = String(body.visit_time || '').trim();
    const nowLocal = new Date();
    const fallbackTime = `${String(nowLocal.getHours()).padStart(2, '0')}:${String(nowLocal.getMinutes()).padStart(2, '0')}`;
    const visitTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(rawTime) ? rawTime : fallbackTime;
    const cleanNotes = String(body.notes || '').trim().slice(0, 600);
    let activityPhoto = '';
    if (body.activity_photo) {
      const photoCheck = validateImageDataUrl(body.activity_photo);
      if (photoCheck.error) {
        return res.status(400).json({ error: photoCheck.error });
      }
      activityPhoto = photoCheck.provided ? photoCheck.value : '';
    }

    const created = await db.run(
      `INSERT INTO class_library_visits
       (grade_class, visit_date, visit_time, recorded_by, teacher_id, notes, activity_photo, student_count, points_per_participant)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 15)`,
      gradeClass,
      visitDate,
      visitTime,
      req.user.id,
      teacher ? teacher.id : null,
      cleanNotes,
      activityPhoto,
      students.length
    );
    const visitId = created.lastInsertRowid;

    for (const st of students) {
      await db.run(
        `INSERT INTO class_library_visit_attendees (visit_id, user_id, attendee_role, points)
         VALUES (?, ?, 'student', 15)`,
        visitId,
        st.id
      );
    }
    if (teacher && teacher.id) {
      await db.run(
        `INSERT INTO class_library_visit_attendees (visit_id, user_id, attendee_role, points)
         VALUES (?, ?, 'teacher', 15)`,
        visitId,
        teacher.id
      );
    }

    await recordActivity(db, {
      user: req.user,
      eventType: 'class_library_visit',
      targetTitle: gradeClass,
      messageId: `Kelas ${gradeClass}${teacher ? ` bersama ${teacher.full_name}` : ''} baru saja melakukan kegiatan Berkunjung ke Perpustakaan (+15 poin)`,
      messageEn: `Class ${gradeClass}${teacher ? ` with ${teacher.full_name}` : ''} just completed a Class Library Visit (+15 pts)`,
    });

    const row = await db.get(
      `SELECT v.*, t.full_name AS teacher_name, u.full_name AS recorded_by_name
       FROM class_library_visits v
       LEFT JOIN users t ON t.id = v.teacher_id
       LEFT JOIN users u ON u.id = v.recorded_by
       WHERE v.id = ?`,
      visitId
    );
    return res.status(201).json({ visit: row, attendees_recorded: students.length + (teacher ? 1 : 0) });
  });

  router.patch('/library-visits/:visitId', async (req, res) => {
    const visitId = Number.parseInt(req.params.visitId, 10);
    const existing = await db.get('SELECT * FROM class_library_visits WHERE id = ?', visitId);
    if (!existing) {
      return res.status(404).json({ error: 'Library visit record not found.' });
    }
    const body = req.body || {};
    const nextDate =
      body.visit_date !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(body.visit_date).trim())
        ? String(body.visit_date).trim()
        : existing.visit_date;
    const rawTime = body.visit_time !== undefined ? String(body.visit_time || '').trim() : existing.visit_time;
    const nextTime =
      rawTime === ''
        ? ''
        : /^([01]\d|2[0-3]):[0-5]\d$/.test(rawTime)
          ? rawTime
          : existing.visit_time || '';
    const nextNotes =
      body.notes !== undefined
        ? String(body.notes || '').trim().slice(0, 600)
        : existing.notes || '';

    let nextTeacherId = existing.teacher_id || null;
    if (body.teacher_id !== undefined) {
      if (body.teacher_id === null || body.teacher_id === '') {
        nextTeacherId = null;
      } else {
        const tid = Number.parseInt(body.teacher_id, 10);
        if (Number.isFinite(tid)) {
          const tc = await db.get("SELECT id FROM users WHERE id = ? AND role = 'teacher'", tid);
          if (tc) nextTeacherId = tc.id;
        }
      }
    }

    let nextActivityPhoto = existing.activity_photo || '';
    if (body.activity_photo !== undefined) {
      if (body.activity_photo === '' || body.activity_photo === null) {
        nextActivityPhoto = '';
      } else {
        const photoCheck = validateImageDataUrl(body.activity_photo);
        if (photoCheck.error) {
          return res.status(400).json({ error: photoCheck.error });
        }
        nextActivityPhoto = photoCheck.provided ? photoCheck.value : existing.activity_photo || '';
      }
    }

    await db.run(
      `UPDATE class_library_visits
       SET visit_date = ?, visit_time = ?, teacher_id = ?, notes = ?, activity_photo = ?
       WHERE id = ?`,
      nextDate,
      nextTime,
      nextTeacherId,
      nextNotes,
      nextActivityPhoto,
      visitId
    );

    if (Number(nextTeacherId || 0) !== Number(existing.teacher_id || 0)) {
      await db.run(
        "DELETE FROM class_library_visit_attendees WHERE visit_id = ? AND attendee_role = 'teacher'",
        visitId
      );
      if (nextTeacherId) {
        await db.run(
          "INSERT INTO class_library_visit_attendees (visit_id, user_id, attendee_role, points) VALUES (?, ?, 'teacher', 15)",
          visitId,
          nextTeacherId
        );
      }
    }

    const updated = await db.get(
      `SELECT v.*, t.full_name AS teacher_name, u.full_name AS recorded_by_name
       FROM class_library_visits v
       LEFT JOIN users t ON t.id = v.teacher_id
       LEFT JOIN users u ON u.id = v.recorded_by
       WHERE v.id = ?`,
      visitId
    );
    return res.json({ visit: updated });
  });

  router.delete('/library-visits/:visitId', async (req, res) => {
    const visitId = Number.parseInt(req.params.visitId, 10);
    const existing = await db.get('SELECT id FROM class_library_visits WHERE id = ?', visitId);
    if (!existing) {
      return res.status(404).json({ error: 'Library visit record not found.' });
    }
    await db.run('DELETE FROM class_library_visit_attendees WHERE visit_id = ?', visitId);
    await db.run('DELETE FROM class_library_visits WHERE id = ?', visitId);
    return res.json({ ok: true });
  });

  return router;
}

module.exports = { createLibrarianRoutes };
