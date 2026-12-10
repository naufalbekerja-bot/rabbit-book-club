const crypto = require('node:crypto');
const { todayISO } = require('./db');
const { shiftDateISO, evaluateTieredBadges, getUserMedalsMap } = require('./stats');

const CLAN_BADGE_COLORS = ['#1F4D3A', '#D96B27', '#2E6F95', '#7B4B94', '#B84A39', '#3A7D44', '#8C5E3C'];

const CLAN_BADGE_SPECS = [
  { id: 'clan_members', key: 'member_count', targets: { bronze: 3, silver: 5, gold: 8 } },
  { id: 'clan_pages', key: 'all_time_pages', targets: { bronze: 400, silver: 1500, gold: 4000 } },
  { id: 'clan_books', key: 'all_time_books', targets: { bronze: 3, silver: 12, gold: 30 } },
  { id: 'clan_sessions', key: 'all_time_logs', targets: { bronze: 10, silver: 35, gold: 80 } },
  { id: 'clan_active', key: 'active_members', targets: { bronze: 2, silver: 4, gold: 6 } },
  { id: 'clan_social', key: 'peer_comments', targets: { bronze: 2, silver: 8, gold: 20 } },
];

function normalizePeriod(raw) {
  if (raw === 'week' || raw === 'all') return raw;
  return 'month';
}

function getPeriodBounds(rawPeriod = 'month') {
  const period = normalizePeriod(rawPeriod);
  const today = todayISO();
  if (period === 'week') {
    return { period, startDate: shiftDateISO(today, -6) };
  }
  if (period === 'month') {
    return { period, startDate: `${today.slice(0, 7)}-01` };
  }
  return { period: 'all', startDate: null };
}

async function getTeacherClassSet(db) {
  const rows = await db.all(
    `SELECT DISTINCT LOWER(TRIM(grade_class)) AS cls
     FROM users
     WHERE role = 'teacher' AND TRIM(grade_class) != ''`
  );
  return new Set(rows.map((r) => r.cls).filter(Boolean));
}

/**
 * Identify whether a class belongs to SD (Grades 1–6 / classes managed by teachers)
 * vs SMP/SMA self-account students.
 */
function isElementaryClass(gradeClass, teacherClassSet = new Set()) {
  const clean = String(gradeClass || '').trim();
  if (!clean) return false;
  if (teacherClassSet.has(clean.toLowerCase())) return true;
  return /^(?:kelas\s*|sd\s*)?[1-6](?!\d)/i.test(clean);
}

async function generateClanInviteCode(db) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 15; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += alphabet[bytes[i] % alphabet.length];
    }
    const existing = await db.get('SELECT id FROM clans WHERE UPPER(invite_code) = ?', code);
    if (!existing) return code;
  }
  return `KLN${crypto.randomBytes(3).toString('hex').toUpperCase()}`.slice(0, 8);
}

async function getStudentClanMembership(db, userId) {
  const row = await db.get(
    `SELECT c.*, cm.role AS member_role, cm.joined_at,
            u.full_name AS leader_name
     FROM clan_members cm
     JOIN clans c ON c.id = cm.clan_id
     LEFT JOIN users u ON u.id = c.leader_id
     WHERE cm.user_id = ?
     LIMIT 1`,
    userId
  );
  return row || null;
}

/**
 * Batch-compute student reading totals for a period ('week' | 'month' | 'all').
 */
