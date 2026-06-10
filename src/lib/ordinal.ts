/**
 * Format a positive integer as an uppercase English ordinal.
 * 1 -> "1ST", 2 -> "2ND", 3 -> "3RD", 4 -> "4TH", 11 -> "11TH", 21 -> "21ST".
 */
export function toOrdinal(n: number): string {
  const num = Math.max(1, Math.trunc(n));
  const tens = num % 100;
  const suffix =
    tens >= 11 && tens <= 13
      ? "TH"
      : (["TH", "ST", "ND", "RD"][num % 10] ?? "TH");
  return `${num}${suffix}`;
}
