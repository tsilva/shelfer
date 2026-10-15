import { MODEL, normalizeDetection, mapDetectionToPhoto, detectionRegions, normalizePairedDetection, verifiedPair, visiblePairs, overlap, jsonLines, consumeSSE, normalizeDetails, parseJSON, parseAmount, visualVector, suggestMatch } from './core.js?v=11';
import { PIPELINE_VERSION } from './prompts.js?v=11';
import { LOCATIONS, proximityChoice, canApplyProximity } from './locations.js?v=11';
import { openLibrary, putRecords, scanSnapshot, retagBatch } from './library.js?v=11';
import { productKey, priceMetric, comparisonRows, buyGuidance, productHistory } from './comparison.js?v=11';
import { latestCatalog, pendingCatalog, catalogOutcome, catalogLabel } from './workflow.js?v=11';

let comparison = null;
const catalogQueue = [];
let catalogRunning = null, catalogPaused = true, catalogPreparing = false;
const catalogSelection = new Set();
const money = details => `${currencySymbol(details.currency)}${Number(details.price).toFixed(2)}`;
const observedDate = value => Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'Date unknown';

const $ = id => document.getElementById(id);
const state = { aiReady: false, captures: [], active: null, approved: [], jobs: [], running: 0, view: 'capture', edits: new Map(), draw: null, db: null, scans: [], photos: [], locations: [], batchLocations: new Map(), defaultLocationId: null, defaultLocationMethod: 'manual', locationRevision: 0, pickerBatchId: null, pickerPhotoId: null, pendingUpload: false, proximity: null, originalUrl: null };
const currencySymbol = code => ({ EUR: '€', USD: '$', GBP: '£' })[code] || code;
const shortTime = ms => ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
const activeCapture = () => state.captures.find(c => c.id === state.active);
const newId = () => crypto.randomUUID();
const wait = (ms, signal) => new Promise((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  if (signal?.aborted) { clearTimeout(timer); reject(signal.reason); return; }
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
});
function node(tag, className, text) { const n = document.createElement(tag); if (className) n.className = className; if (text !== undefined) n.textContent = text; return n; }
function toast(text) { $('toast').textContent = text; $('toast').hidden = false; clearTimeout(toast.timer); toast.timer = setTimeout(() => $('toast').hidden = true, 3500); }
function banner(capture, message) { capture.error = message; if (state.active === capture.id) { $('error-banner').textContent = message; $('error-banner').hidden = !message; } }
async function checkConnection() {
  try { const response = await fetch('/api/status'); state.aiReady = response.ok && (await response.json()).ready === true; } catch { state.aiReady = false; }
  $('connection-dot').classList.toggle('connected', state.aiReady);
  $('connection-label').textContent = state.aiReady ? 'AI ready' : 'AI unavailable';
  return state.aiReady;
}

