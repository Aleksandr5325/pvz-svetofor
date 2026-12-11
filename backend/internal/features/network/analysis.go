package network

import "github.com/Aleksandr5325/pvz-svetofor/backend/internal/features/pvz"

// analysisPoint содержит ПВЗ и рассчитанную загрузку за выбранный период.
type analysisPoint struct {
	pvz.Point
	LoadPercent *float64
}

// Candidate описывает точку, которую стоит изучить подробнее.
type Candidate struct {
	PVZID       string  `json:"pvz_id"`
	Kind        string  `json:"kind"`
	LoadPercent float64 `json:"load"`
	Overlap     float64 `json:"overlap"`
	Reason      string  `json:"reason"`
}

// findCandidates отбирает точки по загрузке и перекрытию с соседями.
func findCandidates(points []analysisPoint, radiusMeters int, lowLoadPercent, minOverlap float64) []Candidate {
	overlaps := maxZoneOverlaps(points, radiusMeters)
	candidates := make([]Candidate, 0)

	for i, point := range points {
		if point.Latitude == nil || point.Longitude == nil || point.LoadPercent == nil {
			continue
		}

		candidate := Candidate{
			PVZID:       point.Code,
			LoadPercent: *point.LoadPercent,
			Overlap:     overlaps[i],
		}

		switch {
		case candidate.LoadPercent < lowLoadPercent && candidate.Overlap > 0 && candidate.Overlap >= minOverlap:
			candidate.Kind = "close"
			candidate.Reason = "Низкая загрузка и сильное перекрытие зоны с соседним ПВЗ"
		case candidate.LoadPercent > 100 && candidate.Overlap == 0:
			candidate.Kind = "open"
			candidate.Reason = "Перегруженный ПВЗ без пересечения с соседними зонами"
		default:
			continue
		}

		candidates = append(candidates, candidate)
	}

	return candidates
}

// maxZoneOverlaps вычисляет для каждого ПВЗ наибольшее перекрытие с одним соседом.
func maxZoneOverlaps(points []analysisPoint, radiusMeters int) []float64 {
	overlaps := make([]float64, len(points))

	for i, point := range points {
		if point.Latitude == nil || point.Longitude == nil {
			continue
		}

		for j := i + 1; j < len(points); j++ {
			neighbor := points[j]
			if neighbor.Latitude == nil || neighbor.Longitude == nil {
				continue
			}

			distance := distanceMeters(*point.Latitude, *point.Longitude, *neighbor.Latitude, *neighbor.Longitude)
			overlap := zoneOverlapRatio(distance, radiusMeters)

			overlaps[i] = max(overlaps[i], overlap)
			overlaps[j] = max(overlaps[j], overlap)
		}
	}

	return overlaps
}
