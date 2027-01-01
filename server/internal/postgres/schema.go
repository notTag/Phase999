package postgres

import (
	"context"
	_ "embed"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
)

const (
	CurrentSchemaVersion = 17
	LocalUserID          = "local"

	localUserName        = "Local"
	schemaAdvisoryLockID = 999338
)

const laneRunnerColumnsSQL = `
ALTER TABLE swim_lanes
  ADD COLUMN agent_runner text COLLATE "C" NOT NULL DEFAULT '',
  ADD COLUMN orchestrator_runner text COLLATE "C" NOT NULL DEFAULT '',
  ADD COLUMN agent_script_path text COLLATE "C" NOT NULL DEFAULT '',
  ADD COLUMN orchestrator_script_path text COLLATE "C" NOT NULL DEFAULT ''`

var columnAdditions = []struct{ table, column, statement string }{
	{"projects", "variables_json", `ALTER TABLE projects ADD COLUMN variables_json text COLLATE "C"`},
	{"projects", "status_before_hidden", `ALTER TABLE projects ADD COLUMN status_before_hidden text COLLATE "C"`},
	{"swim_lanes", "agent_runner", laneRunnerColumnsSQL},
	{"tickets", "story_points", "ALTER TABLE tickets ADD COLUMN story_points bigint"},
}

const addTicketWaits = `
	ALTER TABLE tickets ADD COLUMN waits_for_json text COLLATE "C", ADD COLUMN hold_lane_id text COLLATE "C";
	UPDATE schema_meta SET version = 13`

const addStartRequests = `
	ALTER TABLE tickets ADD COLUMN start_request_json text COLLATE "C", ADD COLUMN start_refusal_json text COLLATE "C";
	UPDATE schema_meta SET version = 14`

//go:embed schema.sql
var schemaSQL string

//go:embed questions.sql
var questionsSQL string

//go:embed trash.sql
var trashSQL string

//go:embed next-lane.sql
var nextLaneSQL string

var upgradeFromVersion = map[int64]string{
	12: addTicketWaits,
	13: addStartRequests,
	14: questionsSQL + "UPDATE schema_meta SET version = 15",
	15: trashSQL + "UPDATE schema_meta SET version = 16",
	16: nextLaneSQL + "UPDATE schema_meta SET version = 17",
}

func (gateway *Gateway) EnsureSchema(ctx context.Context) error {
	return gateway.inTransaction(ctx, func(tx pgx.Tx) error {
		return ensureSchema(ctx, tx)
	})
}

func ensureSchema(ctx context.Context, tx pgx.Tx) error {
	if _, err := tx.Exec(ctx, "SELECT pg_advisory_xact_lock($1)", schemaAdvisoryLockID); err != nil {
		return err
	}
	if err := requireUTF8(ctx, tx); err != nil {
		return err
	}
	tableNames, err := existingTables(ctx, tx)
	if err != nil {
		return err
	}
	if len(tableNames) == 0 {
		return createSchema(ctx, tx)
	}
	if err := requireCurrentVersion(ctx, tx, tableNames); err != nil {
		return err
	}
	return addMissingColumns(ctx, tx)
}

func requireUTF8(ctx context.Context, tx pgx.Tx) error {
	var encoding string
	if err := tx.QueryRow(ctx, "SHOW server_encoding").Scan(&encoding); err != nil {
		return err
	}
	if encoding != "UTF8" {
		return fmt.Errorf("the Postgres database uses the %s encoding: create one with ENCODING 'UTF8' and point DATABASE_URL at it", encoding)
	}
	return nil
}

func existingTables(ctx context.Context, tx pgx.Tx) (map[string]bool, error) {
	rows, err := tx.Query(ctx, "SELECT tablename::text FROM pg_tables WHERE schemaname = current_schema()")
	if err != nil {
		return nil, err
	}
	names, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return nil, err
	}
	tableNames := make(map[string]bool, len(names))
	for _, name := range names {
		tableNames[name] = true
	}
	return tableNames, nil
}

func createSchema(ctx context.Context, tx pgx.Tx) error {
	if _, err := tx.Exec(ctx, schemaSQL+questionsSQL+trashSQL+nextLaneSQL); err != nil {
		return fmt.Errorf("create the schema: %w", err)
	}
	if _, err := tx.Exec(ctx, "INSERT INTO schema_meta (version) VALUES ($1)", CurrentSchemaVersion); err != nil {
		return err
	}
	_, err := tx.Exec(ctx,
		"INSERT INTO users (id, name, created_at) VALUES ($1, $2, statement_time_text())",
		LocalUserID, localUserName)
	return err
}

func addMissingColumns(ctx context.Context, tx pgx.Tx) error {
	const findColumn = `SELECT EXISTS (
		SELECT 1 FROM pg_attribute
		WHERE attrelid = $1::text::regclass AND attname = $2 AND NOT attisdropped)`
	for _, addition := range columnAdditions {
		var hasColumn bool
		if err := tx.QueryRow(ctx, findColumn, addition.table, addition.column).Scan(&hasColumn); err != nil {
			return err
		}
		if hasColumn {
			continue
		}
		if _, err := tx.Exec(ctx, addition.statement); err != nil {
			return fmt.Errorf("add %s.%s: %w", addition.table, addition.column, err)
		}
	}
	return nil
}

func requireCurrentVersion(ctx context.Context, tx pgx.Tx, tableNames map[string]bool) error {
	errNoVersion := errors.New("the Postgres database has tables but no schema version, so it is not a Phase999 database: point DATABASE_URL at an empty database")
	if !tableNames["schema_meta"] {
		return errNoVersion
	}
	rows, err := tx.Query(ctx, "SELECT version FROM schema_meta")
	if err != nil {
		return err
	}
	versions, err := pgx.CollectRows(rows, pgx.RowTo[int64])
	if err != nil {
		return err
	}
	if len(versions) == 0 {
		return errNoVersion
	}
	version := versions[0]
	if len(versions) == 1 {
		for upgradeFromVersion[version] != "" {
			if _, err := tx.Exec(ctx, upgradeFromVersion[version]); err != nil {
				return fmt.Errorf("upgrade the schema from version %d: %w", version, err)
			}
			version++
		}
	}
	if len(versions) > 1 || version != CurrentSchemaVersion {
		return fmt.Errorf("the Postgres schema version is %v, but this server needs %d: run the server build that matches the database, or point DATABASE_URL at an empty one", versions, CurrentSchemaVersion)
	}
	return nil
}
