import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBox, normalizeDetection, mapDetectionToPhoto, detectionRegions, normalizePairedDetection, verifiedPair, visiblePairs, jsonLines, consumeSSE, parseAmount, normalizeDetails, visualVector, similarity, suggestMatch, overlap } from '../public/core.js';

test('streamed crop JSON survives arbitrary token splits, malformed lines, and missing trailing newline', () => {
  const results = [], parser = jsonLines(v => results.push(v));
  parser.push('```json\n{"bb'); parser.push('ox":[0,10,200,300],"label":"milk"}\nnot json\n{"bbox":[400,'); parser.push('10,600,300],"label":"oats"}'); parser.finish();
  assert.equal(results.length, 2); assert.equal(results[1].label, 'oats');
});

test('crop validation prevents negative, inverted, nonfinite and tiny rectangles', () => {
  assert.deepEqual(normalizeBox([-40, 10, 300, 1200]), [0, 10, 300, 1000]);
  for (const b of [[200, 200, 100, 300], [1, 1, 3, 4], [0, 0, Infinity, 500], ['0', 0, 500, 500]]) assert.equal(normalizeBox(b), null);
  assert.equal(normalizeDetection({ bbox: [0, 0, 500, 500], label: '<script>alert(1)</script>' }).label, '<script>alert(1)</script>');
  assert.equal(overlap([0, 0, 100, 100], [0, 0, 100, 100]), 1);
  assert.deepEqual(normalizeDetection({ bbox: [100, 100, 500, 600], product_bbox: [0, 0, 900, 900] }).product_bbox, [100, 100, 500, 600]);
  assert.deepEqual(normalizeDetection({ bbox: [100, 100, 500, 600], product_bbox: [600, 0, 900, 900] }).product_bbox, [100, 100, 500, 600]);
});

test('Portuguese amount parsing keeps unreadable prices unknown and rejects unsafe values', () => {
  assert.equal(parseAmount('€1,99'), 1.99); assert.equal(parseAmount('1.299,00'), 1299);
  assert.equal(parseAmount('1,299.00'), 1299); assert.equal(parseAmount(0), 0);
  for (const input of ['', null, 'unknown', '-1', '1.99/100 g', NaN, true]) assert.equal(parseAmount(input), null);
  assert.deepEqual(normalizeDetails({ name: 'Milk', price: null }).price, null);
});

test('separate price and product boxes combine without dropping a distant label', () => {
  const d = normalizeDetection({ product_bbox:[400,100,600,350],label_bbox:[790,350,890,420],label:'Tofu' });
  assert.deepEqual(d.bbox,[400,100,890,420]);
  assert.deepEqual(d.label_bbox,[790,350,890,420]);
  assert.deepEqual(d.product_bbox,[400,100,600,350]);
  const labelOnly = normalizeDetection({ label_bbox:[400,300,580,400],product_bbox:null,label:'12 eggs M' });
  assert.deepEqual(labelOnly.bbox,[400,300,580,400]);
  assert.deepEqual(labelOnly.product_bbox,labelOnly.bbox);
});

test('visual memory suggests identity only, never an earlier price or a demo match for a real photo', () => {
  const rgba = new Uint8ClampedArray(1024); for (let i = 0; i < rgba.length; i += 4) { rgba[i] = i % 255; rgba[i + 1] = 120; rgba[i + 2] = 70; rgba[i + 3] = 255; }
  const vector = visualVector(rgba); assert.equal(vector.length, 280); assert.ok(similarity(vector, vector) > .999);
  const records = [{ vector, demo: false, details: { name: 'Milk', brand: 'Test', size: '1 L', price: .99 } }];
  const match = suggestMatch(vector, records, false); assert.equal(match.name, 'Milk'); assert.equal('price' in match, false);
  assert.equal(suggestMatch(vector, records, true), null);
});

