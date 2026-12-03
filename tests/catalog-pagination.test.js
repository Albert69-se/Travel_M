import test from 'node:test';
import assert from 'node:assert/strict';
import { photosFirst, paginate, pageNumbers } from '../public/catalog/catalog-pagination.mjs';

test('photos come first without changing order inside either group', () => {
  const places = ['a', 'b', 'c', 'd'].map(id => ({ id }));
  assert.deepEqual(photosFirst(places, { b: {}, d: {} }).map(p => p.id), ['b', 'd', 'a', 'c']);
  assert.equal(places[0].id, 'a');
});

test('pagination bounds pages and returns only the requested slice', () => {
  const places = Array.from({ length: 50 }, (_, i) => i + 1);
  assert.deepEqual(paginate(places, 2, 24).items, places.slice(24, 48));
  assert.deepEqual(paginate(places, 9, 24), { page: 3, pages: 3, start: 48, end: 50, items: [49, 50] });
  assert.deepEqual(paginate([], 1, 24), { page: 1, pages: 0, start: 0, end: 0, items: [] });
  assert.deepEqual(pageNumbers(5, 10), [1, null, 3, 4, 5, 6, 7, null, 10]);
});
