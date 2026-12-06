// Геодезический круг на сфере: метры → кольцо [долгота, широта].
export function circleCoordinates(
  center: [number, number],
  radiusMeters: number,
): [number, number][] {
  if (!Number.isFinite(radiusMeters) || radiusMeters <= 0)
    throw new Error('Радиус должен быть положительным');
  const rad = Math.PI / 180,
    distance = radiusMeters / 6371008.8;
  const lat = center[1] * rad,
    lon = center[0] * rad;
  const ring: [number, number][] = [];
  for (let i = 0; i < 64; i++) {
    const bearing = (2 * Math.PI * i) / 64;
    const nextLat = Math.asin(
      Math.sin(lat) * Math.cos(distance) +
        Math.cos(lat) * Math.sin(distance) * Math.cos(bearing),
    );
    const nextLon =
      lon +
      Math.atan2(
        Math.sin(bearing) * Math.sin(distance) * Math.cos(lat),
        Math.cos(distance) - Math.sin(lat) * Math.sin(nextLat),
      );
    ring.push([nextLon / rad, nextLat / rad]);
  }
  ring.push([...ring[0]]);
  return ring;
}
