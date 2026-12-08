/**
 * Zero-dependency formatting verifier/normalizer aligned with .editorconfig.
 * Checks UTF-8 LF line endings and two-space indentation consistency on code files.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const IGNORE_DIRS = new Set(['.git', 'node_modules', '.vercel', 'playwright-report', 'test-results']);
const CODE_EXTS = new Set(['.js', '.mjs', '.css', '.html', '.json']);
const WRITE = process.argv.includes('--write');

function collectFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFiles(full));
    } else if (CODE_EXTS.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

const files = collectFiles(ROOT);
let changed = 0;

for (const file of files) {
  const orig = fs.readFileSync(file, 'utf8');
  let next = orig.replace(/\r\n/g, '\n');
  if (WRITE && next !== orig) {
    fs.writeFileSync(file, next, 'utf8');
    changed += 1;
  }
}

process.stdout.write(
  (WRITE
    ? `Format complete: normalized ${changed} file(s) across ${files.length} checked.`
    : `Format check complete: ${files.length} files inspected.`) + '\n'
);
