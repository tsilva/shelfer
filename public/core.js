export const MODEL = 'deepseek/deepseek-v4.1-flash-1017';

export function normalizeBox(value) {
  if (!Array.isArray(value) || value.length !== 4 || !value.every(v => typeof v === 'number' && Number.isFinite(v))) return null;
  const b = value.map(v => Math.max(0, Math.min(1000, v)));
  if (b[2] - b[0] < 8 || b[3] - b[1] < 8) return null;
  return b;
}

export function overlap(a, b) {
  const area = c => (c[2] - c[0]) * (c[3] - c[1]);
  const intersection = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  return intersection / (area(a) + area(b) - intersection);
}

export function normalizeDetection(value) {
  const label_bbox = normalizeBox(value?.label_bbox);
  const detectedProduct = normalizeBox(value?.product_bbox);
  const parts = [label_bbox, detectedProduct].filter(Boolean);
  const union = parts.length ? [Math.min(...parts.map(b => b[0])), Math.min(...parts.map(b => b[1])), Math.max(...parts.map(b => b[2])), Math.max(...parts.map(b => b[3]))] : null;
  const bbox = normalizeBox(value?.bbox) || normalizeBox(union);
  if (!bbox) return null;
  const rawProduct = detectedProduct || bbox;
  const product_bbox = normalizeBox([Math.max(bbox[0], rawProduct[0]), Math.max(bbox[1], rawProduct[1]), Math.min(bbox[2], rawProduct[2]), Math.min(bbox[3], rawProduct[3])]) || bbox;
  return { bbox, product_bbox, label_bbox, label: String(value.label || 'Detected item').slice(0, 160) };
}

// Every displayed offer must have two distinct pieces of evidence; draw their union.
export function normalizePairedDetection(value) {
  const product=normalizeBox(value?.product_bbox), label=normalizeBox(value?.label_bbox);
  if (!product || !label || overlap(product,label) > .9) return null;
  return normalizeDetection({product_bbox:product,label_bbox:label,label:value.label});
}

export function verifiedPair(value, region) {
  if (value?.pair_valid !== true || !Number.isFinite(value.confidence) || value.confidence < .85 || value.confidence > 1) return null;
  const pair=normalizePairedDetection(value);
  if (!pair) return null;
  const py=(pair.product_bbox[1]+pair.product_bbox[3])/2, ly=(pair.label_bbox[1]+pair.label_bbox[3])/2;
  if (value.label_arrow === 'down' && py <= ly || value.label_arrow === 'up' && py >= ly) return null;
  const pc=value.product_pack_count, lc=value.label_pack_count;
  if (pc != null && (!Number.isFinite(pc) || pc<=0) || lc != null && (!Number.isFinite(lc) || lc<=0)) return null;
  if (pc != null && lc != null && pc !== lc) return null;
  const pg=value.product_grade, lg=value.label_grade;
  if (typeof pg==='string' && typeof lg==='string' && pg.trim() && lg.trim() && pg.trim().toUpperCase()!==lg.trim().toUpperCase()) return null;
  return pair ? mapDetectionToPhoto(pair,region) : null;
}

export function visiblePairs(items) {
  return items.filter(item => {
    if (item.rejected || item.pairVerified !== true) return false;
    const pair=normalizePairedDetection(item), box=normalizeBox(item.bbox);
    return pair && box && box[0]<=pair.bbox[0] && box[1]<=pair.bbox[1] && box[2]>=pair.bbox[2] && box[3]>=pair.bbox[3];
  });
}

// Region coordinates are normalized to the original photo; model boxes are local to the region.
export function mapDetectionToPhoto(value, region) {
  const local = normalizeDetection(value), area = normalizeBox(region);
  if (!local || !area) return null;
  const map = box => box && box.map((v, i) => Math.round(area[i % 2] + v / 1000 * (area[i % 2 + 2] - area[i % 2])));
  return normalizeDetection({ ...local, bbox: map(local.bbox), product_bbox: map(local.product_bbox), label_bbox: map(local.label_bbox) });
}

export function detectionRegions(width, height) {
  return height > width ? [[0,0,1000,390],[0,330,1000,720],[0,660,1000,1000]] : [[0,0,550,550],[450,0,1000,550],[0,450,550,1000],[450,450,1000,1000]];
}

