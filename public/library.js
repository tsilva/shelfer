import { visiblePairs } from './core.js?v=11';
export const DB_VERSION = 2;
export function scanSnapshot(capture, pipelineVersion) {
  return {
    id: capture.id, photoId: capture.hash, batchId: capture.batchId, locationId: capture.locationId || null,
    locationMethod: capture.locationMethod || 'manual', pipelineVersion, name: capture.name,
    capturedAt: capture.capturedAt, scannedAt: capture.scannedAt, demo: capture.demo,
    purpose: capture.purpose || 'query', catalogStatus: capture.catalogStatus || null,
    fallbackUsed: Boolean(capture.fallbackUsed), detectionAttempts: capture.detectionAttempts || [],
    completed: visiblePairs(capture.items).length > 0 && !capture.detecting && !capture.stopped && !capture.error && !capture.items.some(i => i.status === 'queued' || i.status === 'processing'),
    items: visiblePairs(capture.items).map(({ controller, suggestion, error, ...item }) => ({ ...item, status: 'ready', error: error || '' }))
  };
}
export function retagBatch(scans, approved, batchId, location, method = 'manual', photoId = null) {
  const ids = new Set(scans.filter(s => s.batchId === batchId && (!photoId || s.photoId === photoId)).map(s => s.id));
  return {
    scans: scans.filter(s => ids.has(s.id)).map(s => ({ ...s, locationId: location.id, locationMethod: method })),
    approved: approved.filter(r => ids.has(r.scanId)).map(r => ({ ...r, locationId: location.id, location: location.name }))
  };
}
// Version 1 retained a resized preview only. Never mislabel it as the original file.
export function migrateLegacy(captures, approved) {
  const photos = new Map(), scans = [], locations = new Map();
  for (const c of captures) {
    const photoId = c.sourceHash || c.hash.replace(/\|v\d+$/, '');
    const locationId = c.location ? `legacy:${encodeURIComponent(c.location)}` : null;
    if (locationId) locations.set(locationId, { id: locationId, name: c.location, address: 'Imported location', custom: true });
    if (!photos.has(photoId)) photos.set(photoId, { id: photoId, name: c.name, source: c.source, original: null, addedAt: c.capturedAt, demo: Boolean(c.demo) });
    scans.push({ ...c, id: `legacy:${c.hash}`, photoId, batchId: `legacy:${photoId}`, locationId, locationMethod: 'imported', pipelineVersion: Number(c.hash.match(/\|v(\d+)$/)?.[1] || 0), scannedAt: c.capturedAt, source: undefined, hash: undefined });
  }
  const records = approved.map(record => {
    const scan = scans.find(s => s.photoId === record.photoHash && s.items?.some(i => i.id === record.id)) || scans.find(s => s.photoId === record.photoHash);
    return scan ? { ...record, scanId: scan.id, photoId: scan.photoId, locationId: scan.locationId } : record;
  });
  return { photos: [...photos.values()], scans, locations: [...locations.values()], approved: records };
}
export function openLibrary(name = 'shelf-photo-review') {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, DB_VERSION);
    request.onupgradeneeded = event => {
      const db = request.result, tx = request.transaction;
      if (event.oldVersion < 1) { db.createObjectStore('approved', { keyPath: 'id' }); db.createObjectStore('captures', { keyPath: 'hash' }); }
      for (const [name, key] of [['photos', 'id'], ['scans', 'id'], ['locations', 'id']]) db.createObjectStore(name, { keyPath: key });
      const old = tx.objectStore('captures').getAll();
      old.onsuccess = () => {
        const approved = tx.objectStore('approved').getAll();
        approved.onsuccess = () => {
          const data = migrateLegacy(old.result, approved.result);
          for (const store of ['photos', 'scans', 'locations', 'approved']) for (const record of data[store]) tx.objectStore(store).put(record);
        };
      };
    };
    request.onsuccess = () => { request.result.onversionchange = () => request.result.close(); resolve(request.result); };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Close older Shelfer tabs and reload to update photo storage.'));
  });
}
export function putRecords(db, stores) {
  if (!db) return Promise.reject(new Error('Browser storage is unavailable.'));
  return new Promise((resolve, reject) => {
    const tx = db.transaction(Object.keys(stores), 'readwrite');
    try { for (const [name, records] of Object.entries(stores)) for (const record of records) tx.objectStore(name).put(record); }
    catch (error) { tx.abort(); reject(error); return; }
    tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error('Storage interrupted.'));
  });
}
