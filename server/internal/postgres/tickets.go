package postgres

import (
	"context"
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/notTag/Phase999/server/internal/adapter"
)

const laneVisitsExpression = `(
	SELECT json_agg(json_strip_nulls(json_build_object(
		'laneId', lane_id, 'enteredAt', entered_at, 'leftAt', left_at,
		'backfilled', CASE WHEN backfilled = 1 THEN true END
	)) ORDER BY entered_at, id)::text
	FROM ticket_lane_visits WHERE ticket_id = tickets.id
) AS ` + adapter.LaneVisitsColumn

type querier interface {
	Query(ctx context.Context, sql string, arguments ...any) (pgx.Rows, error)
}

type transaction struct {
	tx pgx.Tx
}

func (gateway *Gateway) InTransaction(ctx context.Context, work func(adapter.Transaction) error) error {
	return gateway.inTransaction(ctx, func(tx pgx.Tx) error {
		return work(transaction{tx: tx})
	})
}

func (gateway *Gateway) HasProject(ctx context.Context, projectPath string) (bool, error) {
	row, err := queryRow(ctx, gateway.pool, "SELECT path FROM projects WHERE path = $1", projectPath)
	return row != nil, classify(err)
}

func (gateway *Gateway) ReadTicket(ctx context.Context, id string, columns []string) (adapter.Row, error) {
	row, err := readTicket(ctx, gateway.pool, id, columns)
	return row, classify(err)
}

func (gateway *Gateway) DeleteTicket(ctx context.Context, id string) error {
	_, err := gateway.pool.Exec(ctx, "DELETE FROM tickets WHERE id = $1", id)
	return classify(err)
}

func (gateway *Gateway) ListLanes(ctx context.Context, projectPath string, columns []string) ([]adapter.Row, error) {
	sql := "SELECT " + strings.Join(columns, ", ") + " FROM swim_lanes WHERE project_path = $1 ORDER BY position, id"
	rows, err := queryRows(ctx, gateway.pool, sql, projectPath)
	return rows, classify(err)
}

func (gateway *Gateway) ListTickets(ctx context.Context, query adapter.TicketQuery, columns []string) ([]adapter.Row, error) {
	sql, arguments := ticketListStatement(query, columns)
	rows, err := queryRows(ctx, gateway.pool, sql, arguments...)
	return rows, classify(err)
}

func ticketListStatement(query adapter.TicketQuery, columns []string) (string, []any) {
	arguments := []any{query.Project}
	conditions := []string{"project_path = $1"}
	bind := func(value any) string {
		arguments = append(arguments, value)
		return fmt.Sprintf("$%d", len(arguments))
	}
	if query.Number != 0 {
		conditions = append(conditions, "number = "+bind(query.Number))
	}
	if query.Lane != "" {
		conditions = append(conditions, "lane_id = "+bind(query.Lane))
	}
	var watchedOrListed []string
	if query.WatchLane != "" {
		watchedOrListed = append(watchedOrListed, "lane_id = "+bind(query.WatchLane))
	}
	if len(query.Numbers) > 0 {
		watchedOrListed = append(watchedOrListed, "number = ANY("+bind(query.Numbers)+")")
	}
	if len(watchedOrListed) > 0 {
		conditions = append(conditions, "("+strings.Join(watchedOrListed, " OR ")+")")
	}
	if query.Search != "" {
		conditions = append(conditions, searchCondition(bind(query.Search), bind(adapter.JSONTextContent(query.Search))))
	}
	sql := selectTickets(columns) + " WHERE " + strings.Join(conditions, " AND ") +
		" ORDER BY COALESCE(updated_at, created_at) DESC, number"
	if query.Limit > 0 {
		sql += " LIMIT " + bind(query.Limit)
	}
	return sql, arguments
}

func searchCondition(plainText, jsonText string) string {
	contains := func(column, text string) string {
		return fmt.Sprintf(`strpos(lower(%s), lower(%s::text COLLATE "C")) > 0`, column, text)
	}
	return "(" + strings.Join([]string{
		contains("title", plainText),
		contains("description", plainText),
		contains("labels_json", jsonText),
		contains("images_json", jsonText),
		contains("external_links_json", jsonText),
	}, " OR ") + ")"
}

