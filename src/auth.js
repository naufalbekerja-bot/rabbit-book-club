const crypto = require('node:crypto');

const PASSWORD_KEYLEN = 64;
const SESSION_COOKIE_NAME = 'rabbit_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, PASSWORD_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(String(password), salt, PASSWORD_KEYLEN);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

function createSessionToken(user, secret) {
  const payload = {
    uid: user.id,
    role: user.role,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifySessionToken(token, secret) {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!payload || !payload.uid || !payload.exp || Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader) {
  const cookies = Object.create(null);
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function isHttpsRequest(req) {
  if (process.env.VERCEL === '1' || process.env.COOKIE_SECURE === 'true') return true;
  if (!req) return false;
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return proto === 'https';
}

function setSessionCookie(res, token, req) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isHttpsRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res, req) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function createAuthMiddleware(db, sessionSecret) {
  async function attachUser(req, _res, next) {
    try {
      const cookies = parseCookies(req.headers.cookie);
      const token = cookies[SESSION_COOKIE_NAME];
      const payload = verifySessionToken(token, sessionSecret);
      if (!payload) {
        req.user = null;
        return next();
      }
      const user = await db.get(
        `SELECT id, username, email, full_name, role, grade_class, avatar_color, avatar_image,
                monthly_goal_pages,
                COALESCE(daily_goal_pages, 15) AS daily_goal_pages,
                COALESCE(weekly_goal_pages, 100) AS weekly_goal_pages,
                COALESCE(monthly_goal_books, 2) AS monthly_goal_books,
                COALESCE(yearly_goal_books, 24) AS yearly_goal_books,
                class_confirmed_epoch,
                COALESCE(is_demo, 0) AS is_demo,
                COALESCE(onboarding_seen, 0) AS onboarding_seen,
                created_at
         FROM users WHERE id = ?`,
        payload.uid
      );
      if (user) {
        user.monthly_goal_pages = Number(user.monthly_goal_pages) || 200;
        user.daily_goal_pages = Number(user.daily_goal_pages) || 15;
        user.weekly_goal_pages = Number(user.weekly_goal_pages) || 100;
        user.monthly_goal_books = Number(user.monthly_goal_books) || 2;
        user.yearly_goal_books = Number(user.yearly_goal_books) || 24;
        user.is_demo = Number(user.is_demo) || 0;
        user.onboarding_seen = Number(user.onboarding_seen) || 0;
      }
      req.user = user || null;
      return next();
    } catch (err) {
      return next(err);
    }
  }

  function requireAuth(req, res, next) {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    return next();
  }

  function requireRole(role) {
    return (req, res, next) => {
      if (!req.user) {
        return res.status(401).json({ error: 'Authentication required. Please sign in.' });
      }
      if (req.user.role !== role) {
        return res.status(403).json({ error: 'You do not have permission for this action.' });
      }
      return next();
    };
  }

  return { attachUser, requireAuth, requireRole };
}

module.exports = {
  SESSION_COOKIE_NAME,
  hashPassword,
  verifyPassword,
  createSessionToken,
  verifySessionToken,
  setSessionCookie,
  clearSessionCookie,
  createAuthMiddleware,
};
