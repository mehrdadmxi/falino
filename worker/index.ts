import bcrypt from 'bcryptjs';
import type { D1DatabaseLike } from '../server/db';
import {
  clearRateLimit,
  consumeRateLimit,
  peekRateLimit,
  type RateLimitPolicy,
} from '../server/rateLimit';
import {
  changePasswordSchema,
  extractFieldErrors,
  extractFirstZodMessage,
  loginSchema,
  maskIpAddress,
  parseUserAgentLabel,
  registerSchema,
} from '../server/validation';

export interface WorkerAssetFetcher {
  fetch(request: Request): Promise<Response>;
}

export interface WorkerEnv {
  DB: D1DatabaseLike;
  ASSETS?: WorkerAssetFetcher;
  BCRYPT_ROUNDS?: string;
}

const SESSION_COOKIE_NAME = 'faalino_session';
const SESSION_HOURS_DEFAULT = 24;
const SESSION_DAYS_REMEMBER = 30;
const DEFAULT_WORKER_BCRYPT_ROUNDS = 10;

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

interface AuthContext {
  userId: string;
  sessionId: string;
  fullName: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

const schemaReadyByDb = new WeakMap<D1DatabaseLike, Promise<void>>();

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
     id TEXT PRIMARY KEY,
     full_name TEXT NOT NULL,
     email TEXT NOT NULL UNIQUE COLLATE NOCASE,
     password_hash TEXT NOT NULL,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   )`,
  'CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)',
  `CREATE TABLE IF NOT EXISTS sessions (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     session_token_hash TEXT NOT NULL UNIQUE,
     expires_at TEXT NOT NULL,
     created_at TEXT NOT NULL,
     user_agent TEXT,
     ip_address TEXT,
     remember_me INTEGER NOT NULL DEFAULT 0 CHECK (remember_me IN (0, 1)),
     last_seen_at TEXT,
     FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
   )`,
  'CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(session_token_hash)',
  'CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)',
  `CREATE TABLE IF NOT EXISTS auth_rate_limits (
     bucket_key TEXT PRIMARY KEY,
     attempts INTEGER NOT NULL DEFAULT 0,
     window_started_at TEXT NOT NULL,
     blocked_until TEXT
   )`,
];

async function ensureSchema(db: D1DatabaseLike): Promise<void> {
  let promise = schemaReadyByDb.get(db);
  if (!promise) {
    promise = (async () => {
      for (const sql of SCHEMA_STATEMENTS) {
        await db.prepare(sql).run();
      }
    })().catch((err) => {
      schemaReadyByDb.delete(db);
      throw err;
    });
    schemaReadyByDb.set(db, promise);
  }
  await promise;
}

const encoder = new TextEncoder();

function getBcryptRounds(env: WorkerEnv): number {
  const parsed = Number.parseInt(env.BCRYPT_ROUNDS ?? '', 10);
  if (Number.isNaN(parsed)) return DEFAULT_WORKER_BCRYPT_ROUNDS;
  return Math.min(12, Math.max(8, parsed));
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function generateOpaqueToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

async function hashSecretToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(token));
  return bytesToHex(new Uint8Array(digest));
}

let dummyHashPromise: Promise<string> | null = null;
function getDummyPasswordHash(rounds: number): Promise<string> {
  if (!dummyHashPromise) {
    dummyHashPromise = bcrypt.hash(generateOpaqueToken(18), rounds);
  }
  return dummyHashPromise;
}

function parseCookies(headerValue: string | null): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!headerValue) return cookies;
  for (const part of headerValue.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawValue = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch {
      cookies[key] = rawValue;
    }
  }
  return cookies;
}

function buildCookie(token: string, maxAgeSeconds: number, isHttps: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
    'HttpOnly',
  ];
  if (isHttps) {
    parts.push('SameSite=Lax', 'Secure');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

function jsonResponse(
  body: Record<string, unknown>,
  status = 200,
  extraHeaders?: Record<string, string>,
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cache-Control': 'no-store',
  });
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function verifyCsrf(request: Request, url: URL): boolean {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (request.headers.get('x-requested-with') === 'FaalinoAuth') return true;
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host.toLowerCase() === url.host.toLowerCase();
  } catch {
    return false;
  }
}

function getClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return 'unknown';
}

function toPersianSeconds(seconds: number): string {
  if (seconds >= 60) return `${Math.ceil(seconds / 60)} دقیقه`;
  return `${Math.max(1, seconds)} ثانیه`;
}

async function readJsonBody(request: Request): Promise<unknown> {
  const contentLength = Number.parseInt(request.headers.get('content-length') ?? '0', 10);
  if (contentLength > 32 * 1024) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }
  return request.json().catch(() => ({}));
}

async function createSession(
  env: WorkerEnv,
  request: Request,
  userId: string,
  rememberMe: boolean,
): Promise<{ sessionId: string; setCookie: string }> {
  const token = generateOpaqueToken(32);
  const tokenHash = await hashSecretToken(token);
  const sessionId = crypto.randomUUID();
  const now = new Date();
  const maxAgeSeconds = rememberMe
    ? SESSION_DAYS_REMEMBER * 24 * 60 * 60
    : SESSION_HOURS_DEFAULT * 60 * 60;
  const expiresAt = new Date(now.getTime() + maxAgeSeconds * 1000).toISOString();
  const userAgent = (request.headers.get('user-agent') || '').slice(0, 300);
  const ipAddress = getClientIp(request);
  const isHttps = new URL(request.url).protocol === 'https:';

  await env.DB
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

  return {
    sessionId,
    setCookie: buildCookie(token, maxAgeSeconds, isHttps),
  };
}

async function loadSession(env: WorkerEnv, request: Request): Promise<AuthContext | null> {
  const cookies = parseCookies(request.headers.get('cookie'));
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken || rawToken.length < 20) return null;

  const tokenHash = await hashSecretToken(rawToken);
  const row = await env.DB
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
    await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(row.session_id).run();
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

async function handleApiRequest(
  request: Request,
  env: WorkerEnv,
  url: URL,
): Promise<Response> {
  const { pathname } = url;
  const method = request.method.toUpperCase();
  const isHttps = url.protocol === 'https:';
  const clearCookieHeader = { 'Set-Cookie': buildCookie('', 0, isHttps) };

  if (!verifyCsrf(request, url)) {
    return jsonResponse(
      { ok: false, message: 'درخواست نامعتبر یا فاقد هدر امنیتی است.' },
      403,
    );
  }

  if (pathname === '/api/health' && method === 'GET') {
    return jsonResponse({ ok: true });
  }

  if (!env?.DB) {
    console.error('[falino-worker] Missing Cloudflare D1 binding: env.DB');
    return jsonResponse(
      { ok: false, message: 'اتصال پایگاه داده Cloudflare D1 (binding: DB) در تنظیمات Worker فعال نیست.' },
      500,
    );
  }

  await ensureSchema(env.DB);

  if (pathname === '/api/auth/session' && method === 'GET') {
    const auth = await loadSession(env, request);
    if (!auth) {
      return jsonResponse({ ok: true, authenticated: false, user: null });
    }
    await env.DB
      .prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?')
      .bind(new Date().toISOString(), auth.sessionId)
      .run();
    return jsonResponse({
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
  }

  if (pathname === '/api/auth/register' && method === 'POST') {
    const ip = getClientIp(request);
    const ipLimit = await consumeRateLimit(env.DB, `register:ip:${ip}`, REGISTER_IP_POLICY);
    if (!ipLimit.allowed) {
      return jsonResponse(
        {
          ok: false,
          message: `تعداد تلاش‌های ثبت‌نام بیش از حد مجاز است. لطفاً ${toPersianSeconds(ipLimit.retryAfterSeconds)} دیگر تلاش کنید.`,
          retryAfterSeconds: ipLimit.retryAfterSeconds,
        },
        429,
      );
    }

    const body = await readJsonBody(request);
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return jsonResponse(
        {
          ok: false,
          message: extractFirstZodMessage(parsed.error),
          fieldErrors: extractFieldErrors(parsed.error),
        },
        400,
      );
    }

    const { fullName, email, password } = parsed.data;
    const existing = await env.DB
      .prepare('SELECT id FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string }>();

    if (existing) {
      return jsonResponse(
        {
          ok: false,
          code: 'EMAIL_EXISTS',
          message: 'این نشانی ایمیل قبلاً ثبت شده است. لطفاً از صفحه ورود استفاده کنید.',
          fieldErrors: { email: 'این نشانی ایمیل قبلاً در سامانه ثبت شده است.' },
        },
        409,
      );
    }

    const userId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const passwordHash = await bcrypt.hash(password, getBcryptRounds(env));

    try {
      await env.DB
        .prepare(
          `INSERT INTO users (id, full_name, email, password_hash, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(userId, fullName, email, passwordHash, nowIso, nowIso)
        .run();
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('UNIQUE constraint failed')) {
        return jsonResponse(
          {
            ok: false,
            code: 'EMAIL_EXISTS',
            message: 'این نشانی ایمیل قبلاً ثبت شده است.',
          },
          409,
        );
      }
      throw error;
    }

    const { sessionId, setCookie } = await createSession(env, request, userId, false);
    return jsonResponse(
      {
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
      },
      201,
      { 'Set-Cookie': setCookie },
    );
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    const ip = getClientIp(request);
    const ipPeek = await peekRateLimit(env.DB, `login:ip:${ip}`, LOGIN_IP_POLICY);
    if (!ipPeek.allowed) {
      return jsonResponse(
        {
          ok: false,
          message: `تعداد تلاش‌های ورود از این شبکه بیش از حد مجاز است. لطفاً ${toPersianSeconds(ipPeek.retryAfterSeconds)} صبر کنید.`,
          retryAfterSeconds: ipPeek.retryAfterSeconds,
        },
        429,
      );
    }

    const body = await readJsonBody(request);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return jsonResponse(
        {
          ok: false,
          message: extractFirstZodMessage(parsed.error),
          fieldErrors: extractFieldErrors(parsed.error),
        },
        400,
      );
    }

    const { email, password, rememberMe } = parsed.data;
    const emailPeek = await peekRateLimit(env.DB, `login:email:${email}`, LOGIN_EMAIL_POLICY);
    if (!emailPeek.allowed) {
      return jsonResponse(
        {
          ok: false,
          message: `به دلیل تلاش‌های ناموفق متوالی، ورود به این حساب موقتاً محدود شده است. لطفاً ${toPersianSeconds(emailPeek.retryAfterSeconds)} دیگر تلاش کنید.`,
          retryAfterSeconds: emailPeek.retryAfterSeconds,
        },
        429,
      );
    }

    const user = await env.DB
      .prepare(
        'SELECT id, full_name, email, password_hash, created_at, updated_at FROM users WHERE email = ?',
      )
      .bind(email)
      .first<UserRow>();

    const rounds = getBcryptRounds(env);
    const hashToCheck = user?.password_hash ?? (await getDummyPasswordHash(rounds));
    const passwordOk = await bcrypt.compare(password, hashToCheck);

    if (!user || !passwordOk) {
      await consumeRateLimit(env.DB, `login:email:${email}`, LOGIN_EMAIL_POLICY);
      await consumeRateLimit(env.DB, `login:ip:${ip}`, LOGIN_IP_POLICY);
      return jsonResponse({ ok: false, message: 'ایمیل یا رمز عبور نادرست است.' }, 401);
    }

    await clearRateLimit(env.DB, `login:email:${email}`);
    const { sessionId, setCookie } = await createSession(env, request, user.id, rememberMe);

    return jsonResponse(
      {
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
      },
      200,
      { 'Set-Cookie': setCookie },
    );
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    const cookies = parseCookies(request.headers.get('cookie'));
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (rawToken && rawToken.length >= 20) {
      const tokenHash = await hashSecretToken(rawToken);
      await env.DB.prepare('DELETE FROM sessions WHERE session_token_hash = ?').bind(tokenHash).run();
    }
    return jsonResponse(
      { ok: true, message: 'با موفقیت از حساب کاربری خارج شدید.' },
      200,
      clearCookieHeader,
    );
  }

  // Protected routes below require a valid server-verified D1 session.
  const auth = await loadSession(env, request);
  if (!auth) {
    return jsonResponse(
      { ok: false, message: 'نشست کاربری معتبر نیست. لطفاً دوباره وارد شوید.' },
      401,
      clearCookieHeader,
    );
  }

  await env.DB
    .prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?')
    .bind(new Date().toISOString(), auth.sessionId)
    .run();

  if (pathname === '/api/auth/me' && method === 'GET') {
    return jsonResponse({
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
  }

  if (pathname === '/api/account/sessions' && method === 'GET') {
    const nowIso = new Date().toISOString();
    await env.DB
      .prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?')
      .bind(auth.userId, nowIso)
      .run();

    const rows = await env.DB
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

    return jsonResponse({ ok: true, sessions });
  }

  if (pathname === '/api/account/sessions/revoke-others' && method === 'POST') {
    const result = await env.DB
      .prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?')
      .bind(auth.userId, auth.sessionId)
      .run();

    return jsonResponse({
      ok: true,
      revokedCount: result.meta.changes,
      message:
        result.meta.changes > 0
          ? `${result.meta.changes} نشست دیگر با موفقیت خاتمه یافت.`
          : 'نشست فعال دیگری برای لغو وجود ندارد.',
    });
  }

  if (pathname.startsWith('/api/account/sessions/') && method === 'DELETE') {
    const targetId = decodeURIComponent(pathname.slice('/api/account/sessions/'.length)).trim();
    if (!targetId || targetId.includes('/')) {
      return jsonResponse({ ok: false, message: 'شناسه نشست نامعتبر است.' }, 400);
    }

    const result = await env.DB
      .prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?')
      .bind(targetId, auth.userId)
      .run();

    if (result.meta.changes === 0) {
      return jsonResponse({ ok: false, message: 'نشست مورد نظر یافت نشد.' }, 404);
    }

    const revokedCurrent = targetId === auth.sessionId;
    return jsonResponse(
      {
        ok: true,
        revokedCurrent,
        message: revokedCurrent ? 'نشست فعلی خاتمه یافت.' : 'نشست انتخاب‌شده با موفقیت لغو شد.',
      },
      200,
      revokedCurrent ? clearCookieHeader : undefined,
    );
  }

  if (pathname === '/api/account/change-password' && method === 'POST') {
    const body = await readJsonBody(request);
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return jsonResponse(
        {
          ok: false,
          message: extractFirstZodMessage(parsed.error),
          fieldErrors: extractFieldErrors(parsed.error),
        },
        400,
      );
    }

    const user = await env.DB
      .prepare('SELECT id, password_hash FROM users WHERE id = ?')
      .bind(auth.userId)
      .first<{ id: string; password_hash: string }>();

    if (!user) {
      return jsonResponse({ ok: false, message: 'حساب کاربری یافت نشد.' }, 404);
    }

    const matches = await bcrypt.compare(parsed.data.currentPassword, user.password_hash);
    if (!matches) {
      return jsonResponse(
        {
          ok: false,
          message: 'رمز عبور فعلی نادرست است.',
          fieldErrors: { currentPassword: 'رمز عبور فعلی صحیح نیست.' },
        },
        400,
      );
    }

    const nowIso = new Date().toISOString();
    const newHash = await bcrypt.hash(parsed.data.newPassword, getBcryptRounds(env));
    await env.DB
      .prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
      .bind(newHash, nowIso, auth.userId)
      .run();

    let revokedCount = 0;
    if (parsed.data.revokeOtherSessions) {
      const result = await env.DB
        .prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?')
        .bind(auth.userId, auth.sessionId)
        .run();
      revokedCount = result.meta.changes;
    }

    return jsonResponse({
      ok: true,
      revokedCount,
      updatedAt: nowIso,
      message:
        revokedCount > 0
          ? `رمز عبور تغییر یافت و ${revokedCount} نشست دیگر نیز لغو شد.`
          : 'رمز عبور حساب شما با موفقیت تغییر یافت.',
    });
  }

  return jsonResponse({ ok: false, message: 'مسیر درخواستی یافت نشد.' }, 404);
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApiRequest(request, env, url);
      } catch (error) {
        if (error instanceof Error && error.message === 'PAYLOAD_TOO_LARGE') {
          return jsonResponse({ ok: false, message: 'حجم درخواست بیش از حد مجاز است.' }, 413);
        }
        const detail = error instanceof Error ? error.message : String(error);
        console.error('[falino-worker] API error:', request.method, url.pathname, detail);
        if (detail.includes('no such table')) {
          return jsonResponse(
            { ok: false, message: 'جدول‌های پایگاه داده D1 هنوز ساخته نشده‌اند. لطفاً migration را اجرا کنید.' },
            500,
          );
        }
        return jsonResponse({ ok: false, message: 'خطایی در پردازش درخواست رخ داد.' }, 500);
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  },
};
