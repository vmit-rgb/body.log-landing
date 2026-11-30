/*
 * Copies the month scenes (v15) from the app into the landing, byte for byte,
 * so the two never drift apart (Олеся + Нитка / AI, 2026-11-29).
 *
 *   node scripts/sync-hero.mjs <app clone> [ref = origin/main]
 *
 * Reads src/ui/hero/engine.js and src/ui/hero/scenes/*.js of the app at `ref`
 * (git show, so the app clone's own checkout doesn't matter), writes them to
 * src/hero/ and writes src/hero/SOURCE.json: the app commit and each file's
 * SHA-256. src/hero/source.test.ts checks the files against it, so a scene
 * edited by hand in the landing fails `npm run check`: change scenes in the app.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [app, ref = 'origin/main'] = process.argv.slice(2);
if (!app) {
  console.error('usage: node scripts/sync-hero.mjs <app clone> [ref]');
  process.exit(1);
}

const FROM = 'src/ui/hero/';
const TO = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'hero');
const git = (...args) => execFileSync('git', ['-C', app, ...args], { maxBuffer: 1 << 26 });

const commit = git('rev-parse', '--short', ref).toString().trim();
const files = git('ls-tree', '-r', '--name-only', ref, FROM).toString().trim().split('\n')
  .filter((path) => path.endsWith('.js'))
  .map((path) => path.slice(FROM.length));

// scenes the app no longer has must not linger here
rmSync(join(TO, 'scenes'), { recursive: true, force: true });
const sha256 = {};
for (const file of files) {
  const bytes = git('show', `${ref}:${FROM}${file}`);
  mkdirSync(dirname(join(TO, file)), { recursive: true });
  writeFileSync(join(TO, file), bytes);
  sha256[file] = createHash('sha256').update(bytes).digest('hex');
}

const source = { app: 'https://github.com/vmit-rgb/body.log', path: FROM, commit, sha256 };
writeFileSync(join(TO, 'SOURCE.json'), `${JSON.stringify(source, null, 2)}\n`);
console.log(`src/hero: ${files.length} files from body.log ${commit}`);
console.log(readdirSync(join(TO, 'scenes')).join(' '));
