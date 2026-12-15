const express = require('express');
const { validateImageDataUrl, recordActivity, canSeeDemoData, attachSocialToPosts, getSetting, setSetting } = require('../db');
const { getUserMedalsMap } = require('../stats');
const {
  CLAN_BADGE_COLORS,
  getTeacherClassSet,
  isElementaryClass,
  classifySchoolUnit,
  generateClanInviteCode,
  getStudentClanMembership,
  getSchoolLeaderboards,
  getStudentClassLeaderboard,
  getClanLeaderboards,
  getClanMemberLeaderboards,
  getElementaryClassLeaderboard,
  removeMemberFromClan,
} = require('../gamification');

function createClubRoutes(db, authMiddleware) {
  const router = express.Router();
  router.use(authMiddleware.requireAuth);

  async function ensureSecondaryStudent(req, res) {
    if (req.user.role !== 'student') {
      res.status(403).json({ error: 'Only student accounts can join or manage a Klan.' });
      return false;
    }
    const teacherClassSet = await getTeacherClassSet(db, req.user);
    if (isElementaryClass(req.user.grade_class, teacherClassSet)) {
      res.status(403).json({ error: 'Klan is only available for SMP & SMA student accounts.' });
      return false;
    }
    return true;
  }

  router.get('/feed', async (req, res) => {
    const isStudent = req.user.role === 'student';
    const showDemo = canSeeDemoData(req.user);
    const demoUserFilter = showDemo ? '' : 'AND COALESCE(u.is_demo, 0) = 0';

    if (isStudent) {
      const teacherClassSet = await getTeacherClassSet(db, req.user);
      const isElem = isElementaryClass(req.user.grade_class, teacherClassSet);
      let studentPosts = [];
      if (isElem) {
        // SD students stay separated from SMP/SMA open social feed
        studentPosts = await db.all(
          `SELECT l.*,
                  'student_log' AS feed_type,
                  u.full_name AS student_name,
                  u.username AS student_username,
                  u.grade_class AS student_class,
                  u.avatar_color AS student_color,
                  u.avatar_image AS student_avatar_image,
                  b.title AS book_title,
                  b.author AS book_author,
                  b.genre AS book_genre,
                  b.total_pages AS book_total_pages,
                  b.current_page AS book_current_page,
                  b.status AS book_status,
                  b.cover_color AS book_cover_color,
                  b.cover_image AS book_cover_image,
                  b.book_source AS book_source,
                  p.full_name AS peer_comment_author,
                  p.grade_class AS peer_comment_class
           FROM reading_logs l
           JOIN users u ON u.id = l.user_id
           JOIN books b ON b.id = l.book_id
           LEFT JOIN users p ON p.id = l.peer_comment_by
           WHERE l.user_id = ?
             AND l.activity_mode != 'storytelling'
           ORDER BY l.log_date DESC, l.id DESC
           LIMIT 50`,
          req.user.id
        );
      } else {
        // Open Reading Feed for all SMP & SMA students combined (filterable in UI by All / My Class / SMP / SMA)
        const rawSecPosts = await db.all(
          `SELECT l.*,
                  'student_log' AS feed_type,
                  u.full_name AS student_name,
                  u.username AS student_username,
                  u.grade_class AS student_class,
                  u.avatar_color AS student_color,
                  u.avatar_image AS student_avatar_image,
                  b.title AS book_title,
                  b.author AS book_author,
                  b.genre AS book_genre,
                  b.total_pages AS book_total_pages,
                  b.current_page AS book_current_page,
                  b.status AS book_status,
                  b.cover_color AS book_cover_color,
                  b.cover_image AS book_cover_image,
                  b.book_source AS book_source,
                  p.full_name AS peer_comment_author,
                  p.grade_class AS peer_comment_class
           FROM reading_logs l
           JOIN users u ON u.id = l.user_id
           JOIN books b ON b.id = l.book_id
           LEFT JOIN users p ON p.id = l.peer_comment_by
           WHERE u.role = 'student'
             AND l.activity_mode != 'storytelling'
             ${demoUserFilter}
           ORDER BY l.log_date DESC, l.id DESC
           LIMIT 400`
        );
        studentPosts = rawSecPosts
          .filter((row) => !isElementaryClass(row.student_class, teacherClassSet))
          .slice(0, 120)
          .map((row) => ({
            ...row,
            school_unit: classifySchoolUnit(row.student_class, teacherClassSet),
          }));
      }

      const medalsMap = await getUserMedalsMap(db);
      const enriched = await attachSocialToPosts(
        db,
        studentPosts.map((p) => ({
          ...p,
          student_medal: medalsMap.get(Number(p.user_id)) || null,
        })),
        req.user
      );
      return res.json({
        posts: enriched,
        is_elementary: isElem,
        in_clan: false,
        clan: null,
      });
    }

    const demoTeacherFilter = showDemo ? '' : 'AND COALESCE(t.is_demo, 0) = 0';
    const [studentPosts, teacherSessions] = await Promise.all([
      db.all(
        `SELECT l.*,
                'student_log' AS feed_type,
                u.full_name AS student_name,
                u.username AS student_username,
                u.grade_class AS student_class,
                u.avatar_color AS student_color,
                u.avatar_image AS student_avatar_image,
                b.title AS book_title,
                b.author AS book_author,
                b.genre AS book_genre,
                b.total_pages AS book_total_pages,
                b.current_page AS book_current_page,
                b.status AS book_status,
                b.cover_color AS book_cover_color,
                b.cover_image AS book_cover_image,
                b.book_source AS book_source,
                p.full_name AS peer_comment_author,
                p.grade_class AS peer_comment_class
         FROM reading_logs l
         JOIN users u ON u.id = l.user_id
         JOIN books b ON b.id = l.book_id
         LEFT JOIN users p ON p.id = l.peer_comment_by
         WHERE u.role = 'student' AND l.activity_mode != 'storytelling' ${demoUserFilter}
         ORDER BY l.log_date DESC, l.id DESC
         LIMIT 50`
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
         WHERE 1=1 ${demoTeacherFilter}
         ORDER BY s.session_date DESC, s.id DESC
         LIMIT 20`
      ),
    ]);

    const medalsMap = await getUserMedalsMap(db);
    const mergedPosts = [...studentPosts, ...teacherSessions]
      .sort((a, b) => String(b.log_date).localeCompare(String(a.log_date)) || b.id - a.id)
      .slice(0, 60)
      .map((p) => ({
        ...p,
        student_medal: p.feed_type === 'teacher_session'
          ? medalsMap.get(Number(p.teacher_id)) || null
          : medalsMap.get(Number(p.user_id)) || null,
      }));
    const posts = await attachSocialToPosts(db, mergedPosts, req.user);

    return res.json({ posts, in_clan: false, clan: null });
  });

  async function loadTargetActivity(targetType, targetId) {
    if (targetType === 'teacher_session') {
      return db.get(
        `SELECT s.*,
                'teacher_session' AS feed_type,
                s.teacher_id AS owner_id,
                u.role AS owner_role,
                COALESCE(u.is_demo, 0) AS owner_is_demo,
                s.book_title AS book_title
         FROM classroom_sessions s
         LEFT JOIN users u ON u.id = s.teacher_id
         WHERE s.id = ?`,
        targetId
      );
    }
    return db.get(
      `SELECT l.*,
              'student_log' AS feed_type,
              l.user_id AS owner_id,
              u.role AS owner_role,
              u.grade_class AS owner_class,
              COALESCE(u.is_demo, 0) AS owner_is_demo,
              b.title AS book_title
       FROM reading_logs l
       JOIN users u ON u.id = l.user_id
       LEFT JOIN books b ON b.id = l.book_id
       WHERE l.id = ?`,
      targetId
    );
  }

  async function handleLikeToggle(req, res, targetType, targetId) {
    if (targetType !== 'reading_log' && targetType !== 'teacher_session') {
      return res.status(400).json({ error: 'Invalid activity type.' });
    }
    const target = await loadTargetActivity(targetType, targetId);
    if (!target) {
      return res.status(404).json({ error: 'Activity not found.' });
    }
    if (!canSeeDemoData(req.user) && Number(target.owner_is_demo) === 1) {
      return res.status(403).json({ error: 'Activity is not accessible.' });
    }

    const needsTierCheck =
      targetType === 'reading_log' && req.user.role === 'student' && Number(target.owner_id) !== Number(req.user.id);
    const showDemo = canSeeDemoData(req.user);

    const [teacherClassSet, existing] = await Promise.all([
      needsTierCheck ? getTeacherClassSet(db, req.user) : null,
      db.get(
        'SELECT id FROM activity_likes WHERE target_type = ? AND target_id = ? AND user_id = ?',
        targetType,
        targetId,
        req.user.id
      ),
    ]);
    if (needsTierCheck) {
      const actorIsElem = isElementaryClass(req.user.grade_class, teacherClassSet);
      const ownerIsElem = isElementaryClass(target.owner_class, teacherClassSet);
      if (actorIsElem !== ownerIsElem || target.owner_role !== 'student') {
        return res.status(403).json({ error: 'You can only like peer reading activities in your school level.' });
      }
    }

    let liked = false;
    const pending = [];
    if (existing) {
      await db.run('DELETE FROM activity_likes WHERE id = ?', existing.id);
      liked = false;
    } else {
      await db.run(
        `INSERT INTO activity_likes (target_type, target_id, user_id)
         VALUES (?, ?, ?)
         ON CONFLICT(target_type, target_id, user_id) DO NOTHING`,
        targetType,
        targetId,
        req.user.id
      );
      liked = true;
      const bookTitle = target.book_title || 'aktivitas membaca';
      if (Number(target.owner_id) !== Number(req.user.id)) {
        pending.push(
          recordActivity(db, {
            user: req.user,
            eventType: 'activity_like',
            targetId,
            targetTitle: bookTitle,
            messageId: `${req.user.full_name} menyukai aktivitas bacaan "${bookTitle}"`,
            messageEn: `${req.user.full_name} liked reading activity "${bookTitle}"`,
            pushRecipients: [target.owner_id],
            pushTitle: 'Rabbit · Suka Baru',
            pushTab: target.owner_role === 'teacher' ? 'teacher-feed' : 'feed',
          })
        );
      }
    }

    const [cntRow] = await Promise.all([
      db.get(
        `SELECT COUNT(*) AS cnt
         FROM activity_likes al
         JOIN users u ON u.id = al.user_id
         WHERE al.target_type = ? AND al.target_id = ? ${showDemo ? '' : 'AND COALESCE(u.is_demo, 0) = 0'}`,
        targetType,
        targetId
      ),
      ...pending,
    ]);
    return res.json({
      ok: true,
      target_type: targetType,
      target_id: targetId,
      liked,
      likes_count: Number(cntRow && cntRow.cnt) || 0,
    });
  }

  async function handleCommentUpsert(req, res, targetType, targetId) {
    if (targetType !== 'reading_log' && targetType !== 'teacher_session') {
      return res.status(400).json({ error: 'Invalid activity type.' });
    }
    const existing = await loadTargetActivity(targetType, targetId);
    if (!existing) {
      return res.status(404).json({ error: 'Post not found.' });
    }
    if (!canSeeDemoData(req.user) && Number(existing.owner_is_demo) === 1) {
      return res.status(403).json({ error: 'Post not accessible.' });
    }
    if (Number(existing.owner_id) === Number(req.user.id)) {
      return res.status(403).json({
        error: 'You cannot add a peer comment on your own post.',
      });
    }

    if (req.user.role === 'student') {
      if (targetType !== 'reading_log' || existing.owner_role !== 'student') {
        return res.status(403).json({ error: 'Students can only comment on peer student reading posts.' });
      }
      const teacherClassSet = await getTeacherClassSet(db, req.user);
      const actorIsElem = isElementaryClass(req.user.grade_class, teacherClassSet);
      const ownerIsElem = isElementaryClass(existing.owner_class, teacherClassSet);
      if (actorIsElem !== ownerIsElem) {
        return res.status(403).json({
          error: 'You can only comment on posts within your school level (SD vs SMP/SMA).',
        });
      }
    }

    if (req.user.role === 'teacher' && targetType === 'reading_log' && existing.owner_role !== 'teacher') {
      return res.status(403).json({
        error: 'Teachers can only leave peer comments on fellow teacher reflections.',
      });
    }

    const cleanComment = String((req.body && req.body.comment) || '').trim();
    if (!cleanComment) {
      return res.status(400).json({ error: 'Please write a comment.' });
    }
    if (cleanComment.length > 400) {
      return res.status(400).json({ error: 'Comment must be under 400 characters.' });
    }

    await db.run(
      `INSERT INTO activity_comments (target_type, target_id, user_id, comment_text)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(target_type, target_id, user_id)
       DO UPDATE SET comment_text = excluded.comment_text, updated_at = CURRENT_TIMESTAMP`,
      targetType,
      targetId,
      req.user.id,
      cleanComment
    );

    if (targetType === 'reading_log' && (!existing.peer_comment || Number(existing.peer_comment_by) === Number(req.user.id))) {
      await db.run(
        `UPDATE reading_logs
         SET peer_comment = ?, peer_comment_by = ?, peer_comment_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        cleanComment,
        req.user.id,
        targetId
      );
    }

    const updatedRaw = await loadTargetActivity(targetType, targetId);
    const [enriched] = await attachSocialToPosts(db, [updatedRaw], req.user);

    const commentedTitle = (updatedRaw && updatedRaw.book_title) || 'buku teman';
    await recordActivity(db, {
      user: req.user,
      eventType: 'peer_comment',
      targetId,
      targetTitle: commentedTitle,
      messageId: `${req.user.full_name} baru saja mengomentari review "${commentedTitle}"`,
      messageEn: `${req.user.full_name} just commented on a review of "${commentedTitle}"`,
      pushRecipients: [existing.owner_id],
      pushTitle: 'Rabbit · Komentar Baru',
      pushTab: existing.owner_role === 'teacher' ? 'teacher-feed' : 'feed',
    });

    return res.json({
      post: enriched,
      comments: enriched.comments,
      comments_count: enriched.comments_count,
      my_comment: enriched.my_comment,
    });
  }

  async function handleCommentDelete(req, res, targetType, targetId) {
    if (targetType !== 'reading_log' && targetType !== 'teacher_session') {
      return res.status(400).json({ error: 'Invalid activity type.' });
    }
    const existing = await loadTargetActivity(targetType, targetId);
    if (!existing) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    const mine = await db.get(
      'SELECT * FROM activity_comments WHERE target_type = ? AND target_id = ? AND user_id = ?',
      targetType,
      targetId,
      req.user.id
    );
    if (mine) {
      await db.run('DELETE FROM activity_comments WHERE id = ?', mine.id);
    } else if (req.user.role === 'librarian') {
      const requestedId = Number.parseInt((req.query && req.query.commentId) || '0', 10);
      if (requestedId > 0) {
        await db.run(
          'DELETE FROM activity_comments WHERE id = ? AND target_type = ? AND target_id = ?',
          requestedId,
          targetType,
          targetId
        );
      } else if (existing.peer_comment) {
        await db.run(
          'DELETE FROM activity_comments WHERE target_type = ? AND target_id = ? AND user_id = ?',
          targetType,
          targetId,
          existing.peer_comment_by
        );
      } else {
        return res.status(404).json({ error: 'No comment to remove.' });
      }
    } else {
      return res.status(404).json({ error: 'No comment to remove.' });
    }

    if (targetType === 'reading_log') {
      const nextFallback = await db.get(
        `SELECT user_id, comment_text, created_at
         FROM activity_comments
         WHERE target_type = 'reading_log' AND target_id = ?
         ORDER BY id ASC LIMIT 1`,
        targetId
      );
      if (nextFallback) {
        await db.run(
          `UPDATE reading_logs SET peer_comment = ?, peer_comment_by = ?, peer_comment_at = ? WHERE id = ?`,
          nextFallback.comment_text,
          nextFallback.user_id,
          nextFallback.created_at,
          targetId
        );
      } else {
        await db.run(
          `UPDATE reading_logs SET peer_comment = '', peer_comment_by = NULL, peer_comment_at = NULL WHERE id = ?`,
          targetId
        );
      }
    }

    return res.json({ ok: true });
  }

  router.post('/activities/:targetType/:targetId/like', async (req, res) => {
    const targetId = Number.parseInt(req.params.targetId, 10);
    return handleLikeToggle(req, res, req.params.targetType, targetId);
  });

  router.post('/activities/:targetType/:targetId/comment', async (req, res) => {
    const targetId = Number.parseInt(req.params.targetId, 10);
    return handleCommentUpsert(req, res, req.params.targetType, targetId);
  });

  router.delete('/activities/:targetType/:targetId/comment', async (req, res) => {
    const targetId = Number.parseInt(req.params.targetId, 10);
    return handleCommentDelete(req, res, req.params.targetType, targetId);
  });

  router.post('/posts/:logId/comment', async (req, res) => {
    const logId = Number.parseInt(req.params.logId, 10);
    return handleCommentUpsert(req, res, 'reading_log', logId);
  });

  router.delete('/posts/:logId/comment', async (req, res) => {
    const logId = Number.parseInt(req.params.logId, 10);
    return handleCommentDelete(req, res, 'reading_log', logId);
  });

  // Leaderboards: School Top 10 (SMP/SMA), Inter-Clan, My Clan Members, Elementary Class Rankings
  router.get('/rankings', async (req, res) => {
    const period = req.query.period || 'month';
    const [teacherClassSet, schoolRank, sdRank, myClassRank] = await Promise.all([
      getTeacherClassSet(db, req.user),
      getSchoolLeaderboards(db, { period, limit: 10, viewerUser: req.user }),
      getElementaryClassLeaderboard(db, period, req.user),
      req.user.role === 'student' ? getStudentClassLeaderboard(db, req.user.grade_class, period, req.user) : null,
    ]);

    const isElementaryStudent =
      req.user.role === 'student' && isElementaryClass(req.user.grade_class, teacherClassSet);

    return res.json({
      period: schoolRank.period,
      school_top_books: schoolRank.top_by_books,
      school_top_pages: schoolRank.top_by_pages,
      school_top_points: schoolRank.top_by_points,
      clan_rankings: [],
      elementary_classes: sdRank.classes,
      elementary_by_grade: sdRank.by_grade || [],
      my_class_rankings: myClassRank,
      my_clan_id: null,
      my_clan_rankings: null,
      is_elementary_student: isElementaryStudent,
    });
  });

  // Get current user's clan status + public directory of Klans
  router.get('/clans', async (req, res) => {
    const period = req.query.period || 'month';
    const showDemo = canSeeDemoData(req.user);
    const teacherClassSet = await getTeacherClassSet(db, req.user);
    const isElementary =
      req.user.role === 'student' && isElementaryClass(req.user.grade_class, teacherClassSet);

    const [clanBoard, myClan, pendingMine, medalsMap] = await Promise.all([
      getClanLeaderboards(db, period, req.user),
      req.user.role === 'student' ? getStudentClanMembership(db, req.user.id) : null,
      req.user.role === 'student'
        ? db.all(
            "SELECT clan_id FROM clan_join_requests WHERE user_id = ? AND status = 'pending'",
            req.user.id
          )
        : [],
      getUserMedalsMap(db),
    ]);

    let myMembers = [];
    let myClanRankings = null;
    let joinRequests = [];
    let enrichedMyClan = myClan;

    if (myClan) {
      const boardClan = clanBoard.clans.find((c) => Number(c.id) === Number(myClan.id));
      if (boardClan) {
        enrichedMyClan = {
          ...myClan,
          medal: boardClan.medal || null,
          medal_summary: boardClan.medal_summary || null,
          badges: boardClan.badges || [],
        };
      }
      myClanRankings = await getClanMemberLeaderboards(db, myClan.id, period, req.user);
      const rawMembers = await db.all(
        `SELECT u.id, u.username, u.full_name, u.grade_class, u.avatar_color, u.avatar_image, cm.role AS clan_role, cm.joined_at
         FROM clan_members cm
         JOIN users u ON u.id = cm.user_id
         WHERE cm.clan_id = ? ${showDemo ? '' : 'AND COALESCE(u.is_demo, 0) = 0'}
         ORDER BY CASE cm.role WHEN 'leader' THEN 0 ELSE 1 END, cm.joined_at ASC, u.full_name ASC`,
        myClan.id
      );
      const statsMap = new Map(
        (myClanRankings.by_points || myClanRankings.by_pages).map((m) => [Number(m.id), m])
      );
      myMembers = rawMembers.map((m) => {
        const st = statsMap.get(Number(m.id));
        return {
          ...m,
          medal: (st && st.medal) || medalsMap.get(Number(m.id)) || null,
          pages_read: st ? st.pages_read : 0,
          books_finished: st ? st.books_finished : 0,
          class_visits_count: st ? st.class_visits_count : 0,
          points: st ? st.points : 0,
        };
      });

      if (Number(myClan.leader_id) === Number(req.user.id)) {
        joinRequests = await db.all(
          `SELECT r.*, u.full_name, u.username, u.grade_class, u.avatar_color, u.avatar_image
           FROM clan_join_requests r
           JOIN users u ON u.id = r.user_id
           WHERE r.clan_id = ? AND r.status = 'pending'
           ORDER BY r.created_at ASC, r.id ASC`,
          myClan.id
        );
      }
    }

    return res.json({
      period: clanBoard.period,
      is_elementary: isElementary,
      my_clan: enrichedMyClan,
      my_members: myMembers,
      my_clan_rankings: myClanRankings,
      join_requests: joinRequests,
      my_pending_request_clan_ids: pendingMine.map((r) => Number(r.clan_id)),
      clans: clanBoard.clans.map(({ invite_code, ...publicClan }) => publicClan),
    });
  });

  // Create a new Klan (student becomes leader)
  router.post('/clans', async (req, res) => {
    if (!(await ensureSecondaryStudent(req, res))) return;

    const existingMembership = await getStudentClanMembership(db, req.user.id);
    if (existingMembership) {
      return res.status(409).json({ error: 'Leave your current Klan before creating a new one.' });
    }

    const { name = '', description = '', badge_color = '' } = req.body || {};
    const cleanName = String(name).trim();
    const cleanDesc = String(description).trim();

    if (cleanName.length < 3 || cleanName.length > 40) {
      return res.status(400).json({ error: 'Klan name must be 3–40 characters.' });
    }
    if (cleanDesc.length > 200) {
      return res.status(400).json({ error: 'Description must be under 200 characters.' });
    }

    const duplicate = await db.get('SELECT id FROM clans WHERE LOWER(name) = ?', cleanName.toLowerCase());
    if (duplicate) {
      return res.status(409).json({ error: 'That Klan name is already taken.' });
    }

    const color = CLAN_BADGE_COLORS.includes(badge_color)
      ? badge_color
      : CLAN_BADGE_COLORS[Math.floor(Math.random() * CLAN_BADGE_COLORS.length)];
    const inviteCode = await generateClanInviteCode(db);

    const created = await db.run(
      `INSERT INTO clans (name, description, badge_color, invite_code, leader_id)
       VALUES (?, ?, ?, ?, ?)`,
      cleanName,
      cleanDesc,
      color,
      inviteCode,
      req.user.id
    );
    const clanId = created.lastInsertRowid;

    await db.run(
      `INSERT INTO clan_members (clan_id, user_id, role) VALUES (?, ?, 'leader')`,
      clanId,
      req.user.id
    );
    await db.run(
      "UPDATE clan_join_requests SET status = 'rejected', resolved_at = CURRENT_TIMESTAMP WHERE user_id = ? AND status = 'pending'",
      req.user.id
    );

    const clan = await getStudentClanMembership(db, req.user.id);
    await recordActivity(db, {
      user: req.user,
      eventType: 'clan_create',
      targetTitle: cleanName,
      messageId: `${req.user.full_name} baru saja membuat klan "${cleanName}"`,
      messageEn: `${req.user.full_name} just created Klan "${cleanName}"`,
    });
    return res.status(201).json({ clan });
  });

  // Join directly using a Klan invite code
  router.post('/clans/join-code', async (req, res) => {
    if (!(await ensureSecondaryStudent(req, res))) return;

    const existingMembership = await getStudentClanMembership(db, req.user.id);
    if (existingMembership) {
      return res.status(409).json({ error: 'You are already in a Klan. Leave it first to switch.' });
    }

    const code = String((req.body && req.body.invite_code) || '').trim().toUpperCase();
    if (!code) {
      return res.status(400).json({ error: 'Please enter a Klan invite code.' });
    }

    const target = await db.get('SELECT * FROM clans WHERE UPPER(invite_code) = ?', code);
    if (!target) {
      return res.status(404).json({ error: 'Invalid Klan invite code.' });
    }

    await db.run(
      `INSERT INTO clan_members (clan_id, user_id, role) VALUES (?, ?, 'member')`,
      target.id,
      req.user.id
    );
    await db.run(
      "UPDATE clan_join_requests SET status = 'approved', resolved_at = CURRENT_TIMESTAMP WHERE clan_id = ? AND user_id = ? AND status = 'pending'",
      target.id,
      req.user.id
    );
    await db.run(
      "UPDATE clan_join_requests SET status = 'rejected', resolved_at = CURRENT_TIMESTAMP WHERE user_id = ? AND clan_id != ? AND status = 'pending'",
      req.user.id,
      target.id
    );

    const clan = await getStudentClanMembership(db, req.user.id);
    await recordActivity(db, {
      user: req.user,
      eventType: 'clan_join',
      targetTitle: target.name,
      messageId: `${req.user.full_name} baru saja bergabung ke klan "${target.name}"`,
      messageEn: `${req.user.full_name} just joined Klan "${target.name}"`,
    });
    return res.json({ clan });
  });

  // Request to join a listed Klan
  router.post('/clans/:clanId/request', async (req, res) => {
    if (!(await ensureSecondaryStudent(req, res))) return;

    const existingMembership = await getStudentClanMembership(db, req.user.id);
    if (existingMembership) {
      return res.status(409).json({ error: 'Leave your current Klan before requesting to join another.' });
    }

    const clanId = Number.parseInt(req.params.clanId, 10);
    const clan = await db.get('SELECT * FROM clans WHERE id = ?', clanId);
    if (!clan) {
      return res.status(404).json({ error: 'Klan not found.' });
    }

    const alreadyPending = await db.get(
      "SELECT id FROM clan_join_requests WHERE clan_id = ? AND user_id = ? AND status = 'pending'",
      clanId,
      req.user.id
    );
    if (alreadyPending) {
      return res.status(409).json({ error: 'You already have a pending request for this Klan.' });
    }

    const msg = String((req.body && req.body.message) || '').trim().slice(0, 160);
    const ins = await db.run(
      `INSERT INTO clan_join_requests (clan_id, user_id, status, message)
       VALUES (?, ?, 'pending', ?)`,
      clanId,
      req.user.id,
      msg
    );
    const requestRow = await db.get('SELECT * FROM clan_join_requests WHERE id = ?', ins.lastInsertRowid);
    await recordActivity(db, {
      user: req.user,
      eventType: 'clan_request',
      targetTitle: clan.name,
      messageId: `${req.user.full_name} mengajukan bergabung ke klan "${clan.name}"`,
      messageEn: `${req.user.full_name} requested to join Klan "${clan.name}"`,
    });
    return res.status(201).json({ request: requestRow });
  });

  // Cancel own pending join request
  router.delete('/clans/:clanId/request', async (req, res) => {
    if (!(await ensureSecondaryStudent(req, res))) return;
    const clanId = Number.parseInt(req.params.clanId, 10);
    await db.run(
      "DELETE FROM clan_join_requests WHERE clan_id = ? AND user_id = ? AND status = 'pending'",
      clanId,
      req.user.id
    );
    return res.json({ ok: true });
  });

  // Leader approves or rejects a join request
  router.post('/clans/requests/:requestId/decide', async (req, res) => {
    if (!(await ensureSecondaryStudent(req, res))) return;
    const requestId = Number.parseInt(req.params.requestId, 10);
    const action = req.body && req.body.action === 'reject' ? 'reject' : 'approve';

    const joinReq = await db.get('SELECT * FROM clan_join_requests WHERE id = ?', requestId);
    if (!joinReq || joinReq.status !== 'pending') {
      return res.status(404).json({ error: 'Pending join request not found.' });
    }

    const clan = await db.get('SELECT * FROM clans WHERE id = ?', joinReq.clan_id);
    if (!clan || Number(clan.leader_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Only the Klan leader can decide join requests.' });
    }

    if (action === 'reject') {
      await db.run(
        "UPDATE clan_join_requests SET status = 'rejected', resolved_at = CURRENT_TIMESTAMP WHERE id = ?",
        requestId
      );
      return res.json({ ok: true, status: 'rejected' });
    }

    const targetCurrent = await getStudentClanMembership(db, joinReq.user_id);
    if (targetCurrent) {
      await db.run(
        "UPDATE clan_join_requests SET status = 'rejected', resolved_at = CURRENT_TIMESTAMP WHERE id = ?",
        requestId
      );
      return res.status(409).json({ error: 'This student has already joined another Klan.' });
    }

    await db.run(
      `INSERT INTO clan_members (clan_id, user_id, role) VALUES (?, ?, 'member')`,
      clan.id,
      joinReq.user_id
    );
    await db.run(
      "UPDATE clan_join_requests SET status = 'approved', resolved_at = CURRENT_TIMESTAMP WHERE id = ?",
      requestId
    );
    await db.run(
      "UPDATE clan_join_requests SET status = 'rejected', resolved_at = CURRENT_TIMESTAMP WHERE user_id = ? AND id != ? AND status = 'pending'",
      joinReq.user_id,
      requestId
    );

    const joinedUser = await db.get(
      'SELECT id, full_name, role, grade_class FROM users WHERE id = ?',
      joinReq.user_id
    );
    if (joinedUser) {
      await recordActivity(db, {
        user: joinedUser,
        eventType: 'clan_join',
        targetTitle: clan.name,
        messageId: `${joinedUser.full_name} baru saja bergabung ke klan "${clan.name}"`,
        messageEn: `${joinedUser.full_name} just joined Klan "${clan.name}"`,
      });
    }

    return res.json({ ok: true, status: 'approved' });
  });

  // Leave current Klan (succession or auto-delete if empty)
  router.post('/clans/leave', async (req, res) => {
    if (!(await ensureSecondaryStudent(req, res))) return;
    const myClan = await getStudentClanMembership(db, req.user.id);
    if (!myClan) {
      return res.status(400).json({ error: 'You are not in a Klan.' });
    }
    const outcome = await removeMemberFromClan(db, myClan.id, req.user.id);
    return res.json({ ok: true, ...outcome });
  });

  // Leader updates Klan profile photo / emblem / name / description
  router.patch('/clans/:clanId/profile', async (req, res) => {
    if (!(await ensureSecondaryStudent(req, res))) return;
    const clanId = Number.parseInt(req.params.clanId, 10);
    const clan = await db.get('SELECT * FROM clans WHERE id = ?', clanId);
    if (!clan) {
      return res.status(404).json({ error: 'Klan not found.' });
    }
    if (Number(clan.leader_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Only the Klan leader can update Klan profile.' });
    }

    const body = req.body || {};
    const nextName = body.name !== undefined ? String(body.name).trim() : clan.name;
    if (nextName.length < 3 || nextName.length > 40) {
      return res.status(400).json({ error: 'Klan name must be 3–40 characters.' });
    }
    const nextDesc =
      body.description !== undefined ? String(body.description).trim() : clan.description;
    if (nextDesc.length > 200) {
      return res.status(400).json({ error: 'Description must be under 200 characters.' });
    }

    if (nextName.toLowerCase() !== clan.name.toLowerCase()) {
      const dup = await db.get(
        'SELECT id FROM clans WHERE LOWER(name) = ? AND id != ?',
        nextName.toLowerCase(),
        clanId
      );
      if (dup) {
        return res.status(409).json({ error: 'That Klan name is already taken.' });
      }
    }

    const nextColor =
      body.badge_color && CLAN_BADGE_COLORS.includes(body.badge_color)
        ? body.badge_color
        : clan.badge_color;

    const photoCheck = validateImageDataUrl(body.avatar_image);
    if (photoCheck.error) {
      return res.status(400).json({ error: photoCheck.error });
    }
    const nextAvatar = photoCheck.provided ? photoCheck.value : clan.avatar_image || '';

    await db.run(
      `UPDATE clans
       SET name = ?, description = ?, badge_color = ?, avatar_image = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      nextName,
      nextDesc,
      nextColor,
      nextAvatar,
      clanId
    );

    const updated = await getStudentClanMembership(db, req.user.id);
    return res.json({ clan: updated });
  });

  // Live activity ticker stream for students & teachers
  router.get('/activity-stream', async (req, res) => {
    const sinceId = Math.max(0, Number.parseInt(req.query.sinceId, 10) || 0);
    const limit = Math.min(30, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
    const showDemo = canSeeDemoData(req.user);

    let events;
    const excludeTeacherPersonal = "NOT (actor_role = 'teacher' AND event_type IN ('add_book', 'reading_log', 'book_review'))";
    const demoClause = showDemo ? '' : 'AND COALESCE(is_demo, 0) = 0';
    if (sinceId > 0) {
      events = await db.all(
        `SELECT id, actor_user_id, actor_name, actor_role, actor_class, event_type, target_title, message_id, message_en, created_at
         FROM activity_events
         WHERE id > ? AND ${excludeTeacherPersonal} ${demoClause}
         ORDER BY id ASC
         LIMIT ?`,
        sinceId,
        limit
      );
    } else {
      const recentDesc = await db.all(
        `SELECT id, actor_user_id, actor_name, actor_role, actor_class, event_type, target_title, message_id, message_en, created_at
         FROM activity_events
         WHERE ${excludeTeacherPersonal} ${demoClause}
         ORDER BY id DESC
         LIMIT ?`,
        limit
      );
      events = recentDesc.reverse();
    }

    const maxRow = await db.get(
      `SELECT MAX(id) AS latest_id FROM activity_events WHERE 1=1 ${demoClause}`
    );
    return res.json({
      events,
      latest_id: Number(maxRow && maxRow.latest_id) || 0,
    });
  });

  // Personal notifications for Student & Teacher bell icon
  router.get('/notifications', async (req, res) => {
    const uid = Number(req.user.id);
    const showDemo = canSeeDemoData(req.user);
    const demoUserFilter = showDemo ? '' : 'AND COALESCE(u.is_demo, 0) = 0';
    const seenKey = `user_notif_seen_at_${uid}`;
    const seenAt = await getSetting(db, seenKey, '');
    const items = [];

    const [feedbackLogs, logLikes, logComments] = await Promise.all([
      db.all(
        `SELECT l.id, l.librarian_note, l.librarian_reaction, COALESCE(l.reviewed_at, l.created_at) AS ts, b.title AS book_title
         FROM reading_logs l
         JOIN books b ON b.id = l.book_id
         WHERE l.user_id = ? AND COALESCE(l.reviewed_by, 0) != ? AND (TRIM(l.librarian_note) != '' OR TRIM(l.librarian_reaction) != '')
         ORDER BY COALESCE(l.reviewed_at, l.created_at) DESC, l.id DESC
         LIMIT 8`,
        uid,
        uid
      ),
      db.all(
        `SELECT al.id, al.created_at AS ts, u.full_name AS actor_name, b.title AS book_title
         FROM activity_likes al
         JOIN reading_logs l ON l.id = al.target_id AND al.target_type = 'reading_log'
         JOIN books b ON b.id = l.book_id
         JOIN users u ON u.id = al.user_id
         WHERE l.user_id = ? AND al.user_id != ? ${demoUserFilter}
         ORDER BY al.created_at DESC, al.id DESC
         LIMIT 8`,
        uid,
        uid
      ),
      db.all(
        `SELECT ac.id, ac.created_at AS ts, ac.comment_text, u.full_name AS actor_name, b.title AS book_title
         FROM activity_comments ac
         JOIN reading_logs l ON l.id = ac.target_id AND ac.target_type = 'reading_log'
         JOIN books b ON b.id = l.book_id
         JOIN users u ON u.id = ac.user_id
         WHERE l.user_id = ? AND ac.user_id != ? ${demoUserFilter}
         ORDER BY ac.created_at DESC, ac.id DESC
         LIMIT 8`,
        uid,
        uid
      ),
    ]);

    for (const r of feedbackLogs) {
      items.push({
        id: `fb-${r.id}`,
        event_type: 'book_review',
        message_id: `Pustakawan memberi apresiasi ${r.librarian_reaction || '⭐'} pada bacaan "${r.book_title}"`,
        message_en: `Librarian appreciated ${r.librarian_reaction || '⭐'} your reading log "${r.book_title}"`,
        created_at: r.ts,
        target_tab: req.user.role === 'teacher' ? 'my-reading' : 'logs',
      });
    }
    for (const r of logLikes) {
      items.push({
        id: `like-${r.id}`,
        event_type: 'activity_like',
        message_id: `${r.actor_name} menyukai catatan bacaanmu "${r.book_title}"`,
        message_en: `${r.actor_name} liked your reading log "${r.book_title}"`,
        created_at: r.ts,
        target_tab: req.user.role === 'teacher' ? 'teacher-feed' : 'feed',
      });
    }
    for (const r of logComments) {
      items.push({
        id: `cmt-${r.id}`,
        event_type: 'peer_comment',
        message_id: `${r.actor_name} mengomentari "${r.book_title}": "${String(r.comment_text || '').slice(0, 48)}"`,
        message_en: `${r.actor_name} commented on "${r.book_title}": "${String(r.comment_text || '').slice(0, 48)}"`,
        created_at: r.ts,
        target_tab: req.user.role === 'teacher' ? 'teacher-feed' : 'feed',
      });
    }

    if (req.user.role === 'student') {
      const [myClan, myReqRows] = await Promise.all([
        getStudentClanMembership(db, uid),
        db.all(
          `SELECT r.id, r.status, COALESCE(r.resolved_at, r.created_at) AS ts, c.name AS clan_name
           FROM clan_join_requests r
           JOIN clans c ON c.id = r.clan_id
           WHERE r.user_id = ? AND r.status IN ('approved', 'rejected')
           ORDER BY COALESCE(r.resolved_at, r.created_at) DESC
           LIMIT 5`,
          uid
        ),
      ]);
      for (const reqRow of myReqRows) {
        items.push({
          id: `creq-${reqRow.id}`,
          event_type: 'clan_join',
          message_id:
            reqRow.status === 'approved'
              ? `Permintaan gabung ke Klan "${reqRow.clan_name}" telah disetujui!`
              : `Permintaan gabung ke Klan "${reqRow.clan_name}" belum disetujui.`,
          message_en:
            reqRow.status === 'approved'
              ? `Your request to join Klan "${reqRow.clan_name}" was approved!`
              : `Your request to join Klan "${reqRow.clan_name}" was declined.`,
          created_at: reqRow.ts,
          target_tab: 'clan',
        });
      }
      if (myClan && Number(myClan.leader_id) === uid) {
        const pendingReqs = await db.all(
          `SELECT r.id, r.created_at AS ts, u.full_name
           FROM clan_join_requests r
           JOIN users u ON u.id = r.user_id
           WHERE r.clan_id = ? AND r.status = 'pending' ${demoUserFilter}
           ORDER BY r.created_at DESC
           LIMIT 5`,
          myClan.id
        );
        for (const pr of pendingReqs) {
          items.push({
            id: `cpend-${pr.id}`,
            event_type: 'clan_request',
            message_id: `${pr.full_name} meminta bergabung ke Klan "${myClan.name}"`,
            message_en: `${pr.full_name} requested to join Klan "${myClan.name}"`,
            created_at: pr.ts,
            target_tab: 'clan',
          });
        }
      }
    }

    if (req.user.role === 'teacher') {
      const [sessFb, sessLikes, visits] = await Promise.all([
        db.all(
          `SELECT id, book_title, librarian_reaction, COALESCE(reviewed_at, created_at) AS ts
           FROM classroom_sessions
           WHERE teacher_id = ? AND (TRIM(librarian_note) != '' OR TRIM(librarian_reaction) != '')
           ORDER BY COALESCE(reviewed_at, created_at) DESC, id DESC
           LIMIT 6`,
          uid
        ),
        db.all(
          `SELECT al.id, al.created_at AS ts, u.full_name AS actor_name, s.book_title
           FROM activity_likes al
           JOIN classroom_sessions s ON s.id = al.target_id AND al.target_type = 'teacher_session'
           JOIN users u ON u.id = al.user_id
           WHERE s.teacher_id = ? AND al.user_id != ? ${demoUserFilter}
           ORDER BY al.created_at DESC, al.id DESC
           LIMIT 6`,
          uid,
          uid
        ),
        db.all(
          `SELECT id, grade_class, visit_date, visit_time, student_count, created_at AS ts
           FROM class_library_visits
           WHERE (LOWER(TRIM(grade_class)) = LOWER(?) OR teacher_id = ?) AND COALESCE(recorded_by, 0) != ?
           ORDER BY visit_date DESC, id DESC
           LIMIT 5`,
          req.user.grade_class || '',
          uid,
          uid
        ),
      ]);
      for (const s of sessFb) {
        items.push({
          id: `sfb-${s.id}`,
          event_type: 'selasa_literasi',
          message_id: `Pustakawan mengapresiasi ${s.librarian_reaction || '⭐'} sesi Selasa Literasi "${s.book_title}"`,
          message_en: `Librarian appreciated ${s.librarian_reaction || '⭐'} your Selasa Literasi "${s.book_title}"`,
          created_at: s.ts,
          target_tab: 'selasa',
        });
      }
      for (const sl of sessLikes) {
        items.push({
          id: `slike-${sl.id}`,
          event_type: 'activity_like',
          message_id: `${sl.actor_name} menyukai sesi Selasa Literasi "${sl.book_title}"`,
          message_en: `${sl.actor_name} liked your Selasa Literasi "${sl.book_title}"`,
          created_at: sl.ts,
          target_tab: 'selasa',
        });
      }
      for (const v of visits) {
        items.push({
          id: `visit-${v.id}`,
          event_type: 'selasa_literasi',
          message_id: `Kunjungan Perpustakaan kelas ${v.grade_class} tercatat (${v.student_count} siswa)`,
          message_en: `Library visit for class ${v.grade_class} recorded (${v.student_count} students)`,
          created_at: v.ts,
          target_tab: 'selasa',
        });
      }
    }

    const toEpoch = (v) => {
      if (!v) return 0;
      const iso = String(v).includes('T') ? v : `${String(v).replace(' ', 'T')}Z`;
      const t = Date.parse(iso);
      return Number.isNaN(t) ? 0 : t;
    };
    const seenEpoch = toEpoch(seenAt);

    items.sort((a, b) => toEpoch(b.created_at) - toEpoch(a.created_at));
    const trimmed = items.slice(0, 18).map((n) => ({
      ...n,
      is_unread: !seenAt || toEpoch(n.created_at) > seenEpoch,
    }));
    const unread_count = trimmed.filter((n) => n.is_unread).length;

    return res.json({
      notifications: trimmed,
      unread_count,
      seen_at: seenAt,
    });
  });

  router.post('/notifications/read', async (req, res) => {
    const uid = Number(req.user.id);
    const nowIso = new Date().toISOString();
    await setSetting(db, `user_notif_seen_at_${uid}`, nowIso);
    return res.json({ ok: true, seen_at: nowIso, unread_count: 0 });
  });

  return router;
}

module.exports = { createClubRoutes };

