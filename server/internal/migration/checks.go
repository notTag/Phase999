package migration

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"

	"github.com/notTag/Phase999/server/internal/postgres"
)

const (
	openInApp       = "Open the file in the current app once, then run the migration again."
	correctTheValue = "Correct it in the source file, then run the migration again."
	correctThePath  = "If the same tickets are still listed, correct the paths in their images_json."
	deletesTheRow   = "That launch deletes the row, so give it a valid project first if you need it."
)

type repairableProblem struct {
	countQuery  string
	description string
}

var repairableProblems = []repairableProblem{
	{
		countQuery:  "SELECT count(*) FROM workflows WHERE display_number IS NULL",
		description: "workflows have no display number",
	},
	{
		countQuery: `SELECT count(*) FROM lane_store AS entry
			WHERE NOT EXISTS (SELECT 1 FROM lane_store_versions WHERE CAST(entry_id AS TEXT) = CAST(entry.id AS TEXT))`,
		description: "lane store entries have no version",
	},
	{
		countQuery: `SELECT count(*) FROM workflow_store AS entry
			WHERE NOT EXISTS (SELECT 1 FROM workflow_store_versions WHERE CAST(entry_id AS TEXT) = CAST(entry.id AS TEXT))`,
		description: "workflow store entries have no version",
	},
}

func (snapshot *snapshot) requireCurrentVersion(ctx context.Context) error {
	hasVersionTable, err := snapshot.count(ctx, "SELECT count(*) FROM sqlite_schema WHERE type = 'table' AND name = 'schema_meta'")
	if err != nil {
		return err
	}
	if hasVersionTable == 0 {
		return errors.New("the SQLite file has no schema version. If it is a Phase999 database: " + openInApp)
	}
	versions, err := snapshot.strings(ctx, "SELECT CAST(version AS TEXT) FROM schema_meta")
	if err != nil {
		return err
	}
	currentVersion := fmt.Sprint(postgres.CurrentSchemaVersion)
	if slices.Equal(versions, []string{currentVersion}) {
		return nil
	}
	newerVersions, err := snapshot.count(ctx, "SELECT count(*) FROM schema_meta WHERE version > ?", postgres.CurrentSchemaVersion)
	if err != nil {
		return err
	}
	remedy := openInApp
	if newerVersions > 0 {
		remedy = "Use the server build that matches the app that wrote this file."
	}
	return fmt.Errorf("the SQLite schema version is [%s], but this migration needs %s. %s", strings.Join(versions, ", "), currentVersion, remedy)
}

func (snapshot *snapshot) skippableColumns(ctx context.Context, tables []postgres.Table) ([]string, error) {
	tableNames, err := snapshot.strings(ctx, `SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite\_%' ESCAPE '\' ORDER BY name`)
	if err != nil {
		return nil, err
	}
	var skipped, problems []string
	for _, table := range tables {
		if !slices.Contains(tableNames, table.Name) {
			problems = append(problems, fmt.Sprintf("the table %s is missing. %s", table.Name, openInApp))
		}
	}
	for _, tableName := range tableNames {
		knownColumns := columnNames(tables, tableName)
		sourceColumns, err := snapshot.strings(ctx, "SELECT name FROM pragma_table_xinfo(?)", tableName)
		if err != nil {
			return nil, err
		}
		for _, columnName := range knownColumns {
			if !slices.Contains(sourceColumns, columnName) {
				problems = append(problems, fmt.Sprintf("the column %s.%s is missing. %s", tableName, columnName, openInApp))
			}
		}
		for _, columnName := range sourceColumns {
			if slices.Contains(knownColumns, columnName) {
				continue
			}
			unknownColumn := tableName + "." + columnName
			filledRows, err := snapshot.count(ctx, fmt.Sprintf("SELECT count(*) FROM %s WHERE %s <> ''", quoteName(tableName), quoteName(columnName)))
			if err != nil {
				return nil, err
			}
			if filledRows > 0 {
				problems = append(problems, fmt.Sprintf(
					"%s holds data in %d rows, but Postgres has no such column. Use a server build that has it, or clear the column if the data is not needed.",
					unknownColumn, filledRows))
				continue
			}
			skipped = append(skipped, unknownColumn)
		}
	}
	return skipped, refusal(problems)
}

func columnNames(tables []postgres.Table, tableName string) []string {
	for _, table := range tables {
		if table.Name != tableName {
			continue
		}
		names := make([]string, 0, len(table.Columns))
		for _, column := range table.Columns {
			names = append(names, column.Name)
		}
		return names
	}
	return nil
}

