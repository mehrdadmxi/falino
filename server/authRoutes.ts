import express, { type NextFunction, type Request, type Response } from 'express';
import type { D1DatabaseLike } from './db';
import {
  clearRateLimit,
  consumeRateLimit,
  peekRateLimit,
  type RateLimitPolicy,
} from './rateLimit';
import {
  createId,
  generateOpaqueToken,
  getDummyPasswordHash,
  hashPassword,
  hashSecretToken,
  verifyPassword,
} from './security';
import {
  changePasswordSchema,
  extractFieldErrors,
  extractFirstZodMessage,
  loginSchema,
  maskIpAddress,
  parseUserAgentLabel,
  registerSchema,
} from './validation';

export const SESSION_COOKIE_NAME = 'faalino_session';
const SESSION_HOURS_DEFAULT = 24;
const SESSION_DAYS_REMEMBER = 30;

const LOGIN_EMAIL_POLICY: RateLimitPolicy = {
  maxAttempts: 5,
  windowSeconds: 15 * 60,
  blockSeconds: 15 * 60,
};
const LOGIN_IP_POLICY: RateLimitPolicy = {
  maxAttempts: 20,
  windowSeconds: 15 * 60,
  blockSeconds: 15 * 60,
};
const REGISTER_IP_POLICY: RateLimitPolicy = {
  maxAttempts: 8,
  windowSeconds: 15 * 60,
  blockSeconds: 15 * 60,
};

interface UserRow {
  id: string;
  full_name: string;
  email: string;
  password_hash: string;
  created_at: string;
  updated_at: string;
}

interface SessionJoinedRow {
  session_id: string;
  session_expires_at: string;
  user_id: string;
  full_name: string;
  email: string;
  created_at: string;
  updated_at: string;
}

interface SessionListRow {
  id: string;
  expires_at: string;
  created_at: string;
  user_agent: string | null;
  ip_address: string | null;
  remember_me: number;
  last_seen_at: string | null;
}

interface AuthenticatedRequest extends Request {
  auth?: {
    userId: string;
    sessionId: string;
    fullName: string;
    email: string;
    createdAt: string;
    updatedAt: string;
  };
}

function getClientIp(req: Request): string {
  const forwarded = req.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
  return req.secure || forwardedProto === 'https';
}

function formatCookie(
  name: string,
  value: string,
  options: { maxAgeSeconds: number; secure: boolean; httpOnly?: boolean },
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`,
  ];
  if (options.httpOnly !== false) {
    parts.push('HttpOnly');
  }
  if (options.secure) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

function appendSetCookie(res: Response, cookieString: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieString);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieString]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieString]);
  }
}

function setSessionCookie(req: Request, res: Response, token: string, maxAgeSeconds: number): void {
  appendSetCookie(
    res,
    formatCookie(SESSION_COOKIE_NAME, token, {
      maxAgeSeconds,
      secure: isHttpsRequest(req),
      httpOnly: true,
    }),
  );
}

function clearSessionCookie(req: Request, res: Response): void {
  appendSetCookie(
    res,
    formatCookie(SESSION_COOKIE_NAME, '', {
      maxAgeSeconds: 0,
      secure: isHttpsRequest(req),
      httpOnly: true,
    }),
  );
}

function verifyCsrfProtection(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  const customHeader = req.get('x-requested-with');
  if (customHeader === 'FaalinoAuth') {
    next();
    return;
  }

  const origin = req.get('origin');
  const expectedHost = (
    req.get('x-forwarded-host')?.split(',')[0]?.trim() ||
    req.get('host') ||
    ''
  ).toLowerCase();
  if (origin && expectedHost) {
    try {
      const parsedOrigin = new URL(origin);
      if (parsedOrigin.host.toLowerCase() === expectedHost) {
        next();
        return;
      }
    } catch {
      // Reject malformed origin below
    }
  }

  res.status(403).json({
    ok: false,
    message: 'درخواست نامعتبر یا فاقد هدر امنیتی است.',
  });
}

function toPersianSeconds(seconds: number): string {
  if (seconds >= 60) {
    const mins = Math.ceil(seconds / 60);
    return `${mins} دقیقه`;
  }
  return `${Math.max(1, seconds)} ثانیه`;
}

async function createSessionForUser(
  db: D1DatabaseLike,
  req: Request,
  res: Response,
  userId: string,
  rememberMe: boolean,
): Promise<{ sessionId: string; expiresAt: string }> {
  const token = generateOpaqueToken(32);
  const tokenHash = hashSecretToken(token);
  const sessionId = createId();
  const now = new Date();
  const maxAgeSeconds = rememberMe
    ? SESSION_DAYS_REMEMBER * 24 * 60 * 60
    : SESSION_HOURS_DEFAULT * 60 * 60;
  const expiresAt = new Date(now.getTime() + maxAgeSeconds * 1000).toISOString();
  const userAgent = (req.get('user-agent') || '').slice(0, 300);
  const ipAddress = getClientIp(req);

  await db
    .prepare(
      `INSERT INTO sessions
         (id, user_id, session_token_hash, expires_at, created_at, user_agent, ip_address, remember_me, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      sessionId,
      userId,
      tokenHash,
      expiresAt,
      now.toISOString(),
      userAgent,
      ipAddress,
      rememberMe ? 1 : 0,
      now.toISOString(),
    )
    .run();

  setSessionCookie(req, res, token, maxAgeSeconds);
  return { sessionId, expiresAt };
}