async function getAllStudentsPeriodMetrics(db, rawPeriod = 'month') {
  const { period, startDate } = getPeriodBounds(rawPeriod);
  const teacherClassSet = await getTeacherClassSet(db);

  const students = await db.all(
    `SELECT id, username, full_name, grade_class, avatar_color, avatar_image, created_at
     FROM users
     WHERE role = 'student'
     ORDER BY LOWER(full_name) ASC`
  );

  const logQuery = startDate
    ? `SELECT user_id, COALESCE(SUM(pages_read), 0) AS pages_read, COUNT(*) AS logs_count
       FROM reading_logs
       WHERE log_date >= ?
       GROUP BY user_id`
    : `SELECT user_id, COALESCE(SUM(pages_read), 0) AS pages_read, COUNT(*) AS logs_count
       FROM reading_logs
       GROUP BY user_id`;

  const bookQuery = startDate
    ? `SELECT user_id, COUNT(*) AS books_finished
       FROM books
       WHERE status = 'finished' AND COALESCE(NULLIF(finished_at, ''), SUBSTR(updated_at, 1, 10)) >= ?
       GROUP BY user_id`
    : `SELECT user_id, COUNT(*) AS books_finished
       FROM books
       WHERE status = 'finished'
       GROUP BY user_id`;

  const [logRows, bookRows, clanRows, medalsMap] = await Promise.all([
    startDate ? db.all(logQuery, startDate) : db.all(logQuery),
    startDate ? db.all(bookQuery, startDate) : db.all(bookQuery),
    db.all(
      `SELECT cm.user_id, cm.clan_id, cm.role AS clan_role, c.name AS clan_name, c.badge_color AS clan_badge_color, c.avatar_image AS clan_avatar_image
       FROM clan_members cm
       JOIN clans c ON c.id = cm.clan_id`
    ),
    getUserMedalsMap(db),
  ]);

  const logsByUser = new Map(logRows.map((r) => [Number(r.user_id), r]));
  const booksByUser = new Map(bookRows.map((r) => [Number(r.user_id), r]));
  const clanByUser = new Map(clanRows.map((r) => [Number(r.user_id), r]));

  const rows = students.map((s) => {
    const l = logsByUser.get(Number(s.id));
    const b = booksByUser.get(Number(s.id));
    const c = clanByUser.get(Number(s.id));
    return {
      ...s,
      is_elementary: isElementaryClass(s.grade_class, teacherClassSet),
      medal: medalsMap.get(Number(s.id)) || null,
      pages_read: l ? Number(l.pages_read) || 0 : 0,
      logs_count: l ? Number(l.logs_count) || 0 : 0,
      books_finished: b ? Number(b.books_finished) || 0 : 0,
      clan_id: c ? Number(c.clan_id) : null,
      clan_name: c ? c.clan_name : null,
      clan_badge_color: c ? c.badge_badge_color || c.clan_badge_color : null,
      clan_role: c ? c.clan_role : null,
    };
  });

  return { period, startDate, teacherClassSet, rows };
}

function rankStudentsByBooks(list, limit = 10) {
  return [...list]
    .sort(
      (a, b) =>
        b.books_finished - a.books_finished ||
        b.pages_read - a.pages_read ||
        a.full_name.localeCompare(b.full_name)
    )
    .slice(0, limit)
    .map((s, idx) => ({ ...s, rank: idx + 1 }));
}

function rankStudentsByPages(list, limit = 10) {
  return [...list]
    .sort(
      (a, b) =>
        b.pages_read - a.pages_read ||
        b.books_finished - a.books_finished ||
        a.full_name.localeCompare(b.full_name)
    )
    .slice(0, limit)
    .map((s, idx) => ({ ...s, rank: idx + 1 }));
}

async function getSchoolLeaderboards(db, { period = 'month', limit = 10 } = {}) {
  const metrics = await getAllStudentsPeriodMetrics(db, period);
  const secondaryStudents = metrics.rows.filter((s) => !s.is_elementary);

  return {
    period: metrics.period,
    start_date: metrics.startDate,
    top_by_books: rankStudentsByBooks(secondaryStudents, limit),
    top_by_pages: rankStudentsByPages(secondaryStudents, limit),
  };
}

async function getClanMemberLeaderboards(db, clanId, period = 'month') {
  const metrics = await getAllStudentsPeriodMetrics(db, period);
  const members = metrics.rows.filter((s) => s.clan_id === Number(clanId));
  return {
    period: metrics.period,
    by_books: rankStudentsByBooks(members, members.length || 50),
    by_pages: rankStudentsByPages(members, members.length || 50),
  };
}

