import type { ShippingMethod } from "./constants";
import { round2 } from "./money";

export interface ShippingZone {
  id: string;
  name: string;
  country: string;           // ISO-2, or "*" for rest of world
  counties: string[];        // empty = whole country
  active: boolean;
  codAvailable: boolean;
}
export interface ShippingRate {
  id: string;
  zoneId: string;
  method: ShippingMethod;
  label: string;
  fee: number;
  freeThreshold: number | null;
  estimatedDays: string | null;
  active: boolean;
}
export interface Destination { country: string; county?: string | null }

export function findZone(zones: ShippingZone[], dest: Destination): ShippingZone | undefined {
  const active = zones.filter((z) => z.active);
  const country = dest.country.toUpperCase();
  const county = dest.county?.toLowerCase();
  const countyMatch = active.find(
    (z) => z.country.toUpperCase() === country && z.counties.length > 0 && county && z.counties.some((c) => c.toLowerCase() === county),
  );
  if (countyMatch) return countyMatch;
  const countryMatch = active.find((z) => z.country.toUpperCase() === country && z.counties.length === 0);
  if (countryMatch) return countryMatch;
  return active.find((z) => z.country === "*");
}

export interface ShippingOption extends ShippingRate { finalFee: number; zone: ShippingZone }

export function quoteShipping(
  zones: ShippingZone[], rates: ShippingRate[], dest: Destination, subtotal: number,
  globalFreeThreshold: number | null,
): ShippingOption[] {
  const zone = findZone(zones, dest);
  if (!zone) return [];
  return rates
    .filter((r) => r.active && r.zoneId === zone.id)
    .map((r) => {
      const threshold = r.freeThreshold ?? (r.method === "standard" ? globalFreeThreshold : null);
      const free = r.method !== "pickup" && threshold != null && subtotal >= threshold;
      return { ...r, zone, finalFee: free ? 0 : round2(r.fee) };
    });
}
