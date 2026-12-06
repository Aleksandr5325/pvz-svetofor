package load

import "time"

// reportKPI содержит показатели загрузки в процентах.
type reportKPI struct {
	K1 *float64 `json:"k1"`
	K2 *float64 `json:"k2"`
}

// calculateKPI считает показатели по рабочим часам отчёта.
func calculateKPI(hours []HourLoad, location *time.Location) reportKPI {
	var peakSum float64
	var peakCount, overloadedCount int
	var missingLoad, missingPeakLoad bool

	for _, hour := range hours {
		localHour := hour.HourStart.In(location).Hour()
		isPeak := localHour >= 18 && localHour < 21

		if hour.LoadPercent == nil {
			missingLoad = true
			missingPeakLoad = missingPeakLoad || isPeak
			continue
		}

		load := *hour.LoadPercent
		if load > 100 {
			overloadedCount++
		}
		if isPeak {
			peakSum += load
			peakCount++
		}
	}

	var result reportKPI
	if peakCount > 0 && !missingPeakLoad {
		k1 := peakSum / float64(peakCount)
		result.K1 = &k1
	}
	if len(hours) > 0 && !missingLoad {
		k2 := 100 * float64(overloadedCount) / float64(len(hours))
		result.K2 = &k2
	}

	return result
}
