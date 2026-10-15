import test from 'node:test';
import assert from 'node:assert/strict';
import { packSize, matchProduct, comparisonRows, buyGuidance, productHistory } from '../public/comparison.js';
import { api } from '../server/analyze.js';

const product = { name: 'Whole milk', brand: 'Daily', size: '1 L', price: 1.2, currency: 'EUR', offer_note: '' };
const date = '2026-10-15T10:00:00Z', now = Date.parse(date);
const record = (id, price, extra = {}) => ({ id, details: { ...product, price }, pairVerified: true, capturedAt: date, location: 'Store A', ...extra });

test('equivalent sizes match exactly; brand, variants, and multipacks stay distinct', () => {
  assert.deepEqual(packSize('6 × 250 ml'), { size: 1.5, basis: 'L' });
  assert.equal(matchProduct(product, { ...product, size: '1000 ml' }), 'exact');
  assert.equal(matchProduct(product, { ...product, name: 'Daily milk whole 1000ml', size: '1000 ml' }), 'exact');
  assert.equal(matchProduct(product, { ...product, brand: 'Other' }), 'similar');
  assert.equal(matchProduct(product, { ...product, size: '6x1 L' }), 'similar');
  assert.notEqual(matchProduct({ ...product, brand: '' }, { ...product, brand: '' }), 'exact');
  assert.notEqual(matchProduct(product, { ...product, name: 'Skimmed milk' }), 'exact');
  assert.equal(matchProduct(product, { ...product, name: 'Olive oil' }), null);
});

test('comparison ranks by common units and keeps historical, conditional and similar matches explicit', () => {
  const rows = comparisonRows(product, [record('a', 1), record('b', 2, { details: { ...product, size: '2 L', price: 2 } }), record('c', .2, { demo: true }), record('d', .1, { pairVerified: false }), record('self', .1)], { excludeId: 'self' });
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map(r => r.rankPrice), [1, 1]);
  assert.equal(rows[1].match, 'similar');
  assert.equal(rows[0].source, 'history');
  assert.ok(Math.abs(rows[0].saving - .2) < .001);
  assert.equal(comparisonRows(product, [record('usd', .1, { details: { ...product, price: .1, currency: 'USD' } })]).length, 0);
});

test('unparseable exact packs use consistent unit ranking rather than mixing pack and kg prices', () => {
  const current = { ...product, size: 'large bag', price: 4, unit_price: 8, unit_basis: 'kg' };
  const rows = comparisonRows(current, [record('a', 2, { details: { ...current, price: 2, unit_price: null } })]);
  assert.equal(rows[0].rankPrice, 4);
  assert.equal(rows[0].rankBasis, 'kg');
  assert.equal(rows[0].saving, 4);
});

test('buy guidance uses recent exact saved observations across stores, never similar matches alone', () => {
  assert.equal(buyGuidance(product, [], now).tone, 'neutral');
  const history = comparisonRows(product, [record('a', .9)]);
  assert.equal(buyGuidance(product, history, now).title, 'Compare before buying');
  const higher = comparisonRows(product, [record('a', 1.3), record('b', 1.4, { location: 'Store B' })]);
  assert.equal(buyGuidance(product, higher, now).title, 'Consider buying');
  const sameStore = comparisonRows(product, [record('a', 1.3), record('b', 1.4)]);
  assert.equal(buyGuidance(product, sameStore, now).tone, 'neutral');
  assert.equal(buyGuidance(product, higher, now + 31 * 86400000).tone, 'neutral');
  assert.equal(buyGuidance({ ...product, observedAt: '2026-10-01' }, higher, now).title, 'Check today’s shelf price');
  assert.equal(buyGuidance({ ...product, offer_note: 'Loyalty card only' }, higher, now).title, 'Check the offer conditions');
  assert.equal(buyGuidance({ ...product, price: null }, higher, now).title, 'Price needed');
  assert.equal(buyGuidance(product, higher.map(r => ({ ...r, match: 'similar' })), now).tone, 'neutral');
});

test('history retains dated observations from different locations without mixing samples or currencies', () => {
  const records = [record('first', 1, { capturedAt: '2026-09-01', location: 'A' }), record('second', .9, { location: 'B' }), record('demo', .1, { demo: true }), record('usd', .1, { details: { ...product, currency: 'USD' } })];
  assert.deepEqual(productHistory(product, records).map(r => r.id), ['second', 'first']);
});

test('retailer comparison is unavailable and cannot call an external provider', async () => {
  const request = new Request('https://shelf.example/api/compare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ product }) });
  const response = await api(request, { OPENROUTER_API_KEY: 'test-secret-only' }, () => { throw new Error('Must not request retailer search'); });
  assert.equal(response.status, 404);
});
