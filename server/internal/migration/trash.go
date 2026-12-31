package migration

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"

	"github.com/notTag/Phase999/server/internal/postgres"
)

func (snapshot *snapshot) unrestorableTickets(ctx context.Context, tables []postgres.Table) ([]string, error) {
	rows, err := snapshot.database.QueryContext(ctx, `
		SELECT CAST(id AS TEXT), CAST(ticket_json AS TEXT), CAST(lane_visits_json AS TEXT) FROM trashed_tickets ORDER BY id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var problems []string
	for rows.Next() {
		var id, ticketJSON, laneVisitsJSON string
		if err := rows.Scan(&id, &ticketJSON, &laneVisitsJSON); err != nil {
			return nil, err
		}
		ticketProblem := savedRowsProblem(tableNamed(tables, "tickets"), "["+ticketJSON+"]")
		visitsProblem := savedRowsProblem(tableNamed(tables, "ticket_lane_visits"), laneVisitsJSON)
		if problem := errors.Join(ticketProblem, visitsProblem); problem != nil {
			problems = append(problems, fmt.Sprintf("the trashed ticket %q could not be restored from Postgres: %v. %s", id, problem, correctTheValue))
		}
	}
	return problems, rows.Err()
}

func tableNamed(tables []postgres.Table, name string) postgres.Table {
	index := slices.IndexFunc(tables, func(table postgres.Table) bool { return table.Name == name })
	return tables[index]
}

func savedRowsProblem(table postgres.Table, rowsJSON string) error {
	if !json.Valid([]byte(rowsJSON)) {
		return fmt.Errorf("its saved %s are not valid JSON", table.Name)
	}
	decoder := json.NewDecoder(strings.NewReader(rowsJSON))
	decoder.UseNumber()
	var savedRows []map[string]any
	err := decoder.Decode(&savedRows)
	hasEmptyRow := slices.ContainsFunc(savedRows, func(row map[string]any) bool { return row == nil })
	if err != nil || savedRows == nil || hasEmptyRow {
		return fmt.Errorf("its saved %s are not rows", table.Name)
	}
	for _, savedRow := range savedRows {
		for _, column := range table.Columns {
			value, isSaved := savedRow[column.Name]
			if !isSaved {
				continue
			}
			if _, err := storableValue(column, sqliteValue(value)); err != nil {
				return fmt.Errorf("its saved %s.%s can't be stored: %w", table.Name, column.Name, err)
			}
		}
	}
	return nil
}

func sqliteValue(value any) any {
	number, isNumber := value.(json.Number)
	if !isNumber {
		return value
	}
	if wholeNumber, err := number.Int64(); err == nil {
		return wholeNumber
	}
	fraction, _ := number.Float64()
	return fraction
}
