// Which pages of a report lie open together. "two" is the open book: the cover alone on the right, then pages in pairs.
// Otherwise one page at a time. An opening is [left page, right page], with null where there is no page.
export const lastSpread = (total, two) => (two ? Math.floor(total / 2) : total - 1);

export function pagesAt(index, total, two) {
  if (!two) return [null, index + 1];
  if (index === 0) return [null, 1];
  return [index * 2, index * 2 + 1 <= total ? index * 2 + 1 : null];
}

export function spreadOf(page, total, two) {
  const held = Math.min(total, Math.max(1, Math.round(page) || 1));
  return two ? Math.floor(held / 2) : held - 1;
}
