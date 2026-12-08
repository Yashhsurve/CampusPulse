import { AI_LIMITS } from '../shared/config.js';
import { validateAiRequest } from './_lib/validate.js';
import { createRateLimiter, getClientIp } from './_lib/rate-limit.js';
import { executeAiTask } from './_lib/ai-service.js';

const defaultLimiter = createRateLimiter({
  windowMs: AI_LIMITS.RATE_LIMIT_WINDOW_MS,
  maxRequests: AI_LIMITS.RATE_LIMIT_MAX_REQUESTS
});

/**
 * Create POST /api/ai serverless handler (parameterized for clean unit testing).
 */
export function createAiHandler({
  limiter = defaultLimiter,
  taskExecutor = executeAiTask
} = {}) {
  return async function handler(req, res) {
    try {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return res.status(405).json({ error: 'Method not allowed.' });
      }

      const ip = getClientIp(req);
      const rate = limiter.check(ip);
      res.setHeader('X-RateLimit-Remaining', String(rate.remaining));
      res.setHeader('X-RateLimit-Reset', String(rate.resetAt));

      if (!rate.allowed) {
        return res.status(429).json({
          error: 'Too many requests. Please wait a minute and try again.'
        });
      }

      let body = req.body;
      if (typeof body === 'string') {
        if (Buffer.byteLength(body, 'utf8') > AI_LIMITS.MAX_BODY_BYTES) {
          return res.status(413).json({ error: 'Request payload too large.' });
        }
        try {
          body = JSON.parse(body);
        } catch {
          return res.status(400).json({ error: 'Invalid JSON body.' });
        }
      } else if (body && typeof body === 'object') {
        const serializedSize = Buffer.byteLength(JSON.stringify(body), 'utf8');
        if (serializedSize > AI_LIMITS.MAX_BODY_BYTES) {
          return res.status(413).json({ error: 'Request payload too large.' });
        }
      }

      const validation = validateAiRequest(body);
      if (!validation.ok) {
        return res.status(400).json({ error: validation.error });
      }

      const { task, payload } = validation.data;
      const result = await taskExecutor(task, payload);
      return res.status(200).json(result);
    } catch {
      return res.status(500).json({ error: 'Internal server error.' });
    }
  };
}

export default createAiHandler();
