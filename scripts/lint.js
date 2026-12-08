/**
 * Zero-dependency static linter for CampusPulse.
 * Verifies JS syntax, blocks unsafe sinks, prevents cross-module imports,
 * and checks for leftover console.log or secret literals.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const IGNORE_DIRS = new Set(['.git', 'node_modules', '.vercel', 'playwright-report', 'test-results']);

function collectJsFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectJsFiles(full));
    } else if (entry.name.endsWith('.js')) {
      files.push(full);
    }
  }
  return files;
}

const errors = [];
const jsFiles = collectJsFiles(ROOT);

for (const file of jsFiles) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');

  // 1. Native Node syntax verification
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    errors.push(`${rel}: Syntax check failed (${err.message})`);
  }

  const content = fs.readFileSync(file, 'utf8');

  // 2. Unsafe dynamic execution / DOM sinks
  if (/\b(eval|document\.write)\s*\(/.test(content) || /new\s+Function\s*\(/.test(content)) {
    errors.push(`${rel}: Disallowed dynamic execution or document.write sink found.`);
  }

  // 3. No console.log leftovers outside dev-server and lint script
  if (rel !== 'dev-server.js' && rel !== 'scripts/lint.js' && /\bconsole\.log\s*\(/.test(content)) {
    errors.push(`${rel}: Leftover console.log found.`);
  }

  // 4. Hardcoded API key check
  if (/AIza[0-9A-Za-z_-]{20,}/.test(content)) {
    errors.push(`${rel}: Potential hardcoded API key literal found.`);
  }

  // 5. Module boundary check: modules/<name> must never import modules/<other>
  const modMatch = rel.match(/^modules\/([^/]+)\//);
  if (modMatch) {
    const ownModule = modMatch[1];
    const importRegex = /from\s+['"]([^'"]+)['"]/g;
    let m;
    while ((m = importRegex.exec(content)) !== null) {
      const target = m[1];
      if (target.includes('/modules/') || target.startsWith('../../')) {
        const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(rel), target));
        const targetMod = resolved.match(/^modules\/([^/]+)\//);
        if (targetMod && targetMod[1] !== ownModule) {
          errors.push(`${rel}: Cross-module import into "${targetMod[1]}" (${target}) is forbidden.`);
        }
      }
    }
  }
}

if (errors.length > 0) {
  console.error('Lint failed:\n' + errors.map((e) => ` - ${e}`).join('\n'));
  process.exit(1);
}

console.log(`Lint passed: ${jsFiles.length} JS files checked (syntax, sinks, secrets, module boundaries).`);
