const NUMBER_PATTERN = /^(\d+(\.\d*)?|\.\d+)$/;

/** '3,5' → 3.5, '' → null, 'abc' → NaN. */
export function parseNumber(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (normalized === '') {
    return null;
  }
  return NUMBER_PATTERN.test(normalized) ? Number(normalized) : Number.NaN;
}

/** 3.456 → '3,46': округлення до 0,01 і десяткова кома. */
export function formatNumber(value: number): string {
  return String(Math.round(value * 100) / 100).replace('.', ',');
}