func (snapshot *snapshot) requireSoundRows(ctx context.Context, tables []postgres.Table) error {
	problems, err := snapshot.foreignKeyProblems(ctx)
	if err != nil {
		return err
	}
	for _, problem := range repairableProblems {
		affectedRows, err := snapshot.count(ctx, problem.countQuery)
		if err != nil {
			return err
		}
		if affectedRows > 0 {
			problems = append(problems, fmt.Sprintf("%d %s. %s", affectedRows, problem.description, openInApp))
		}
	}
	ticketsInOldFolders, err := snapshot.strings(ctx, `
		SELECT id FROM (
			SELECT CAST(id AS TEXT) AS id, CAST(images_json AS TEXT) AS images FROM tickets
			UNION ALL
			SELECT CAST(id AS TEXT), CASE WHEN json_valid(CAST(ticket_json AS TEXT)) THEN CAST(ticket_json AS TEXT) ->> '$.images_json' END
			FROM trashed_tickets
		)
		WHERE instr(images, '/Project999/attachments/') > 0 OR instr(images, '/Project Tracker/attachments/') > 0
		ORDER BY id`)
	if err != nil {
		return err
	}
	if len(ticketsInOldFolders) > 0 {
		problems = append(problems, fmt.Sprintf("tickets %q point at an old attachments folder. %s %s", ticketsInOldFolders, openInApp, correctThePath))
	}
	unrestorableTickets, err := snapshot.unrestorableTickets(ctx, tables)
	if err != nil {
		return err
	}
	problems = append(problems, unrestorableTickets...)
	localUsers, err := snapshot.count(ctx, "SELECT count(*) FROM users WHERE CAST(id AS TEXT) = ?", postgres.LocalUserID)
	if err != nil {
		return err
	}
	if localUsers == 0 {
		problems = append(problems, fmt.Sprintf("the %q user is missing. %s", postgres.LocalUserID, openInApp))
	}
	return refusal(problems)
}

type foreignKeyViolation struct {
	table        string
	rowID        int64
	parent       string
	column       string
	parentColumn string
}

func (snapshot *snapshot) foreignKeyProblems(ctx context.Context) ([]string, error) {
	violations, err := snapshot.foreignKeyViolations(ctx)
	if err != nil {
		return nil, err
	}
	var problems []string
	for _, violation := range violations {
		parentExists, err := snapshot.parentExistsAsText(ctx, violation)
		if err != nil {
			return nil, err
		}
		if parentExists {
			continue
		}
		rowKey, err := snapshot.rowKey(ctx, violation.table, violation.rowID)
		if err != nil {
			return nil, err
		}
		remedy := fmt.Sprintf("The app does not repair this: give the row a valid %s, or delete the row.", violation.column)
		switch {
		case violation.parent == "projects":
			remedy = openInApp + " " + deletesTheRow
		case violation.table == "ticket_lane_visits" && violation.parent == "tickets":
			remedy = openInApp
		}
		problems = append(problems, fmt.Sprintf("%s %s: %s names a row that is not in %s. %s",
			violation.table, rowKey, violation.column, violation.parent, remedy))
	}
	return problems, nil
}

func (snapshot *snapshot) parentExistsAsText(ctx context.Context, violation foreignKeyViolation) (bool, error) {
	query := fmt.Sprintf("SELECT count(*) FROM %s WHERE CAST(%s AS TEXT) = (SELECT CAST(%s AS TEXT) FROM %s WHERE rowid = ?)",
		quoteName(violation.parent), quoteName(violation.parentColumn), quoteName(violation.column), quoteName(violation.table))
	matchingParents, err := snapshot.count(ctx, query, violation.rowID)
	return matchingParents > 0, err
}

func (snapshot *snapshot) foreignKeyViolations(ctx context.Context) ([]foreignKeyViolation, error) {
	rows, err := snapshot.database.QueryContext(ctx, `
		SELECT violation."table", violation.rowid, violation.parent, foreign_key."from", foreign_key."to"
		FROM pragma_foreign_key_check AS violation
		JOIN pragma_foreign_key_list(violation."table") AS foreign_key ON foreign_key.id = violation.fkid`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var violations []foreignKeyViolation
	for rows.Next() {
		var violation foreignKeyViolation
		if err := rows.Scan(&violation.table, &violation.rowID, &violation.parent, &violation.column, &violation.parentColumn); err != nil {
			return nil, err
		}
		violations = append(violations, violation)
	}
	return violations, rows.Err()
}

func refusal(problems []string) error {
	if len(problems) == 0 {
		return nil
	}
	return fmt.Errorf("the SQLite file can't be migrated:\n- %s", strings.Join(problems, "\n- "))
}
