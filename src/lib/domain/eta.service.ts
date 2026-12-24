
export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface EtaInput {
  restaurantLocation: Coordinates;
  deliveryLocation: Coordinates;
  preparationMinutes: number;
}

export interface EtaResult {
  distanceKm: number;
  preparationMinutes: number;
  travelMinutes: number;
  handoffBufferMinutes: number;
  totalEtaMinutes: number;
  estimatedDeliveryAt: string;
}

const DEFAULT_SPEED_KMH = 25;
const HANDOFF_BUFFER_MINUTES = 5;
const EARTH_RADIUS_KM = 6371;

function validateCoordinates(
  location: Coordinates,
  fieldName: string
): void {
  if (
    !Number.isFinite(location.latitude) ||
    !Number.isFinite(location.longitude) ||
    location.latitude < -90 ||
    location.latitude > 90 ||
    location.longitude < -180 ||
    location.longitude > 180
  ) {
    throw new Error(`Invalid coordinates: ${fieldName}`);
  }
}

/**
 * Calculate geographical distance using the Haversine formula.
 */
export function calculateDistanceKm(
  origin: Coordinates,
  destination: Coordinates
): number {
  validateCoordinates(origin, "origin");
  validateCoordinates(destination, "destination");

  const toRadians = (degrees: number) =>
    (degrees * Math.PI) / 180;

  const lat1 = toRadians(origin.latitude);
  const lat2 = toRadians(destination.latitude);

  const deltaLat = toRadians(
    destination.latitude - origin.latitude
  );

  const deltaLon = toRadians(
    destination.longitude - origin.longitude
  );

  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) *
      Math.cos(lat2) *
      Math.sin(deltaLon / 2) ** 2;

  const centralAngle =
    2 * Math.atan2(
      Math.sqrt(a),
      Math.sqrt(1 - a)
    );

  return EARTH_RADIUS_KM * centralAngle;
}

/**
 * Estimate delivery time using:
 * preparation time + distance-based travel time + handoff buffer.
 *
 * This is an estimate, not a live traffic prediction.
 */
export function calculateDeliveryEta(
  input: EtaInput
): EtaResult {
  const {
    restaurantLocation,
    deliveryLocation,
    preparationMinutes,
  } = input;

  if (
    !Number.isFinite(preparationMinutes) ||
    preparationMinutes < 0
  ) {
    throw new Error("Invalid preparation time.");
  }

  const distanceKm = calculateDistanceKm(
    restaurantLocation,
    deliveryLocation
  );

  const travelMinutes = Math.ceil(
    (distanceKm / DEFAULT_SPEED_KMH) * 60
  );

  const totalEtaMinutes =
    preparationMinutes +
    travelMinutes +
    HANDOFF_BUFFER_MINUTES;

  const estimatedDeliveryAt = new Date(
    Date.now() + totalEtaMinutes * 60 * 1000
  ).toISOString();

  return {
    distanceKm: Number(distanceKm.toFixed(2)),
    preparationMinutes,
    travelMinutes,
    handoffBufferMinutes: HANDOFF_BUFFER_MINUTES,
    totalEtaMinutes,
    estimatedDeliveryAt,
  };
}
