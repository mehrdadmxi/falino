import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../server/db';
import worker from './index';

function extractCookiePair(setCookie: string | null): string {
  assert.ok(setCookie, 'Expected Set-Cookie header');
  return setCookie.split(';')[0]!;
}

test('Cloudflare Worker handles full register -> me -> sessions -> change-password -> logout -> login flow', async () => {
  const { db, close } = createDatabase(':memory:');
  const env = { DB: db, BCRYPT_ROUNDS: '8' };

  try {
    // CSRF block without header or matching Origin
    const csrfBlocked = await worker.fetch(
      new Request('https://faalino.workers.dev/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'a@b.co', password: 'Password1' }),
      }),
      env,
    );
    assert.equal(csrfBlocked.status, 403);

    // Health check
    const health = await worker.fetch(
      new Request('https://faalino.workers.dev/api/health'),
      env,
    );
    assert.equal(health.status, 200);

    // Unauthenticated session bootstrap returns 200 authenticated:false
    const guestSession = await worker.fetch(
      new Request('https://faalino.workers.dev/api/auth/session'),
      env,
    );
    assert.equal(guestSession.status, 200);
    assert.equal(((await guestSession.json()) as { authenticated: boolean }).authenticated, false);

    // Register user
    const registerRes = await worker.fetch(
      new Request('https://faalino.workers.dev/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'FaalinoAuth',
        },
        body: JSON.stringify({
          fullName: 'سارا محمدی',
          email: 'sara@faalino.ir',
          password: 'Password123',
        }),
      }),
      env,
    );
    assert.equal(registerRes.status, 201);
    const cookie = extractCookiePair(registerRes.headers.get('set-cookie'));

    // Duplicate email rejected with 409
    const dupRes = await worker.fetch(
      new Request('https://faalino.workers.dev/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'FaalinoAuth',
        },
        body: JSON.stringify({
          fullName: 'سارا',
          email: 'SARA@faalino.ir',
          password: 'Password123',
        }),
      }),
      env,
    );
    assert.equal(dupRes.status, 409);

    // Protected /api/auth/me works with cookie and rejects without
    const meFail = await worker.fetch(
      new Request('https://faalino.workers.dev/api/auth/me'),
      env,
    );
    assert.equal(meFail.status, 401);

    const meOk = await worker.fetch(
      new Request('https://faalino.workers.dev/api/auth/me', {
        headers: { Cookie: cookie },
      }),
      env,
    );
    assert.equal(meOk.status, 200);

    // List sessions
    const sessionsRes = await worker.fetch(
      new Request('https://faalino.workers.dev/api/account/sessions', {
        headers: { Cookie: cookie },
      }),
      env,
    );
    assert.equal(sessionsRes.status, 200);
    const sessionsJson = (await sessionsRes.json()) as { sessions: unknown[] };
    assert.equal(sessionsJson.sessions.length, 1);

    // Change password
    const changeRes = await worker.fetch(
      new Request('https://faalino.workers.dev/api/account/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'FaalinoAuth',
          Cookie: cookie,
        },
        body: JSON.stringify({
          currentPassword: 'Password123',
          newPassword: 'NewPassword456',
          confirmPassword: 'NewPassword456',
          revokeOtherSessions: true,
        }),
      }),
      env,
    );
    assert.equal(changeRes.status, 200);

    // Logout
    const logoutRes = await worker.fetch(
      new Request('https://faalino.workers.dev/api/auth/logout', {
        method: 'POST',
        headers: {
          'X-Requested-With': 'FaalinoAuth',
          Cookie: cookie,
        },
      }),
      env,
    );
    assert.equal(logoutRes.status, 200);

    // Old password rejected, new password accepted
    const oldLogin = await worker.fetch(
      new Request('https://faalino.workers.dev/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'FaalinoAuth',
        },
        body: JSON.stringify({
          email: 'sara@faalino.ir',
          password: 'Password123',
          rememberMe: false,
        }),
      }),
      env,
    );
    assert.equal(oldLogin.status, 401);

    const newLogin = await worker.fetch(
      new Request('https://faalino.workers.dev/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'FaalinoAuth',
        },
        body: JSON.stringify({
          email: 'sara@faalino.ir',
          password: 'NewPassword456',
          rememberMe: true,
        }),
      }),
      env,
    );
    assert.equal(newLogin.status, 200);
  } finally {
    close();
  }
});

test('Cloudflare Worker forwards non-API requests to Static Assets binding', async () => {
  const { db, close } = createDatabase(':memory:');
  try {
    let forwardedUrl = '';
    const res = await worker.fetch(
      new Request('https://faalino.workers.dev/login'),
      {
        DB: db,
        ASSETS: {
          async fetch(req) {
            forwardedUrl = req.url;
            return new Response('<html>SPA</html>', { status: 200 });
          },
        },
      },
    );
    assert.equal(res.status, 200);
    assert.equal(forwardedUrl, 'https://faalino.workers.dev/login');
  } finally {
    close();
  }
});
