package postgres

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type ColumnKind string

const (
	TextColumn    ColumnKind = "text"
	IntegerColumn ColumnKind = "bigint"
	FlagColumn    ColumnKind = "integer"
)

const sequenceColumn = "sequence"

type Column struct {
	Name     string
	Kind     ColumnKind
	Nullable bool
}

type Table struct {
	Name        string
	Columns     []Column
	hasSequence bool
}

type Import struct {
	tx     pgx.Tx
	tables []Table
}

type NextRow func() (values []any, err error)

var tableNamesParentsFirst = []string{
	"schema_meta",
	"users",
	"projects",
	"questions",
	"trashed_tickets",
	"project_members",
	"swim_lanes",
	"tickets",
	"ticket_lane_visits",
	"project_paths",
	"user_paths",
	"user_settings",
	"workflows",
	"lane_store",
	"lane_store_versions",
	"workflow_store",
	"workflow_store_versions",
}

func (gateway *Gateway) Import(ctx context.Context, work func(target *Import) error) error {
	return gateway.inTransaction(ctx, func(tx pgx.Tx) error {
		if err := ensureSchema(ctx, tx); err != nil {
			return err
		}
		tables, err := describeTables(ctx, tx)
		if err != nil {
			return err
		}
		return work(&Import{tx: tx, tables: tables})
	})
}

func describeTables(ctx context.Context, tx pgx.Tx) ([]Table, error) {
	tables := make([]Table, 0, len(tableNamesParentsFirst))
	for _, tableName := range tableNamesParentsFirst {
		table, err := describeTable(ctx, tx, tableName)
		if err != nil {
			return nil, err
		}
		tables = append(tables, table)
	}
	return tables, nil
}

func describeTable(ctx context.Context, tx pgx.Tx, tableName string) (Table, error) {
	rows, err := tx.Query(ctx, `
		SELECT column_name::text, data_type::text, is_nullable = 'YES'
		FROM information_schema.columns
		WHERE table_schema = current_schema() AND table_name = $1
		ORDER BY ordinal_position`, tableName)
	if err != nil {
		return Table{}, err
	}
	columns, err := pgx.CollectRows(rows, pgx.RowToStructByPos[Column])
	if err != nil {
		return Table{}, err
	}
	table := Table{Name: tableName}
	for _, column := range columns {
		if column.Name == sequenceColumn {
			table.hasSequence = true
			continue
		}
		table.Columns = append(table.Columns, column)
	}
	return table, nil
}

func (target *Import) Tables() []Table {
	return target.tables
}

func (target *Import) Prepare(ctx context.Context) error {
	if err := target.setTriggers(ctx, "DISABLE"); err != nil {
		return err
	}
	if err := target.requireOnlyStartupRows(ctx); err != nil {
		return err
	}
	_, err := target.tx.Exec(ctx, "DELETE FROM users; DELETE FROM schema_meta")
	return err
}

func (target *Import) setTriggers(ctx context.Context, action string) error {
	for _, table := range target.tables {
		statement := fmt.Sprintf("ALTER TABLE %s %s TRIGGER USER", quoteName(table.Name), action)
		if _, err := target.tx.Exec(ctx, statement); err != nil {
			return err
		}
	}
	return nil
}

func (target *Import) requireOnlyStartupRows(ctx context.Context) error {
	for _, table := range target.tables {
		if table.Name == "schema_meta" {
			continue
		}
		query := fmt.Sprintf("SELECT EXISTS (SELECT 1 FROM %s)", quoteName(table.Name))
		if table.Name == "users" {
			query = fmt.Sprintf("SELECT EXISTS (SELECT 1 FROM users WHERE id <> '%s')", LocalUserID)
		}
		var hasData bool
		if err := target.tx.QueryRow(ctx, query).Scan(&hasData); err != nil {
			return err
		}
		if hasData {
			return fmt.Errorf("the Postgres database already has data in %s: point DATABASE_URL at an empty database", table.Name)
		}
	}
	return nil
}

func (target *Import) CopyRows(ctx context.Context, table Table, nextRow NextRow) error {
	columnNames := make([]string, 0, len(table.Columns)+1)
	for _, column := range table.Columns {
		columnNames = append(columnNames, column.Name)
	}
	if table.hasSequence {
		columnNames = append(columnNames, sequenceColumn)
	}

	var sourceErr error
	var sequence int64
	rowSource := pgx.CopyFromFunc(func() ([]any, error) {
		values, err := nextRow()
		if err != nil {
			sourceErr = err
			return nil, err
		}
		if values != nil && table.hasSequence {
			sequence++
			values = append(values, sequence)
		}
		return values, nil
	})
	_, err := target.tx.CopyFrom(ctx, pgx.Identifier{table.Name}, columnNames, rowSource)
	if sourceErr != nil {
		return sourceErr
	}
	return describeRejectedRow(table.Name, err)
}

func describeRejectedRow(tableName string, err error) error {
	var postgresError *pgconn.PgError
	if errors.As(err, &postgresError) && postgresError.ConstraintName != "" {
		return fmt.Errorf("Postgres refused a row in %s: %s (constraint %s, %s): correct that row in the source file and run the migration again",
			tableName, postgresError.Message, postgresError.ConstraintName, postgresError.Detail)
	}
	if err != nil {
		return fmt.Errorf("copy %s: %w", tableName, err)
	}
	return nil
}

func (target *Import) CountRows(ctx context.Context, table Table) (int64, error) {
	var count int64
	err := target.tx.QueryRow(ctx, "SELECT count(*) FROM "+quoteName(table.Name)).Scan(&count)
	return count, err
}

func (target *Import) Finish(ctx context.Context) error {
	if err := target.restartIdentities(ctx); err != nil {
		return err
	}
	return target.setTriggers(ctx, "ENABLE")
}

func (target *Import) restartIdentities(ctx context.Context) error {
	rows, err := target.tx.Query(ctx, `
		SELECT table_name::text, column_name::text
		FROM information_schema.columns
		WHERE table_schema = current_schema() AND is_identity = 'YES'`)
	if err != nil {
		return err
	}
	type identity struct{ TableName, ColumnName string }
	identities, err := pgx.CollectRows(rows, pgx.RowToStructByPos[identity])
	if err != nil {
		return err
	}
	for _, identity := range identities {
		tableName := quoteName(identity.TableName)
		columnName := quoteName(identity.ColumnName)
		var nextValue int64
		nextValueQuery := fmt.Sprintf("SELECT GREATEST(COALESCE(max(%s), 0) + 1, 1) FROM %s", columnName, tableName)
		if err := target.tx.QueryRow(ctx, nextValueQuery).Scan(&nextValue); err != nil {
			return err
		}
		restart := fmt.Sprintf("ALTER TABLE %s ALTER COLUMN %s RESTART WITH %d", tableName, columnName, nextValue)
		if _, err := target.tx.Exec(ctx, restart); err != nil {
			return err
		}
	}
	return nil
}

func quoteName(name string) string {
	return pgx.Identifier{name}.Sanitize()
}