async function getClanLeaderboards(db, rawPeriod = 'month') {
  const [metrics, allMetrics, clans, members, peerCommentRows] = await Promise.all([
    getAllStudentsPeriodMetrics(db, rawPeriod),
    rawPeriod === 'all' ? Promise.resolve(null) : getAllStudentsPeriodMetrics(db, 'all'),
    db.all(
      `SELECT c.*, u.full_name AS leader_name
       FROM clans c
       LEFT JOIN users u ON u.id = c.leader_id
       ORDER BY c.id ASC`
    ),
    db.all('SELECT clan_id, user_id, role FROM clan_members'),
    db.all(
      `SELECT cm.clan_id, COUNT(*) AS cnt
       FROM reading_logs l
       JOIN clan_members cm ON cm.user_id = l.user_id
       WHERE TRIM(l.peer_comment) != ''
       GROUP BY cm.clan_id`
    ),
  ]);

  const peerMap = new Map(peerCommentRows.map((r) => [Number(r.clan_id), Number(r.cnt) || 0]));
  const studentMap = new Map(metrics.rows.map((s) => [Number(s.id), s]));
  const allStudentMap = new Map(((allMetrics || metrics).rows || []).map((s) => [Number(s.id), s]));
  const memberIdsByClan = new Map();
  for (const m of members) {
    const cid = Number(m.clan_id);
    if (!memberIdsByClan.has(cid)) memberIdsByClan.set(cid, []);
    memberIdsByClan.get(cid).push(Number(m.user_id));
  }

  const ranked = clans
    .map((c) => {
      const ids = memberIdsByClan.get(Number(c.id)) || [];
      let totalPages = 0;
      let totalBooks = 0;
      let totalLogs = 0;
      let activeMembers = 0;
      let allPages = 0;
      let allBooks = 0;
      let allLogs = 0;
      let allActive = 0;

      for (const uid of ids) {
        const st = studentMap.get(uid);
        if (st) {
          totalPages += st.pages_read;
          totalBooks += st.books_finished;
          totalLogs += st.logs_count;
          if (st.logs_count > 0 || st.books_finished > 0) activeMembers++;
        }
        const stAll = allStudentMap.get(uid);
        if (stAll) {
          allPages += stAll.pages_read;
          allBooks += stAll.books_finished;
          allLogs += stAll.logs_count;
          if (stAll.logs_count > 0 || stAll.books_finished > 0) allActive++;
        }
      }

      const memberCount = ids.length;
      const avgPages = memberCount > 0 ? Math.round(totalPages / memberCount) : 0;
      const clanMedalEval = evaluateTieredBadges(CLAN_BADGE_SPECS, {
        member_count: memberCount,
        all_time_pages: allPages,
        all_time_books: allBooks,
        all_time_logs: allLogs,
        active_members: allActive,
        peer_comments: peerMap.get(Number(c.id)) || 0,
      });

      return {
        id: Number(c.id),
        name: c.name,
        description: c.description || '',
        badge_color: c.badge_color || '#1F4D3A',
        avatar_image: c.avatar_image || '',
        invite_code: c.invite_code,
        leader_id: c.leader_id ? Number(c.leader_id) : null,
        leader_name: c.leader_name || '-',
        created_at: c.created_at,
        member_count: memberCount,
        active_members: activeMembers,
        total_pages: totalPages,
        total_books_finished: totalBooks,
        total_logs: totalLogs,
        avg_pages_per_member: avgPages,
        medal: clanMedalEval.highest_medal,
        medal_summary: clanMedalEval,
        badges: clanMedalEval.badges,
      };
    })
    .sort(
      (a, b) =>
        b.total_pages - a.total_pages ||
        b.total_books_finished - a.total_books_finished ||
        b.active_members - a.active_members ||
        a.name.localeCompare(b.name)
    )
    .map((c, idx) => ({ ...c, rank: idx + 1 }));

  return { period: metrics.period, clans: ranked };
}

