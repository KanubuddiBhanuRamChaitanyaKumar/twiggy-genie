import { calculateDeliveryEta, type Coordinates } from "@/lib/domain/eta.service";

export interface EtaDeliveryAddress {
  id: string;
  label: string | null;
  city: string;
  latitude: number;
  longitude: number;
  isDefault: boolean;
}

export interface EtaEvaluationResult {
  status: "ok" | "missing_address" | "city_mismatch" | "invalid_coordinates";
  etaMinutes: number | null;
  distanceKm: number | null;
  travelMinutes: number | null;
  preparationMinutes: number | null;
  handoffBufferMinutes: number | null;
  withinLimit: boolean | null;
  reason: string | null;
}

/**
 * Extracts an explicit maximum delivery ETA constraint (in minutes) from a
 * natural-language ordering request (e.g., "within 30 minutes", "under 25 mins",
 * "arriving in 30 min"). Returns null when no strict ETA limit is requested.
 */
export function parseMaxEtaMinutes(text: string): number | null {
  if (!text) return null;
  const match =
    text.match(
      /\b(?:within|under|below|in less than|max(?:imum)?|arriving (?:in|within)|deliver(?:ed|y)? (?:in|within)|ready in|in)\s+(\d{1,3})\s*(?:min|mins|minute|minutes)\b/i
    ) ??
    text.match(/\b(\d{1,3})\s*(?:min|mins|minute|minutes)\s*(?:or less|max)\b/i);

  if (!match) return null;
  const value = Number.parseInt(match[1], 10);
  if (!Number.isFinite(value) || value < 5 || value > 180) {
    return null;
  }
  return value;
}

function isValidCoords(coords: { latitude: number; longitude: number } | null | undefined): coords is Coordinates {
  return Boolean(
    coords &&
      Number.isFinite(coords.latitude) &&
      Number.isFinite(coords.longitude) &&
      coords.latitude >= -90 &&
      coords.latitude <= 90 &&
      coords.longitude >= -180 &&
      coords.longitude <= 180
  );
}

/**
 * Deterministically evaluates whether a restaurant/dish meets a strict delivery
 * ETA limit using the exact same Haversine + prep + 5-min handoff formula
 * (`calculateDeliveryEta`) used at checkout preview. Never fabricates ETAs.
 */
export function evaluateDeliveryEtaConstraint(params: {
  restaurantLocation: { latitude: number; longitude: number } | null | undefined;
  restaurantCity: string;
  preparationMinutes: number;
  deliveryAddress: EtaDeliveryAddress | null | undefined;
  maxEtaMinutes: number;
}): EtaEvaluationResult {
  const { restaurantLocation, restaurantCity, preparationMinutes, deliveryAddress, maxEtaMinutes } = params;

  if (!deliveryAddress) {
    return {
      status: "missing_address",
      etaMinutes: null,
      distanceKm: null,
      travelMinutes: null,
      preparationMinutes: Number.isFinite(preparationMinutes) ? preparationMinutes : null,
      handoffBufferMinutes: null,
      withinLimit: null,
      reason: "No valid delivery address is selected, so total delivery ETA cannot be computed yet.",
    };
  }

  if (
    restaurantCity.trim() &&
    deliveryAddress.city.trim() &&
    restaurantCity.trim().toLowerCase() !== deliveryAddress.city.trim().toLowerCase()
  ) {
    return {
      status: "city_mismatch",
      etaMinutes: null,
      distanceKm: null,
      travelMinutes: null,
      preparationMinutes: Number.isFinite(preparationMinutes) ? preparationMinutes : null,
      handoffBufferMinutes: null,
      withinLimit: false,
      reason: `Delivery address city (${deliveryAddress.city}) does not match restaurant city (${restaurantCity}).`,
    };
  }

  if (!isValidCoords(restaurantLocation) || !isValidCoords(deliveryAddress)) {
    return {
      status: "invalid_coordinates",
      etaMinutes: null,
      distanceKm: null,
      travelMinutes: null,
      preparationMinutes: Number.isFinite(preparationMinutes) ? preparationMinutes : null,
      handoffBufferMinutes: null,
      withinLimit: null,
      reason: "Valid restaurant and delivery coordinates are required to calculate ETA.",
    };
  }

  const eta = calculateDeliveryEta({
    restaurantLocation,
    deliveryLocation: {
      latitude: deliveryAddress.latitude,
      longitude: deliveryAddress.longitude,
    },
    preparationMinutes,
  });

  return {
    status: "ok",
    etaMinutes: eta.totalEtaMinutes,
    distanceKm: eta.distanceKm,
    travelMinutes: eta.travelMinutes,
    preparationMinutes: eta.preparationMinutes,
    handoffBufferMinutes: eta.handoffBufferMinutes,
    withinLimit: eta.totalEtaMinutes <= maxEtaMinutes,
    reason:
      eta.totalEtaMinutes <= maxEtaMinutes
        ? null
        : `Estimated ETA (${eta.totalEtaMinutes} min = ${eta.preparationMinutes} min prep + ${eta.travelMinutes} min travel + ${eta.handoffBufferMinutes} min handoff) exceeds ${maxEtaMinutes} min.`,
  };
}
