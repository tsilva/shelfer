import { visiblePairs } from './core.js?v=11';

export function latestCatalog(photoId, scans) {
  return scans.filter(s => s.photoId === photoId && (s.purpose === 'catalog' || !s.purpose && s.completed)).sort((a, b) => b.scannedAt.localeCompare(a.scannedAt))[0] || null;
}

export function pendingCatalog(scans) {
  return scans.filter(s => s.purpose === 'catalog' && ['queued', 'running', 'paused'].includes(s.catalogStatus)).sort((a, b) => a.scannedAt.localeCompare(b.scannedAt));
}

export function catalogOutcome(capture, approved) {
  if (capture.stopped) return 'paused';
  if (capture.error) return 'failed';
  const pairs = visiblePairs(capture.items);
  if (!pairs.length) return 'empty';
  return pairs.every(i => approved.some(r => r.id === i.id)) ? 'complete' : 'review';
}

export function catalogLabel(scan, runningId = null) {
  if (!scan) return 'Not cataloged · process now or later';
  if (scan.id === runningId) return 'Cataloging in background…';
  return { queued: 'Queued · ready to resume', running: 'Interrupted · ready to resume', paused: 'Paused · ready to resume', failed: 'Could not finish · retry', empty: 'No verified pairs found', complete: 'Cataloged · observations saved', review: 'Extraction ready · review and Save' }[scan.catalogStatus] || 'Extraction ready · review and Save';
}
