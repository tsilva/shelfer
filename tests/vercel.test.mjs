import test from 'node:test';
import assert from 'node:assert/strict';
import adapter from '../api/index.js';

test('Vercel adapter routes status and keeps missing keys server-side', async () => {
  const previous = process.env.OPENROUTER_API_KEY;
  try {
    delete process.env.OPENROUTER_API_KEY;
    const response = await adapter.fetch(new Request('https://shelfer.example/api/status'));
    assert.deepEqual(await response.json(), { ready: false });
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    const missing = await adapter.fetch(new Request('https://shelfer.example/api/analyze', { method: 'POST', headers: {'Content-Type':'application/json'}, body: '{}' }));
    assert.equal(missing.status, 503);
    const comparison = await adapter.fetch(new Request('https://shelfer.example/api/compare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }));
    assert.equal(comparison.status, 404);
  } finally {
    if (previous === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = previous;
  }
});