func selectTickets(columns []string) string {
	expressions := slices.Clone(columns)
	for index, column := range expressions {
		if column == adapter.LaneVisitsColumn {
			expressions[index] = laneVisitsExpression
		}
	}
	return "SELECT " + strings.Join(expressions, ", ") + " FROM tickets"
}

func readTicket(ctx context.Context, source querier, id string, columns []string) (adapter.Row, error) {
	return queryRow(ctx, source, selectTickets(columns)+" WHERE id = $1", id)
}

func queryRows(ctx context.Context, source querier, sql string, arguments ...any) ([]adapter.Row, error) {
	rows, err := source.Query(ctx, sql, arguments...)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, rowFrom)
}

func queryRow(ctx context.Context, source querier, sql string, arguments ...any) (adapter.Row, error) {
	rows, err := source.Query(ctx, sql, arguments...)
	if err != nil {
		return nil, err
	}
	row, err := pgx.CollectOneRow(rows, rowFrom)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return row, err
}

func rowFrom(source pgx.CollectableRow) (adapter.Row, error) {
	values, err := pgx.RowToMap(source)
	for column, value := range values {
		if smallNumber, isSmall := value.(int32); isSmall {
			values[column] = int64(smallNumber)
		}
	}
	return values, err
}

func (transaction transaction) LockProject(ctx context.Context, projectPath string) (bool, error) {
	row, err := queryRow(ctx, transaction.tx, "SELECT path FROM projects WHERE path = $1 FOR NO KEY UPDATE", projectPath)
	return row != nil, err
}

func (transaction transaction) LockTicket(ctx context.Context, id string) (adapter.Row, error) {
	return queryRow(ctx, transaction.tx, "SELECT * FROM tickets WHERE id = $1 FOR UPDATE", id)
}

func (transaction transaction) LockTickets(ctx context.Context, projectPath string, numbers []int64) ([]adapter.Row, error) {
	return queryRows(ctx, transaction.tx,
		"SELECT * FROM tickets WHERE project_path = $1 AND number = ANY($2) ORDER BY id FOR UPDATE", projectPath, numbers)
}

func (transaction transaction) LockLane(ctx context.Context, projectPath, laneID string) (adapter.Row, error) {
	return queryRow(ctx, transaction.tx,
		"SELECT id, full_auto FROM swim_lanes WHERE project_path = $1 AND id = $2 FOR KEY SHARE", projectPath, laneID)
}

func (transaction transaction) NextTicketNumber(ctx context.Context, projectPath string) (int64, error) {
	row, err := queryRow(ctx, transaction.tx,
		"SELECT COALESCE(MAX(number), 0) + 1 AS next FROM tickets WHERE project_path = $1", projectPath)
	if err != nil {
		return 0, err
	}
	return row["next"].(int64), nil
}

func (transaction transaction) EnsureUser(ctx context.Context, id string) error {
	_, err := transaction.tx.Exec(ctx,
		"INSERT INTO users (id, name, created_at) VALUES ($1, $1, statement_time_text()) ON CONFLICT (id) DO NOTHING", id)
	return err
}

func (transaction transaction) InsertTicket(ctx context.Context, values adapter.Row) error {
	columns := slices.Sorted(maps.Keys(values))
	placeholders := make([]string, len(columns))
	arguments := make([]any, len(columns))
	for index, column := range columns {
		placeholders[index] = fmt.Sprintf("$%d", index+1)
		arguments[index] = values[column]
	}
	sql := fmt.Sprintf("INSERT INTO tickets (%s) VALUES (%s)", strings.Join(columns, ", "), strings.Join(placeholders, ", "))
	_, err := transaction.tx.Exec(ctx, sql, arguments...)
	return err
}

func (transaction transaction) UpdateTicket(ctx context.Context, id string, changes adapter.Row) error {
	arguments := []any{id}
	var assignments []string
	for _, column := range slices.Sorted(maps.Keys(changes)) {
		arguments = append(arguments, changes[column])
		assignments = append(assignments, fmt.Sprintf("%s = $%d", column, len(arguments)))
	}
	_, err := transaction.tx.Exec(ctx, "UPDATE tickets SET "+strings.Join(assignments, ", ")+" WHERE id = $1", arguments...)
	return err
}

func (transaction transaction) ReadTicket(ctx context.Context, id string, columns []string) (adapter.Row, error) {
	return readTicket(ctx, transaction.tx, id, columns)
}
