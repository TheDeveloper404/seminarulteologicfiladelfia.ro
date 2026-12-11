// „1 poză”, „5 poze”, „25 de poze”: în română, „de” apare când ultimele două cifre sunt 00 sau ≥ 20
// (101 poze, dar 120 de poze).
export function formatPhotoCount(count: number): string {
  if (count === 1) return "1 poză";
  const lastTwo = count % 100;
  const needsDe = count >= 20 && (lastTwo === 0 || lastTwo >= 20);
  return needsDe ? `${count} de poze` : `${count} poze`;
}
