import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupMapPlaces, categoryStyle } from '../public/catalog/catalog-map-model.mjs';
import { pageNumbers } from '../public/catalog/catalog-pagination.mjs';

const places = ['chiang-mai', 'chiang-rai'].flatMap(region => JSON.parse(readFileSync(new URL(`../public/data/${region}-curated.json`, import.meta.url))).places);

test('map grouping represents all 200 catalog places exactly once at regional, town and street zoom', () => {
  for (const zoom of [5, 8, 12, 15, 19]) {
    const groups = groupMapPlaces(places, zoom);
    assert.deepEqual(groups.flatMap(g => g.places.map(p => p.id)).sort(), places.map(p => p.id).sort());
    assert.ok(groups.every(g => Number.isFinite(g.latitude) && Number.isFinite(g.longitude)));
    if (zoom === 8) assert.ok(groups.length < 40, 'regional view is readable');
  }
  assert.ok(groupMapPlaces(places, 15).length > groupMapPlaces(places, 8).length, 'zoom reveals individual destinations');
});

test('overlapping coordinates remain selectable as one group at maximum zoom, while invalid positions are excluded', () => {
  const records = [
    { id: 'a', name: 'A', latitude: 18.8, longitude: 99 },
    { id: 'b', name: 'B', latitude: 18.8, longitude: 99 },
    { id: 'invalid', name: 'Invalid', latitude: NaN, longitude: 99 },
  ];
  assert.deepEqual(groupMapPlaces(records, 21).map(g => g.places.map(p => p.id)), [['a', 'b']]);
  assert.deepEqual(groupMapPlaces([], 8), []);
  assert.equal(new Set(['Culture', 'Nature', 'Food'].map(c => categoryStyle(c).color)).size, 3);
});

test('phone pagination keeps both ends and nearby pages in a compact window', () => {
  assert.deepEqual(pageNumbers(5, 9, 1), [1, null, 4, 5, 6, null, 9]);
  assert.deepEqual(pageNumbers(1, 9, 1), [1, 2, null, 9]);
});
