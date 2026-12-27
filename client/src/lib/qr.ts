export function extractDriverCodeFromQr(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const url = new URL(trimmed);
      const fromQuery =
        url.searchParams.get('driver') || url.searchParams.get('driverCode');
      if (fromQuery) {
        return fromQuery.trim().replace(/^(?:TP|LK)-/i, '').replace(/\s+/g, '');
      }
      const hashParts = url.hash.split('?');
      if (hashParts[1]) {
        const hp = new URLSearchParams(hashParts[1]);
        const fromHash = hp.get('driver') || hp.get('driverCode');
        if (fromHash) {
          return fromHash.trim().replace(/^(?:TP|LK)-/i, '').replace(/\s+/g, '');
        }
      }
    }
  } catch {
    // Not a URL; treat as driver code string
  }
  return trimmed.replace(/^(?:TP|LK)-/i, '').replace(/\s+/g, '');
}
