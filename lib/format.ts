const numberFormat = new Intl.NumberFormat("ar-SA", { maximumFractionDigits: 2 });
const wholeFormat = new Intl.NumberFormat("ar-SA", { maximumFractionDigits: 0 });

export const formatNumber = (value: number) => numberFormat.format(value);

export const formatWhole = (value: number) => wholeFormat.format(value);

export const formatMoney = (value: number) =>
  `${numberFormat.format(value)} ليرة`;

/** "٣ قطع" but "١٢ قطعة", as Arabic counts. */
export function formatPieces(value: number): string {
  const count = Math.abs(value) % 100;
  return `${formatWhole(value)} ${count >= 3 && count <= 10 ? "قطع" : "قطعة"}`;
}

export const formatDollars = (value: number) => `${numberFormat.format(value)} دولار`;

/** "٣ أكياس" but "١٢ كيساً". */
export function formatPacks(value: number): string {
  const count = Math.abs(value) % 100;
  const word = count >= 3 && count <= 10 ? "أكياس" : count >= 11 ? "كيساً" : "كيس";
  return `${formatWhole(value)} ${word}`;
}

export const formatPercent = (value: number) => `${wholeFormat.format(value)}٪`;

/** Reads what people type: Arabic or Latin digits, with or without separators. */
export function parseNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return NaN;
  const latin = value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".")
    .replace(/[\s,،٬]/g, "");
  return latin === "" ? NaN : Number(latin);
}
