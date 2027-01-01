import test from 'node:test';
import assert from 'node:assert/strict';
import { createCloudflareD1RestAdapter, createDatabase } from './db';
import { computeRateLimitTransition, consumeRateLimit } from './rateLimit';
import {
  generateOpaqueToken,
  hashPassword,
  hashSecretToken,
  verifyPassword,
} from './security';
import {
  changePasswordSchema,
  evaluatePasswordStrength,
  loginSchema,
  maskIpAddress,
  normalizeEmail,
  parseUserAgentLabel,
  registerSchema,
} from './validation';

test('email normalization trims and lowercases input', () => {
  assert.equal(normalizeEmail('  Sara.Mohammadi@Example.COM  '), 'sara.mohammadi@example.com');
});

test('registerSchema accepts fullName, email, and password only and rejects weak passwords', () => {
  const valid = registerSchema.safeParse({
    fullName: 'سارا محمدی',
    email: 'SARA@Faalino.ir',
    password: 'Password123',
  });
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.email, 'sara@faalino.ir');
  }

  const weak = registerSchema.safeParse({
    fullName: 'سارا محمدی',
    email: 'sara@faalino.ir',
    password: 'onlyletters',
  });
  assert.equal(weak.success, false);
});

test('loginSchema and changePasswordSchema validate properly', () => {
  const login = loginSchema.safeParse({ email: 'user@faalino.ir', password: 'x', rememberMe: true });
  assert.equal(login.success, true);

  const changeOk = changePasswordSchema.safeParse({
    currentPassword: 'OldPassword1',
    newPassword: 'NewPassword2',
    confirmPassword: 'NewPassword2',
    revokeOtherSessions: true,
  });
  assert.equal(changeOk.success, true);

  const changeSame = changePasswordSchema.safeParse({
    currentPassword: 'SamePassword1',
    newPassword: 'SamePassword1',
    confirmPassword: 'SamePassword1',
  });
  assert.equal(changeSame.success, false);

  const changeMismatch = changePasswordSchema.safeParse({
    currentPassword: 'OldPassword1',
    newPassword: 'NewPassword2',
    confirmPassword: 'DifferentPassword3',
  });
  assert.equal(changeMismatch.success, false);
});

test('password hashing uses bcrypt and verifies accurately', async () => {
  const hash = await hashPassword('Faalino2027!', 10);
  assert.match(hash, /^\$2[aby]\$/);
  assert.equal(await verifyPassword('Faalino2027!', hash), true);
  assert.equal(await verifyPassword('WrongPassword1', hash), false);
});

test('opaque session tokens are unique and hash cleanly with SHA-256', () => {
  const t1 = generateOpaqueToken(32);
  const t2 = generateOpaqueToken(32);
  assert.notEqual(t1, t2);
  assert.equal(hashSecretToken(t1).length, 64);
});

test('password strength and metadata formatters behave consistently', () => {
  assert.equal(evaluatePasswordStrength('abc').score, 1);
  assert.equal(evaluatePasswordStrength('StrongPass123!').score, 4);
  assert.equal(parseUserAgentLabel('Mozilla/5.0 (Windows NT 10.0) Chrome/130.0'), 'Chrome · Windows');
  assert.equal(maskIpAddress('192.168.10.42'), '192.168.*.*');
  assert.equal(maskIpAddress('127.0.0.1'), 'اتصال محلی');
});

test('rate limit transition blocks after maxAttempts and resets after window expiry', () => {
  const policy = { maxAttempts: 2, windowSeconds: 60, blockSeconds: 120 };
  const t0 = Date.parse('2027-01-01T10:00:00.000Z');

  const r1 = computeRateLimitTransition(null, policy, t0);
  assert.equal(r1.status.allowed, true);
  assert.equal(r1.status.remaining, 1);

  const row1 = {
    bucket_key: 'k',
    attempts: r1.nextAttempts,
    window_started_at: r1.nextWindowStartIso,
    blocked_until: r1.nextBlockedUntilIso,
  };
  const r2 = computeRateLimitTransition(row1, policy, t0 + 1000);
  assert.equal(r2.status.allowed, true);
  assert.equal(r2.status.remaining, 0);

  const row2 = {
    bucket_key: 'k',
    attempts: r2.nextAttempts,
    window_started_at: r2.nextWindowStartIso,
    blocked_until: r2.nextBlockedUntilIso,
  };
  const r3 = computeRateLimitTransition(row2, policy, t0 + 2000);
  assert.equal(r3.status.allowed, false);
  assert.equal(r3.status.retryAfterSeconds, 120);

  const row3 = {
    bucket_key: 'k',
    attempts: r3.nextAttempts,
    window_started_at: r3.nextWindowStartIso,
    blocked_until: r3.nextBlockedUntilIso,
  };
  const r4 = computeRateLimitTransition(row3, policy, t0 + 130_000);
  assert.equal(r4.status.allowed, true);
  assert.equal(r4.status.remaining, 1);
});

