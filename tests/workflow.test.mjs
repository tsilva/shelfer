import test from 'node:test';
import assert from 'node:assert/strict';
import { latestCatalog, pendingCatalog, catalogOutcome, catalogLabel } from '../public/workflow.js';
import { scanSnapshot } from '../public/library.js';

test('query scans do not mark a stored photo cataloged or become resumable catalog jobs', () => {
  const scans = [{ id: 'query', purpose: 'query', photoId: 'photo', completed: true, scannedAt: '2026-10-15' }];
  assert.equal(latestCatalog('photo', scans), null);
  assert.deepEqual(pendingCatalog(scans), []);
  assert.match(catalogLabel(null), /Not cataloged/);
});

test('catalog queue and interrupted jobs survive serialization without resuming query extraction', () => {
  const scans = ['queued', 'running', 'paused', 'review', 'complete', 'failed'].map((catalogStatus, i) => scanSnapshot({ id: String(i), hash: 'photo', purpose: 'catalog', catalogStatus, scannedAt: `2026-10-${10 + i}`, items: [] }, 6));
  const restored = JSON.parse(JSON.stringify(scans));
  assert.deepEqual(pendingCatalog(restored).map(s => s.catalogStatus), ['queued', 'running', 'paused']);
  assert.equal(latestCatalog('photo', restored).catalogStatus, 'failed');
  assert.match(catalogLabel(restored[1]), /Interrupted/);
  assert.match(catalogLabel(restored[1], '1'), /background/);
});

test('catalog results remain in review until verified observations are explicitly saved', () => {
  const pair = { id: 'milk', pairVerified: true, bbox: [100,100,400,500], product_bbox: [100,100,400,400], label_bbox: [150,450,350,500] };
  assert.equal(catalogOutcome({ items: [pair] }, []), 'review');
  assert.equal(catalogOutcome({ items: [pair] }, [{ id: 'milk' }]), 'complete');
  assert.equal(catalogOutcome({ items: [{ ...pair, pairVerified: false }] }, []), 'empty');
  assert.equal(catalogOutcome({ items: [pair], stopped: true }, []), 'paused');
  assert.equal(catalogOutcome({ items: [pair], error: 'Provider failed' }, []), 'failed');
});
