import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const root = new URL('../', import.meta.url);
for (const directory of ['public', 'server', 'api']) {
  for (const file of await readdir(new URL(`${directory}/`, root))) {
    if (file.endsWith('.js')) execFileSync(process.execPath, ['--check', new URL(`${directory}/${file}`, root).pathname], { stdio: 'inherit' });
  }
}
const testFiles = await readdir(new URL('tests/', root));
assert.ok(testFiles.some(name => name.endsWith('.test.mjs')), 'Build input must include regression tests');
await readFile(new URL('scripts/infisical/test_secrets.py', root), 'utf8');
await readFile(new URL('.infisical.json', root), 'utf8');
const html = await readFile(new URL('public/index.html', root), 'utf8');
const app = await readFile(new URL('public/app.js', root), 'utf8');
assert.match(html, /Shelfer/);
assert.doesNotMatch(html, /api-key|settings-dialog|Connect AI/);
assert.doesNotMatch(app, /Bearer|state\.key/);
assert.match(app, /visiblePairs/);
for (const [,id] of app.matchAll(/\$\('([^']+)'\)/g)) assert.ok(html.includes(`id="${id}"`), `Missing UI element ${id}`);
console.log('Frontend syntax, UI wiring and server-only credential boundary checked.');
