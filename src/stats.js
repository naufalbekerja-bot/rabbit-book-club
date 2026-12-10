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

const TIER_ORDER = ['bronze', 'silver', 'gold'];
const POINT_RULES = {
  page: 1,
  book_finished: 20,
  reflection: 5,
  class_library_visit: 15,
};

const READER_BADGE_SPECS = [
  { id: 'finisher', key: 'books_finished', targets: { bronze: 1, silver: 5, gold: 12 } },
  { id: 'streak', key: 'streak_days', targets: { bronze: 3, silver: 7, gold: 14 } },
  { id: 'pages', key: 'total_pages_logged', targets: { bronze: 200, silver: 750, gold: 2000 } },
  { id: 'sessions', key: 'total_logs', targets: { bronze: 5, silver: 20, gold: 45 } },
  { id: 'bookshelf', key: 'total_books', targets: { bronze: 2, silver: 6, gold: 12 } },
  { id: 'monthly', key: 'pages_this_month', targets: { bronze: 150, silver: 400, gold: 1000 } },
];

/**
 * Evaluate 6 challenges progressively across bronze -> silver -> gold tiers.
 */
function evaluateTieredBadges(specs, values = {}) {
  const getVal = (key) => Number(values[key]) || 0;
  const tierComplete = (tier) => specs.every((s) => getVal(s.key) >= s.targets[tier]);

  const bronzeEarned = tierComplete('bronze');
  const silverEarned = bronzeEarned && tierComplete('silver');
  const goldEarned = silverEarned && tierComplete('gold');

  const highest_medal = goldEarned ? 'gold' : silverEarned ? 'silver' : bronzeEarned ? 'bronze' : null;
  const current_tier = !bronzeEarned ? 'bronze' : !silverEarned ? 'silver' : 'gold';

  const badges = specs.map((s) => {
    const rawVal = getVal(s.key);
    const target = s.targets[current_tier];
    const unlocked = rawVal >= target;
    return {
      id: s.id,
      tier: current_tier,
      unlocked,
      locked: !unlocked,
      progress: Math.min(target, rawVal),
      target,
      raw_value: rawVal,
    };
  });

  return {
    highest_medal,
    current_tier,
    earned_medals: {
      bronze: bronzeEarned,
      silver: silverEarned,
      gold: goldEarned,
    },
    unlocked_in_tier: badges.filter((b) => b.unlocked).length,
    total_badges: specs.length,
    badges,
  };
}

function computeStreakFromSet(dateSet, today) {
  let streakDays = 0;
  let cursor = dateSet.has(today) ? today : shiftDateISO(today, -1);
  while (dateSet.has(cursor)) {
    streakDays++;
    cursor = shiftDateISO(cursor, -1);
  }
  return streakDays;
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

  const visitSummary =
    (await db.get(
      `SELECT COUNT(*) AS visits_count, COALESCE(SUM(points), 0) AS visit_points
       FROM class_library_visit_attendees
       WHERE user_id = ?`,
      userId
    )) || {};

  const totalPagesLogged = Number(logSummary.total_pages_logged) || 0;
  const totalLogs = Number(logSummary.total_logs) || 0;
  const pagesThisMonth = Number(logSummary.pages_this_month) || 0;
  const reviewCount = Number(logSummary.review_count) || 0;
  const classVisitsCount = Number(visitSummary.visits_count) || 0;
  const classVisitPoints = Number(visitSummary.visit_points) || 0;
  const totalPoints =
    totalPagesLogged * POINT_RULES.page +
    booksFinished * POINT_RULES.book_finished +
    reviewCount * POINT_RULES.reflection +
    classVisitPoints;

  const medalEval = evaluateTieredBadges(READER_BADGE_SPECS, {
    books_finished: booksFinished,
    streak_days: streakDays,
    total_pages_logged: totalPagesLogged,
    total_logs: totalLogs,
    total_books: bookRows.length,
    pages_this_month: pagesThisMonth,
  });

  return {
    total_books: bookRows.length,
    books_reading: booksReading,
    books_finished: booksFinished,
    books_want: booksWant,
    total_pages_logged: totalPagesLogged,
    total_logs: totalLogs,
    pages_this_week: Number(logSummary.pages_this_week) || 0,
    logs_this_week: Number(logSummary.logs_this_week) || 0,
    pages_this_month: pagesThisMonth,
    review_count: reviewCount,
    class_visits_count: classVisitsCount,
    points: totalPoints,
    last_log_date: logSummary.last_log_date || null,
    streak_days: streakDays,
    weekly_activity: weeklyActivity,
    medal: medalEval.highest_medal,
    medal_summary: medalEval,
    badges: medalEval.badges,
  };
}

/**
 * Batch-compute highest earned medal ('gold' | 'silver' | 'bronze' | null) per user ID.
 */
async function getUserMedalsMap(db) {
  const today = todayISO();
  const monthStart = `${today.slice(0, 7)}-01`;

  const [bookRows, logRows, dateRows] = await Promise.all([
    db.all(
      `SELECT user_id, COUNT(*) AS total_books,
              SUM(CASE WHEN status = 'finished' THEN 1 ELSE 0 END) AS books_finished
       FROM books GROUP BY user_id`
    ),
    db.all(
      `SELECT user_id, COUNT(*) AS total_logs,
              COALESCE(SUM(pages_read), 0) AS total_pages_logged,
              COALESCE(SUM(CASE WHEN log_date >= ? THEN pages_read ELSE 0 END), 0) AS pages_this_month
       FROM reading_logs GROUP BY user_id`,
      monthStart
    ),
    db.all('SELECT DISTINCT user_id, log_date FROM reading_logs'),
  ]);

  const booksByUser = new Map(bookRows.map((r) => [Number(r.user_id), r]));
  const logsByUser = new Map(logRows.map((r) => [Number(r.user_id), r]));
  const datesByUser = new Map();
  for (const r of dateRows) {
    const uid = Number(r.user_id);
    if (!datesByUser.has(uid)) datesByUser.set(uid, new Set());
    datesByUser.get(uid).add(r.log_date);
  }

  const allUserIds = new Set([...booksByUser.keys(), ...logsByUser.keys(), ...datesByUser.keys()]);
  const medalsMap = new Map();
  for (const uid of allUserIds) {
    const b = booksByUser.get(uid) || {};
    const l = logsByUser.get(uid) || {};
    const dSet = datesByUser.get(uid) || new Set();
    const evalRes = evaluateTieredBadges(READER_BADGE_SPECS, {
      books_finished: Number(b.books_finished) || 0,
      streak_days: computeStreakFromSet(dSet, today),
      total_pages_logged: Number(l.total_pages_logged) || 0,
      total_logs: Number(l.total_logs) || 0,
      total_books: Number(b.total_books) || 0,
      pages_this_month: Number(l.pages_this_month) || 0,
    });
    medalsMap.set(uid, evalRes.highest_medal);
  }
  return medalsMap;
}

module.exports = {
  TIER_ORDER,
  POINT_RULES,
  READER_BADGE_SPECS,
  evaluateTieredBadges,
  shiftDateISO,
  computeStudentStats,
  getUserMedalsMap,
};
