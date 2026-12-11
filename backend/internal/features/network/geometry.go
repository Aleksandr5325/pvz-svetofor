package network

import "math"

// distanceMeters вычисляет расстояние между координатами ПВЗ в метрах.
func distanceMeters(lat1, lon1, lat2, lon2 float64) float64 {
	const earthRadiusMeters = 6371008.8
	const degreesToRadians = math.Pi / 180

	latitude1 := lat1 * degreesToRadians
	latitude2 := lat2 * degreesToRadians
	deltaLatitude := (lat2 - lat1) * degreesToRadians
	deltaLongitude := (lon2 - lon1) * degreesToRadians

	sinLatitude := math.Sin(deltaLatitude / 2)
	sinLongitude := math.Sin(deltaLongitude / 2)
	haversine := sinLatitude*sinLatitude +
		math.Cos(latitude1)*math.Cos(latitude2)*sinLongitude*sinLongitude

	return 2 * earthRadiusMeters * math.Asin(math.Sqrt(min(haversine, 1)))
}

// zoneOverlapRatio возвращает долю общей площади двух зон одинакового радиуса.
func zoneOverlapRatio(distance float64, radiusMeters int) float64 {
	diameter := 2 * float64(radiusMeters)
	if distance < 0 || radiusMeters <= 0 || distance >= diameter {
		return 0
	}

	x := distance / diameter
	segment := math.Acos(x) - x*math.Sqrt((1-x)*(1+x))

	return max(0, 2*segment/math.Pi)
}
