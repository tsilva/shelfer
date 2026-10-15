import { parseAmount } from './core.js?v=11';

const clean = value => String(value || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const amount = value => { const n = parseAmount(value); return n !== null && n > 0 ? n : null; };

export function packSize(value) {
  const text = String(value || '').toLowerCase().replace(',', '.').replace(/\s/g, '');
  const match = text.match(/^(?:(\d+)\s*[x×])?(\d+(?:\.\d+)?)(kg|g|ml|cl|l|un|units?|pcs?)$/);
  if (!match) return null;
  const [, count, quantity, unit] = match;
  const factor = { kg: 1, g: .001, l: 1, ml: .001, cl: .01 }[unit] ?? 1;
  const basis = ['kg', 'g'].includes(unit) ? 'kg' : ['l', 'ml', 'cl'].includes(unit) ? 'L' : 'unit';
  const size = Math.round(Number(count || 1) * Number(quantity) * factor * 1e6) / 1e6;
  return size > 0 ? { size, basis } : null;
}

function productName(details) {
  const pack = packSize(details.size), brand = new Set(clean(details.brand).split(' '));
  const name = String(details.name || '').replace(/(?:\d+\s*[x×]\s*)?\d+(?:[.,]\d+)?\s*(?:kg|ml|cl|g|l|units?|un|pcs?)\b/gi, value => {
    const size = packSize(value);
    return pack && size?.basis === pack.basis && Math.abs(size.size - pack.size) < .00001 ? '' : value;
  });
  return clean(name).split(' ').filter(w => w && !brand.has(w)).sort().join(' ');
}

export function productKey(details) {
  const pack = packSize(details.size);
  return [productName(details), clean(details.brand), pack ? `${pack.size}:${pack.basis}` : clean(details.size)].join('|');
}

export function matchProduct(a, b) {
  const name = productName(a), other = productName(b);
  if (!name || !other) return null;
  // Brand and pack evidence are required before calling an offer the same product.
  if (clean(a.brand) && clean(a.brand) === clean(b.brand) && a.size && b.size && productKey(a) === productKey(b)) return 'exact';
  const words = new Set(name.split(' ').filter(w => w.length > 2));
  const otherWords = new Set(other.split(' ').filter(w => w.length > 2));
  const shared = [...words].filter(w => otherWords.has(w)).length;
  return name === other || shared >= 2 && shared / Math.max(words.size, otherWords.size) >= .6 ? 'similar' : null;
}

export function priceMetric(details) {
  const price = amount(details.price), pack = packSize(details.size);
  if (price !== null && pack) return { value: price / pack.size, basis: pack.basis };
  const unit = amount(details.unit_price), basis = clean(details.unit_basis);
  const canonical = { kg: 'kg', l: 'L', litre: 'L', litro: 'L', unit: 'unit', un: 'unit' }[basis];
  return unit !== null && canonical ? { value: unit, basis: canonical } : null;
}

export function comparisonRows(current, records, { demo = false, excludeId } = {}) {
  const base = priceMetric(current);
  const historical = records.filter(r => r.id !== excludeId && Boolean(r.demo) === Boolean(demo) && r.pairVerified === true).map(r => ({ ...r, source: 'history', observedAt: r.capturedAt, store: r.location || 'Store not set' }));
  return historical.flatMap(record => {
    const details = record.details || {}, match = matchProduct(current, details);
    if (!match || details.currency !== current.currency || amount(details.price) === null) return [];
    const metric = priceMetric(details);
    const comparable = base && metric?.basis === base.basis;
    const samePack = match === 'exact';
    const currentPrice = amount(current.price);
    const rankPrice = comparable ? metric.value : samePack ? base && currentPrice ? details.price / currentPrice * base.value : details.price : null;
    const basePrice = base ? base.value : samePack ? currentPrice : null;
    return [{ ...record, match, metric, rankPrice, rankBasis: base ? base.basis : 'pack', saving: basePrice !== null && rankPrice !== null ? basePrice - rankPrice : null }];
  }).sort((a, b) => (a.rankPrice === null) - (b.rankPrice === null) || (a.rankPrice ?? 0) - (b.rankPrice ?? 0) || String(b.observedAt || '').localeCompare(String(a.observedAt || '')));
}

export function buyGuidance(current, rows, now = Date.now()) {
  if (amount(current.price) === null) return { tone: 'neutral', title: 'Price needed', reason: 'Check the shelf price before comparing.' };
  if (current.observedAt && now - Date.parse(current.observedAt) >= 86400000) return { tone: 'neutral', title: 'Check today’s shelf price', reason: 'This photo observation is older than a day. Confirm the price is still offered before deciding.' };
  if (current.offer_note?.trim()) return { tone: 'caution', title: 'Check the offer conditions', reason: 'The photo includes conditions or uncertainty. Confirm them before buying.' };
  const exact = rows.filter(r => r.match === 'exact' && r.saving !== null);
  const cheaper = exact.find(r => r.saving > .005);
  if (cheaper) return { tone: 'caution', title: 'Compare before buying', reason: 'A lower price exists in your saved observations. Check its store, date and conditions; it may no longer be available.' };
  const recent = exact.filter(r => now - Date.parse(r.observedAt) >= 0 && now - Date.parse(r.observedAt) < 30 * 86400000 && !r.details.offer_note);
  const stores = new Set(recent.map(r => r.locationId || r.store).filter(Boolean));
  if (stores.size >= 2) return { tone: 'good', title: 'Consider buying', reason: 'This price is at or below exact matches saved at two or more stores in the last 30 days. This assessment uses your saved history.' };
  return { tone: 'neutral', title: 'Not enough saved prices yet', reason: 'Catalog more store photos. Similar products and older observations are shown, but do not establish a good current deal.' };
}

export function productHistory(details, records, demo = false) {
  return records.filter(r => Boolean(r.demo) === Boolean(demo) && r.pairVerified === true && r.details.currency === details.currency && productKey(details) === productKey(r.details)).sort((a, b) => String(b.capturedAt).localeCompare(String(a.capturedAt)));
}
