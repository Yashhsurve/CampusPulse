/**
 * Lightweight local development server for CampusPulse.
 * Serves the static frontend AND runs Vercel /api/* handlers locally
 * without requiring global Vercel CLI installation or external dependencies.
 *
 * Usage: npm start
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { SECURITY_CSP } from './shared/config.js';
import aiHandler from './api/ai.js';
import healthHandler from './api/health.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_PORT = Number(process.env.PORT) || 3000;
const DEFAULT_HOST = '127.0.0.1';
const MAX_BODY_BYTES = 64 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

/**
 * Load .env into process.env if launched directly without --env-file.
 */
function loadDotEnvIfNeeded() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function applySecurityHeaders(res) {
  res.setHeader('Content-Security-Policy', SECURITY_CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
}

function attachVercelResponseHelpers(res) {
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data) => {
    if (!res.getHeader('Content-Type')) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    res.end(JSON.stringify(data));
    return res;
  };
  return res;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let bytes = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function serveStaticFile(reqPath, res) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(reqPath);
  } catch {
    res.statusCode = 400;
    res.end('Bad request');
    return;
  }

  const relative = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  const normalized = path.posix.normalize(relative);

  if (
    normalized.startsWith('..') ||
    normalized.split('/').some((seg) => seg.startsWith('.')) ||
    normalized.startsWith('api/') ||
    normalized.startsWith('scripts/') ||
    normalized === 'dev-server.js' ||
    normalized === 'package.json' ||
    normalized === 'package-lock.json'
  ) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  const filePath = path.join(__dirname, normalized);
  if (!filePath.startsWith(__dirname) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.statusCode = 404;
    res.end('Not found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext];
  if (!mime) {
    res.statusCode = 403;
    res.end('Unsupported file type');
    return;
  }

  res.setHeader('Content-Type', mime);
  fs.createReadStream(filePath).pipe(res);
}

/**
 * Create the local HTTP server instance (usable by CLI or integration tests).
 */
export function createAppServer({ loadEnv = true } = {}) {
  if (loadEnv) {
    loadDotEnvIfNeeded();
  }

  return http.createServer(async (req, res) => {
    applySecurityHeaders(res);
    attachVercelResponseHelpers(res);

    const url = new URL(req.url || '/', `http://${DEFAULT_HOST}:${DEFAULT_PORT}`);
    const pathname = url.pathname;

    if (pathname === '/api/health') {
      res.setHeader('Cache-Control', 'no-store');
      return healthHandler(req, res);
    }

    if (pathname === '/api/ai') {
      res.setHeader('Cache-Control', 'no-store');
      if (req.method === 'POST') {
        try {
          req.body = await readJsonBody(req);
        } catch (err) {
          const status = err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
          return res
            .status(status)
            .json({ error: err.message === 'PAYLOAD_TOO_LARGE' ? 'Request payload too large.' : 'Invalid JSON body.' });
        }
      }
      return aiHandler(req, res);
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405;
      return res.end('Method not allowed');
    }

    return serveStaticFile(pathname, res);
  });
}

const isMainEntry =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMainEntry) {
  const server = createAppServer();
  server.listen(DEFAULT_PORT, DEFAULT_HOST, () => {
    console.log(`CampusPulse local server running at http://localhost:${DEFAULT_PORT}`);
  });
}
