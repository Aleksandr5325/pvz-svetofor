package operations

import (
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"slices"
	"strconv"
	"strings"
	"time"
)

// parseCSVEvent преобразует одну строку CSV в операцию.
func parseCSVEvent(record []string) (Event, error) {
	if len(record) != 5 {
		return Event{}, fmt.Errorf("expected 5 CSV fields, got %d", len(record))
	}

	occurredAt, err := time.Parse(time.RFC3339, strings.TrimSpace(record[2]))
	if err != nil {
		return Event{}, fmt.Errorf("invalid ts: %w", err)
	}

	isCancelled, err := strconv.ParseBool(strings.TrimSpace(record[4]))
	if err != nil {
		return Event{}, fmt.Errorf("invalid is_cancelled: %w", err)
	}

	return Event{
		ID:          strings.TrimSpace(record[0]),
		PVZCode:     strings.TrimSpace(record[1]),
		OccurredAt:  occurredAt,
		Type:        strings.TrimSpace(record[3]),
		Source:      "csv",
		IsCancelled: isCancelled,
	}, nil
}

// csvOperationRow хранит операцию или ошибку и номер строки в файле.
type csvOperationRow struct {
	line   int
	event  Event
	err    error
	fields []string
}

// readOperationsCSV проверяет заголовок и разбирает записи файла.
func readOperationsCSV(input io.Reader) ([]csvOperationRow, error) {
	reader := csv.NewReader(input)

	header, err := reader.Read()
	if err != nil {
		return nil, fmt.Errorf("read CSV header: %w", err)
	}

	expectedHeader := []string{"op_id", "pvz_id", "ts", "type", "is_cancelled"}
	if !slices.Equal(header, expectedHeader) {
		return nil, fmt.Errorf("expected CSV header: %v", expectedHeader)
	}

	var rows []csvOperationRow
	for {
		record, err := reader.Read()
		if errors.Is(err, io.EOF) {
			return rows, nil
		}
		if err != nil {
			var parseErr *csv.ParseError
			if !errors.As(err, &parseErr) {
				return nil, fmt.Errorf("read CSV: %w", err)
			}
			rows = append(rows, csvOperationRow{line: parseErr.StartLine, err: err, fields: record})
			continue
		}

		line, _ := reader.FieldPos(0)
		event, err := parseCSVEvent(record)
		rows = append(rows, csvOperationRow{line: line, event: event, err: err, fields: record})
	}
}
