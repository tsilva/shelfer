// Curated Espinho municipality catalogue, checked 2026-10-15. No runtime retailer search.
const common = { municipality: 'Espinho', district: 'Aveiro', country: 'PT', checkedAt: '2026-10-15' };
export const LOCATIONS = [
  { id: 'pt-espinho-continente-22', chain: 'Continente', name: 'Continente Bom Dia Espinho', address: 'Rua 22, 1452 · 4500-268 Espinho', latitude: 41.00045198, longitude: -8.63937925, source: 'https://voltaportugal.continente.pt/lojas/continente-bom-dia-espinho' },
  { id: 'pt-espinho-lidl-43', chain: 'Lidl', name: 'Lidl Espinho', address: 'Rua 43, 582 · 4500-815 Espinho', latitude: 40.99977, longitude: -8.63907, source: 'https://www.lidl.pt/s/pt-PT/pesquisa-de-loja/espinho/rua-43-582/' },
  { id: 'pt-espinho-pingo-doce-21', chain: 'Pingo Doce', name: 'Pingo Doce · Rua 21', address: 'Rua 21, 196 · 4500-267 Espinho', latitude: 41.00801, longitude: -8.64351, source: 'https://www.pingodoce.pt/lojas/espinho-rua-21/' },
  { id: 'pt-espinho-pingo-doce-fosforeira', chain: 'Pingo Doce', name: 'Pingo Doce · Fosforeira', address: 'Rua 20, 1286 · 4500-322 Espinho', latitude: 41.0018557, longitude: -8.6405711, source: 'https://www.pingodoce.pt/lojas/espinho-fosforeira/' },
  { id: 'pt-espinho-mercadona-19', chain: 'Mercadona', name: 'Mercadona Espinho', address: 'Rua 19, 1966 · 4500-400 Espinho', latitude: 41.0077225, longitude: -8.6224266, source: 'https://www.noticiasdeaveiro.pt/wp-content/uploads/2021/07/Comunicado_Mercadona-abre-hoje-o-supermercado-de-Espinho.pdf', coordinateSource: 'https://www.openstreetmap.org/way/1029024633', coordinateAttribution: '© OpenStreetMap contributors (ODbL)' },
  { id: 'pt-espinho-auchan-23', chain: 'Auchan', name: 'My Auchan 23 · Espinho', address: 'Rua 23, 29 · 4500-803 Espinho', latitude: 41.00731, longitude: -8.64272, source: 'https://www.auchan.pt/on/demandware.store/Sites-AuchanPT-Site/pt_PT/Stores-IncludeInfo?StoreID=A74' }
].map(location => ({ ...common, ...location, coordinateSource: location.coordinateSource || location.source }));

export function validPosition(p) {
  return p && Number.isFinite(p.latitude) && Math.abs(p.latitude) <= 90 && Number.isFinite(p.longitude) && Math.abs(p.longitude) <= 180;
}
export function distanceMeters(a, b) {
  if (!validPosition(a) || !validPosition(b)) return Infinity;
  const rad = n => n * Math.PI / 180;
  const h = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function nearbyLocations(position, locations = LOCATIONS) {
  return locations.filter(validPosition).map(location => ({ location, distance: distanceMeters(position, location) })).sort((a, b) => a.distance - b.distance);
}
export function proximityChoice(position, locations = LOCATIONS) {
  const ranked = nearbyLocations(position, locations), nearest = ranked[0];
  const accuracy = position?.accuracy;
  // Nearby branches can be <100m apart. Never silently assign an ambiguous GPS fix.
  const automatic = Boolean(nearest && Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= 100 && nearest.distance <= 250 && (!ranked[1] || ranked[1].distance - nearest.distance > Math.max(30, accuracy * 2)));
  return { ranked, automatic, nearest: nearest || null };
}
export function canApplyProximity(startRevision, currentRevision, startScope, currentScope) {
  return startRevision === currentRevision && startScope === currentScope;
}