let writeQueue = Promise.resolve();
function write(operation) { const next = writeQueue.then(operation); writeQueue = next.catch(() => {}); return next; }
const locationFor = id => state.locations.find(l => l.id === id);
const locationName = id => locationFor(id)?.name || 'Store not set';
const locationScope = () => { const c = activeCapture(); return c ? `${c.batchId}:${c.hash}` : 'new'; };
const selectedLocationId = () => { const c = activeCapture(); return c ? c.locationId : state.defaultLocationId; };
function replaceScan(scan) { state.scans = state.scans.filter(s => s.id !== scan.id); state.scans.push(scan); }
function renderLocation() {
  const c = activeCapture(), l = locationFor(c ? c.locationId : state.defaultLocationId);
  $('store-name').textContent = l?.name || 'Choose a store';
  $('store-address').textContent = l?.address || 'Espinho, Aveiro · change anytime';
  $('location-note').textContent = c ? `${c.locationMethod === 'proximity' ? 'Suggested nearby · check this is the photo’s store. ' : ''}For this photo and its saved items. Tap the store to change it.` : l ? `${state.defaultLocationMethod === 'proximity' ? 'Suggested nearby · ' : ''}For your next photos. Check the store when importing older pictures.` : 'Choose a store before adding photos.';
}
function showLocationPicker(batchId = activeCapture()?.batchId || null, pendingUpload = false, photoId = activeCapture()?.hash || null) {
  state.locationRevision++; state.pickerBatchId = batchId; state.pickerPhotoId = photoId; state.pendingUpload = pendingUpload;
  $('location-search').value = '';
  $('location-scope').textContent = batchId ? 'Changes this photo’s scans and saved items.' : 'Choose the store where these photos were taken.';
  $('apply-batch').checked = false; $('apply-batch-label').hidden = !batchId || new Set(state.scans.filter(s => s.batchId === batchId).map(s => s.photoId)).size < 2;
  renderLocationResults(); $('location-dialog').showModal();
}
function renderLocationResults() {
  const query = $('location-search').value.toLocaleLowerCase().trim(), list = $('location-results'); list.replaceChildren();
  const distances = new Map((state.proximity?.ranked || []).map(r => [r.location.id, r.distance]));
  const locations = [...state.locations].filter(l => `${l.name} ${l.address}`.toLocaleLowerCase().includes(query));
  locations.sort((a, b) => (distances.get(a.id) ?? Infinity) - (distances.get(b.id) ?? Infinity) || a.name.localeCompare(b.name));
  const selected = state.pickerBatchId ? state.scans.find(s => s.batchId === state.pickerBatchId && (!state.pickerPhotoId || s.photoId === state.pickerPhotoId))?.locationId : state.defaultLocationId;
  for (const location of locations) {
    const button = node('button', 'location-result'); button.setAttribute('aria-pressed', String(selected === location.id));
    button.append(node('strong', '', location.name), node('span', '', location.address));
    if (distances.has(location.id)) { const d = distances.get(location.id); button.append(node('span', '', `${d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km'} away · current position`)); }
    button.onclick = async () => {
      const upload = state.pendingUpload, camera = state.pendingCamera;
      try { await assignLocation(location.id, state.pickerBatchId, 'manual', $('apply-batch').checked ? null : state.pickerPhotoId); $('location-dialog').close(); state.pendingUpload = false; if (upload) { state.pendingCamera = false; $(camera ? 'camera-input' : 'file-input').click(); } }
      catch { toast('Could not save the store. Try again.'); }
    }; list.append(button);
  }
  if (!locations.length) list.append(node('p', 'location-note', 'No matching stores. Add a location below.'));
}
async function assignLocation(locationId, batchId = null, method = 'manual', photoId = activeCapture()?.hash || null) {
  state.locationRevision++;
  const location = locationFor(locationId); if (!location) throw new Error('Unknown store');
  await write(async () => {
    if (batchId) {
      const changes = retagBatch(state.scans, state.approved, batchId, location, method, photoId);
      await putRecords(state.db, { scans: changes.scans, approved: changes.approved });
      if (!photoId) state.batchLocations.set(batchId, { locationId, locationMethod: method });
      for (const scan of changes.scans) replaceScan(scan);
      for (const record of changes.approved) state.approved = state.approved.map(r => r.id === record.id ? record : r);
      for (const c of state.captures.filter(c => c.batchId === batchId && (!photoId || c.hash === photoId))) { c.locationId = locationId; c.locationMethod = method; }
    }
    state.defaultLocationId = locationId; state.defaultLocationMethod = method;
  });
  renderLocation(); renderSaved(); renderPhotos(); if (comparison) renderComparison();
}
async function useNearby(automatic = false) {
  if (!navigator.geolocation) { if (!automatic) toast('Location is unavailable. Choose a store manually.'); return; }
  const revision = state.locationRevision, scope = locationScope(), batchId = activeCapture()?.batchId || null, photoId = activeCapture()?.hash || null;
  $('nearby-store').disabled = true; $('nearby-store').textContent = 'Locating…';
  try {
    const position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }));
    if (!canApplyProximity(revision, state.locationRevision, scope, locationScope())) return;
    const choice = proximityChoice(position.coords, state.locations); state.proximity = choice;
    if (choice.automatic) { await assignLocation(choice.nearest.location.id, batchId, 'proximity', photoId); toast('Nearby store selected. Check it matches the photo.'); }
    else { toast(choice.nearest?.distance <= 1000 ? 'Nearby stores are close together. Choose the right branch.' : 'No confident nearby match. Choose a store.'); showLocationPicker(batchId, false, photoId); }
  } catch { if (!automatic && canApplyProximity(revision, state.locationRevision, scope, locationScope())) toast('Could not get your location. Choose a store manually.'); }
  finally { $('nearby-store').disabled = false; $('nearby-store').textContent = 'Use nearby'; }
}
function downloadOriginal(photo) {
  const url = URL.createObjectURL(photo.original), a = node('a'); a.href = url; a.download = photo.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function renderPhotos() {
  const list = $('photo-library'); list.replaceChildren(); $('photos-empty').hidden = state.photos.length > 0;
  const pending = pendingCatalog(state.scans).length;
  $('catalog-status').textContent = catalogRunning ? 'Cataloging in background. You can keep querying photos.' : pending ? `${pending} catalog job${pending === 1 ? '' : 's'} ready to resume.` : 'Store photos now. Select them to catalog when ready.';
  $('catalog-selected').disabled = !catalogSelection.size;
  $('catalog-pending').disabled = !pending || Boolean(catalogRunning);
  $('pause-catalog').hidden = !catalogRunning;
  for (const photo of [...state.photos].sort((a,b) => b.addedAt.localeCompare(a.addedAt))) {
    const scans = state.scans.filter(s => s.photoId === photo.id).sort((a,b) => b.scannedAt.localeCompare(a.scannedAt)), latest = scans[0], catalog = latestCatalog(photo.id, scans);
    const card = node('article', 'library-card'), img = node('img', 'library-preview'); img.src = photo.source; img.alt = photo.name;
    const choice = node('label', 'catalog-choice'), checkbox = node('input'); checkbox.type = 'checkbox'; checkbox.checked = catalogSelection.has(photo.id);
    checkbox.setAttribute('aria-label', `Select ${photo.name} for cataloging`);
    checkbox.onchange = () => { if (checkbox.checked) catalogSelection.add(photo.id); else catalogSelection.delete(photo.id); $('catalog-selected').disabled = !catalogSelection.size; };
    choice.append(checkbox, node('span', '', 'Select for cataloging'));
    card.append(choice, img, node('h2', '', photo.name), node('p', '', photo.demo ? 'Illustrated sample' : photo.original ? 'Original file preserved' : 'Older import · resized preview only'));
    card.append(node('p', '', `Imported ${new Date(photo.addedAt).toLocaleString()} · ${scans.length} scan${scans.length === 1 ? '' : 's'}`), node('p', 'catalog-state', catalogLabel(catalog, catalogRunning)));
    if (latest) {
      const store = node('button', 'text-button provenance-button', locationName(latest.locationId)); store.setAttribute('aria-label', `Change store for ${photo.name}`); store.onclick = () => showLocationPicker(latest.batchId, false, photo.id); card.append(store);
      const actions = node('div', 'library-actions'), query = node('button', 'text-button', 'Query this photo'); query.onclick = () => queryPhoto(latest.id); actions.append(query);
      const process = node('button', 'text-button', catalog && ['queued', 'running', 'paused'].includes(catalog.catalogStatus) ? 'Resume cataloging' : 'Catalog photo');
      process.disabled = catalog?.id === catalogRunning; process.onclick = () => queueCatalogPhotos([photo.id]); actions.append(process);
      if (catalog && visiblePairs(catalog.items || []).length) { const review = node('button', 'text-button', 'Review catalog results'); review.onclick = () => openScan(catalog.id); actions.append(review); }
      if (photo.original) { const original = node('button', 'text-button', 'Download original'); original.onclick = () => downloadOriginal(photo); actions.append(original); }
      card.append(actions);
      const history = node('details'), summary = node('summary', '', 'Processing history'); history.append(summary);
      for (const scan of scans) { const button = node('button', 'text-button provenance-button', `${scan.purpose || 'catalog'} · ${new Date(scan.scannedAt).toLocaleString()} · ${visiblePairs(scan.items || []).length} pairs · ${locationName(scan.locationId)}`); button.onclick = () => openScan(scan.id); history.append(button, node('br')); } card.append(history);
    }
    list.append(card);
  }
}

async function queryPhoto(scanId) {
  try {
    const scan = state.scans.find(s => s.id === scanId), photo = state.photos.find(p => p.id === scan?.photoId);
    if (!scan || !photo) return;
    await makeCapture(photo.source, photo.name, photo.id, photo.demo, { purpose: 'query', batchId: scan.batchId, locationId: scan.locationId, locationMethod: scan.locationMethod, capturedAt: scan.capturedAt });
  } catch { toast('Could not open this photo for a query.'); }
}

async function queueCatalogPhotos(photoIds) {
  if (catalogPreparing) return;
  catalogPreparing = true;
  try {
    for (const photoId of photoIds) {
      const photo = state.photos.find(p => p.id === photoId), latest = [...state.scans].filter(s => s.photoId === photoId).sort((a,b) => b.scannedAt.localeCompare(a.scannedAt))[0];
      if (!photo || !latest) continue;
      const previous = latestCatalog(photoId, state.scans);
      if (previous && ['queued', 'running', 'paused'].includes(previous.catalogStatus)) { if (previous.id !== catalogRunning && !catalogQueue.includes(previous.id)) catalogQueue.push(previous.id); continue; }
      const capture = await makeCapture(photo.source, photo.name, photo.id, photo.demo, { activate: false, purpose: 'catalog', catalogStatus: 'queued', batchId: latest.batchId, locationId: latest.locationId, locationMethod: latest.locationMethod, capturedAt: latest.capturedAt });
      catalogQueue.push(capture.id);
    }
    catalogSelection.clear(); catalogPaused = false; renderPhotos(); void runCatalogQueue();
  } catch { toast('Could not queue these photos. Stored originals remain available.'); }
  finally { catalogPreparing = false; renderPhotos(); }
}

async function runCatalogQueue() {
  if (catalogRunning || catalogPaused) return;
  const id = catalogQueue.shift(); if (!id) { renderPhotos(); return; }
  catalogRunning = id;
  let capture;
  try {
    capture = state.captures.find(c => c.id === id);
    if (!capture) {
      const scan = state.scans.find(s => s.id === id), photo = state.photos.find(p => p.id === scan?.photoId);
      if (!scan || !photo) throw new Error('Stored photo is unavailable.');
      capture = await makeCapture(photo.source, photo.name, photo.id, photo.demo, { saved: scan, activate: false });
    }
    capture.cached = false; capture.catalogStatus = 'running'; capture.scannedAt = new Date().toISOString(); await persistCapture(capture); renderPhotos();
    if (catalogPaused) { capture.catalogStatus = 'paused'; await persistCapture(capture); return; }
    await startScan(capture);
    while (capture.items.some(i => i.status === 'queued' || i.status === 'processing')) await wait(100);
    capture.catalogStatus = catalogOutcome(capture, state.approved); await persistCapture(capture);
  } catch (error) {
    if (capture) { capture.catalogStatus = 'failed'; banner(capture, error.message); await persistCapture(capture); }
    toast('Cataloging could not finish. The photo is still stored for later.');
  } finally {
    catalogRunning = null; renderPhotos();
    if (!catalogPaused) void runCatalogQueue();
  }
}

async function pauseCatalog() {
  catalogPaused = true;
  const capture = state.captures.find(c => c.id === catalogRunning);
  if (capture) { capture.catalogStatus = 'paused'; stopCapture(capture); await persistCapture(capture); }
  renderPhotos();
}

async function openScan(scanId) {
  try {
    let capture = state.captures.find(c => c.id === scanId);
    if (!capture) {
      const scan = state.scans.find(s => s.id === scanId), photo = state.photos.find(p => p.id === scan?.photoId);
      if (!photo || !scan) { toast('This older record has no stored source photo.'); return; }
      capture = await makeCapture(photo.source, photo.name, photo.id, photo.demo, { saved: scan });
    }
    setView('capture'); activate(capture); showPhoto(true); window.scrollTo({ top: 0 });
  } catch { toast('Could not open the stored photo.'); }
}
async function rescanOriginal(scanId) {
  const scan = state.scans.find(s => s.id === scanId);
  if (scan) { setView('photos'); await queueCatalogPhotos([scan.photoId]); }
}
async function dbRequest(store, method, value) {
  if (!state.db) throw new Error('Browser storage is unavailable.');
  return new Promise((resolve, reject) => {
    const tx = state.db.transaction(store, method === 'getAll' || method === 'get' ? 'readonly' : 'readwrite');
    const request = tx.objectStore(store)[method](value);
    let result;
    request.onsuccess = () => { result = request.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || request.error);
    tx.onabort = () => reject(tx.error || new Error('Storage transaction was interrupted.'));
  });
}

async function readImage(source) {
  const image = new Image();
  image.src = source;
  await image.decode();
  return image;
}
function resizedImage(image, maxSide = 2200, quality = .9) {
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round((image.naturalWidth || image.width) * scale); canvas.height = Math.round((image.naturalHeight || image.height) * scale);
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}
function croppedImage(image, bbox, maxSide = 900) {
  const iw = image.naturalWidth, ih = image.naturalHeight;
  const [x1, y1, x2, y2] = bbox;
  const sw = Math.max(1, iw * (x2 - x1) / 1000), sh = Math.max(1, ih * (y2 - y1) / 1000), scale = Math.min(1, maxSide / Math.max(sw, sh));
  const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(sw * scale)); canvas.height = Math.max(1, Math.round(sh * scale));
  canvas.getContext('2d').drawImage(image, iw * x1 / 1000, ih * y1 / 1000, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', .93);
}
function descriptor(image, bbox) {
  const canvas = document.createElement('canvas'); canvas.width = 16; canvas.height = 16;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, image.naturalWidth * bbox[0] / 1000, image.naturalHeight * bbox[1] / 1000, image.naturalWidth * (bbox[2] - bbox[0]) / 1000, image.naturalHeight * (bbox[3] - bbox[1]) / 1000, 0, 0, 16, 16);
  return visualVector(ctx.getImageData(0, 0, 16, 16).data);
}
async function digest(blob) {
  const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}