async function loadAuthenticatedSession(
  db: D1DatabaseLike,
  req: Request,
): Promise<AuthenticatedRequest['auth'] | null> {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof rawToken !== 'string' || rawToken.length < 20) return null;

  const tokenHash = hashSecretToken(rawToken);
  const row = await db
    .prepare(
      `SELECT
         s.id AS session_id,
         s.expires_at AS session_expires_at,
         u.id AS user_id,
         u.full_name,
         u.email,
         u.created_at,
         u.updated_at
       FROM sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.session_token_hash = ?`,
    )
    .bind(tokenHash)
    .first<SessionJoinedRow>();

  if (!row) return null;

  const expiresMs = Date.parse(row.session_expires_at);
  if (Number.isNaN(expiresMs) || expiresMs <= Date.now()) {
    await db.prepare('DELETE FROM sessions WHERE id = ?').bind(row.session_id).run();
    return null;
  }

  return {
    userId: row.user_id,
    sessionId: row.session_id,
    fullName: row.full_name,
    email: row.email,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createAuthRouter(db: D1DatabaseLike): express.Router {
  const router = express.Router();

  router.use(verifyCsrfProtection);

  const requireAuth = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const auth = await loadAuthenticatedSession(db, req);
      if (!auth) {
        clearSessionCookie(req, res);
        res.status(401).json({
          ok: false,
          message: 'نشست کاربری معتبر نیست. لطفاً دوباره وارد شوید.',
        });
        return;
      }
      req.auth = auth;
      await db
        .prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?')
        .bind(new Date().toISOString(), auth.sessionId)
        .run();
      next();
    } catch (error) {
      console.error('[faalino-auth] requireAuth error:', error instanceof Error ? error.message : String(error));
      res.status(500).json({ ok: false, message: 'خطایی در بررسی نشست رخ داد.' });
    }
  };

  router.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Safe initial bootstrap endpoint (returns 200 with authenticated: false to avoid spurious 401 console noise).
  router.get('/auth/session', async (req, res) => {
    try {
      const auth = await loadAuthenticatedSession(db, req);
      if (!auth) {
        res.json({ ok: true, authenticated: false, user: null });
        return;
      }
      await db
        .prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?')
        .bind(new Date().toISOString(), auth.sessionId)
        .run();
      res.json({
        ok: true,
        authenticated: true,
        user: {
          id: auth.userId,
          fullName: auth.fullName,
          email: auth.email,
          createdAt: auth.createdAt,
          updatedAt: auth.updatedAt,
          currentSessionId: auth.sessionId,
        },
      });
    } catch (error) {
      console.error('[faalino-auth] session bootstrap error:', error instanceof Error ? error.message : String(error));
      res.status(500).json({ ok: false, authenticated: false, user: null });
    }
  });

  router.post('/auth/register', async (req, res) => {
    try {
      const ip = getClientIp(req);
      const ipLimit = await consumeRateLimit(db, `register:ip:${ip}`, REGISTER_IP_POLICY);
      if (!ipLimit.allowed) {
        res.status(429).json({
          ok: false,
          message: `تعداد تلاش‌های ثبت‌نام بیش از حد مجاز است. لطفاً ${toPersianSeconds(ipLimit.retryAfterSeconds)} دیگر تلاش کنید.`,
          retryAfterSeconds: ipLimit.retryAfterSeconds,
        });
        return;
      }

      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          message: extractFirstZodMessage(parsed.error),
          fieldErrors: extractFieldErrors(parsed.error),
        });
        return;
      }

      const { fullName, email, password } = parsed.data;
      const existing = await db
        .prepare('SELECT id FROM users WHERE email = ?')
        .bind(email)
        .first<{ id: string }>();

      if (existing) {
        res.status(409).json({
          ok: false,
          code: 'EMAIL_EXISTS',
          message: 'این نشانی ایمیل قبلاً ثبت شده است. لطفاً از صفحه ورود استفاده کنید.',
          fieldErrors: { email: 'این نشانی ایمیل قبلاً در سامانه ثبت شده است.' },
        });
        return;
      }

      const userId = createId();
      const nowIso = new Date().toISOString();
      const passwordHash = await hashPassword(password);

      await db
        .prepare(
          `INSERT INTO users (id, full_name, email, password_hash, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(userId, fullName, email, passwordHash, nowIso, nowIso)
        .run();

      const { sessionId } = await createSessionForUser(db, req, res, userId, false);

      res.status(201).json({
        ok: true,
        message: 'حساب کاربری شما با موفقیت ایجاد شد و وارد حساب شدید.',
        user: {
          id: userId,
          fullName,
          email,
          createdAt: nowIso,
          updatedAt: nowIso,
          currentSessionId: sessionId,
        },
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('UNIQUE constraint failed')) {
        res.status(409).json({
          ok: false,
          code: 'EMAIL_EXISTS',
          message: 'این نشانی ایمیل قبلاً ثبت شده است.',
        });
        return;
      }
      console.error('[faalino-auth] register error:', msg);
      res.status(500).json({ ok: false, message: 'ثبت‌نام انجام نشد. لطفاً کمی بعد دوباره تلاش کنید.' });
    }
  });

  router.post('/auth/login', async (req, res) => {
    try {
      const ip = getClientIp(req);
      const ipPeek = await peekRateLimit(db, `login:ip:${ip}`, LOGIN_IP_POLICY);
      if (!ipPeek.allowed) {
        res.status(429).json({
          ok: false,
          message: `تعداد تلاش‌های ورود از این شبکه بیش از حد مجاز است. لطفاً ${toPersianSeconds(ipPeek.retryAfterSeconds)} صبر کنید.`,
          retryAfterSeconds: ipPeek.retryAfterSeconds,
        });
        return;
      }

      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          message: extractFirstZodMessage(parsed.error),
          fieldErrors: extractFieldErrors(parsed.error),
        });
        return;
      }

      const { email, password, rememberMe } = parsed.data;
      const emailPeek = await peekRateLimit(db, `login:email:${email}`, LOGIN_EMAIL_POLICY);
      if (!emailPeek.allowed) {
        res.status(429).json({
          ok: false,
          message: `به دلیل تلاش‌های ناموفق متوالی، ورود به این حساب موقتاً محدود شده است. لطفاً ${toPersianSeconds(emailPeek.retryAfterSeconds)} دیگر تلاش کنید.`,
          retryAfterSeconds: emailPeek.retryAfterSeconds,
        });
        return;
      }

      const user = await db
        .prepare(
          'SELECT id, full_name, email, password_hash, created_at, updated_at FROM users WHERE email = ?',
        )
        .bind(email)
        .first<UserRow>();

      const hashToCheck = user?.password_hash ?? (await getDummyPasswordHash());
      const passwordOk = await verifyPassword(password, hashToCheck);

      if (!user || !passwordOk) {
        await consumeRateLimit(db, `login:email:${email}`, LOGIN_EMAIL_POLICY);
        await consumeRateLimit(db, `login:ip:${ip}`, LOGIN_IP_POLICY);
        res.status(401).json({
          ok: false,
          message: 'ایمیل یا رمز عبور نادرست است.',
        });
        return;
      }

      await clearRateLimit(db, `login:email:${email}`);
      const { sessionId } = await createSessionForUser(db, req, res, user.id, rememberMe);

      res.json({
        ok: true,
        message: 'ورود با موفقیت انجام شد.',
        user: {
          id: user.id,
          fullName: user.full_name,
          email: user.email,
          createdAt: user.created_at,
          updatedAt: user.updated_at,
          currentSessionId: sessionId,
        },
      });
    } catch (error) {
      console.error('[faalino-auth] login error:', error instanceof Error ? error.message : String(error));
      res.status(500).json({ ok: false, message: 'خطایی در ورود به حساب رخ داد.' });
    }
  });

  router.post('/auth/logout', async (req, res) => {
    try {
      const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
      if (typeof rawToken === 'string' && rawToken.length >= 20) {
        const tokenHash = hashSecretToken(rawToken);
        await db.prepare('DELETE FROM sessions WHERE session_token_hash = ?').bind(tokenHash).run();
      }
      clearSessionCookie(req, res);
      res.json({ ok: true, message: 'با موفقیت از حساب کاربری خارج شدید.' });
    } catch (error) {
      console.error('[faalino-auth] logout error:', error instanceof Error ? error.message : String(error));
      clearSessionCookie(req, res);
      res.status(500).json({ ok: false, message: 'خطا در خروج از حساب.' });
    }
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    res.json({
      ok: true,
      user: {
        id: auth.userId,
        fullName: auth.fullName,
        email: auth.email,
        createdAt: auth.createdAt,
        updatedAt: auth.updatedAt,
        currentSessionId: auth.sessionId,
      },
    });
  });

  router.get('/account/sessions', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const auth = req.auth!;
      const nowIso = new Date().toISOString();
      await db
        .prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?')
        .bind(auth.userId, nowIso)
        .run();

      const rows = await db
        .prepare(
          `SELECT id, expires_at, created_at, user_agent, ip_address, remember_me, last_seen_at
           FROM sessions
           WHERE user_id = ?
           ORDER BY created_at DESC`,
        )
        .bind(auth.userId)
        .all<SessionListRow>();

      const sessions = rows.results.map((row) => ({
        id: row.id,
        deviceLabel: parseUserAgentLabel(row.user_agent),
        ipLabel: maskIpAddress(row.ip_address),
        rememberMe: row.remember_me === 1,
        createdAt: row.created_at,
        lastSeenAt: row.last_seen_at ?? row.created_at,
        expiresAt: row.expires_at,
        isCurrent: row.id === auth.sessionId,
      }));

      res.json({ ok: true, sessions });
    } catch (error) {
      console.error('[faalino-auth] list sessions error:', error instanceof Error ? error.message : String(error));
      res.status(500).json({ ok: false, message: 'خطا در دریافت فهرست نشست‌ها.' });
    }
  });

  router.delete('/account/sessions/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const auth = req.auth!;
      const targetId = String(req.params.id ?? '').trim();
      if (!targetId) {
        res.status(400).json({ ok: false, message: 'شناسه نشست نامعتبر است.' });
        return;
      }

      const result = await db
        .prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?')
        .bind(targetId, auth.userId)
        .run();

      if (result.meta.changes === 0) {
        res.status(404).json({ ok: false, message: 'نشست مورد نظر یافت نشد.' });
        return;
      }

      const revokedCurrent = targetId === auth.sessionId;
      if (revokedCurrent) {
        clearSessionCookie(req, res);
      }

      res.json({
        ok: true,
        revokedCurrent,
        message: revokedCurrent ? 'نشست فعلی خاتمه یافت.' : 'نشست انتخاب‌شده با موفقیت لغو شد.',
      });
    } catch (error) {
      console.error('[faalino-auth] revoke session error:', error instanceof Error ? error.message : String(error));
      res.status(500).json({ ok: false, message: 'لغو نشست انجام نشد.' });
    }
  });

  router.post('/account/sessions/revoke-others', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const auth = req.auth!;
      const result = await db
        .prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?')
        .bind(auth.userId, auth.sessionId)
        .run();

      res.json({
        ok: true,
        revokedCount: result.meta.changes,
        message:
          result.meta.changes > 0
            ? `${result.meta.changes} نشست دیگر با موفقیت خاتمه یافت.`
            : 'نشست فعال دیگری برای لغو وجود ندارد.',
      });
    } catch (error) {
      console.error('[faalino-auth] revoke others error:', error instanceof Error ? error.message : String(error));
      res.status(500).json({ ok: false, message: 'خاتمه دادن به نشست‌های دیگر انجام نشد.' });
    }
  });

  router.post('/account/change-password', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const auth = req.auth!;
      const parsed = changePasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          message: extractFirstZodMessage(parsed.error),
          fieldErrors: extractFieldErrors(parsed.error),
        });
        return;
      }

      const user = await db
        .prepare('SELECT id, password_hash FROM users WHERE id = ?')
        .bind(auth.userId)
        .first<{ id: string; password_hash: string }>();

      if (!user) {
        res.status(404).json({ ok: false, message: 'حساب کاربری یافت نشد.' });
        return;
      }

      const matches = await verifyPassword(parsed.data.currentPassword, user.password_hash);
      if (!matches) {
        res.status(400).json({
          ok: false,
          message: 'رمز عبور فعلی نادرست است.',
          fieldErrors: { currentPassword: 'رمز عبور فعلی صحیح نیست.' },
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const newHash = await hashPassword(parsed.data.newPassword);
      await db
        .prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
        .bind(newHash, nowIso, auth.userId)
        .run();

      let revokedCount = 0;
      if (parsed.data.revokeOtherSessions) {
        const result = await db
          .prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?')
          .bind(auth.userId, auth.sessionId)
          .run();
        revokedCount = result.meta.changes;
      }

      res.json({
        ok: true,
        revokedCount,
        updatedAt: nowIso,
        message:
          revokedCount > 0
            ? `رمز عبور تغییر یافت و ${revokedCount} نشست دیگر نیز لغو شد.`
            : 'رمز عبور حساب شما با موفقیت تغییر یافت.',
      });
    } catch (error) {
      console.error('[faalino-auth] change password error:', error instanceof Error ? error.message : String(error));
      res.status(500).json({ ok: false, message: 'تغییر رمز عبور انجام نشد.' });
    }
  });

  return router;
}
