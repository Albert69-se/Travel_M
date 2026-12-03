/** Web Mercator grouping in screen-sized cells. Every place remains represented. */
export function groupMapPlaces(places, zoom = 8) {
  const scale = 256 * 2 ** Math.max(0, Math.min(21, zoom));
  const cell = zoom >= 12 ? 144 : 64;
  const groups = new Map();
  for (const place of places) {
    if (!Number.isFinite(place.latitude) || Math.abs(place.latitude) > 90 ||
        !Number.isFinite(place.longitude) || Math.abs(place.longitude) > 180) continue;
    const sin = Math.sin(Math.max(-85, Math.min(85, place.latitude)) * Math.PI / 180);
    const x = (place.longitude + 180) / 360 * scale;
    const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale;
    const key = `${Math.floor(x / cell)}:${Math.floor(y / cell)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ place, x, y });
  }
  const merged = [...groups.values()];
  const center = members => ({ x: members.reduce((n, p) => n + p.x, 0) / members.length, y: members.reduce((n, p) => n + p.y, 0) / members.length });
  const width = members => zoom >= 12 && members.length === 1 ? Math.min(160, 54 + members[0].place.name.length * 7) : 48;
  // Merge across cell boundaries too, so adjacent groups and name labels do not overlap.
  for (let i = 0; i < merged.length; i++) {
    let joined = false;
    for (let j = i + 1; j < merged.length; j++) {
      const a = center(merged[i]), b = center(merged[j]);
      if (Math.abs(a.x - b.x) < (width(merged[i]) + width(merged[j])) / 2 + 12 && Math.abs(a.y - b.y) < 56) {
        merged[i].push(...merged[j]); merged.splice(j, 1); joined = true; break;
      }
    }
    if (joined) i = -1;
  }
  return merged.map(members => ({
    places: members.map(p => p.place),
    latitude: members.reduce((sum, p) => sum + p.place.latitude, 0) / members.length,
    longitude: members.reduce((sum, p) => sum + p.place.longitude, 0) / members.length,
  }));
}

export const categoryStyle = category => ({
  Nature: { color: '#287354', icon: '♧', label: 'Nature' },
  Food: { color: '#995b1c', icon: '♨', label: 'Food & markets' },
  Culture: { color: '#6650a2', icon: '⌂', label: 'Culture' },
}[category] || { color: '#24674f', icon: '⌖', label: 'Place' });
