const { todayISO } = require('./db');

function shiftDateISO(baseIso, deltaDays) {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function dayShortLabel(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return DAY_LABELS[dt.getUTCDay()];
}

async function computeStudentStats(db, userId) {
  const today = todayISO();
  const weekStart = shiftDateISO(today, -6);

  const bookRows = await db.all(
    'SELECT status, total_pages, current_page FROM books WHERE user_id = ?',
    userId
  );

  let booksReading = 0;
  let booksFinished = 0;
  let booksWant = 0;
  for (const b of bookRows) {
    if (b.status === 'reading') booksReading++;
    else if (b.status === 'finished') booksFinished++;
    else if (b.status === 'want_to_read') booksWant++;
  }

  const monthStart = `${today.slice(0, 7)}-01`;

  const logSummary =
    (await db.get(
      `SELECT
         COALESCE(SUM(pages_read), 0) AS total_pages_logged,
         COUNT(*) AS total_logs,
         MAX(log_date) AS last_log_date,
         COALESCE(SUM(CASE WHEN log_date >= ? THEN pages_read ELSE 0 END), 0) AS pages_this_week,
         COALESCE(SUM(CASE WHEN log_date >= ? THEN 1 ELSE 0 END), 0) AS logs_this_week,
         COALESCE(SUM(CASE WHEN log_date >= ? THEN pages_read ELSE 0 END), 0) AS pages_this_month,
         COALESCE(SUM(CASE WHEN LENGTH(TRIM(reflection)) >= 10 THEN 1 ELSE 0 END), 0) AS review_count,
         COALESCE(SUM(CASE WHEN activity_mode = 'library_visit' THEN 1 ELSE 0 END), 0) AS library_visit_count
       FROM reading_logs
       WHERE user_id = ?`,
      weekStart,
      weekStart,
      monthStart,
      userId
    )) || {};

  const distinctDates = (
    await db.all(
      'SELECT DISTINCT log_date FROM reading_logs WHERE user_id = ? ORDER BY log_date DESC',
      userId
    )
  ).map((r) => r.log_date);

  const dateSet = new Set(distinctDates);

  let streakDays = 0;
  let cursor = dateSet.has(today) ? today : shiftDateISO(today, -1);
  while (dateSet.has(cursor)) {
    streakDays++;
    cursor = shiftDateISO(cursor, -1);
  }

  const weekLogs = await db.all(
    `SELECT log_date, COALESCE(SUM(pages_read), 0) AS pages
     FROM reading_logs
     WHERE user_id = ? AND log_date >= ?
     GROUP BY log_date`,
    userId,
    weekStart
  );

  const pagesByDate = new Map(weekLogs.map((r) => [r.log_date, Number(r.pages) || 0]));
  const weeklyActivity = [];
  for (let i = -6; i <= 0; i++) {
    const d = shiftDateISO(today, i);
    const pages = pagesByDate.get(d) || 0;
    weeklyActivity.push({
      date: d,
      label: dayShortLabel(d),
      pages,
      logged: dateSet.has(d),
      isToday: d === today,
    });
  }

  const totalPagesLogged = Number(logSummary.total_pages_logged) || 0;
  const reviewCount = Number(logSummary.review_count) || 0;
  const libraryBookCount = bookRows.filter((b) => b.book_source === 'school_library').length;
  const libraryVisitCount = (Number(logSummary.library_visit_count) || 0) + libraryBookCount;

  const badges = [
    { id: 'first_book', unlocked: booksFinished >= 1, progress: Math.min(1, booksFinished), target: 1 },
    { id: 'streak_3', unlocked: streakDays >= 3, progress: Math.min(3, streakDays), target: 3 },
    { id: 'streak_7', unlocked: streakDays >= 7, progress: Math.min(7, streakDays), target: 7 },
    { id: 'active_reviewer', unlocked: reviewCount >= 3, progress: Math.min(3, reviewCount), target: 3 },
    { id: 'library_friend', unlocked: libraryVisitCount >= 2, progress: Math.min(2, libraryVisitCount), target: 2 },
    { id: 'page_master_500', unlocked: totalPagesLogged >= 500, progress: Math.min(500, totalPagesLogged), target: 500 },
    { id: 'bookworm_5', unlocked: booksFinished >= 5, progress: Math.min(5, booksFinished), target: 5 },
  ];

  return {
    total_books: bookRows.length,
    books_reading: booksReading,
    books_finished: booksFinished,
    books_want: booksWant,
    total_pages_logged: totalPagesLogged,
    total_logs: Number(logSummary.total_logs) || 0,
    pages_this_week: Number(logSummary.pages_this_week) || 0,
    logs_this_week: Number(logSummary.logs_this_week) || 0,
    pages_this_month: Number(logSummary.pages_this_month) || 0,
    review_count: reviewCount,
    last_log_date: logSummary.last_log_date || null,
    streak_days: streakDays,
    weekly_activity: weeklyActivity,
    badges,
  };
}

module.exports = {
  shiftDateISO,
  computeStudentStats,
};
