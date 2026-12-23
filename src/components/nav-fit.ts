/**
 * How many of the header's navigation items fit inline, in order (#697). All of them when they fit together;
 * otherwise as many as fit beside the "More" button, which needs room too. `gap` is the space between
 * neighbours.
 */
export function fitNavItems(itemWidths: number[], moreWidth: number, available: number, gap: number): number {
  const all = itemWidths.reduce((sum, width) => sum + width, 0) + gap * Math.max(itemWidths.length - 1, 0);
  if (all <= available) return itemWidths.length;
  let used = moreWidth;
  let count = 0;
  for (const width of itemWidths) {
    used += gap + width;
    if (used > available) break;
    count += 1;
  }
  return count;
}