async function getElementaryClassLeaderboard(db, rawPeriod = 'month') {
  const metrics = await getAllStudentsPeriodMetrics(db, rawPeriod);
  const { startDate } = metrics;

  const [teachers, sessionRows] = await Promise.all([
    db.all(
      `SELECT full_name, grade_class
       FROM users
       WHERE role = 'teacher' AND TRIM(grade_class) != ''
       ORDER BY id ASC`
    ),
    startDate
      ? db.all(
          `SELECT LOWER(TRIM(grade_class)) AS cls_key, grade_class, COUNT(*) AS sessions_count
           FROM classroom_sessions
           WHERE session_date >= ?
           GROUP BY LOWER(TRIM(grade_class)), grade_class`,
          startDate
        )
      : db.all(
          `SELECT LOWER(TRIM(grade_class)) AS cls_key, grade_class, COUNT(*) AS sessions_count
           FROM classroom_sessions
           GROUP BY LOWER(TRIM(grade_class)), grade_class`
        ),
  ]);

  const classMap = new Map();
  const ensureBucket = (gradeClass) => {
    const label = String(gradeClass || '').trim();
    const key = label.toLowerCase();
    if (!classMap.has(key)) {
      classMap.set(key, {
        grade_class: label,
        teachers: [],
        total_students: 0,
        active_students: 0,
        total_pages: 0,
        books_finished: 0,
        total_logs: 0,
        storytelling_sessions: 0,
      });
    }
    return classMap.get(key);
  };

  for (const tc of teachers) {
    if (!isElementaryClass(tc.grade_class, metrics.teacherClassSet)) continue;
    const bucket = ensureBucket(tc.grade_class);
    if (!bucket.teachers.includes(tc.full_name)) {
      bucket.teachers.push(tc.full_name);
    }
  }

  for (const st of metrics.rows) {
    if (!st.is_elementary) continue;
    const bucket = ensureBucket(st.grade_class);
    bucket.total_students += 1;
    if (st.logs_count > 0 || st.books_finished > 0) bucket.active_students += 1;
    bucket.total_pages += st.pages_read;
    bucket.books_finished += st.books_finished;
    bucket.total_logs += st.logs_count;
  }

  for (const sr of sessionRows) {
    const key = String(sr.cls_key || '').trim();
    if (!key) continue;
    if (classMap.has(key) || isElementaryClass(sr.grade_class, metrics.teacherClassSet)) {
      const bucket = ensureBucket(sr.grade_class);
      bucket.storytelling_sessions += Number(sr.sessions_count) || 0;
    }
  }

  const ranked = Array.from(classMap.values())
    .map((b) => ({
      ...b,
      teacher_names: b.teachers.join(', ') || '-',
      avg_pages_per_student:
        b.total_students > 0 ? Math.round(b.total_pages / b.total_students) : 0,
    }))
    .sort(
      (a, b) =>
        b.total_pages - a.total_pages ||
        b.books_finished - a.books_finished ||
        b.total_logs - a.total_logs ||
        b.active_students - a.active_students ||
        a.grade_class.localeCompare(b.grade_class)
    )
    .map((b, idx) => ({ ...b, rank: idx + 1 }));

  return { period: metrics.period, classes: ranked };
}

/**
 * Remove a member from a clan cleanly:
 * - Promotes the longest-standing remaining member if the departing user was leader.
 * - Deletes the clan if zero members remain.
 */
async function removeMemberFromClan(db, clanId, userId) {
  const clan = await db.get('SELECT * FROM clans WHERE id = ?', clanId);
  if (!clan) return { deleted_clan: false, new_leader_id: null };

  await db.run('DELETE FROM clan_members WHERE clan_id = ? AND user_id = ?', clanId, userId);

  const remaining = await db.all(
    `SELECT * FROM clan_members
     WHERE clan_id = ?
     ORDER BY joined_at ASC, id ASC`,
    clanId
  );

  if (remaining.length === 0) {
    await db.run('DELETE FROM clans WHERE id = ?', clanId);
    return { deleted_clan: true, new_leader_id: null };
  }

  if (Number(clan.leader_id) === Number(userId)) {
    const nextLeader = remaining[0];
    await db.run('UPDATE clans SET leader_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', nextLeader.user_id, clanId);
    await db.run("UPDATE clan_members SET role = 'leader' WHERE id = ?", nextLeader.id);
    return { deleted_clan: false, new_leader_id: Number(nextLeader.user_id) };
  }

  return { deleted_clan: false, new_leader_id: Number(clan.leader_id) };
}