test('closer-section boxes map to their actual photo position; zero placeholders stay invalid', () => {
  const mapped = mapDetectionToPhoto({ bbox:[100,100,800,800],label:'Milk' }, [0,330,1000,720]);
  assert.deepEqual(mapped.bbox, [100,369,800,642]);
  assert.equal(mapDetectionToPhoto({ label_bbox:[0,0,0,0],product_bbox:null,label:'' }, [0,0,1000,390]), null);
  const label = mapDetectionToPhoto({ label_bbox:[500,800,900,900],product_bbox:[400,100,800,700] }, [450,450,1000,1000]);
  assert.deepEqual(label.label_bbox, [725,890,945,945]);
  assert.deepEqual(label.product_bbox, [670,505,890,835]);
  for (const dimensions of [[1300,1746],[2318,1746]]) {
    const regions = detectionRegions(...dimensions);
    assert.ok(regions.length <= 4);
    assert.ok(regions.every(box => normalizeBox(box)));
    assert.ok(regions.some(box => box[0] === 0 && box[1] === 0));
    assert.ok(regions.some(box => box[2] === 1000 && box[3] === 1000));
  }
});

function stream(text, split = 7) {
  const encoded = new TextEncoder().encode(text);
  return new ReadableStream({ start(controller) { for (let i = 0; i < encoded.length; i += split) controller.enqueue(encoded.slice(i, i + split)); controller.close(); } });
}

test('OpenRouter SSE supports chunk fragmentation and Unicode prices', async () => {
  const text = ': heartbeat\n\ndata: {"choices":[{"delta":{"content":"€1,"}}]}\r\n\r\ndata: {"choices":[{"delta":{"content":"99"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n';
  let output = ''; await consumeSSE(stream(text), s => output += s); assert.equal(output, '€1,99');
});

test('only distinct product + price-tag pairs can become a combined crop', () => {
  const pair={product_bbox:[100,100,400,400],label_bbox:[150,450,350,500],label:'Milk'};
  assert.deepEqual(normalizePairedDetection(pair).bbox,[100,100,400,500]);
  for (const value of [{product_bbox:pair.product_bbox},{label_bbox:pair.label_bbox},{bbox:[0,0,1000,1000]}, {...pair,label_bbox:[0,0,0,0]},{product_bbox:pair.product_bbox,label_bbox:pair.product_bbox}]) assert.equal(normalizePairedDetection(value),null);
  const above=normalizePairedDetection({product_bbox:[200,600,500,950],label_bbox:[600,200,800,250]});
  assert.deepEqual(above.bbox,[200,200,800,950]);
});

test('verification gates visible boxes and approval, including manual one-sided crops', () => {
  const value={product_bbox:[100,100,400,400],label_bbox:[150,450,350,500],pair_valid:true,confidence:.95};
  const pair=verifiedPair(value,[0,0,1000,1000]);
  assert.ok(pair);
  for(const bad of [{...value,pair_valid:false},{...value,pair_valid:'true'},{...value,confidence:.7},{...value,confidence:99},{...value,label_bbox:null},{...value,product_bbox:null}]) assert.equal(verifiedPair(bad,[0,0,1000,1000]),null);
  assert.equal(verifiedPair({...value,label_arrow:'down'},[0,0,1000,1000]),null);
  assert.ok(verifiedPair({...value,label_arrow:'up'},[0,0,1000,1000]));
  assert.equal(verifiedPair({...value,product_pack_count:6,label_pack_count:12},[0,0,1000,1000]),null);
  assert.equal(verifiedPair({...value,product_grade:'L',label_grade:'M'},[0,0,1000,1000]),null);
  assert.equal(verifiedPair({...value,product_pack_count:'6',label_pack_count:6},[0,0,1000,1000]),null);
  const good={...pair,pairVerified:true};
  assert.equal(visiblePairs([good]).length,1);
  for(const bad of [{...good,pairVerified:false},{...good,rejected:true},{...good,label_bbox:null},{...good,bbox:[100,100,400,400]}]) assert.equal(visiblePairs([bad]).length,0);
  const mapped=verifiedPair(value,[0,300,1000,700]);
  assert.deepEqual(mapped.bbox,[100,340,400,500]);
});

test('stream truncation and upstream errors are visible instead of silently completing', async () => {
  await assert.rejects(consumeSSE(stream('data: {"choices":[{"delta":{"content":"partial"}}]}\n'), () => {}), /connection ended/);
  await assert.rejects(consumeSSE(stream('data: {"error":{"message":"No credits"}}\n'), () => {}), /No credits/);
  await assert.rejects(consumeSSE(stream('data: {"choices":[{"finish_reason":"length"}]}\ndata: [DONE]\n'), () => {}), /output limit/);
});