// Consumes complete JSON lines, including lines fragmented across streamed tokens.
export function jsonLines(onValue) {
  let buffer = '';
  const parse = line => {
    const start = line.indexOf('{');
    if (start < 0) return;
    try { onValue(JSON.parse(line.slice(start).trim())); } catch { /* incomplete or non-JSON line */ }
  };
  return {
    push(chunk) {
      buffer += chunk;
      if (buffer.length > 160_000) throw new Error('Model output exceeded the limit.');
      let index;
      while ((index = buffer.indexOf('\n')) !== -1) { parse(buffer.slice(0, index)); buffer = buffer.slice(index + 1); }
    },
    finish() { if (buffer.trim()) parse(buffer); buffer = ''; }
  };
}

export async function consumeSSE(body, onText) {
  if (!body) throw new Error('OpenRouter returned an empty stream.');
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '', doneSeen = false, finishReason = null;
  function parseLine(line) {
    if (!line.startsWith('data:')) return;
    const data = line.slice(5).trim();
    if (data === '[DONE]') { doneSeen = true; return; }
    if (!data) return;
    let event;
    try { event = JSON.parse(data); } catch { throw new Error('Could not read the OpenRouter response stream.'); }
    if (event.error) throw new Error(String(event.error.message || 'OpenRouter interrupted the request.'));
    const choice = event.choices?.[0];
    if (typeof choice?.delta?.content === 'string') onText(choice.delta.content);
    if (choice?.finish_reason) finishReason = choice.finish_reason;
  }
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      let index;
      while ((index = buffer.indexOf('\n')) !== -1) { parseLine(buffer.slice(0, index).replace(/\r$/, '')); buffer = buffer.slice(index + 1); }
      if (done) break;
    }
    if (buffer.trim()) parseLine(buffer.replace(/\r$/, ''));
    if (finishReason === 'length') throw new Error('The crop detection reached its output limit. Detected items are still available.');
    if (!doneSeen && !finishReason) throw new Error('The connection ended before detection completed. Retry to check for missing items.');
  } finally { reader.releaseLock(); }
}

export function parseAmount(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value !== 'string') return null;
  let s = value.trim().replace(/[€$£\s]/g, '');
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else s = s.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function normalizeDetails(value) {
  const text = (key, length = 240) => typeof value?.[key] === 'string' ? value[key].trim().slice(0, length) : '';
  return {
    name: text('name'), brand: text('brand', 80), size: text('size', 80),
    price: parseAmount(value?.price), currency: /^[A-Z]{3}$/.test(value?.currency) ? value.currency : 'EUR',
    unit_price: parseAmount(value?.unit_price), unit_basis: text('unit_basis', 40),
    offer_note: text('offer_note', 400), confidence: Number.isFinite(value?.confidence) ? Math.min(1, Math.max(0, value.confidence)) : null
  };
}

export function parseJSON(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const value = JSON.parse(cleaned);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('The model returned an invalid item.');
  return value;
}

// A deliberately lightweight visual descriptor, not a learned semantic embedding.
export function visualVector(rgba) {
  if (rgba.length !== 16 * 16 * 4) throw new Error('Expected a 16 × 16 RGBA image.');
  const vector = [], histogram = new Array(24).fill(0);
  for (let i = 0; i < rgba.length; i += 4) {
    vector.push((rgba[i] * .299 + rgba[i + 1] * .587 + rgba[i + 2] * .114) / 255);
    for (let c = 0; c < 3; c++) histogram[c * 8 + Math.min(7, Math.floor(rgba[i + c] / 32))] += 1 / 256;
  }
  const mean = vector.reduce((a, b) => a + b, 0) / vector.length;
  const centered = vector.map(v => v - mean);
  const shapeNorm = Math.hypot(...centered) || 1, colorNorm = Math.hypot(...histogram) || 1;
  return [...centered.map(v => v / shapeNorm), ...histogram.map(v => v / colorNorm)].map(v => Number(v.toFixed(5)));
}

export function similarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; aa += a[i] ** 2; bb += b[i] ** 2; }
  return aa && bb ? dot / Math.sqrt(aa * bb) : 0;
}

export function suggestMatch(vector, records, isDemo) {
  let best = null;
  for (const record of records) {
    if (Boolean(record.demo) !== Boolean(isDemo)) continue;
    const score = similarity(vector, record.vector);
    if (score >= .95 && (!best || score > best.score)) best = { name: record.details.name, brand: record.details.brand, size: record.details.size, score };
  }
  // Prices intentionally never travel with a visual identity suggestion.
  return best;
}

export function identityKey(details) {
  return [details.name, details.brand, details.size].map(s => String(s || '').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ').trim()).join('|');
}
