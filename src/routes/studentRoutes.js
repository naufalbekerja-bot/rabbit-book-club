const express = require('express');
const QRCode = require('qrcode');
const { computeStudentStats } = require('../stats');
const { getTeacherClassSet, isElementaryClass } = require('../gamification');
const { attachPersonalReadingRoutes } = require('./personalRoutes');

function createStudentRoutes(db, authMiddleware) {
  const router = express.Router();
  router.use(authMiddleware.requireRole('student'));

  router.get('/dashboard', async (req, res) => {
    const [books, logs, stats, teacherClassSet] = await Promise.all([
      db.all(
        `SELECT b.*,
                (SELECT COUNT(*) FROM reading_logs l WHERE l.book_id = b.id) AS log_count,
                (SELECT MIN(l.log_date) FROM reading_logs l WHERE l.book_id = b.id) AS first_log_date,
                (SELECT MAX(l.log_date) FROM reading_logs l WHERE l.book_id = b.id) AS last_log_date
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
        medal: stats.medal || null,
      },
      stats,
      books,
      logs,
    });
  });

  attachPersonalReadingRoutes(router, db, '');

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
