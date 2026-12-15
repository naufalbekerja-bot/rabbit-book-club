const webpush = require('web-push');

let cachedVapidKeys = null;
let lastTransportForTest = null;

function setCustomPushTransport(fn) {
  lastTransportForTest = typeof fn === 'function' ? fn : null;
}

async function ensureVapidKeys(db) {
  const envPub = String(process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPriv = String(process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = String(process.env.VAPID_SUBJECT || 'mailto:perpustakaan@labschoolcibubur.sch.id').trim();

  if (envPub && envPriv) {
    cachedVapidKeys = { publicKey: envPub, privateKey: envPriv, subject };
    return cachedVapidKeys;
  }

  if (cachedVapidKeys && cachedVapidKeys.db === db) {
    return cachedVapidKeys;
  }

  const [pubRow, privRow] = await Promise.all([
    db.get("SELECT value FROM settings WHERE key = 'vapid_public_key'"),
    db.get("SELECT value FROM settings WHERE key = 'vapid_private_key'"),
  ]);

  let publicKey = pubRow && pubRow.value ? String(pubRow.value).trim() : '';
  let privateKey = privRow && privRow.value ? String(privRow.value).trim() : '';

  if (!publicKey || !privateKey) {
    const generated = webpush.generateVAPIDKeys();
    await db.run(
      `INSERT INTO settings (key, value) VALUES ('vapid_public_key', ?) ON CONFLICT(key) DO NOTHING`,
      generated.publicKey
    );
    await db.run(
      `INSERT INTO settings (key, value) VALUES ('vapid_private_key', ?) ON CONFLICT(key) DO NOTHING`,
      generated.privateKey
    );
    const [rPub, rPriv] = await Promise.all([
      db.get("SELECT value FROM settings WHERE key = 'vapid_public_key'"),
      db.get("SELECT value FROM settings WHERE key = 'vapid_private_key'"),
    ]);
    publicKey = (rPub && rPub.value) || generated.publicKey;
    privateKey = (rPriv && rPriv.value) || generated.privateKey;
  }

  cachedVapidKeys = { db, publicKey, privateKey, subject };
  return cachedVapidKeys;
}

function validatePushSubscription(sub) {
  if (!sub || typeof sub !== 'object') {
    return { error: 'Invalid push subscription payload.' };
  }
  const endpoint = String(sub.endpoint || '').trim();
  const p256dh = String(sub.keys && sub.keys.p256dh ? sub.keys.p256dh : '').trim();
  const auth = String(sub.keys && sub.keys.auth ? sub.keys.auth : '').trim();

  let parsed;
  try {
    parsed = new URL(endpoint);
  } catch {
    return { error: 'Invalid push endpoint URL.' };
  }
  if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
    return { error: 'Push endpoint must use HTTPS.' };
  }
  if (!p256dh || !auth || p256dh.length > 512 || auth.length > 256 || endpoint.length > 1500) {
    return { error: 'Incomplete push subscription keys.' };
  }
  return { endpoint, p256dh, auth };
}

async function savePushSubscription(db, userId, sub, userAgent = '') {
  const valid = validatePushSubscription(sub);
  if (valid.error) return valid;

  await db.run(
    `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET
       user_id = excluded.user_id,
       p256dh = excluded.p256dh,
       auth = excluded.auth,
       user_agent = excluded.user_agent,
       updated_at = CURRENT_TIMESTAMP`,
    Number(userId),
    valid.endpoint,
    valid.p256dh,
    valid.auth,
    String(userAgent || '').slice(0, 250)
  );
  return { ok: true, endpoint: valid.endpoint };
}

async function removePushSubscription(db, userId, endpoint = '') {
  const cleanEp = String(endpoint || '').trim();
  if (cleanEp) {
    const res = await db.run(
      'DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?',
      Number(userId),
      cleanEp
    );
    return { ok: true, deleted: Number(res && res.changes) || 0 };
  }
  const res = await db.run('DELETE FROM push_subscriptions WHERE user_id = ?', Number(userId));
  return { ok: true, deleted: Number(res && res.changes) || 0 };
}

async function deliverToSubscriptions(db, rows, payload) {
  if (!rows || !rows.length) return { sent: 0, failed: 0, expired: 0 };

  let vapid = null;
  if (!lastTransportForTest) {
    vapid = await ensureVapidKeys(db);
    webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  }

  const cleanPayload = JSON.stringify({
    title: String(payload.title || 'Rabbit — Labschool Cibubur').slice(0, 100),
    body: String(payload.body || 'Ada aktivitas membaca baru di Rabbit!').slice(0, 240),
    url: String(payload.url || '/'),
    tab: String(payload.tab || ''),
    event_type: String(payload.event_type || 'activity'),
    badge_count: Number.isFinite(Number(payload.badge_count)) ? Math.max(1, Number(payload.badge_count)) : 1,
    tag: String(payload.tag || 'rabbit-notif'),
  });

  let sent = 0;
  let failed = 0;
  const expiredEndpoints = [];

  const sendPromise = Promise.allSettled(
    rows.map(async (row) => {
      const subscription = {
        endpoint: row.endpoint,
        keys: { p256dh: row.p256dh, auth: row.auth },
      };
      try {
        if (lastTransportForTest) {
          await lastTransportForTest(subscription, cleanPayload, row);
        } else {
          await webpush.sendNotification(subscription, cleanPayload, { TTL: 3600, timeout: 2500 });
        }
        sent++;
      } catch (err) {
        failed++;
        const code = Number(err && err.statusCode);
        if (code === 404 || code === 410) {
          expiredEndpoints.push(row.endpoint);
        }
      }
    })
  );

  await Promise.race([
    sendPromise,
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);

  if (expiredEndpoints.length) {
    const ph = expiredEndpoints.map(() => '?').join(',');
    await db
      .run(`DELETE FROM push_subscriptions WHERE endpoint IN (${ph})`, ...expiredEndpoints)
      .catch(() => {});
  }

  return { sent, failed, expired: expiredEndpoints.length };
}

async function sendPushToUsers(db, userIds = [], payload = {}) {
  try {
    const ids = Array.from(new Set((userIds || []).map(Number).filter((n) => Number.isFinite(n) && n > 0)));
    if (!ids.length) return { sent: 0, failed: 0, expired: 0 };
    const ph = ids.map(() => '?').join(',');
    const rows = await db.all(
      `SELECT id, user_id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id IN (${ph})`,
      ...ids
    );
    return deliverToSubscriptions(db, rows, payload);
  } catch (err) {
    console.error('Push notification error:', err.message);
    return { sent: 0, failed: 0, expired: 0 };
  }
}

async function sendPushToLibrarians(db, actorUser, payload = {}) {
  try {
    const actorId = actorUser && actorUser.id ? Number(actorUser.id) : 0;
    const actorDemo = actorUser && Number(actorUser.is_demo) === 1 ? 1 : 0;
    const rows = await db.all(
      `SELECT ps.id, ps.user_id, ps.endpoint, ps.p256dh, ps.auth
       FROM push_subscriptions ps
       JOIN users u ON u.id = ps.user_id
       WHERE u.role = 'librarian'
         AND ps.user_id != ?
         AND COALESCE(u.is_demo, 0) = ?`,
      actorId,
      actorDemo
    );
    return deliverToSubscriptions(db, rows, payload);
  } catch (err) {
    console.error('Librarian push error:', err.message);
    return { sent: 0, failed: 0, expired: 0 };
  }
}

module.exports = {
  ensureVapidKeys,
  validatePushSubscription,
  savePushSubscription,
  removePushSubscription,
  sendPushToUsers,
  sendPushToLibrarians,
  setCustomPushTransport,
};
