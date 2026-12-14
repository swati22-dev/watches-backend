/** Money on the wire (api-design.md §1): a decimal string and an ISO currency, never a float. */
export interface Money {
  amount: string;
  currency: string;
}

const DECIMAL = /^(-?)(\d+)(?:\.(\d{1,2}))?$/;

function toCents(amount: string): bigint {
  const m = DECIMAL.exec(amount.trim());
  if (!m) throw new Error(`Not a money amount: ${amount}`);
  const cents = BigInt(m[2]) * 100n + BigInt((m[3] ?? '').padEnd(2, '0'));
  return m[1] ? -cents : cents;
}

function fromCents(cents: bigint): string {
  const sign = cents < 0n ? '-' : '';
  const abs = cents < 0n ? -cents : cents;
  return `${sign}${abs / 100n}.${(abs % 100n).toString().padStart(2, '0')}`;
}

/** Normalises a numeric(10,2) string from Postgres (or "5", "5.5") to two decimals. */
export function amount(value: string | number): string {
  return fromCents(toCents(String(value)));
}

export function money(value: string | number, currency: string): Money {
  return { amount: amount(value), currency };
}

/** Exact decimal addition (integer cents), so 0.10 + 0.20 is 0.30. */
export function addAmounts(...values: string[]): string {
  return fromCents(values.reduce((sum, v) => sum + toCents(v), 0n));
}

/** True for a non-negative amount with at most two decimals, e.g. "1800" or "1799.99". */
export function isAmount(value: string): boolean {
  return /^\d{1,8}(\.\d{1,2})?$/.test(value);
}
