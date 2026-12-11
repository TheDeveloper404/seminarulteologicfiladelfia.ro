// Cate taburi incap in bara de jos pe telefon (inclusiv „Mai mult").
export const BOTTOM_NAV_MAX_TABS = 5;

// Daca toate sectiunile incap, apar toate ca taburi. Altfel primele (max - 1) raman taburi,
// iar restul merg in panoul „Mai mult" (care ocupa ultimul loc din bara).
export function splitBottomNav<T>(items: T[], max = BOTTOM_NAV_MAX_TABS) {
  if (items.length <= max) return { tabs: items, overflow: [] as T[] };
  return { tabs: items.slice(0, max - 1), overflow: items.slice(max - 1) };
}
