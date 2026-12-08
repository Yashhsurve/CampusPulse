import { validateAiRequest } from './_lib/validate.js';
import { createRateLimiter, getClientIp } from './_lib/rate-limit.js';
import { executeAiTask } from './_lib/ai-service.js';

const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 25 });

export default async function handler(req, res) {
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
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON body.' });
    }
  }

  const validation = validateAiRequest(body);
  if (!validation.ok) {
    return res.status(400).json({ error: validation.error });
  }

  const { task, payload } = validation.data;
  const result = await executeAiTask(task, payload);
  return res.status(200).json(result);
}
