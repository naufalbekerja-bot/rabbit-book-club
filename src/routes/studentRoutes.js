const express = require('express');
const QRCode = require('qrcode');
const { getSetting, recordActivity, canSeeDemoData, attachSocialToPosts } = require('../db');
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
      getTeacherClassSet(db, req.user),
    ]);

    const showDemo = canSeeDemoData(req.user);
    const enrichedLogs = await attachSocialToPosts(db, logs, req.user);
    const isElementary = isElementaryClass(req.user.grade_class, teacherClassSet);
    const monthlyGoal = Number(req.user.monthly_goal_pages) || 200;
    const personalTargets = {
      daily_goal_pages: Number(req.user.daily_goal_pages) || 15,
      weekly_goal_pages: Number(req.user.weekly_goal_pages) || 100,
      monthly_goal_books: Number(req.user.monthly_goal_books) || 2,
      yearly_goal_books: Number(req.user.yearly_goal_books) || 24,
      monthly_goal_pages: monthlyGoal,
    };
    const [promptEnabled, promptEpoch, allowedClassesRaw, secClassRows, classTargetRow] = await Promise.all([
      getSetting(db, 'class_update_prompt_enabled', '0'),
      getSetting(db, 'class_update_prompt_epoch', ''),
      getSetting(db, 'class_update_allowed_classes', ''),
      db.all(
        `SELECT DISTINCT grade_class
         FROM users
         WHERE role = 'student' AND grade_class != '' ${showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0'}
         ORDER BY grade_class ASC`
      ),
      req.user.grade_class
        ? db.get(
            `SELECT ct.*, u.full_name AS updated_by_name
             FROM class_reading_targets ct
             LEFT JOIN users u ON u.id = ct.updated_by
             WHERE LOWER(TRIM(ct.grade_class)) = LOWER(TRIM(?))
             LIMIT 1`,
            req.user.grade_class
          )
        : Promise.resolve(null),
    ]);

    const configuredOptions = String(allowedClassesRaw || '')
      .split(',')
      .map((s) => s.trim())
      .filter((c) => c && !isElementaryClass(c, teacherClassSet));
    const discoveredOptions = secClassRows
      .map((r) => String(r.grade_class || '').trim())
      .filter((c) => c && !isElementaryClass(c, teacherClassSet));
    const classOptions = Array.from(new Set([...configuredOptions, ...discoveredOptions]));
    const needsClassUpdate =
      !isElementary &&
      promptEnabled === '1' &&
      Boolean(promptEpoch) &&
      String(req.user.class_confirmed_epoch || '') !== String(promptEpoch);

    const classTarget = classTargetRow
      ? {
          grade_class: classTargetRow.grade_class,
          daily_goal_pages: Number(classTargetRow.daily_goal_pages) || 10,
          weekly_goal_pages: Number(classTargetRow.weekly_goal_pages) || 60,
          monthly_goal_books: Number(classTargetRow.monthly_goal_books) || 2,
          yearly_goal_books: Number(classTargetRow.yearly_goal_books) || 20,
          updated_by_name: classTargetRow.updated_by_name || '',
          updated_at: classTargetRow.updated_at || '',
        }
      : null;

    res.json({
      user: {
        ...req.user,
        ...personalTargets,
        is_elementary: isElementary,
        medal: stats.medal || null,
      },
      personal_targets: personalTargets,
      class_target: classTarget,
      class_update_prompt: {
        required: needsClassUpdate,
        epoch: promptEpoch,
        current_class: req.user.grade_class,
        options: classOptions,
      },
      stats,
      books,
      logs: enrichedLogs,
    });
  });

  router.post('/confirm-class', async (req, res) => {
    const teacherClassSet = await getTeacherClassSet(db, req.user);
    if (isElementaryClass(req.user.grade_class, teacherClassSet)) {
      return res.status(403).json({
        error: 'Self class updates are only enabled for SMP & SMA student accounts.',
      });
    }
    const cleanClass = String((req.body && req.body.grade_class) || '').trim();
    if (!cleanClass || cleanClass.length > 40) {
      return res.status(400).json({ error: 'Please select or enter your new class (max 40 characters).' });
    }
    if (isElementaryClass(cleanClass, teacherClassSet)) {
      return res.status(400).json({ error: 'Please enter a valid SMP/SMA class.' });
    }
    if (cleanClass.toLowerCase() === String(req.user.grade_class || '').trim().toLowerCase()) {
      return res.status(400).json({
        error: 'New class must be different from your current class before continuing.',
      });
    }

    let epoch = await getSetting(db, 'class_update_prompt_epoch', '');
    if (!epoch) epoch = String(Date.now());

    await db.run(
      'UPDATE users SET grade_class = ?, class_confirmed_epoch = ? WHERE id = ?',
      cleanClass,
      epoch,
      req.user.id
    );

    await recordActivity(db, {
      user: { ...req.user, grade_class: cleanClass },
      eventType: 'class_update',
      targetTitle: cleanClass,
      messageId: `${req.user.full_name} baru saja memperbarui kelas ke ${cleanClass}`,
      messageEn: `${req.user.full_name} just updated their class to ${cleanClass}`,
    });

    return res.json({ ok: true, grade_class: cleanClass, class_confirmed_epoch: epoch });
  });

  attachPersonalReadingRoutes(router, db, '');

  router.get('/member-card', async (req, res) => {
    const teacherClassSet = await getTeacherClassSet(db, req.user);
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
