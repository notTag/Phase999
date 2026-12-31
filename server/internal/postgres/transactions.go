package postgres

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/notTag/Phase999/server/internal/adapter"
)

const (
	writerAdvisoryLockID = 999340
	maxNotifyBytes       = 7999
	changesChannel       = "phase999_changes"
)

var tablesOfOneProject = []string{"projects", "project_members", "swim_lanes", "tickets", "ticket_lane_visits", "trashed_tickets", "questions", "workflows"}

type reader struct {
	source querier
}

type transaction struct {
	reader
	tx                 pgx.Tx
	hasChanges         bool
	changesOtherTables bool
	changedProjects    map[string]bool
}

func (gateway *Gateway) InSnapshot(ctx context.Context, work func(adapter.Reader) error) error {
	options := pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly}
	return classify(pgx.BeginTxFunc(ctx, gateway.pool, options, func(tx pgx.Tx) error {
		return work(reader{source: tx})
	}))
}

func (gateway *Gateway) InTransaction(ctx context.Context, work func(adapter.Transaction) error) error {
	return gateway.writeAfter(ctx, "SELECT pg_advisory_xact_lock_shared($1)", work)
}

func (gateway *Gateway) InExclusiveTransaction(ctx context.Context, work func(adapter.Transaction) error) error {
	return gateway.writeAfter(ctx, "SELECT pg_advisory_xact_lock($1)", work)
}

func (gateway *Gateway) writeAfter(ctx context.Context, lockStatement string, work func(adapter.Transaction) error) error {
	return gateway.inTransaction(ctx, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, lockStatement, writerAdvisoryLockID); err != nil {
			return err
		}
		transaction := &transaction{reader: reader{source: tx}, tx: tx, changedProjects: map[string]bool{}}
		if err := work(transaction); err != nil {
			return err
		}
		return transaction.announce(ctx)
	})
}

func (transaction *transaction) announce(ctx context.Context) error {
	if !transaction.hasChanges {
		return nil
	}
	change := adapter.Change{ClientID: adapter.ClientIDFrom(ctx)}
	if len(transaction.changedProjects) == 1 && !transaction.changesOtherTables {
		change.Project = slices.Collect(maps.Keys(transaction.changedProjects))[0]
	}
	payload, err := json.Marshal(change)
	if err == nil && len(payload) > maxNotifyBytes {
		change.Project = ""
		payload, err = json.Marshal(change)
	}
	if err != nil {
		return err
	}
	_, err = transaction.tx.Exec(ctx, "SELECT pg_notify($1, $2)", changesChannel, string(payload))
	return err
}

func (reader reader) Rows(ctx context.Context, selection adapter.Selection) ([]adapter.Row, error) {
	condition, arguments := matching(selection.Match, nil)
	sql := selectFrom(selection.Table, selection.Columns) + condition
	if len(selection.OrderBy) > 0 {
		sql += " ORDER BY " + strings.Join(selection.OrderBy, " NULLS FIRST, ") + " NULLS FIRST"
	}
	return queryRows(ctx, reader.source, sql, arguments...)
}

func matching(match adapter.Row, arguments []any) (string, []any) {
	var conditions []string
	for _, column := range slices.Sorted(maps.Keys(match)) {
		value := match[column]
		if value == nil {
			conditions = append(conditions, column+" IS NULL")
			continue
		}
		arguments = append(arguments, value)
		comparison := "%s = $%d"
		if _, isList := value.([]string); isList {
			comparison = "%s = ANY($%d)"
		}
		conditions = append(conditions, fmt.Sprintf(comparison, column, len(arguments)))
	}
	if len(conditions) == 0 {
		return "", arguments
	}
	return " WHERE " + strings.Join(conditions, " AND "), arguments
}

func (transaction *transaction) write(ctx context.Context, table, sql string, arguments []any) error {
	result, err := transaction.tx.Exec(ctx, sql, arguments...)
	if err != nil {
		return refusedRow(err)
	}
	if result.RowsAffected() > 0 {
		transaction.hasChanges = true
		isOfOneProject := slices.Contains(tablesOfOneProject, table)
		transaction.changesOtherTables = transaction.changesOtherTables || !isOfOneProject
	}
	return nil
}

func refusedRow(err error) error {
	const dataException, integrityViolation = "22", "23"
	var postgresError *pgconn.PgError
	isPostgresError := errors.As(err, &postgresError)
	if isPostgresError && (strings.HasPrefix(postgresError.Code, integrityViolation) || strings.HasPrefix(postgresError.Code, dataException)) {
		if isUnstorableText(err) {
			return classify(err)
		}
		return adapter.Refuse(adapter.ErrInvalid, "The database refused the row: %s.", postgresError.Message)
	}
	return err
}

func (transaction *transaction) Insert(ctx context.Context, table string, values adapter.Row) error {
	return transaction.insert(ctx, table, values, "")
}

func (transaction *transaction) InsertSaved(ctx context.Context, table string, savedRow adapter.Row) error {
	columns, err := queryRows(ctx, transaction.tx,
		"SELECT column_name::text AS name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1", table)
	if err != nil {
		return err
	}
	values := adapter.Row{}
	for _, column := range columns {
		name := column["name"].(string)
		if value, isSaved := savedRow[name]; isSaved {
			values[name] = value
		}
	}
	return transaction.insert(ctx, table, values, "")
}

func (transaction *transaction) InsertIfMissing(ctx context.Context, table string, values adapter.Row) error {
	return transaction.insert(ctx, table, values, " ON CONFLICT DO NOTHING")
}

func (transaction *transaction) Save(ctx context.Context, table string, keyColumns []string, values adapter.Row) error {
	var assignments []string
	for _, column := range slices.Sorted(maps.Keys(values)) {
		if !slices.Contains(keyColumns, column) {
			assignments = append(assignments, column+" = excluded."+column)
		}
	}
	onConflict := fmt.Sprintf(" ON CONFLICT (%s) DO UPDATE SET %s", strings.Join(keyColumns, ", "), strings.Join(assignments, ", "))
	return transaction.insert(ctx, table, values, onConflict)
}

func (transaction *transaction) insert(ctx context.Context, table string, values adapter.Row, onConflict string) error {
	columns := slices.Sorted(maps.Keys(values))
	placeholders := make([]string, len(columns))
	arguments := make([]any, len(columns))
	for index, column := range columns {
		placeholders[index] = fmt.Sprintf("$%d", index+1)
		arguments[index] = values[column]
	}
	sql := fmt.Sprintf("INSERT INTO %s (%s) VALUES (%s)", table, strings.Join(columns, ", "), strings.Join(placeholders, ", "))
	return transaction.write(ctx, table, sql+onConflict, arguments)
}

func (transaction *transaction) Update(ctx context.Context, table string, match, changes adapter.Row) error {
	var arguments []any
	var assignments []string
	for _, column := range slices.Sorted(maps.Keys(changes)) {
		arguments = append(arguments, changes[column])
		assignments = append(assignments, fmt.Sprintf("%s = $%d", column, len(arguments)))
	}
	if len(assignments) == 0 {
		return nil
	}
	condition, arguments := matching(match, arguments)
	sql := fmt.Sprintf("UPDATE %s SET %s", table, strings.Join(assignments, ", "))
	return transaction.write(ctx, table, sql+condition, arguments)
}

func (transaction *transaction) Delete(ctx context.Context, table string, match adapter.Row) error {
	condition, arguments := matching(match, nil)
	return transaction.write(ctx, table, "DELETE FROM "+table+condition, arguments)
}
