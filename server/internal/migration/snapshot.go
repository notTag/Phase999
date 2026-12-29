package migration

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"

	_ "modernc.org/sqlite"
)

type snapshot struct {
	database *sql.DB
	folder   string
}

func takeSnapshot(ctx context.Context, sourcePath string) (_ *snapshot, err error) {
	absoluteSourcePath, err := filepath.Abs(sourcePath)
	if err != nil {
		return nil, err
	}
	sourceInfo, err := os.Stat(absoluteSourcePath)
	if err != nil {
		return nil, fmt.Errorf("read the SQLite file: %w", err)
	}
	if !sourceInfo.Mode().IsRegular() {
		return nil, fmt.Errorf("%s is not a file: pass the path of a SQLite database", sourcePath)
	}

	folder, err := os.MkdirTemp("", "phase999-migration-")
	if err != nil {
		return nil, err
	}
	defer func() {
		if err != nil {
			err = errors.Join(err, os.RemoveAll(folder))
		}
	}()

	snapshotPath := filepath.Join(folder, "snapshot.sqlite")
	if err := copyDatabase(ctx, absoluteSourcePath, snapshotPath); err != nil {
		return nil, fmt.Errorf("copy %s to a temporary snapshot: %w", sourcePath, err)
	}
	database, err := openReadOnly(snapshotPath)
	if err != nil {
		return nil, err
	}
	return &snapshot{database: database, folder: folder}, nil
}

func copyDatabase(ctx context.Context, sourcePath, snapshotPath string) error {
	source, err := openReadOnly(sourcePath)
	if err != nil {
		return err
	}
	defer source.Close()
	_, err = source.ExecContext(ctx, "VACUUM INTO ?", snapshotPath)
	return err
}

func openReadOnly(path string) (*sql.DB, error) {
	location := url.URL{Scheme: "file", Path: path, RawQuery: "mode=ro&_pragma=busy_timeout(5000)"}
	return sql.Open("sqlite", location.String())
}

func (snapshot *snapshot) discard() error {
	closeErr := snapshot.database.Close()
	removeErr := os.RemoveAll(snapshot.folder)
	return errors.Join(closeErr, removeErr)
}

func (snapshot *snapshot) count(ctx context.Context, query string, arguments ...any) (int64, error) {
	var count int64
	err := snapshot.database.QueryRowContext(ctx, query, arguments...).Scan(&count)
	return count, err
}

func (snapshot *snapshot) countRows(ctx context.Context, tableName string) (int64, error) {
	return snapshot.count(ctx, "SELECT count(*) FROM "+quoteName(tableName))
}

func (snapshot *snapshot) strings(ctx context.Context, query string, arguments ...any) ([]string, error) {
	rows, err := snapshot.database.QueryContext(ctx, query, arguments...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var values []string
	for rows.Next() {
		var value string
		if err := rows.Scan(&value); err != nil {
			return nil, err
		}
		values = append(values, value)
	}
	return values, rows.Err()
}
