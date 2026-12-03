/** Keep original catalog order within each group. */
export function photosFirst(places, photos) {
  return [...places].sort((a, b) => Number(Boolean(photos[b.id])) - Number(Boolean(photos[a.id])));
}

export function paginate(places, page, pageSize) {
  const pages = Math.ceil(places.length / pageSize);
  const current = Math.max(1, Math.min(page, pages || 1));
  const start = (current - 1) * pageSize;
  const end = Math.min(start + pageSize, places.length);
  return { page: current, pages, start, end, items: places.slice(start, end) };
}

export function pageNumbers(current, pages, radius = 2) {
  const selected = new Set([1, pages]);
  for (let n = current - radius; n <= current + radius; n++) selected.add(n);
  const numbers = [...selected].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
  return numbers.flatMap((number, i) => i && number - numbers[i - 1] > 1 ? [null, number] : [number]);
}
