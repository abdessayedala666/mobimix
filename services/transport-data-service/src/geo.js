export function haversineM(lat1, lon1, lat2, lon2) {
  const r = 6371000;
  const rad = (d) => (d * Math.PI) / 180;
  const dp = rad(lat2 - lat1);
  const dl = rad(lon2 - lon1);
  const a = Math.sin(dp / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dl / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

export function nearQuery(lat, lon, radiusM) {
  return {
    location: {
      $nearSphere: { $geometry: { type: "Point", coordinates: [lon, lat] }, $maxDistance: radiusM },
    },
  };
}

export function placeOut(doc, lat, lon) {
  const { _id, location, ...rest } = doc;
  const [plon, plat] = location.coordinates;
  return { id: _id, ...rest, lat: plat, lon: plon, distance_m: Math.round(haversineM(lat, lon, plat, plon)) };
}
