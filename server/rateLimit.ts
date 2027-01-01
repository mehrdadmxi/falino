import type { D1DatabaseLike } from './db';

export interface RateLimitPolicy {
  maxAttempts: number;
  windowSeconds: number;
  blockSeconds: number;
}

export interface RateLimitStatus {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface RateLimitRow {
  bucket_key: string;
  attempts: number;
  window_started_at: string;
  blocked_until: string | null;
}

export function computeRateLimitTransition(
  existing: RateLimitRow | null,
  policy: RateLimitPolicy,
  nowMs: number,
): {
  status: RateLimitStatus;
  nextAttempts: number;
  nextWindowStartIso: string;
  nextBlockedUntilIso: string | null;
} {
  let blockExpired = false;
  if (existing?.blocked_until) {
    const blockedMs = Date.parse(existing.blocked_until);
    if (!Number.isNaN(blockedMs) && blockedMs > nowMs) {
      const retryAfterSeconds = Math.max(1, Math.ceil((blockedMs - nowMs) / 1000));
      return {
        status: { allowed: false, remaining: 0, retryAfterSeconds },
        nextAttempts: existing.attempts,
        nextWindowStartIso: existing.window_started_at,
        nextBlockedUntilIso: existing.blocked_until,
      };
    }
    if (!Number.isNaN(blockedMs) && blockedMs <= nowMs) {
      blockExpired = true;
    }
  }

  const windowStartMs = existing ? Date.parse(existing.window_started_at) : NaN;
  const windowExpired =
    blockExpired ||
    !existing ||
    Number.isNaN(windowStartMs) ||
    nowMs - windowStartMs >= policy.windowSeconds * 1000;

  const baseAttempts = windowExpired ? 0 : existing.attempts;
  const nextAttempts = baseAttempts + 1;
  const nextWindowStartIso = windowExpired
    ? new Date(nowMs).toISOString()
    : existing.window_started_at;

  if (nextAttempts > policy.maxAttempts) {
    const nextBlockedUntilIso = new Date(nowMs + policy.blockSeconds * 1000).toISOString();
    return {
      status: {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: policy.blockSeconds,
      },
      nextAttempts,
      nextWindowStartIso,
      nextBlockedUntilIso,
    };
  }

  return {
    status: {
      allowed: true,
      remaining: Math.max(0, policy.maxAttempts - nextAttempts),
      retryAfterSeconds: 0,
    },
    nextAttempts,
    nextWindowStartIso,
    nextBlockedUntilIso: null,
  };
}

export async function peekRateLimit(
  db: D1DatabaseLike,
  bucketKey: string,
  policy: RateLimitPolicy,
  nowMs = Date.now(),
): Promise<RateLimitStatus> {
  const existing = await db
    .prepare(
      'SELECT bucket_key, attempts, window_started_at, blocked_until FROM auth_rate_limits WHERE bucket_key = ?',
    )
    .bind(bucketKey)
    .first<RateLimitRow>();

  if (!existing) {
    return { allowed: true, remaining: policy.maxAttempts, retryAfterSeconds: 0 };
  }

  if (existing.blocked_until) {
    const blockedMs = Date.parse(existing.blocked_until);
    if (!Number.isNaN(blockedMs) && blockedMs > nowMs) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((blockedMs - nowMs) / 1000)),
      };
    }
    if (!Number.isNaN(blockedMs) && blockedMs <= nowMs) {
      return { allowed: true, remaining: policy.maxAttempts, retryAfterSeconds: 0 };
    }
  }

  const windowStartMs = Date.parse(existing.window_started_at);
  if (Number.isNaN(windowStartMs) || nowMs - windowStartMs >= policy.windowSeconds * 1000) {
    return { allowed: true, remaining: policy.maxAttempts, retryAfterSeconds: 0 };
  }

  const remaining = Math.max(0, policy.maxAttempts - existing.attempts);
  return {
    allowed: remaining > 0,
    remaining,
    retryAfterSeconds:
      remaining > 0 ? 0 : Math.max(1, Math.ceil((windowStartMs + policy.windowSeconds * 1000 - nowMs) / 1000)),
  };
}

export async function consumeRateLimit(
  db: D1DatabaseLike,
  bucketKey: string,
  policy: RateLimitPolicy,
  nowMs = Date.now(),
): Promise<RateLimitStatus> {
  const existing = await db
    .prepare(
      'SELECT bucket_key, attempts, window_started_at, blocked_until FROM auth_rate_limits WHERE bucket_key = ?',
    )
    .bind(bucketKey)
    .first<RateLimitRow>();

  const transition = computeRateLimitTransition(existing, policy, nowMs);

  await db
    .prepare(
      `INSERT INTO auth_rate_limits (bucket_key, attempts, window_started_at, blocked_until)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(bucket_key) DO UPDATE SET
         attempts = excluded.attempts,
         window_started_at = excluded.window_started_at,
         blocked_until = excluded.blocked_until`,
    )
    .bind(
      bucketKey,
      transition.nextAttempts,
      transition.nextWindowStartIso,
      transition.nextBlockedUntilIso,
    )
    .run();

  return transition.status;
}

export async function clearRateLimit(db: D1DatabaseLike, bucketKey: string): Promise<void> {
  await db.prepare('DELETE FROM auth_rate_limits WHERE bucket_key = ?').bind(bucketKey).run();
}
