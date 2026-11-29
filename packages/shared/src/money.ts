/** Money helpers. All amounts are KES with at most 2 decimals. */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const formatKES = (n: number | string) =>
  new Intl.NumberFormat("en-KE", { style: "currency", currency: "KES", maximumFractionDigits: 0 }).format(Number(n));
