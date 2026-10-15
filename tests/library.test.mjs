import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOCATIONS, distanceMeters, proximityChoice, canApplyProximity } from '../public/locations.js';
import { migrateLegacy, retagBatch, scanSnapshot, putRecords } from '../public/library.js';

test('nearby stores select only a sufficiently precise, local, unambiguous fix', () => {
  const mercadona = LOCATIONS.find(l => l.chain === 'Mercadona');
  assert.equal(proximityChoice({ ...mercadona, accuracy: 15 }).automatic, true);
  const continente = LOCATIONS.find(l => l.chain === 'Continente'), lidl = LOCATIONS.find(l => l.chain === 'Lidl');
  assert.ok(distanceMeters(continente, lidl) < 100);
  assert.equal(proximityChoice({ latitude: (continente.latitude + lidl.latitude) / 2, longitude: (continente.longitude + lidl.longitude) / 2, accuracy: 30 }).automatic, false);
  for (const fix of [{ latitude: 38.72, longitude: -9.14, accuracy: 5 }, { ...mercadona, accuracy: 1000 }, { ...mercadona, accuracy: -1 }, { ...mercadona, accuracy: NaN }, { latitude: NaN, longitude: 0, accuracy: 5 }]) assert.equal(proximityChoice(fix).automatic, false);
  assert.equal(proximityChoice({ ...mercadona, accuracy: 15 }, [{ id: 'custom', name: 'No coordinates' }]).nearest, null);
});

test('late geolocation results cannot replace a manual choice or another batch', () => {
  assert.equal(canApplyProximity(1, 1, 'batch-a', 'batch-a'), true);
  assert.equal(canApplyProximity(1, 2, 'batch-a', 'batch-a'), false);
  assert.equal(canApplyProximity(1, 1, 'batch-a', 'batch-b'), false);
});

test('store corrections propagate to all historical scans and approvals in one batch only', () => {
  const scans = [{ id: 'a1', batchId: 'a', locationId: 'old', photoId: 'same' }, { id: 'a2', batchId: 'a', locationId: 'old' }, { id: 'b', batchId: 'b', locationId: 'old', photoId: 'same' }];
  const approved = [{ id: 'one', scanId: 'a1', location: 'Old' }, { id: 'two', scanId: 'a2' }, { id: 'other', scanId: 'b' }];
  const updated = retagBatch(scans, approved, 'a', { id: 'new', name: 'Correct store' });
  assert.deepEqual(updated.scans.map(s => [s.id, s.locationId]), [['a1', 'new'], ['a2', 'new']]);
  assert.deepEqual(updated.approved.map(r => [r.id, r.location]), [['one', 'Correct store'], ['two', 'Correct store']]);
  assert.equal(scans[0].locationId, 'old'); assert.equal(approved[0].location, 'Old');
});

test('legacy migration preserves source and approved IDs without inventing an original or coordinates', () => {
  const captures = [{ hash: 'sha|v6', sourceHash: 'sha', source: 'data:image/jpeg;base64,AA==', name: 'photo.jpg', capturedAt: '2026-01-01', location: 'My shop', items: [{ id: 'item' }], completed: true }];
  const migrated = migrateLegacy(captures, [{ id: 'item', photoHash: 'sha', details: { name: 'Milk' } }, { id: 'orphan', photoHash: 'lost' }]);
  assert.equal(migrated.photos[0].original, null); assert.equal(migrated.photos[0].source, captures[0].source);
  assert.equal(migrated.scans[0].pipelineVersion, 6);
  assert.equal(migrated.approved[0].id, 'item'); assert.equal(migrated.approved[0].scanId, migrated.scans[0].id);
  assert.equal(migrated.approved[1].scanId, undefined);
  assert.equal(migrated.locations[0].latitude, undefined);
  assert.equal(migrated.scans[0].locationId, migrated.locations[0].id);
});

test('persisted scans retain provenance even with zero results and exclude runtime objects', () => {
  const snapshot = scanSnapshot({ id: 'scan', hash: 'original-sha', batchId: 'batch', locationId: 'store', locationMethod: 'proximity', capturedAt: 'import', scannedAt: 'run', items: [], controller: new AbortController(), detecting: false }, 6);
  assert.equal(snapshot.photoId, 'original-sha'); assert.equal(snapshot.batchId, 'batch'); assert.equal(snapshot.locationId, 'store');
  assert.equal(snapshot.completed, false); assert.equal(snapshot.scannedAt, 'run'); assert.equal('controller' in snapshot, false);
  assert.deepEqual(migrateLegacy([], []).photos, []);
});

test('a per-photo correction leaves other photos in the same bulk import unchanged', () => {
  const scans = [{ id: 'a1', batchId: 'batch', photoId: 'one' }, { id: 'a2', batchId: 'batch', photoId: 'one' }, { id: 'b', batchId: 'batch', photoId: 'two' }];
  const changes = retagBatch(scans, [{ id: 'saved-a', scanId: 'a1' }, { id: 'saved-b', scanId: 'b' }], 'batch', { id: 'correct', name: 'Correct branch' }, 'manual', 'one');
  assert.deepEqual(changes.scans.map(s => s.id), ['a1', 'a2']);
  assert.deepEqual(changes.approved.map(r => r.id), ['saved-a']);
});


test('a synchronous invalid write aborts earlier writes in the same transaction', async () => {
  let aborted = false, puts = 0;
  const db = { transaction() { return { objectStore() { return { put(record) { puts++; if (!record.id) throw new Error('DataError'); } }; }, abort() { aborted = true; } }; } };
  await assert.rejects(putRecords(db, { scans: [{ id: 'would-partially-write' }], approved: [{}] }), /DataError/);
  assert.equal(puts, 2); assert.equal(aborted, true);
});
