package migration

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/notTag/Phase999/server/internal/postgres"
)

func (snapshot *snapshot) copyTable(ctx context.Context, table postgres.Table, target *postgres.Import) error {
	quotedColumns := make([]string, 0, len(table.Columns))
	for _, column := range table.Columns {
		quotedColumns = append(quotedColumns, quoteName(column.Name))
	}
	query := fmt.Sprintf("SELECT rowid, %s FROM %s ORDER BY rowid", strings.Join(quotedColumns, ", "), quoteName(table.Name))
	rows, err := snapshot.database.QueryContext(ctx, query)
	if err != nil {
		return err
	}
	defer rows.Close()

	return target.CopyRows(ctx, table, func() ([]any, error) {
		if !rows.Next() {
			return nil, rows.Err()
		}
		var rowID int64
		values := make([]any, len(table.Columns))
		destinations := []any{&rowID}
		for index := range values {
			destinations = append(destinations, &values[index])
		}
		if err := rows.Scan(destinations...); err != nil {
			return nil, err
		}
		for index, column := range table.Columns {
			storable, err := storableValue(column, values[index])
			if err != nil {
				return nil, snapshot.describeUnstorable(ctx, table.Name, column.Name, rowID, err)
			}
			values[index] = storable
		}
		return values, nil
	})
}

func (snapshot *snapshot) describeUnstorable(ctx context.Context, tableName, columnName string, rowID int64, reason error) error {
	rowKey, err := snapshot.rowKey(ctx, tableName, rowID)
	if err != nil {
		return errors.Join(reason, err)
	}
	return fmt.Errorf("%s.%s, %s: Postgres can't store this value: %w. %s", tableName, columnName, rowKey, reason, correctTheValue)
}

func storableValue(column postgres.Column, value any) (any, error) {
	if value == nil {
		if column.Nullable {
			return nil, nil
		}
		return nil, errors.New("null in a column that needs a value")
	}
	switch column.Kind {
	case postgres.TextColumn:
		return storableText(value)
	case postgres.IntegerColumn:
		return storableInteger(value)
	case postgres.FlagColumn:
		return storableFlag(value)
	default:
		return nil, fmt.Errorf("unsupported column type %q", column.Kind)
	}
}

func storableText(value any) (any, error) {
	var text string
	switch typed := value.(type) {
	case string:
		text = typed
	case []byte:
		text = string(typed)
	default:
		return nil, fmt.Errorf("%T in a text column", value)
	}
	if strings.ContainsRune(text, 0) {
		return nil, errors.New("it contains a NUL character")
	}
	if !utf8.ValidString(text) {
		return nil, errors.New("it is not valid UTF-8")
	}
	return text, nil
}

func storableInteger(value any) (any, error) {
	switch typed := value.(type) {
	case int64:
		return typed, nil
	case float64:
		return nil, fmt.Errorf("fraction %v in an integer column", typed)
	default:
		return nil, errors.New("text in an integer column")
	}
}

func storableFlag(value any) (any, error) {
	flag, err := storableInteger(value)
	if err != nil {
		return nil, err
	}
	if flag != int64(0) && flag != int64(1) {
		return nil, fmt.Errorf("%v in a column that allows only 0 or 1", flag)
	}
	return flag, nil
}

func (snapshot *snapshot) rowKey(ctx context.Context, tableName string, rowID int64) (string, error) {
	keyColumns, err := snapshot.strings(ctx, "SELECT name FROM pragma_table_info(?) WHERE pk > 0 ORDER BY pk", tableName)
	if err != nil {
		return "", err
	}
	parts := make([]string, 0, len(keyColumns)+1)
	for _, columnName := range keyColumns {
		var value any
		query := fmt.Sprintf("SELECT %s FROM %s WHERE rowid = ?", quoteName(columnName), quoteName(tableName))
		if err := snapshot.database.QueryRowContext(ctx, query, rowID).Scan(&value); err != nil {
			return "", err
		}
		parts = append(parts, columnName+"="+displayKeyValue(value))
	}
	parts = append(parts, fmt.Sprintf("rowid=%d", rowID))
	return "row " + strings.Join(parts, " "), nil
}

func displayKeyValue(value any) string {
	switch typed := value.(type) {
	case nil:
		return "NULL"
	case string:
		return fmt.Sprintf("%q", typed)
	case []byte:
		return fmt.Sprintf("%q", typed)
	default:
		return fmt.Sprint(typed)
	}
}

func quoteName(name string) string {
	return `"` + strings.ReplaceAll(name, `"`, `""`) + `"`
}