/**
 * Group all students by class and rank students inside each class by reading performance.
 */
async function getAllClassesStudentRankings(db, rawPeriod = 'month') {
  const metrics = await getAllStudentsPeriodMetrics(db, rawPeriod);
  const teachers = await db.all(
    `SELECT full_name, grade_class
     FROM users
     WHERE role = 'teacher' AND TRIM(grade_class) != ''
     ORDER BY id ASC`
  );

  const teacherMap = new Map();
  for (const tc of teachers) {
    const key = String(tc.grade_class || '').trim().toLowerCase();
    if (!key) continue;
    if (!teacherMap.has(key)) teacherMap.set(key, []);
    if (!teacherMap.get(key).includes(tc.full_name)) {
      teacherMap.get(key).push(tc.full_name);
    }
  }

  const byClass = new Map();
  for (const st of metrics.rows) {
    const label = String(st.grade_class || '').trim() || '-';
    const key = label.toLowerCase();
    if (!byClass.has(key)) {
      byClass.set(key, {
        grade_class: label,
        is_elementary: isElementaryClass(label, metrics.teacherClassSet),
        teacher_names: (teacherMap.get(key) || []).join(', '),
        students: [],
      });
    }
    byClass.get(key).students.push(st);
  }

  const classes = Array.from(byClass.values())
    .map((cls) => {
      const rankedStudents = [...cls.students]
        .sort(
          (a, b) =>
            b.pages_read - a.pages_read ||
            b.books_finished - a.books_finished ||
            b.logs_count - a.logs_count ||
            a.full_name.localeCompare(b.full_name)
        )
        .map((st, idx) => ({
          rank: idx + 1,
          id: Number(st.id),
          full_name: st.full_name,
          username: st.username,
          grade_class: st.grade_class,
          avatar_color: st.avatar_color,
          avatar_image: st.avatar_image || '',
          medal: st.medal || null,
          pages_read: st.pages_read,
          books_finished: st.books_finished,
          logs_count: st.logs_count,
          clan_name: st.clan_name,
          clan_badge_color: st.clan_badge_color,
        }));

      const totalPages = rankedStudents.reduce((acc, s) => acc + s.pages_read, 0);
      const booksFinished = rankedStudents.reduce((acc, s) => acc + s.books_finished, 0);
      const activeStudents = rankedStudents.filter((s) => s.logs_count > 0 || s.books_finished > 0).length;

      return {
        grade_class: cls.grade_class,
        is_elementary: cls.is_elementary,
        teacher_names: cls.teacher_names,
        total_students: rankedStudents.length,
        active_students: activeStudents,
        total_pages: totalPages,
        books_finished: booksFinished,
        avg_pages_per_student:
          rankedStudents.length > 0 ? Math.round(totalPages / rankedStudents.length) : 0,
        students: rankedStudents,
      };
    })
    .sort((a, b) => {
      if (a.is_elementary !== b.is_elementary) return a.is_elementary ? -1 : 1;
      return b.total_pages - a.total_pages || a.grade_class.localeCompare(b.grade_class);
    });

  return { period: metrics.period, classes };
}

module.exports = {
  CLAN_BADGE_COLORS,
  CLAN_BADGE_SPECS,
  normalizePeriod,
  getPeriodBounds,
  getTeacherClassSet,
  isElementaryClass,
  generateClanInviteCode,
  getStudentClanMembership,
  getAllStudentsPeriodMetrics,
  getSchoolLeaderboards,
  getClanLeaderboards,
  getClanMemberLeaderboards,
  getElementaryClassLeaderboard,
  getAllClassesStudentRankings,
  removeMemberFromClan,
};
