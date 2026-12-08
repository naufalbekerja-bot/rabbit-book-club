const express = require('express');

function createClubRoutes(db, authMiddleware) {
  const router = express.Router();
  router.use(authMiddleware.requireAuth);

  router.get('/feed', async (_req, res) => {
    const posts = await db.all(
      `SELECT l.*,
              u.full_name AS student_name,
              u.username AS student_username,
              u.grade_class AS student_class,
              u.avatar_color AS student_color,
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
       ORDER BY l.log_date DESC, l.id DESC
       LIMIT 60`
    );

    res.json({ posts });
  });

  router.post('/posts/:logId/comment', async (req, res) => {
    const logId = Number.parseInt(req.params.logId, 10);
    const existing = await db.get('SELECT * FROM reading_logs WHERE id = ?', logId);
    if (!existing) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    if (existing.user_id === req.user.id) {
      return res.status(403).json({
        error: 'You cannot add a peer comment on your own post.',
      });
    }

    if (
      existing.peer_comment &&
      existing.peer_comment_by &&
      existing.peer_comment_by !== req.user.id
    ) {
      return res.status(409).json({
        error: 'Only 1 peer comment is allowed per post, and this post already has one.',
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
      `UPDATE reading_logs
       SET peer_comment = ?, peer_comment_by = ?, peer_comment_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      cleanComment,
      req.user.id,
      logId
    );

    const updated = await db.get(
      `SELECT l.*,
              p.full_name AS peer_comment_author,
              p.grade_class AS peer_comment_class
       FROM reading_logs l
       LEFT JOIN users p ON p.id = l.peer_comment_by
       WHERE l.id = ?`,
      logId
    );

    return res.json({ post: updated });
  });

  router.delete('/posts/:logId/comment', async (req, res) => {
    const logId = Number.parseInt(req.params.logId, 10);
    const existing = await db.get('SELECT * FROM reading_logs WHERE id = ?', logId);
    if (!existing) {
      return res.status(404).json({ error: 'Post not found.' });
    }
    if (!existing.peer_comment) {
      return res.status(404).json({ error: 'No comment to remove.' });
    }
    if (existing.peer_comment_by !== req.user.id && req.user.role !== 'librarian') {
      return res.status(403).json({ error: 'You can only remove your own comment.' });
    }

    await db.run(
      `UPDATE reading_logs
       SET peer_comment = '', peer_comment_by = NULL, peer_comment_at = NULL
       WHERE id = ?`,
      logId
    );

    return res.json({ ok: true });
  });

  return router;
}

module.exports = { createClubRoutes };