test('Cloudflare D1 schema keeps users/sessions/rate_limits and omits email tables', async () => {
  const { db, close } = createDatabase(':memory:');
  try {
    const tables = await db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all<{ name: string }>();
    const names = tables.results.map((t) => t.name);
    assert.ok(names.includes('users'));
    assert.ok(names.includes('sessions'));
    assert.ok(names.includes('auth_rate_limits'));
    assert.ok(!names.includes('email_verifications'));
    assert.ok(!names.includes('password_resets'));

    const now = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO users (id, full_name, email, password_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind('u1', 'علی رضایی', 'ali@faalino.ir', '$2b$10$hash', now, now)
      .run();

    // Duplicate email (case-insensitive) must be rejected
    await assert.rejects(
      db
        .prepare(
          `INSERT INTO users (id, full_name, email, password_hash, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind('u2', 'علی دیگر', 'ALI@faalino.ir', '$2b$10$hash', now, now)
        .run(),
    );

    const p = { maxAttempts: 1, windowSeconds: 60, blockSeconds: 60 };
    const first = await consumeRateLimit(db, 'test:bucket', p);
    const second = await consumeRateLimit(db, 'test:bucket', p);
    assert.equal(first.allowed, true);
    assert.equal(second.allowed, false);

    // Foreign key cascade cleans up sessions when user is deleted
    await db
      .prepare(
        `INSERT INTO sessions (id, user_id, session_token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind('s1', 'u1', hashSecretToken('tok1'), now, now)
      .run();
    await db.prepare('DELETE FROM users WHERE id = ?').bind('u1').run();
    const sessionAfter = await db
      .prepare('SELECT id FROM sessions WHERE id = ?')
      .bind('s1')
      .first();
    assert.equal(sessionAfter, null);
  } finally {
    close();
  }
});

test('Cloudflare D1 REST adapter sends parameterized queries with Bearer auth', async () => {
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(
      JSON.stringify({
        success: true,
        result: [
          {
            success: true,
            results: [{ id: 'u1', email: 'sara@faalino.ir' }],
            meta: { changes: 1, last_row_id: 1 },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const d1 = createCloudflareD1RestAdapter(
    {
      accountId: '12345678-abcd-ef01',
      databaseId: '87654321-dcba-10fe',
      apiToken: 'cf-test-token',
    },
    fakeFetch,
  );

  const row = await d1
    .prepare('SELECT id, email FROM users WHERE email = ?')
    .bind('sara@faalino.ir')
    .first<{ id: string; email: string }>();
  assert.deepEqual(row, { id: 'u1', email: 'sara@faalino.ir' });
  assert.equal(
    calls[0]?.url,
    'https://api.cloudflare.com/client/v4/accounts/12345678-abcd-ef01/d1/database/87654321-dcba-10fe/query',
  );
  const headers = calls[0]?.init?.headers as Record<string, string>;
  assert.equal(headers.Authorization, 'Bearer cf-test-token');
  assert.deepEqual(JSON.parse(String(calls[0]?.init?.body)), {
    sql: 'SELECT id, email FROM users WHERE email = ?',
    params: ['sara@faalino.ir'],
  });

  const runRes = await d1
    .prepare('DELETE FROM sessions WHERE id = ?')
    .bind('s1')
    .run();
  assert.equal(runRes.success, true);
  assert.equal(runRes.meta.changes, 1);
});
