/**
 * Lightweight fixed-window in-memory rate limiter for serverless API routes.
 * Supports dependency-injected clock for deterministic unit testing.
 */

export function createRateLimiter({
  windowMs = 60_000,
  maxRequests = 25,
  maxKeys = 500,
  nowFn = () => Date.now()
} = {}) {
  const buckets = new Map();

  function pruneExpired(now) {
    for (const [key, entry] of buckets.entries()) {
      if (now >= entry.resetAt) {
        buckets.delete(key);
      }
    }
  }

  function check(identifier = 'anonymous') {
    const key = String(identifier || 'anonymous').slice(0, 128);
    const now = nowFn();

    if (buckets.size > maxKeys) {
      pruneExpired(now);
    }

    const existing = buckets.get(key);
    if (!existing || now >= existing.resetAt) {
      const resetAt = now + windowMs;
      buckets.set(key, { count: 1, resetAt });
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - 1),
        resetAt
      };
    }

    if (existing.count >= maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        resetAt: existing.resetAt
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - existing.count),
      resetAt: existing.resetAt
    };
  }

  function reset() {
    buckets.clear();
  }

  return { check, reset };
}

/**
 * Extract client IP safely from Vercel/Node request headers.
 * @param {object} req
 * @returns {string}
 */
export function getClientIp(req) {
  const forwarded = req?.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = req?.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req?.socket?.remoteAddress || 'local';
}
