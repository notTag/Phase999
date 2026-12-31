package migration

import (
	"context"
	"errors"
	"fmt"
	"io"
	"text/tabwriter"

	"github.com/notTag/Phase999/server/internal/postgres"
)

type countSourceRows func(ctx context.Context, tableName string) (int64, error)

func Run(ctx context.Context, sourcePath string, gateway *postgres.Gateway, output io.Writer) (err error) {
	snapshot, err := takeSnapshot(ctx, sourcePath)
	if err != nil {
		return err
	}
	defer func() {
		err = errors.Join(err, snapshot.discard())
	}()
	return migrate(ctx, snapshot, snapshot.countRows, gateway, output)
}

func migrate(ctx context.Context, snapshot *snapshot, countSource countSourceRows, gateway *postgres.Gateway, output io.Writer) error {
	if err := snapshot.requireCurrentVersion(ctx); err != nil {
		return err
	}
	err := gateway.Import(ctx, func(target *postgres.Import) error {
		skippedColumns, err := snapshot.skippableColumns(ctx, target.Tables())
		if err != nil {
			return err
		}
		if err := snapshot.requireSoundRows(ctx, target.Tables()); err != nil {
			return err
		}
		if err := target.Prepare(ctx); err != nil {
			return err
		}
		for _, table := range target.Tables() {
			if err := snapshot.copyTable(ctx, table, target); err != nil {
				return err
			}
		}
		for _, column := range skippedColumns {
			fmt.Fprintf(output, "Skipped %s: Postgres has no such column, and it is empty in every row\n", column)
		}
		if err := compareCounts(ctx, countSource, target, output); err != nil {
			return err
		}
		return target.Finish(ctx)
	})
	if err != nil {
		return err
	}
	fmt.Fprintln(output, "Migration complete")
	return nil
}

func compareCounts(ctx context.Context, countSource countSourceRows, target *postgres.Import, output io.Writer) error {
	report := tabwriter.NewWriter(output, 0, 0, 2, ' ', 0)
	fmt.Fprintln(report, "TABLE\tSQLITE\tPOSTGRES")
	var mismatchedTables []string
	for _, table := range target.Tables() {
		sourceCount, err := countSource(ctx, table.Name)
		if err != nil {
			return err
		}
		targetCount, err := target.CountRows(ctx, table)
		if err != nil {
			return err
		}
		fmt.Fprintf(report, "%s\t%d\t%d\n", table.Name, sourceCount, targetCount)
		if sourceCount != targetCount {
			mismatchedTables = append(mismatchedTables, table.Name)
		}
	}
	if err := report.Flush(); err != nil {
		return err
	}
	if len(mismatchedTables) > 0 {
		return fmt.Errorf("the row counts differ in %v, so nothing was migrated: run the migration again, and report a bug if they still differ", mismatchedTables)
	}
	return nil
}