function setView(view) {
  state.view = view;
  $('capture-view').hidden = view !== 'capture'; $('saved-view').hidden = view !== 'saved'; $('photos-view').hidden = view !== 'photos';
  renderTabs();
  if (view === 'saved') renderSaved(); if (view === 'photos') renderPhotos();
}
function renderTabs() {
  const view = state.view === 'capture' && activeCapture()?.purpose === 'catalog' ? 'photos' : state.view;
  for (const [id, v] of [['capture-tab', 'capture'], ['photos-tab', 'photos'], ['saved-tab', 'saved']]) { $(id).classList.toggle('active', view === v); $(id).setAttribute('aria-pressed', String(view === v)); }
}
function renderSaved() {
  $('saved-count').textContent = state.approved.length;
  $('saved-empty').hidden = state.approved.length > 0; $('export-items').disabled = !state.approved.length; $('export-items').hidden = !state.approved.length;
  const pending = state.captures.flatMap(c => visiblePairs(c.items)).filter(i => !i.approved).length;
  $('back-capture').textContent = pending ? `Review ${pending} item${pending === 1 ? '' : 's'}` : 'Scan a photo';
  const container = $('saved-items'); container.replaceChildren();
  const groups = new Map();
  for (const record of [...state.approved].sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))) {
    const key = `${Boolean(record.demo)}:${record.details.currency}:${productKey(record.details)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(record);
  }
  for (const records of groups.values()) {
    const record = records[0];
    const card = node('article', 'saved-card');
    const imageWrap = node('div', 'saved-image'), img = node('img'); img.src = record.thumbnail; img.alt = record.details.name; imageWrap.append(img);
    const body = node('div', 'saved-card-body'); body.append(node('h3', '', record.details.name));
    const price = record.details.price === null ? 'Price unreadable' : `${currencySymbol(record.details.currency)}${record.details.price.toFixed(2)}`;
    body.append(node('p', 'saved-price', price), node('p', 'saved-size', [record.details.brand, record.details.size].filter(Boolean).join(' · ') || 'Pack size not recorded'));
    body.append(node('p', 'saved-meta', `${record.locationId ? locationName(record.locationId) : record.location || 'Store not set'} · ${new Date(record.capturedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`));
    if (record.details.offer_note) body.append(node('p', 'saved-meta', record.details.offer_note));
    if (record.labelImage) { const evidence=node('img','saved-label'); evidence.src=record.labelImage; evidence.alt=`Saved price label for ${record.details.name}`; body.append(evidence); }
    if (record.scanId) { const provenance = node('button', 'text-button provenance-button', 'Source photo · change store'); provenance.onclick = () => openScan(record.scanId); body.append(provenance); }
    if (record.demo) body.append(node('span', 'demo-badge', 'ILLUSTRATED SAMPLE'));
    const compare = node('button', 'text-button', 'Compare prices');
    compare.onclick = () => openComparison({ demo: record.demo, locationId: record.locationId }, record, true);
    body.append(compare, historySection(records));
    card.append(imageWrap, body); container.append(card);
  }
}
function renderStrip() {
  const captures = state.captures.filter(c => c.purpose === activeCapture()?.purpose);
  const strip = $('photo-strip'); strip.replaceChildren(); strip.hidden = captures.length < 2;
  captures.forEach((capture, index) => {
    const button = node('button', `photo-chip${capture.id === state.active ? ' active' : ''}`); button.title = capture.name; button.setAttribute('aria-label', `Photo ${index + 1}: ${capture.name}`); button.setAttribute('aria-pressed', String(capture.id === state.active));
    const img = node('img'); img.src = capture.source; img.alt = ''; button.append(img, node('span', '', String(index + 1)));
    button.onclick = () => activate(capture); strip.append(button);
  });
}
function activate(capture) {
  state.active = capture.id; state.draw = null; $('image-stage').classList.remove('drawing'); $('draw-box').hidden = true;
  document.body.classList.add('has-photo'); showPhoto(true);
  $('empty-photo').hidden = true; $('photo-content').hidden = false;
  $('source-photo').src = capture.source; $('source-photo').alt = capture.name; $('photo-name').textContent = capture.demo ? 'Sample photo' : `Photo ${state.captures.indexOf(capture) + 1}`; $('photo-name').title = capture.name; renderLocation();
  if (state.originalUrl) URL.revokeObjectURL(state.originalUrl);
  const photo = state.photos.find(p => p.id === capture.hash);
  $('download-original').hidden = !photo?.original; $('rescan-photo').hidden = !photo?.original;
  if (photo?.original) { state.originalUrl = URL.createObjectURL(photo.original); $('download-original').href = state.originalUrl; $('download-original').download = photo.name; }
  $('error-banner').textContent = capture.error || ''; $('error-banner').hidden = !capture.error;
  renderTabs(); renderStrip(); renderItems(); renderBoxes(); renderStatus();
  if (capture.purpose === 'query' && !capture.queryBox) startDrawing(null, false);
}
function renderStatus() {
  const c = activeCapture(); if (!c) return;
  const visible = visiblePairs(c.items), completed = visible.filter(i => i.status === 'ready' || i.approved);
  const pending = c.items.filter(i => !i.rejected && (i.status === 'queued' || i.status === 'processing'));
  const busy = c.detecting || pending.length > 0;
  let text = c.cached ? 'Ready to review' : c.detecting ? c.detectionStage || 'Finding product + price tag pairs…' : pending.length ? `Checking product + price crops · ${pending.length} pending` : visible.length ? `${completed.length} pair${completed.length === 1 ? '' : 's'} ready to review` : c.started ? 'No confident product + price tag pairs found' : 'Draw a box, then submit your query';
  if (c.stopped) text = 'Stopped · confirmed pairs remain available';
  else if (c.error && !busy) text = visible.length ? 'Analysis incomplete · confirmed pairs remain available' : 'Analysis could not finish · retry or draw a combined crop';
  if (c.demo) text = 'Sample · ' + text;
  $('status-text').textContent = text; $('status').className = `status${busy ? ' busy' : c.error ? ' failed' : visible.length ? ' done' : ''}`;
  $('item-count').textContent = visible.length;
  $('review-title').textContent = c.purpose === 'catalog' ? 'Catalog review' : 'Query results';
  $('empty-review').hidden = visible.length > 0 || busy; $('review-footnote').hidden = !visible.length;
  $('approve-all').hidden = c.purpose !== 'catalog' || visible.filter(i => i.status === 'ready' && !i.approved && !state.edits.has(i.id)).length < 2;
  $('approve-all').disabled = !visible.some(i => i.status === 'ready' && !i.approved && !state.edits.has(i.id) && i.details.name.trim());
  $('rescan-photo').disabled = busy;
  $('stop-scan').hidden = !busy; $('analyze-photo').disabled = busy;
  $('analyze-photo').textContent = 'Catalog this photo';
  $('timing').textContent = c.cached ? 'Exact photo cache' : c.firstCropMs !== null ? `${c.demo ? 'Sample · ' : ''}first confirmed crop ${shortTime(c.firstCropMs)}` : '';
  renderQuery();
  $('photo-mode').textContent = c.demo ? 'Illustrated sample with scripted product + price tag pairs.' : 'Only crops containing a product and its matching price tag are shown. Unmatched or uncertain candidates are omitted.';
}
function renderBoxes() {
  const c = activeCapture(); if (!c) return;
  $('boxes').replaceChildren();
  visiblePairs(c.items).forEach(item => {
    const [x1, y1, x2, y2] = item.bbox;
    const button = node('button', `box${c.selected === item.id ? ' selected' : ''}${item.approved ? ' approved' : ''}`);
    Object.assign(button.style, { left: `${x1 / 10}%`, top: `${y1 / 10}%`, width: `${(x2 - x1) / 10}%`, height: `${(y2 - y1) / 10}%` });
    button.setAttribute('aria-label', `Select crop ${item.number}: ${item.details.name || item.label}`); button.append(node('span', 'box-label', item.number));
    button.onclick = () => { if (state.draw) return; selectItem(c, item, true); }; $('boxes').append(button);

  });
}
function selectItem(capture, item, scroll = false) {
  capture.selected = item.id; renderBoxes();
  $('items').querySelectorAll('.item-card').forEach(n => n.classList.toggle('selected', n.dataset.id === item.id));
  if (scroll) $('items').querySelector(`[data-id="${item.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function showPhoto(expanded) {
  $('photo-content').classList.toggle('expanded', expanded);
  $('toggle-photo').textContent = expanded ? 'Hide photo' : 'View photo';
  $('toggle-photo').setAttribute('aria-expanded', String(expanded));
}

function field(label, value, onChange, options = {}) {
  const wrap = node('label', 'field'); wrap.append(node('span', '', label));
  const input = node(options.multiline ? 'textarea' : 'input', options.className); input.value = value ?? ''; input.disabled = Boolean(options.disabled);
  if (options.numeric) input.inputMode = 'decimal';
  input.maxLength = options.multiline ? 400 : 240;
  input.placeholder = options.placeholder || '';
  input.oninput = () => onChange(input.value); wrap.append(input); return wrap;
}
function renderItems() {
  const c = activeCapture(); if (!c) return;
  $('items').replaceChildren(); for (const item of visiblePairs(c.items)) $('items').append(itemCard(c, item));
}
function updateItem(capture, item) {
  if (state.active !== capture.id) return;
  if (!visiblePairs([item]).length) { $('items').querySelector(`[data-id="${item.id}"]`)?.remove(); renderBoxes(); renderStatus(); return; }
  const existing = $('items').querySelector(`[data-id="${item.id}"]`), next = itemCard(capture, item);
  if (existing) existing.replaceWith(next); else $('items').append(next);
  renderBoxes(); renderStatus();
}
function itemCard(capture, item) {
  const busy = item.status === 'processing' || item.status === 'queued';
  const draft = state.edits.get(item.id), editing = Boolean(draft), values = draft || item.details;
  const card = node('article', `item-card${capture.selected === item.id ? ' selected' : ''}${item.approved ? ' approved' : ''}`);
  card.dataset.id = item.id; card.setAttribute('aria-label', `Crop ${item.number}`);
  const main = node('div', 'item-main'), thumb = node('button', 'crop-button');
  thumb.setAttribute('aria-label', `Show crop ${item.number} in photo`);
  const img = node('img'); img.src = item.thumbnail; img.alt = `Crop ${item.number}: ${item.details.name || item.label}`;
  thumb.append(img, node('span', 'crop-number', String(item.number)));
  thumb.onclick = () => { showPhoto(true); selectItem(capture, item); $('image-stage').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
  main.append(thumb);
  const summary = node('div', 'product-summary');
  summary.append(node('h3', '', item.details.name || item.label || 'Product name needed'));
  const amount = parseAmount(item.details.price), unitAmount = parseAmount(item.details.unit_price);
  const metric = priceMetric(item.details);
  const line = node('div', 'product-price');
  line.append(node('strong', '', amount === null ? 'Price unreadable' : `${currencySymbol(item.details.currency)}${amount.toFixed(2)}`));
  const size = [item.details.size, metric ? `${currencySymbol(item.details.currency)}${metric.value.toFixed(2)}/${metric.basis}` : unitAmount === null ? '' : `${currencySymbol(item.details.currency)}${unitAmount.toFixed(2)}/${item.details.unit_basis || 'unit'}`].filter(Boolean);
  if (size.length) line.append(node('span', '', size.join(' · ')));
  summary.append(line); summary.hidden = editing; main.append(summary);
  if (metric && unitAmount !== null && Math.abs(metric.value - unitAmount) > .02 && item.details.unit_basis?.toLowerCase() === metric.basis.toLowerCase()) main.append(node('p', 'item-meta', `Unit price calculated from this pack. The label was read as ${currencySymbol(item.details.currency)}${unitAmount.toFixed(2)}/${item.details.unit_basis}; check the details.`));
  const offer = node('p', 'offer-note', values.offer_note); offer.hidden = !values.offer_note; main.append(offer);
  if (item.suggestion && !item.approved) main.append(node('p', 'match-hint', `Looks similar to “${item.suggestion.name}”. Check the identity.`));
  if (item.error) main.append(node('div', 'item-error', item.error));
  if (item.details.confidence !== null && item.details.confidence < .7 && !busy && !item.approved) main.append(node('p', 'item-meta', 'Check this crop carefully. The model is uncertain.'));
  if (editing) {
    const editor = node('div', 'item-editor');
    const onChange = (key, value) => { draft[key] = value; if (key === 'offer_note') { offer.textContent = value; offer.hidden = !value; } };
    editor.append(field('Product', values.name, v => onChange('name', v), { placeholder: 'Product name' }));
    const row = node('div', 'field-row');
    row.append(field(`Price (${values.currency})`, values.price, v => onChange('price', v === '' ? null : v), { numeric: true }), field('Pack size', values.size, v => onChange('size', v), { placeholder: 'e.g. 500 g' })); editor.append(row);
    const more = node('details'); more.append(node('summary', '', 'Other fields'));
    const extra = node('div', 'extra-fields');
    extra.append(field('Brand', values.brand, v => onChange('brand', v)), field('Currency', values.currency, v => onChange('currency', v.toUpperCase())));
    extra.append(field('Unit price on label', values.unit_price, v => onChange('unit_price', v === '' ? null : v), { numeric: true }), field('Per', values.unit_basis, v => onChange('unit_basis', v), { placeholder: 'kg, L, wash…' }));
    const notes = field('Offer conditions / notes', values.offer_note, v => onChange('offer_note', v), { multiline: true }); notes.classList.add('wide'); extra.append(notes); more.append(extra); editor.append(more);
    if (!item.approved) {
      const actions = node('div', 'edit-actions');
      const adjust = node('button', 'text-button', 'Adjust crop'); adjust.onclick = () => { state.edits.delete(item.id); updateItem(capture, item); startDrawing(item.id); };
      const remove = node('button', 'text-button remove-button', 'Remove'); remove.setAttribute('aria-label', `Remove crop ${item.number}`);
      remove.onclick = () => { state.edits.delete(item.id); item.rejected = true; item.controller?.abort(); renderItems(); renderBoxes(); renderStatus(); persistCapture(capture); };
      actions.append(adjust, remove); editor.append(actions);
    }
    main.append(editor);
  }
  card.append(main);
  const footer = node('div', 'item-footer');
  const edit = node('button', 'text-button', editing ? 'Cancel' : 'Edit'); edit.disabled = busy;
  edit.setAttribute('aria-label', `${editing ? 'Cancel editing' : 'Edit'} ${item.details.name || `crop ${item.number}`}`);
  edit.onclick = () => { if (editing) state.edits.delete(item.id); else state.edits.set(item.id, { ...item.details }); updateItem(capture, item); };
  footer.append(edit);
  if (item.status === 'error' && !item.approved) { const retry = node('button', 'text-button', 'Retry AI'); retry.onclick = async () => { if (capture.demo || await checkConnection()) enqueue(capture, item); else toast('Photo analysis is temporarily unavailable. Please try again later.'); }; footer.append(retry); }
  const saved = item.approved && !editing;
  if (!editing) {
    const compare = node('button', 'approve-button', 'Compare saved prices'); compare.disabled = busy;
    compare.onclick = () => openComparison(capture, item); footer.append(compare);
  }
  const save = node('button', saved ? 'approved-badge' : 'text-button', saved ? '✓ Saved' : editing ? item.approved ? 'Save changes' : 'Apply changes' : 'Save'); save.disabled = busy || saved;
  save.hidden = capture.purpose !== 'catalog' && !editing;
  save.onclick = async () => {
    if (editing && !item.approved) {
      const details = validatedDetails(state.edits.get(item.id)); if (!details) return;
      item.details = details; state.edits.delete(item.id); updateItem(capture, item); await persistCapture(capture);
    } else approveItem(capture, item, state.edits.get(item.id));
  }; footer.append(save); card.append(footer);
  return card;
}

async function approveItem(capture, item, editedDetails) {
  if (capture.purpose !== 'catalog' && !item.approved) return;
  if ((item.approved && !editedDetails) || !visiblePairs([item]).length || item.status === 'queued' || item.status === 'processing') return;
  const details = validatedDetails(editedDetails || item.details); if (!details) return;
  const record = { id: item.id, details: { ...details }, thumbnail: item.thumbnail, label_bbox:item.label_bbox, pairVerified:item.pairVerified, vector: item.vector, bbox: item.bbox, product_bbox: item.product_bbox, scanId: capture.id, photoId: capture.hash, photoHash: capture.hash, photoName: capture.name, capturedAt: capture.capturedAt, approvedAt: new Date().toISOString(), locationId: capture.locationId || null, location: locationName(capture.locationId), demo: capture.demo, model: capture.demo ? 'scripted sample' : MODEL };
  try { await write(async () => { record.locationId = capture.locationId || null; record.location = locationName(capture.locationId); await putRecords(state.db, { approved: [record] }); }); } catch { toast('Could not save in this browser. Your edits are still open.'); return; }
  item.details = details; state.edits.delete(item.id);
  state.approved = state.approved.filter(r => r.id !== record.id); state.approved.push(record); item.approved = true; item.dirty = false;
  if (capture.purpose === 'catalog' && capture.catalogStatus !== 'running') capture.catalogStatus = catalogOutcome(capture, state.approved);
  renderSaved(); updateItem(capture, item); if (comparison) renderComparison(); await persistCapture(capture); toast('Added to price history on this device.');
}

function validatedDetails(values) {
  if (!values.name.trim()) { toast('Give this item a product name first.'); return null; }
  if (values.price !== null && parseAmount(values.price) === null) { toast('Enter a valid price, or leave it blank if unreadable.'); return null; }
  if (values.unit_price !== null && parseAmount(values.unit_price) === null) { toast('The unit price must be a valid amount or blank.'); return null; }
  if (!/^[A-Z]{3}$/.test(values.currency)) { toast('Use a three-letter currency code, for example EUR.'); return null; }
  return normalizeDetails(values);
}

function historySection(records) {
  const section = node('details', 'price-history');
  const places = new Set(records.map(r => r.locationId || r.location)).size;
  section.append(node('summary', '', `Price history · ${records.length} observation${records.length === 1 ? '' : 's'} · ${places} location${places === 1 ? '' : 's'}`));
  if (!records.length) { section.append(node('p', 'item-meta', 'Save a confirmed price to start its history.')); return section; }
  const table = node('table'), head = node('thead'), headings = node('tr');
  for (const label of ['Observed', 'Store', 'Price']) headings.append(node('th', '', label)); head.append(headings); table.append(head);
  const body = node('tbody');
  for (const record of records) {
    const row = node('tr');
    row.append(node('td', '', observedDate(record.capturedAt)), node('td', '', record.locationId ? locationName(record.locationId) : record.location || 'Store not set'), node('td', '', record.details.price === null ? 'Unknown' : money(record.details)));
    if (record.details.offer_note) row.lastChild.append(node('small', '', record.details.offer_note));
    body.append(row);
  }
  table.append(body); section.append(table, node('p', 'item-meta', 'Dates are photo import times. Saved prices are observations, not current availability.'));
  return section;
}

function openComparison(capture, item, saved = false) {
  comparison = { capture, item, saved };
  if (!$('comparison-dialog').open) $('comparison-dialog').showModal();
  renderComparison();
}

function renderComparison() {
  if (!comparison) return;
  const { capture, item, saved } = comparison;
  const details = item.details;
  $('comparison-title').textContent = details.name;
  const body = $('comparison-body'); body.replaceChildren();
  const photo = node('div', 'comparison-product'), img = node('img'); img.src = item.thumbnail; img.alt = `Confirmed product and price: ${details.name}`;
  const summary = node('div'); summary.append(node('strong', 'saved-price', details.price === null ? 'Price unreadable' : money(details)), node('p', 'item-meta', [details.brand, details.size, locationName(capture.locationId)].filter(Boolean).join(' · ')));
  photo.append(img, summary); body.append(photo);
  const records = state.approved.map(r => ({ ...r, location: r.locationId ? locationName(r.locationId) : r.location }));
  const rows = comparisonRows(details, records, { demo: capture.demo, excludeId: item.id });
  const guidance = buyGuidance({ ...details, observedAt: item.capturedAt || capture.capturedAt }, rows), verdict = node('div', `buy-guidance ${guidance.tone}`);
  verdict.setAttribute('role', 'status'); verdict.append(node('h3', '', guidance.title), node('p', '', guidance.reason)); body.append(verdict);
  if (details.offer_note) body.append(node('p', 'offer-note', details.offer_note));
  body.append(node('p', 'item-meta', capture.demo ? 'Illustrated sample · saved sample observations only.' : 'Compared with your saved observations on this device.'), node('h3', '', 'Saved price matches'));
  const metric = priceMetric(details);
  body.append(node('p', 'item-meta', metric ? `Ranked by price per ${metric.basis}. Pack prices are also shown. Similar products may differ in ingredients or quality.` : 'Exact packs are ranked by price. Other pack sizes need a comparable unit price.'));
  if (!rows.length) body.append(node('p', 'comparison-empty', 'No saved matches yet. Catalog photos from other stores to build comparisons.'));
  for (const row of rows) {
    const result = node('article', 'price-match');
    result.append(node('span', `match-kind ${row.match}`, row.match === 'exact' ? 'Exact product & pack' : 'Similar product · check differences'));
    result.append(node('h4', '', row.details.name), node('p', '', `${money(row.details)} · ${row.details.size} · ${row.store}`));
    const unitText = row.metric ? `${currencySymbol(details.currency)}${row.metric.value.toFixed(2)}/${row.metric.basis}` : '';
    result.append(node('p', 'item-meta', [unitText, row.rankPrice === null ? 'Pack not comparable' : '', `Saved observation · ${observedDate(row.observedAt)}`].filter(Boolean).join(' · ')));
    if (row.saving > .005) result.append(node('p', 'saving', `${currencySymbol(details.currency)}${row.saving.toFixed(2)} lower per ${row.rankBasis} when observed`));
    if (row.details.offer_note) result.append(node('p', 'offer-note', row.details.offer_note));
    body.append(result);
  }
  const history = historySection(productHistory(details, records, capture.demo)); history.open = true; body.append(history);
  const save = $('save-comparison'); save.hidden = saved || capture.purpose !== 'catalog'; save.disabled = item.approved; save.textContent = item.approved ? '✓ Added to history' : 'Save price to history';
  save.onclick = () => approveItem(capture, item);
  $('open-query-catalog').hidden = saved || capture.purpose !== 'query';
}

async function persistCapture(capture) {
  if (!capture.hash || !state.db) return;
  try { await write(async () => { const data = scanSnapshot(capture, PIPELINE_VERSION); await putRecords(state.db, { scans: [data] }); replaceScan(data); }); if (state.view === 'photos') renderPhotos(); }
  catch { toast('This scan could not be saved. Keep this tab open and download the original.'); }
}

async function makeCapture(source, name, hash, demo = false, options = {}) {
  const image = await readImage(source), saved = options.saved;
  const capture = { id: saved?.id || newId(), hash, source, image, name, demo, batchId: options.batchId || saved?.batchId || newId(), locationId: options.locationId || saved?.locationId || null, locationMethod: options.locationMethod || saved?.locationMethod || 'manual', capturedAt: options.capturedAt || saved?.capturedAt || new Date().toISOString(), scannedAt: saved?.scannedAt || new Date().toISOString(), items: [], started: false, detecting: false, stopped: false, selected: null, firstCropMs: null, error: '', controller: new AbortController(), generation: 0 };
  capture.purpose = options.purpose || saved?.purpose || (saved?.completed ? 'catalog' : 'query');
  capture.catalogStatus = options.catalogStatus || saved?.catalogStatus || null; capture.queryBox = null;
  if (saved) {
    capture.cached = Boolean(saved.completed); capture.started = true; capture.fallbackUsed = Boolean(saved.fallbackUsed);
    capture.items = visiblePairs(saved.items || []).map(item => ({ ...item, cached: true, approved: state.approved.some(r => r.id === item.id), status: 'ready', controller: new AbortController() }));
    capture.firstCropMs = 0;
  } else {
    const photo = { id: hash, name, source, original: options.original || null, addedAt: capture.capturedAt, demo };
    await write(async () => {
      const batch = state.scans.find(s => s.batchId === capture.batchId && s.photoId === hash) || state.batchLocations.get(capture.batchId);
      if (batch) { capture.locationId = batch.locationId; capture.locationMethod = batch.locationMethod; }
      const data = scanSnapshot(capture, PIPELINE_VERSION), existing = state.photos.find(p => p.id === hash);
      // Reimporting a legacy preview upgrades its provenance to the exact original bytes.
      const storedPhoto = existing ? { ...existing, ...(options.original && !existing.original ? { original: options.original, source, name } : {}) } : photo;
      await putRecords(state.db, { photos: [storedPhoto], scans: [data] });
      state.photos = state.photos.filter(p => p.id !== hash); state.photos.push(storedPhoto); replaceScan(data);
    });
  }
  state.captures.push(capture); if (options.activate !== false) { setView('capture'); activate(capture); } renderPhotos(); return capture;
}
async function handleFiles(files) {
  // Snapshot the batch association before decoding; changing another batch cannot retag an upload.
  const locationId = selectedLocationId(), batchId = newId();
  if (!locationId) { toast('Choose a store, then add your photos.'); showLocationPicker(null); return; }
  const method = activeCapture()?.locationMethod || state.defaultLocationMethod;
  state.batchLocations.set(batchId, { locationId, locationMethod: method });
  state.locationRevision++;
  const list = [...files].slice(0, 8);
  if (files.length > 8) toast('Up to 8 photos can be added at once.');
  for (const file of list) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { toast('Choose a JPG, PNG or WebP image.'); continue; }
    if (file.size > 20 * 1024 * 1024) { toast(`${file.name} is larger than 20 MB.`); continue; }
    let url;
    try {
      url = URL.createObjectURL(file); const image = await readImage(url), hash = await digest(file);
      await makeCapture(resizedImage(image), file.name, hash, false, { original: file, batchId, locationId, locationMethod: method, purpose: 'query', activate: state.view !== 'photos' });
    } catch { toast(`Could not preserve ${file.name}. Check browser storage and try again.`); } finally { if (url) URL.revokeObjectURL(url); }
  }
  $('file-input').value = ''; $('camera-input').value = ''; renderPhotos();
}

async function modelRequest({ image, stream = false, fallback = false, signal }) {
  const combined = AbortSignal.any([signal, AbortSignal.timeout(120_000)]);
  let response;
  try {
    response = await fetch('/api/analyze', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: combined,
      body: JSON.stringify({ image, mode: stream ? 'detect' : 'details', fallback })
    });
  } catch (error) {
    if (error.name === 'TimeoutError') throw new Error('The model took longer than two minutes. Retry this crop.');
    if (signal.aborted) throw error;
    throw new Error('Could not reach photo analysis. Check your connection and retry.');
  }
  if (!response.ok) {
    let data; try { data = await response.json(); } catch { /* no JSON error */ }
    const message = String(data?.error?.message || response.statusText).replace(/sk-or-[\w-]+/g, '[key]').slice(0, 280);
    throw new Error(message || 'Photo analysis could not complete. Please retry.');
  }
  return response;
}
async function startScan(capture) {
  if (capture.cached || capture.detecting) return;
  if (!capture.demo && !state.aiReady && !await checkConnection()) { banner(capture, 'Photo analysis is temporarily unavailable. Please try again later, or use the sample.'); return; }
  capture.started = true; capture.detecting = true; capture.stopped = false; capture.error = ''; capture.startTime = performance.now();
  if (capture.controller.signal.aborted) capture.controller = new AbortController();
  const generation = ++capture.generation;
  const current = () => capture.generation === generation && !capture.controller.signal.aborted;
  if (state.active === capture.id) { banner(capture, ''); renderStatus(); }
  try {
    if (capture.demo) {
      for (let index = 0; index < DEMO_PRODUCTS.length; index++) {
        await wait(180, capture.controller.signal); if (!current()) return;
        addDetection(capture, {...demoOffer(index),demoIndex:index});
      }
    } else {
      const detect = async (region = null) => {
        const stats = { region, returned: 0, valid: 0, invalid: 0, added: 0 };
        const lines = jsonLines(value => {
          if (!current()) return;
          stats.returned++;
          const paired = normalizePairedDetection(value);
          const detection = paired && (region ? mapDetectionToPhoto(paired, region) : paired);
          if (!detection) { stats.invalid++; return; }
          stats.valid++;
          if (region) {
            if (stats.added >= 8) return;
            const name = detection.label.toLocaleLowerCase().replace(/\s+/g, ' ').trim();
            if (name && name !== 'detected item' && capture.items.some(i => !i.rejected && i.fromFallback && i.label.toLocaleLowerCase().replace(/\s+/g, ' ').trim() === name)) return;
          }
          const item = addDetection(capture, detection);
          if (item) { item.fromFallback = Boolean(region); stats.added++; }
        });
        const response = await modelRequest({ image: region ? croppedImage(capture.image, region, 1600) : resizedImage(capture.image, 1600, .9), stream: true, fallback: Boolean(region), signal: capture.controller.signal });
        await consumeSSE(response.body, chunk => lines.push(chunk)); lines.finish();
        capture.detectionAttempts.push(stats);
        return stats;
      };
      capture.detectionAttempts = []; capture.detectionStage = 'Finding product + price tag pairs…';
      const full = await detect();
      if (current() && full.valid === 0) {
        capture.fallbackUsed = true;
        const regions = detectionRegions(capture.image.naturalWidth, capture.image.naturalHeight);
        for (let index = 0; index < regions.length && current(); index++) {
          capture.detectionStage = `Checking closer sections · ${index + 1} of ${regions.length}`;
          if (state.active === capture.id) renderStatus();
          await detect(regions[index]);
        }
      }

    }
  } catch (error) {
    if (!capture.controller.signal.aborted) banner(capture, error.message);
  } finally {
    capture.detecting = false; if (state.active === capture.id) renderStatus(); await persistCapture(capture);
  }
}
function addDetection(capture, raw, force = false) {
  const detection = force ? normalizeDetection(raw) : normalizePairedDetection(raw); if (!detection) return;
  if (!force && capture.items.some(i => !i.rejected && overlap(i.label_bbox || i.bbox, detection.label_bbox || detection.bbox) > .8)) return;
  if (capture.items.filter(i => !i.rejected).length >= 30) { banner(capture, 'This photo reached the 30-crop limit. Add a closer photo for the remaining products.'); return; }
  const item = { manual: force, query: raw.query === true, id: newId(), number: capture.items.length + 1, ...detection, details: normalizeDetails({ name: detection.label === 'Detected item' ? '' : detection.label }), status: 'queued', pairVerified: false, replacementId:raw.replacementId || null, approved: false, rejected: false, dirty: false, error: '', demoIndex: raw.demoIndex, controller: new AbortController() };
  item.thumbnail = croppedImage(capture.image, item.bbox);
  item.vector = descriptor(capture.image, item.product_bbox); item.suggestion = suggestMatch(item.vector, state.approved, capture.demo);
  capture.items.push(item); if (state.active === capture.id) updateItem(capture, item); enqueue(capture, item); return item;
}
function enqueue(capture, item) {
  if (item.approved || item.rejected || state.jobs.some(j => j.item.id === item.id)) return;
  if (!capture.demo && !state.aiReady) { item.status = 'error'; item.error = 'Photo analysis is unavailable. Retry later or enter the details yourself.'; updateItem(capture, item); return; }
  if (capture.controller.signal.aborted) capture.controller = new AbortController();
  if (item.controller.signal.aborted) item.controller = new AbortController();
  item.status = 'queued'; item.error = ''; updateItem(capture, item); state.jobs[item.query ? 'unshift' : 'push']({ capture, item }); pumpQueue();
}
function pumpQueue() {
  while (state.running < 2 && state.jobs.length) {
    const job = state.jobs.shift();
    if (job.item.rejected || job.capture.controller.signal.aborted) continue;
    state.running++;
    extractItem(job.capture, job.item).finally(() => { state.running--; pumpQueue(); });
  }
}
async function extractItem(capture, item) {
  item.status = 'processing'; item.error = ''; updateItem(capture, item);
  const signal = AbortSignal.any([capture.controller.signal, item.controller.signal]);
  const started = performance.now();
  try {
    let result, pair;
    if (capture.demo) {
      await wait(600,signal);
      const candidates=DEMO_PRODUCTS.map((_p,index)=>demoOffer(index)).filter(p => item.bbox[0]<=p.bbox[0] && item.bbox[1]<=p.bbox[1] && item.bbox[2]>=p.bbox[2] && item.bbox[3]>=p.bbox[3]);
      const demo = Number.isInteger(item.demoIndex) ? demoOffer(item.demoIndex) : candidates.length === 1 ? candidates[0] : null;
      pair = demo && normalizePairedDetection(demo); result = demo ? {...demo.details,pair_valid:true} : {pair_valid:false};
    } else {
      const response = await modelRequest({image:item.thumbnail,signal});
      const data = await response.json();
      if (data.error) throw new Error(String(data.error.message || 'The crop could not be checked.'));
      if (data.choices?.[0]?.finish_reason === 'length') throw new Error('The crop check was incomplete. Retry the photo.');
      result = parseJSON(data.choices?.[0]?.message?.content || '');
      pair = verifiedPair(result,item.bbox);
    }
    if (signal.aborted || item.rejected) return;
    if (!pair) {
      item.rejected=true; item.pairVerified=false; item.status='omitted';
      if (item.manual) banner(capture, 'The selected box must contain both the product and its matching price tag. Draw a new box and submit again.');
      return;
    }
    Object.assign(item,pair);
    item.thumbnail=croppedImage(capture.image,item.bbox);
    item.vector=descriptor(capture.image,item.product_bbox); item.suggestion=suggestMatch(item.vector,state.approved,capture.demo);
    item.details=normalizeDetails(result); item.pairVerified=true; item.status='ready'; item.readMs=performance.now()-started;
    if (capture.firstCropMs === null) capture.firstCropMs=performance.now()-(capture.startTime || started);
    if (item.replacementId) {
      const previous=capture.items.find(i=>i.id===item.replacementId);
      if (previous && !previous.approved) { previous.rejected=true; previous.controller.abort(); updateItem(capture,previous); }
      capture.selected=item.id;
    }
    if (!item.details.name) { item.details.name=item.label === 'Detected item' ? '' : item.label; item.error='The product name was unclear. Check the combined crop.'; }
  } catch (error) {
    if (!item.rejected) { item.rejected=true; item.status='error'; if (!signal.aborted) banner(capture,error.message); }
  } finally { updateItem(capture,item); await persistCapture(capture); if (item.query && item.pairVerified && !signal.aborted && state.active === capture.id && state.view === 'capture') openComparison(capture, item); }
}

function stopCapture(capture) {
  capture.stopped = true; capture.controller.abort();
  state.jobs = state.jobs.filter(j => j.capture.id !== capture.id);
  for (const item of capture.items) if (item.status === 'queued' || item.status === 'processing') { item.status = 'error'; item.rejected = true; item.error = 'Reading stopped. Submit again or resume cataloging.'; }
  capture.detecting = false; renderItems(); renderStatus(); persistCapture(capture);
}

function renderQuery() {
  const c = activeCapture(); if (!c) return;
  const busy = c.items.some(i => i.query && ['queued', 'processing'].includes(i.status));
  $('query-controls').hidden = c.purpose !== 'query' && !state.draw && !c.queryBox;
  $('submit-query').disabled = !c.queryBox || busy;
  $('submit-query').textContent = busy ? 'Checking crop…' : 'Submit query';
  $('draw-query').disabled = busy;
  $('query-instruction').textContent = busy ? 'Verifying your crop before comparing saved observations…' : c.queryBox ? 'Box selected. Submit to identify the product and compare saved prices.' : 'Use a finger to draw one box around the product and its matching price tag.';
  $('draw-box').hidden = !c.queryBox && !state.draw?.start;
  if (c.queryBox && !state.draw?.start) drawSelection(c.queryBox);
}
function drawSelection(bbox) {
  const [x1, y1, x2, y2] = bbox;
  Object.assign($('draw-box').style, { left: `${x1 / 10}%`, top: `${y1 / 10}%`, width: `${(x2 - x1) / 10}%`, height: `${(y2 - y1) / 10}%` });
  $('draw-box').hidden = false;
}
function startDrawing(replaceId = null, announce = true) {
  const c = activeCapture(); if (!c) return;
  c.queryBox = null; c.queryReplaceId = replaceId;
  showPhoto(true); $('photo-options').hidden = true; $('toggle-options').setAttribute('aria-expanded', 'false');
  state.draw = { captureId: c.id, replaceId, start: null }; $('image-stage').classList.add('drawing');
  renderQuery();
  if (announce) { toast('Draw a box around the product and its matching price tag, then tap Submit query.'); $('image-stage').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
}
async function submitQuery() {
  const c = activeCapture(); if (!c?.queryBox || c.items.some(i => i.query && ['queued', 'processing'].includes(i.status))) return;
  if (!c.demo && !state.aiReady && !await checkConnection()) { banner(c, 'Photo analysis is unavailable. Your selection and stored photo are ready for later.'); return; }
  banner(c, ''); c.started = true; c.cached = false; c.startTime = performance.now();
  addDetection(c, { bbox: [...c.queryBox], label: 'Selected product', replacementId: c.queryReplaceId, query: c.purpose === 'query' }, true);
  renderQuery(); await persistCapture(c);
}
function point(event) {
  const rect = $('image-stage').getBoundingClientRect();
  return [Math.max(0, Math.min(1000, (event.clientX - rect.left) / rect.width * 1000)), Math.max(0, Math.min(1000, (event.clientY - rect.top) / rect.height * 1000))];
}
$('image-stage').addEventListener('pointerdown', event => {
  if (!state.draw) return; event.preventDefault(); state.draw.start = point(event); $('image-stage').setPointerCapture(event.pointerId); $('draw-box').hidden = false;
});
$('image-stage').addEventListener('pointermove', event => {
  if (!state.draw?.start) return; const [x, y] = point(event), [sx, sy] = state.draw.start;
  Object.assign($('draw-box').style, { left: `${Math.min(x, sx) / 10}%`, top: `${Math.min(y, sy) / 10}%`, width: `${Math.abs(x - sx) / 10}%`, height: `${Math.abs(y - sy) / 10}%` });
});
$('image-stage').addEventListener('pointerup', async event => {
  if (!state.draw?.start) return;
  const mode = state.draw, [x, y] = point(event), [sx, sy] = mode.start;
  state.draw = null; $('image-stage').classList.remove('drawing'); $('draw-box').hidden = true;
  const c = activeCapture(); if (!c || c.id !== mode.captureId) return;
  const bbox = [Math.min(x, sx), Math.min(y, sy), Math.max(x, sx), Math.max(y, sy)].map(Math.round);
  if (!normalizeDetection({ bbox })) { toast('Draw a slightly larger crop.'); return; }
  if (mode.replaceId && c.items.find(i=>i.id===mode.replaceId)?.approved) return;
  c.queryBox = bbox; c.queryReplaceId = mode.replaceId; drawSelection(bbox); renderQuery();
});
$('image-stage').addEventListener('pointercancel', () => { state.draw = null; $('image-stage').classList.remove('drawing'); renderQuery(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && state.draw) { state.draw = null; $('image-stage').classList.remove('drawing'); renderQuery(); } });

const DEMO_PRODUCTS = [
  { label: 'Whole milk', bbox: [40, 75, 300, 475], product_bbox: [83, 85, 253, 365], details: { name: 'Whole milk', brand: 'Daily', size: '1 L', price: .99, currency: 'EUR', unit_price: .99, unit_basis: 'L', offer_note: '', confidence: .98 } },
  { label: 'Oat drink', bbox: [370, 75, 630, 475], product_bbox: [415, 85, 585, 365], details: { name: 'Oat drink · original', brand: 'Field', size: '1 L', price: 1.49, currency: 'EUR', unit_price: 1.49, unit_basis: 'L', offer_note: '', confidence: .96 } },
  { label: 'Ground coffee', bbox: [700, 75, 960, 475], product_bbox: [748, 95, 918, 365], details: { name: 'Ground coffee · classic', brand: 'Morning', size: '250 g', price: 2.79, currency: 'EUR', unit_price: 11.16, unit_basis: 'kg', offer_note: 'Reduced from €3.49. Check promotion conditions.', confidence: .85 } },
  { label: 'Penne pasta', bbox: [40, 540, 300, 965], product_bbox: [75, 557, 265, 850], details: { name: 'Penne rigate', brand: 'Table', size: '500 g', price: .89, currency: 'EUR', unit_price: 1.78, unit_basis: 'kg', offer_note: '', confidence: .97 } },
  { label: 'Tomato sauce', bbox: [370, 540, 630, 965], product_bbox: [426, 557, 574, 850], details: { name: 'Tomato sauce · basil', brand: 'Garden', size: '350 g', price: 1.29, currency: 'EUR', unit_price: 3.69, unit_basis: 'kg', offer_note: '', confidence: .94 } },
  { label: 'Olive oil', bbox: [700, 540, 960, 965], product_bbox: [767, 557, 898, 850], details: { name: 'Extra virgin olive oil', brand: 'Vale', size: '750 ml', price: 5.49, currency: 'EUR', unit_price: 7.32, unit_basis: 'L', offer_note: '', confidence: .95 } }
];
function demoOffer(index) {
  const product=DEMO_PRODUCTS[index], y=index<3?416:927;
  const label_bbox=[product.bbox[0]+5,y/1050*1000,product.bbox[2]-5,(y+81)/1050*1000];
  return {...product,...normalizePairedDetection({...product,label_bbox}),label_bbox};
}
function makeSample() {
  const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 1050;
  const ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  ctx.fillStyle = '#e7e8dd'; ctx.fillRect(0, 0, w, h);
  const gradient = ctx.createLinearGradient(0, 0, w, h); gradient.addColorStop(0, '#f1f1e6'); gradient.addColorStop(1, '#d7dacf'); ctx.fillStyle = gradient; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#6d7560'; ctx.font = '18px sans-serif'; ctx.fillText('SHELF SAMPLE · ILLUSTRATED TEST IMAGE', 48, 40);
  for (let row = 0; row < 2; row++) { ctx.fillStyle = '#b3b7a7'; ctx.fillRect(0, row === 0 ? 515 : 1026, w, 20); ctx.fillStyle = '#d8dcce'; ctx.fillRect(0, row === 0 ? 397 : 910, w, 112); }
  const colors = ['#356d75', '#cca970', '#715747', '#d2af56', '#ba593b', '#657544'];
  DEMO_PRODUCTS.forEach((p, index) => {
    const b = p.product_bbox.map((v, i) => v / 1000 * (i % 2 ? h : w)), pw = b[2] - b[0], ph = b[3] - b[1];
    ctx.shadowColor = '#35402c30'; ctx.shadowBlur = 13; ctx.shadowOffsetX = 6; ctx.shadowOffsetY = 4;
    ctx.fillStyle = colors[index]; ctx.beginPath(); ctx.roundRect(b[0], b[1], pw, ph, index === 4 || index === 5 ? 24 : 5); ctx.fill(); ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#ffffff18'; ctx.fillRect(b[0] + 8, b[1] + 8, pw * .17, ph - 16);
    ctx.fillStyle = '#f8f6e8'; ctx.fillRect(b[0] + 10, b[1] + ph * .32, pw - 20, ph * .44);
    ctx.fillStyle = '#faf9ed'; ctx.font = 'bold 17px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(p.details.brand.toUpperCase(), b[0] + pw / 2, b[1] + 35);
    ctx.fillStyle = colors[index]; ctx.font = 'bold 22px sans-serif';
    const words = [['WHOLE', 'MILK'], ['OAT', 'DRINK'], ['GROUND', 'COFFEE'], ['PENNE', 'RIGATE'], ['TOMATO', 'BASIL'], ['OLIVE', 'OIL']][index];
    ctx.fillText(words[0], b[0] + pw / 2, b[1] + ph * .48); ctx.fillText(words[1], b[0] + pw / 2, b[1] + ph * .59);
    ctx.fillStyle = '#f8f6e8'; ctx.font = '18px sans-serif'; ctx.fillText(p.details.size, b[0] + pw / 2, b[3] - 20);
    const bx = p.bbox[0] / 1000 * w + 6, by = index < 3 ? 416 : 927, bw = (p.bbox[2] - p.bbox[0]) / 1000 * w - 12;
    ctx.fillStyle = index === 2 ? '#efe1a3' : '#fefdf4'; ctx.fillRect(bx, by, bw, 81); ctx.textAlign = 'left'; ctx.fillStyle = '#414537'; ctx.font = '15px sans-serif'; ctx.fillText(p.label.toUpperCase(), bx + 12, by + 21);
    ctx.font = 'bold 32px sans-serif'; ctx.fillText('€' + p.details.price.toFixed(2).replace('.', ','), bx + 12, by + 57);
    ctx.font = '12px sans-serif'; ctx.fillText(`€${p.details.unit_price.toFixed(2).replace('.', ',')} / ${p.details.unit_basis}`, bx + bw - 99, by + 56);
    if (index === 2) { ctx.font = '12px sans-serif'; ctx.fillText('WAS €3,49', bx + 12, by + 73); }
  });
  return canvas.toDataURL('image/jpeg', .95);
}

$('photos-tab').onclick = () => setView('photos');
$('close-comparison').onclick = () => $('comparison-dialog').close();
$('open-query-catalog').onclick = () => { $('comparison-dialog').close(); setView('photos'); };
$('comparison-dialog').onclose = () => { comparison = null; };
$('capture-tab').onclick = () => {
  const c = activeCapture();
  if (c?.purpose === 'catalog') { const query = state.captures.findLast(capture => capture.purpose === 'query'); if (query) { setView('capture'); activate(query); } else queryPhoto(c.id); }
  else setView('capture');
};
$('saved-tab').onclick = () => setView('saved'); $('back-capture').onclick = () => $('capture-tab').click();
for (const id of ['choose-photo', 'upload-top']) $(id).onclick = () => { state.pendingCamera = false; if (!selectedLocationId()) showLocationPicker(null, true); else $('file-input').click(); };
$('file-input').onchange = event => handleFiles(event.target.files);
$('camera-input').onchange = event => handleFiles(event.target.files);
$('take-photo').onclick = () => { if (!selectedLocationId()) { state.pendingCamera = true; showLocationPicker(null, true); } else $('camera-input').click(); };
$('submit-query').onclick = submitQuery; $('draw-query').onclick = () => startDrawing();
$('catalog-add').onclick = () => { state.pendingCamera = false; if (!selectedLocationId()) showLocationPicker(null, true); else $('file-input').click(); };
$('catalog-sample').onclick = () => $('try-sample').click();
$('catalog-selected').onclick = () => queueCatalogPhotos([...catalogSelection]);
$('catalog-pending').onclick = () => { for (const scan of pendingCatalog(state.scans)) if (!catalogQueue.includes(scan.id) && scan.id !== catalogRunning) catalogQueue.push(scan.id); catalogPaused = false; void runCatalogQueue(); };
$('pause-catalog').onclick = pauseCatalog;
$('empty-photo').addEventListener('dragover', event => { event.preventDefault(); });
$('empty-photo').addEventListener('drop', event => { event.preventDefault(); handleFiles(event.dataTransfer.files); });
$('try-sample').onclick = async () => { try { await makeCapture(makeSample(), 'Illustrated shelf · sample', 'shelf-sample-v1', true, { locationId: selectedLocationId(), purpose: 'query', activate: state.view !== 'photos' }); } catch { toast('Browser storage is unavailable. Enable storage and reload.'); } };
$('analyze-photo').onclick = () => { const c = activeCapture(); if (c) { setView('photos'); queueCatalogPhotos([c.hash]); } };
$('stop-scan').onclick = () => { const c = activeCapture(); if (c) stopCapture(c); };
$('add-crop').onclick = () => startDrawing();
$('toggle-options').onclick = () => { const expanded = $('photo-options').hidden; $('photo-options').hidden = !expanded; $('toggle-options').setAttribute('aria-expanded', String(expanded)); };
$('toggle-photo').onclick = () => showPhoto(!$('photo-content').classList.contains('expanded'));
$('store-picker').onclick = () => showLocationPicker();
$('nearby-store').onclick = () => useNearby();
$('location-search').oninput = renderLocationResults;
$('close-location').onclick = () => { state.pendingCamera = false; state.pendingUpload = false; $('location-dialog').close(); };
$('location-dialog').onclose = () => { state.pendingUpload = false; state.pendingCamera = false; };
$('custom-location-form').onsubmit = async event => {
  event.preventDefault(); const name = $('custom-location-name').value.trim(), address = $('custom-location-address').value.trim();
  if (!name || !address) return;
  const location = { id: newId(), name, address, custom: true };
  try {
    await write(() => putRecords(state.db, { locations: [location] })); state.locations.push(location);
    const upload = state.pendingUpload, camera = state.pendingCamera; await assignLocation(location.id, state.pickerBatchId, 'manual', $('apply-batch').checked ? null : state.pickerPhotoId); $('location-dialog').close(); $('custom-location-form').reset(); if (upload) { state.pendingCamera = false; $(camera ? 'camera-input' : 'file-input').click(); }
  } catch { toast('Could not save this location. Try again.'); }
};
$('rescan-photo').onclick = () => { const c = activeCapture(); if (c) rescanOriginal(c.id); };
$('approve-all').onclick = async () => { const c = activeCapture(); if (!c) return; for (const item of c.items) if (item.status === 'ready' && !item.approved && !item.rejected && !state.edits.has(item.id)) await approveItem(c, item); };
$('export-items').onclick = () => {
  const data = { version: 2, locations: state.locations, scans: state.scans.map(({ items, ...scan }) => scan), exportedAt: new Date().toISOString(), model: MODEL, note: 'User-approved photo observations. Prices are historical, not live offers. Demo entries are explicitly marked.', items: state.approved };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = node('a'); a.href = url; a.download = `shelf-approved-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
};

try {
  state.db = await openLibrary();
  [state.approved, state.scans, state.photos, state.locations] = await Promise.all(['approved', 'scans', 'photos', 'locations'].map(store => dbRequest(store, 'getAll')));
  const custom = state.locations.filter(l => !LOCATIONS.some(seed => seed.id === l.id));
  state.locations = [...LOCATIONS, ...custom];
} catch (error) { toast(error.message || 'Browser storage is unavailable. Photos cannot be preserved.'); }
renderSaved(); renderPhotos(); renderLocation();
// Only use an existing permission automatically; the explicit button handles first-time consent.
try { const permission = await navigator.permissions?.query({ name: 'geolocation' }); if (permission?.state === 'granted') useNearby(true); } catch { /* manual picker remains available */ }
await checkConnection();
