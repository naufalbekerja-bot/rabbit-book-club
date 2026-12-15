const express = require('express');
const {
  ensureVapidKeys,
  savePushSubscription,
  removePushSubscription,
  sendPushToUsers,
} = require('../pushService');

function createPushRoutes(db, authMiddleware) {
  const router = express.Router();
  router.use(authMiddleware.requireAuth);

  router.get('/public-key', async (_req, res) => {
    try {
      const vapid = await ensureVapidKeys(db);
      return res.json({ publicKey: vapid.publicKey });
    } catch (err) {
      return res.status(500).json({ error: 'Failed to load push public key.' });
    }
  });

  router.post('/subscribe', async (req, res) => {
    const subscription = req.body && (req.body.subscription || req.body);
    const ua = req.headers['user-agent'] || '';
    const outcome = await savePushSubscription(db, req.user.id, subscription, ua);
    if (outcome.error) {
      return res.status(400).json({ error: outcome.error });
    }
    return res.json({ ok: true, endpoint: outcome.endpoint });
  });

  router.delete('/subscribe', async (req, res) => {
    const endpoint = (req.body && req.body.endpoint) || req.query.endpoint || '';
    const outcome = await removePushSubscription(db, req.user.id, endpoint);
    return res.json(outcome);
  });

  router.post('/test', async (req, res) => {
    const result = await sendPushToUsers(db, [req.user.id], {
      title: 'Rabbit · Tes Notifikasi',
      body: `Halo ${req.user.full_name}! Notifikasi push dan lencana ikon sudah aktif.`,
      url: '/',
      tab: 'feed',
      event_type: 'push_test',
      badge_count: 1,
      tag: 'rabbit-test',
    });
    return res.json({ ok: true, ...result });
  });

  return router;
}

module.exports = { createPushRoutes };
