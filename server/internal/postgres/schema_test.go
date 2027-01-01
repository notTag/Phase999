package postgres_test

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/notTag/Phase999/server/internal/adapter"
	"github.com/notTag/Phase999/server/internal/postgres"
	"github.com/notTag/Phase999/server/internal/testsupport"
)

var ctx = context.Background()

func openGateway(t *testing.T, databaseURL string) *postgres.Gateway {
	t.Helper()
	gateway, err := postgres.Open(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(gateway.Close)
	return gateway
}

func newBoardDatabase(t *testing.T) *pgx.Conn {
	t.Helper()
	databaseURL := testsupport.NewPostgresURL(t)
	if err := openGateway(t, databaseURL).EnsureSchema(ctx); err != nil {
		t.Fatal(err)
	}
	return testsupport.ConnectPostgres(t, databaseURL)
}

func postgresLines(t *testing.T, connection *pgx.Conn, query string) []string {
	t.Helper()
	rows, err := connection.Query(ctx, query)
	if err != nil {
		t.Fatalf("#338: %s: %v", query, err)
	}
	lines, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		t.Fatalf("#338: %s: %v", query, err)
	}
	return lines
}

func sqliteLines(t *testing.T, database *sql.DB, query string) []string {
	t.Helper()
	rows, err := database.Query(query)
	if err != nil {
		t.Fatalf("#338: %s: %v", query, err)
	}
	defer rows.Close()
	var lines []string
	for rows.Next() {
		var line string
		if err := rows.Scan(&line); err != nil {
			t.Fatal(err)
		}
		lines = append(lines, line)
	}
	return lines
}

func missingFrom(actual, expected []string) []string {
	var missing []string
	for _, line := range expected {
		if !slices.Contains(actual, line) {
			missing = append(missing, line)
		}
	}
	return missing
}

const (
	sqliteColumns = `
		SELECT lower(printf('%s.%s %s %s %s', tables.name, columns.name,
			columns.type, CASE WHEN columns."notnull" OR columns.pk THEN 'required' ELSE 'optional' END, coalesce(columns.dflt_value, '-')))
		FROM sqlite_schema AS tables JOIN pragma_table_info(tables.name) AS columns
		WHERE tables.type = 'table' AND tables.name NOT LIKE 'sqlite%'`
	postgresColumns = `
		SELECT lower(format('%s.%s %s %s %s', table_name, column_name,
			CASE data_type WHEN 'bigint' THEN 'integer' ELSE data_type END,
			CASE is_nullable WHEN 'NO' THEN 'required' ELSE 'optional' END,
			coalesce(replace(column_default, '::text', ''), '-')))
		FROM information_schema.columns WHERE table_schema = 'public'`
	sqliteIndexes = `
		SELECT printf('%s %s %d %s', indexes.name, tables.name, indexes."unique",
			(SELECT group_concat(name, ',') FROM (SELECT name FROM pragma_index_info(indexes.name) ORDER BY seqno)))
		FROM sqlite_schema AS tables JOIN pragma_index_list(tables.name) AS indexes
		WHERE tables.type = 'table' AND indexes.origin = 'c'`
	postgresIndexes = `
		SELECT format('%s %s %s %s', index_class.relname, table_class.relname, indisunique::int,
			(SELECT string_agg(attname, ',' ORDER BY ordinality) FROM unnest(indkey) WITH ORDINALITY AS keys (attnum, ordinality)
			 JOIN pg_attribute ON attrelid = indrelid AND pg_attribute.attnum = keys.attnum))
		FROM pg_index
		JOIN pg_class AS index_class ON index_class.oid = indexrelid
		JOIN pg_class AS table_class ON table_class.oid = indrelid
		WHERE index_class.relnamespace = 'public'::regnamespace`
	sqliteUniqueKeys = `
		SELECT printf('%s %s %s', tables.name, indexes.origin,
			(SELECT group_concat(name, ',') FROM (SELECT name FROM pragma_index_info(indexes.name) ORDER BY seqno)))
		FROM sqlite_schema AS tables JOIN pragma_index_list(tables.name) AS indexes
		WHERE tables.type = 'table' AND indexes.origin <> 'c'`
	postgresUniqueKeys = `
		SELECT format('%s %s %s', conrelid::regclass, CASE contype WHEN 'p' THEN 'pk' ELSE 'u' END,
			(SELECT string_agg(attname, ',' ORDER BY ordinality) FROM unnest(conkey) WITH ORDINALITY AS keys (attnum, ordinality)
			 JOIN pg_attribute ON attrelid = conrelid AND pg_attribute.attnum = keys.attnum))
		FROM pg_constraint WHERE contype IN ('p', 'u')`
	sqliteForeignKeys = `
		SELECT lower(printf('%s.%s %s.%s %s', tables.name, keys."from", keys."table", keys."to", keys.on_delete))
		FROM sqlite_schema AS tables JOIN pragma_foreign_key_list(tables.name) AS keys WHERE tables.type = 'table'`
	postgresForeignKeys = `
		SELECT format('%s.%s %s.%s %s', conrelid::regclass, child.attname, confrelid::regclass, parent.attname,
			CASE confdeltype WHEN 'c' THEN 'cascade' WHEN 'n' THEN 'set null' ELSE 'no action' END)
		FROM pg_constraint
		JOIN pg_attribute AS child ON child.attrelid = conrelid AND child.attnum = conkey[1]
		JOIN pg_attribute AS parent ON parent.attrelid = confrelid AND parent.attnum = confkey[1]
		WHERE contype = 'f'`
	sqliteTriggers   = `SELECT name || ' ' || tbl_name FROM sqlite_schema WHERE type = 'trigger'`
	postgresTriggers = `SELECT tgname || ' ' || tgrelid::regclass FROM pg_trigger WHERE NOT tgisinternal`
)

func TestPostgresHasEverythingSQLiteHas(t *testing.T) {
	board := newBoardDatabase(t)
	source, _ := testsupport.NewSQLite(t)
	comparisons := []struct {
		name          string
		sqliteQuery   string
		postgresQuery string
		count         int
	}{
		{"tables", "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite%'", "SELECT tablename::text FROM pg_tables WHERE schemaname = 'public'", 17},
		{"columns", sqliteColumns, postgresColumns, 0},
		{"named indexes", sqliteIndexes, postgresIndexes, 12},
		{"unique keys", sqliteUniqueKeys, postgresUniqueKeys, 0},
		{"foreign keys", sqliteForeignKeys, postgresForeignKeys, 0},
		{"triggers", sqliteTriggers, postgresTriggers, 10},
	}
	for _, comparison := range comparisons {
		expected := sqliteLines(t, source, comparison.sqliteQuery)
		actual := postgresLines(t, board, comparison.postgresQuery)
		if missing := missingFrom(actual, expected); len(missing) > 0 {
			t.Errorf("#338: Postgres lacks these %s: %q", comparison.name, missing)
		}
		if len(expected) == 0 || comparison.count > 0 && len(expected) != comparison.count {
			t.Errorf("#338: SQLite has %d %s, want %d", len(expected), comparison.name, comparison.count)
		}
	}

	testsupport.ExecSQLite(t, source, "ALTER TABLE tickets ADD COLUMN added_in_schema_ts_only TEXT")
	drifted := missingFrom(postgresLines(t, board, postgresColumns), sqliteLines(t, source, sqliteColumns))
	if len(drifted) != 1 {
		t.Errorf("#338: the drift check found %q, want the one added column", drifted)
	}
}

func TestPostgresTextSortsByByte(t *testing.T) {
	board := newBoardDatabase(t)
	otherCollations := postgresLines(t, board, `
		SELECT table_name || '.' || column_name FROM information_schema.columns
		WHERE table_schema = 'public' AND data_type = 'text' AND collation_name IS DISTINCT FROM 'C'`)
	if len(otherCollations) > 0 {
		t.Fatalf("#338: columns without the C collation: %q", otherCollations)
	}
	flags := postgresLines(t, board, `
		SELECT table_name || '.' || column_name FROM information_schema.columns
		WHERE table_schema = 'public' AND data_type = 'integer'`)
	checks := postgresLines(t, board, "SELECT conname::text FROM pg_constraint WHERE contype = 'c' AND connamespace = 'public'::regnamespace AND pg_get_constraintdef(oid) LIKE '%ARRAY[0, 1]%'")
	if len(flags) != 18 || len(checks) != len(flags) {
		t.Fatalf("#338: %d flags and %d checks, want 18 of each", len(flags), len(checks))
	}
}

const boardRows = `
	INSERT INTO projects (path, name, status, priority, notes, source, has_git, has_package_json, has_readme, last_scanned_at)
	VALUES ('/p', 'p', 's', 'p', '', 's', 1, 0, 0, 'now');
	INSERT INTO swim_lanes (id, project_path, name, agent_prompt, agent_file_path, position, closes_ticket)
	VALUES ('todo', '/p', 'Todo', '', '', 0, 0), ('doing', '/p', 'Doing', '', '', 1, 0),
	       ('done', '/p', 'Done', '', '', 2, 1), ('shipped', '/p', 'Shipped', '', '', 3, 1)`

func insertTicket(id string, number int, lane, updatedAt string) string {
	return fmt.Sprintf(`INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at, updated_at, lane_position, lane_position_lane_id)
		VALUES ('%s', '/p', '%s', %d, 't', '', 'created', %s, 4, '%s')`, id, lane, number, updatedAt, lane)
}

func askQuestion(id, ticketID, lane string) string {
	return fmt.Sprintf(`INSERT INTO questions (id, project_path, ticket_id, ticket_number, lane_id, asker, question, asked_at)
		VALUES ('%s', '/p', '%s', 1, '%s', 'ticket-agent', 'q', 'asked')`, id, ticketID, lane)
}

func TestQuestionRulesMatchSQLite(t *testing.T) {
	board := newBoardDatabase(t)
	source, _ := testsupport.NewSQLite(t)
	testsupport.ExecSQLite(t, source, "PRAGMA foreign_keys = ON")
	steps := []struct {
		statement string
		isRefused bool
	}{
		{boardRows, false},
		{insertTicket("a", 1, "todo", "NULL"), false},
		{insertTicket("b", 2, "todo", "NULL"), false},
		{askQuestion("open", "a", "todo"), false},
		{askQuestion("outliving", "a", "todo"), false},
		{"UPDATE questions SET outlives_lane = 1 WHERE id = 'outliving'", false},
		{askQuestion("answered", "a", "todo"), false},
		{"UPDATE questions SET state = 'answered', answer = ' yes ', answered_at = 'then' WHERE id = 'answered'", false},
		{askQuestion("neighbour", "b", "todo"), false},
		{"INSERT INTO questions (id, project_path, lane_id, asker, question, asked_at) VALUES ('board', '/p', 'todo', 'lane-orchestrator', 'q', 'asked')", false},
		{"UPDATE questions SET asker = 'user'", true},
		{"UPDATE questions SET question = ' ' || chr(9) || chr(10) || chr(13)", true},
		{"UPDATE questions SET answer = '' WHERE id = 'answered'", true},
		{"UPDATE questions SET answer = 'x' WHERE id = 'open'", true},
		{"UPDATE questions SET answered_at = 'x' WHERE id = 'open'", true},
		{"UPDATE questions SET delivered_at = 'x' WHERE id = 'open'", true},
		{"UPDATE questions SET state = 'answered' WHERE id = 'open'", true},
		{"UPDATE questions SET state = 'over', ended_at = 'x' WHERE id = 'open'", true},
		{"UPDATE questions SET state = 'over', over_reason = 'moved' WHERE id = 'open'", true},
		{"UPDATE questions SET state = 'withdrawn' WHERE id = 'open'", true},
		{"UPDATE questions SET over_reason = 'moved' WHERE id = 'open'", true},
		{"UPDATE questions SET ended_at = 'x' WHERE id = 'open'", true},
		{"UPDATE questions SET ticket_number = NULL WHERE id = 'open'", true},
		{"UPDATE tickets SET lane_id = 'todo', title = 'same lane' WHERE id = 'a'", false},
		{"UPDATE tickets SET lane_id = 'doing' WHERE id = 'a'", false},
		{"UPDATE questions SET state = 'open', over_reason = NULL, ended_at = NULL WHERE id = 'open'", false},
		{"UPDATE tickets SET lane_id = 'done' WHERE id = 'a'", false},
		{"DELETE FROM tickets WHERE id = 'a'", false},
		{"DELETE FROM projects WHERE path = '/p'", false},
	}
	const questionState = `SELECT id || '|' || state || '|' || coalesce(over_reason, '-') || '|' || coalesce(ended_at, '-') || '|' || coalesce(answer, '-')
		|| '|' || coalesce(CAST(ticket_number AS text), '-') FROM questions ORDER BY id`
	for _, step := range steps {
		_, sqliteErr := source.Exec(strings.ReplaceAll(step.statement, "chr(", "char("))
		_, postgresErr := board.Exec(ctx, step.statement)
		if (sqliteErr != nil) != step.isRefused || (postgresErr != nil) != step.isRefused {
			t.Fatalf("#450: %s\nSQLite:   %v\nPostgres: %v", step.statement, sqliteErr, postgresErr)
		}
		expected := withoutTimes(sqliteLines(t, source, questionState))
		actual := withoutTimes(postgresLines(t, board, questionState))
		if !slices.Equal(expected, actual) {
			t.Fatalf("#450: after %s\nSQLite:   %q\nPostgres: %q", step.statement, expected, actual)
		}
	}
}

func setNextLane(pick, rules string) string {
	return fmt.Sprintf("UPDATE tickets SET move_to_lane_id = '%s', next_lane_rules_json = '%s'", pick, rules)
}

func nextLaneRule(rule, lane string) string {
	return fmt.Sprintf(`[{"rule":"%s","laneId":"%s"}]`, rule, lane)
}

func TestTriggersMatchSQLite(t *testing.T) {
	board := newBoardDatabase(t)
	source, _ := testsupport.NewSQLite(t)
	steps := []string{
		boardRows,
		insertTicket("open", 1, "todo", "'updated'"),
		insertTicket("closed", 2, "done", "NULL"),
		insertTicket("waiting", 3, "unassigned", "'updated'"),
		insertTicket("never-updated", 4, "unassigned", "NULL"),
		"UPDATE tickets SET lane_id = 'doing' WHERE id = 'open'",
		"UPDATE tickets SET lane_id = 'doing', title = 'same lane' WHERE id = 'open'",
		"UPDATE tickets SET lane_id = 'done', lane_position = 7, lane_position_lane_id = 'done' WHERE id = 'open'",
		"UPDATE tickets SET closed_at = 'kept' WHERE id = 'open'",
		"UPDATE tickets SET lane_id = 'shipped' WHERE id = 'open'",
		"UPDATE tickets SET lane_id = 'todo' WHERE id = 'open'",
		"UPDATE tickets SET lane_id = 'shipped' WHERE lane_id IN ('todo', 'done')",
		"UPDATE swim_lanes SET closes_ticket = 0 WHERE id = 'shipped'",
		"UPDATE swim_lanes SET closes_ticket = 1 WHERE id = 'shipped'",
		"UPDATE swim_lanes SET closes_ticket = 1, name = 'same flag' WHERE id = 'shipped'",
		`INSERT INTO swim_lanes (id, project_path, name, agent_prompt, agent_file_path, position, closes_ticket, is_unassigned)
		 VALUES ('unassigned', '/p', 'No status', '', '', 9, 1, 1)`,
		"DELETE FROM tickets WHERE id = 'waiting'",
		setNextLane("doing", nextLaneRule("", "doing")),
		"UPDATE tickets SET lane_id = lane_id, title = 'same lane'",
		"UPDATE tickets SET lane_id = 'doing'",
		setNextLane("todo", `[ { "rule" : " \n\t", "laneId" : "todo" } ]`),
		"UPDATE tickets SET lane_id = 'done', move_to_lane_id = 'todo', next_lane_rules_json = '" + nextLaneRule("", "todo") + "'",
		setNextLane("todo", nextLaneRule("", "todo")),
		"UPDATE tickets SET lane_id = 'todo', move_to_lane_id = 'doing', next_lane_rules_json = '" + nextLaneRule("", "doing") + "'",
		setNextLane("doing", nextLaneRule("has UI", "doing")),
		"UPDATE tickets SET lane_id = 'doing'",
		setNextLane("done", "["+strings.Trim(nextLaneRule("", "done"), "[]")+","+strings.Trim(nextLaneRule("", "todo"), "[]")+"]"),
		"UPDATE tickets SET lane_id = 'done'",
		setNextLane("todo", nextLaneRule("", "")),
		"UPDATE tickets SET lane_id = 'todo'",
		setNextLane("doing", "[{broken"),
		"UPDATE tickets SET lane_id = 'doing'",
		setNextLane("done", `{"rule":"","laneId":"done"}`),
		"UPDATE tickets SET lane_id = 'done'",
		setNextLane("todo", ""),
		"UPDATE tickets SET lane_id = 'todo'",
	}
	const ticketState = `SELECT id || '|' || lane_id || '|' || coalesce(closed_at, 'null') || '|' || coalesce(CAST(lane_position AS text), 'null')
		|| '|' || coalesce(lane_position_lane_id, 'null')
		|| '|' || coalesce(move_to_lane_id, 'null') || '|' || coalesce(next_lane_rules_json, 'null') FROM tickets ORDER BY id`
	const visitState = `SELECT ticket_id || '|' || lane_id || '|' || entered_at || '|' || coalesce(left_at, 'null') || '|' || CAST(backfilled AS text)
		FROM ticket_lane_visits ORDER BY ticket_id, id`
	testsupport.ExecSQLite(t, source, "PRAGMA foreign_keys = ON")

	for _, step := range steps {
		testsupport.ExecSQLite(t, source, step)
		if _, err := board.Exec(ctx, step); err != nil {
			t.Fatalf("#338: %s: %v", step, err)
		}
		for _, query := range []string{ticketState, visitState} {
			expected := withoutTimes(sqliteLines(t, source, query))
			actual := withoutTimes(postgresLines(t, board, query))
			if !slices.Equal(expected, actual) {
				t.Fatalf("#338: after %s\nSQLite:   %q\nPostgres: %q", step, expected, actual)
			}
		}
	}
}

func withoutTimes(lines []string) []string {
	triggerTime := regexp.MustCompile(`\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z`)
	replaced := triggerTime.ReplaceAllString(strings.Join(lines, "\n"), "<time>")
	return strings.Split(replaced, "\n")
}

func TestMovesInOneTransactionGetTheirOwnTime(t *testing.T) {
	board := newBoardDatabase(t)
	for _, statement := range []string{
		boardRows,
		insertTicket("a", 1, "todo", "NULL"),
		"BEGIN",
		"UPDATE tickets SET lane_id = 'doing' WHERE id = 'a'",
		"SELECT pg_sleep(0.02)",
		"UPDATE tickets SET lane_id = 'done' WHERE id = 'a'",
		"COMMIT",
	} {
		if _, err := board.Exec(ctx, statement); err != nil {
			t.Fatal(err)
		}
	}
	times := postgresLines(t, board, "SELECT entered_at FROM ticket_lane_visits ORDER BY id")
	if len(times) != 3 || times[1] >= times[2] {
		t.Fatalf("#338: visit times are %q", times)
	}
}

func TestEnsureSchemaRunsOnceAcrossServers(t *testing.T) {
	databaseURL := testsupport.NewPostgresURL(t)
	var group sync.WaitGroup
	for range 5 {
		gateway := openGateway(t, databaseURL)
		group.Go(func() {
			if err := gateway.EnsureSchema(ctx); err != nil {
				t.Errorf("#338: %v", err)
			}
		})
	}
	group.Wait()
	board := testsupport.ConnectPostgres(t, databaseURL)
	versions := postgresLines(t, board, "SELECT version::text FROM schema_meta")
	users := postgresLines(t, board, "SELECT id || '|' || name || '|' || (created_at ~ '^[0-9-]{10}T[0-9:]{8}\\.[0-9]{3}Z$') FROM users")
	if !slices.Equal(versions, []string{"17"}) || !slices.Equal(users, []string{"local|Local|true"}) {
		t.Fatalf("#338: got versions %q and users %q", versions, users)
	}
}

const dropLaneRunners = "ALTER TABLE swim_lanes DROP COLUMN agent_runner, DROP COLUMN orchestrator_runner, DROP COLUMN agent_script_path, DROP COLUMN orchestrator_script_path;"

func TestEnsureSchemaAddsStoryPointsToAnOlderDatabase(t *testing.T) {
	databaseURL := testsupport.NewPostgresURL(t)
	if err := openGateway(t, databaseURL).EnsureSchema(ctx); err != nil {
		t.Fatal(err)
	}
	testsupport.ExecPostgres(t, databaseURL, "ALTER TABLE tickets DROP COLUMN story_points;"+boardRows+";"+insertTicket("a", 1, "todo", "NULL"))
	board := testsupport.ConnectPostgres(t, databaseURL)
	const ticketsWithoutPoints = "SELECT (to_jsonb(tickets) - 'story_points')::text FROM tickets ORDER BY id"
	before := postgresLines(t, board, ticketsWithoutPoints)
	for range 2 {
		if err := openGateway(t, databaseURL).EnsureSchema(ctx); err != nil {
			t.Fatal(err)
		}
	}
	after := postgresLines(t, board, ticketsWithoutPoints)
	sized := postgresLines(t, board, "SELECT count(story_points)::text FROM tickets")
	if len(before) == 0 || !slices.Equal(before, after) || !slices.Equal(sized, []string{"0"}) {
		t.Fatalf("#438: tickets went from %q to %q with %q sized", before, after, sized)
	}
}

func TestEnsureSchemaUpgradesOlderVersions(t *testing.T) {
	const (
		dropNextLane      = "DROP FUNCTION tickets_next_lane_on_move, unconditional_next_lane CASCADE; UPDATE schema_meta SET version = 16;"
		dropTrash         = dropNextLane + "DROP TABLE trashed_tickets; ALTER TABLE tickets DROP COLUMN restored_at; UPDATE schema_meta SET version = 15;"
		dropQuestions     = dropTrash + "DROP TABLE questions; DROP FUNCTION tickets_questions_over_on_move, tickets_questions_over_on_delete CASCADE; UPDATE schema_meta SET version = 14;"
		dropStartRequests = dropQuestions + "ALTER TABLE tickets DROP COLUMN start_request_json, DROP COLUMN start_refusal_json; UPDATE schema_meta SET version = 13;"
		dropTicketWaits   = dropStartRequests + "ALTER TABLE tickets DROP COLUMN waits_for_json, DROP COLUMN hold_lane_id; UPDATE schema_meta SET version = 12;"
	)
	wantColumns := []string{
		"agent_runner text C", "agent_script_path text C", "hold_lane_id text C", "orchestrator_runner text C", "orchestrator_script_path text C",
		"restored_at text C", "start_refusal_json text C", "start_request_json text C", "status_before_hidden text C", "variables_json text C", "waits_for_json text C",
	}
	wantLanes := []string{"todo|", "doing|", "done|", "shipped|"}
	cases := []struct{ name, statements string }{
		{"version 16", dropNextLane},
		{"version 15", dropTrash},
		{"version 14", dropQuestions},
		{"version 13", dropStartRequests},
		{"with variables", dropTicketWaits},
		{"#397 without variables", dropTicketWaits + "ALTER TABLE projects DROP COLUMN variables_json"},
		{"#374 without the status before hidden", "ALTER TABLE projects DROP COLUMN status_before_hidden;"},
		{"#380 without lane runners", dropTicketWaits + dropLaneRunners},
	}
	for _, testCase := range cases {
		t.Run(testCase.name, func(t *testing.T) {
			databaseURL := testsupport.NewPostgresURL(t)
			gateway := openGateway(t, databaseURL)
			if err := gateway.EnsureSchema(ctx); err != nil {
				t.Fatal(err)
			}
			testsupport.ExecPostgres(t, databaseURL, boardRows+";"+insertTicket("kept", 1, "todo", "NULL")+";"+testCase.statements)
			for range 2 {
				if err := gateway.EnsureSchema(ctx); err != nil {
					t.Fatalf("#441: %v", err)
				}
			}
			board := testsupport.ConnectPostgres(t, databaseURL)
			versions := postgresLines(t, board, "SELECT version::text FROM schema_meta")
			columns := postgresLines(t, board, "SELECT DISTINCT concat_ws(' ', column_name, data_type, collation_name) FROM information_schema.columns WHERE table_name IN ('projects', 'swim_lanes', 'tickets') AND column_name IN ('agent_runner', 'agent_script_path', 'hold_lane_id', 'orchestrator_runner', 'orchestrator_script_path', 'restored_at', 'start_refusal_json', 'start_request_json', 'status_before_hidden', 'variables_json', 'waits_for_json') ORDER BY 1")
			tickets := postgresLines(t, board, "SELECT id FROM tickets")
			lanes := postgresLines(t, board, "SELECT id || '|' || agent_runner || orchestrator_runner || agent_script_path || orchestrator_script_path FROM swim_lanes ORDER BY position")
			if !slices.Equal(lanes, wantLanes) {
				t.Errorf("#380: got lanes %q", lanes)
			}
			if !slices.Equal(versions, []string{"17"}) || !slices.Equal(columns, wantColumns) || !slices.Equal(tickets, []string{"kept"}) {
				t.Fatalf("#441: got versions %q, columns %q and tickets %q", versions, columns, tickets)
			}
			testsupport.ExecPostgres(t, databaseURL, askQuestion("asked", "kept", "todo")+"; UPDATE tickets SET lane_id = 'doing'")
			questions := postgresLines(t, board, "SELECT state || '|' || over_reason FROM questions")
			if !slices.Equal(questions, []string{"over|moved"}) {
				t.Fatalf("#450: got questions %q", questions)
			}
			trash := postgresLines(t, board, "SELECT count(*)::text FROM trashed_tickets")
			if !slices.Equal(trash, []string{"0"}) {
				t.Fatalf("#449: got %q trashed tickets", trash)
			}
		})
	}
}

func TestEnsureSchemaClearsNextLanesAlreadyLeft(t *testing.T) {
	databaseURL := testsupport.NewPostgresURL(t)
	gateway := openGateway(t, databaseURL)
	if err := gateway.EnsureSchema(ctx); err != nil {
		t.Fatal(err)
	}
	board := testsupport.ConnectPostgres(t, databaseURL)
	upgradeAndRead := func() []string {
		testsupport.ExecPostgres(t, databaseURL, "DROP FUNCTION tickets_next_lane_on_move, unconditional_next_lane CASCADE; UPDATE schema_meta SET version = 16")
		if err := gateway.EnsureSchema(ctx); err != nil {
			t.Fatal(err)
		}
		return postgresLines(t, board, "SELECT coalesce(move_to_lane_id, '-') || '|' || coalesce(next_lane_rules_json, '-') FROM tickets")
	}
	testsupport.ExecPostgres(t, databaseURL, boardRows+";"+insertTicket("a", 1, "todo", "NULL")+"; UPDATE tickets SET lane_id = 'doing'")
	cases := []struct{ pick, rules, want string }{
		{"todo", nextLaneRule("", "todo"), "-|-"},
		{"done", nextLaneRule("", "doing"), "done|" + nextLaneRule("", "doing")},
		{"todo", nextLaneRule("is a bug", "todo"), "-|" + nextLaneRule("is a bug", "todo")},
		{"done", "[{broken", "done|[{broken"},
	}
	for _, testCase := range cases {
		testsupport.ExecPostgres(t, databaseURL, setNextLane(testCase.pick, testCase.rules))
		if got := upgradeAndRead(); !slices.Equal(got, []string{testCase.want}) {
			t.Errorf("#368: got %q, want %q", got, testCase.want)
		}
	}
}

func TestEnsureSchemaRefusesOtherDatabases(t *testing.T) {
	cases := []struct{ name, statements, message string }{
		{"older version", "CREATE TABLE schema_meta (version bigint); INSERT INTO schema_meta VALUES (11)", "[11]"},
		{"newer version", "CREATE TABLE schema_meta (version bigint); INSERT INTO schema_meta VALUES (18)", "[18]"},
		{"tables without a version", "CREATE TABLE other (id int)", "no schema version"},
		{"empty version table", "CREATE TABLE schema_meta (version bigint)", "no schema version"},
	}
	for _, testCase := range cases {
		t.Run("#338 "+testCase.name, func(t *testing.T) {
			databaseURL := testsupport.NewPostgresURL(t)
			testsupport.ExecPostgres(t, databaseURL, testCase.statements)
			err := openGateway(t, databaseURL).EnsureSchema(ctx)
			if err == nil || !strings.Contains(err.Error(), testCase.message) {
				t.Fatalf("got %v", err)
			}
		})
	}
	t.Run("#338 other encoding", func(t *testing.T) {
		err := openGateway(t, testsupport.NewSQLASCIIPostgresURL(t)).EnsureSchema(ctx)
		if err == nil || !strings.Contains(err.Error(), "SQL_ASCII") {
			t.Fatalf("got %v", err)
		}
	})
}

func TestEnsureSchemaDoesNotWaitForReadersOnACurrentDatabase(t *testing.T) {
	databaseURL := testsupport.NewPostgresURL(t)
	gateway := openGateway(t, databaseURL)
	if err := gateway.EnsureSchema(ctx); err != nil {
		t.Fatal(err)
	}
	reader, err := testsupport.ConnectPostgres(t, databaseURL).Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer reader.Rollback(ctx)
	if _, err := reader.Exec(ctx, "LOCK TABLE projects IN ACCESS SHARE MODE"); err != nil {
		t.Fatal(err)
	}
	startupContext, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	if err := gateway.EnsureSchema(startupContext); err != nil {
		t.Fatalf("#397: got %v", err)
	}
}

func TestUnreachableDatabaseIsUnavailable(t *testing.T) {
	databaseURL := testsupport.NewPostgresURL(t)
	gateway := openGateway(t, databaseURL)
	if err := gateway.EnsureSchema(ctx); err != nil {
		t.Fatal(err)
	}
	testsupport.DropPostgresURL(t, databaseURL)
	for range 3 {
		if _, err := gateway.SchemaVersion(ctx); !errors.Is(err, adapter.ErrDatabaseUnavailable) {
			t.Fatalf("#338: got %v", err)
		}
	}
}

func TestConnectionErrorsHideThePassword(t *testing.T) {
	for _, databaseURL := range []string{
		"postgres://user:hunter2@127.0.0.1:1/none",
		"postgres://user:hunter2@127.0.0.1:port/none",
		"postgres://user:hunter2%zz@127.0.0.1/none",
		"postgres://user:12/hunter2@127.0.0.1:1/none",
	} {
		gateway, err := postgres.Open(ctx, databaseURL)
		if err == nil {
			err = gateway.EnsureSchema(ctx)
			gateway.Close()
		}
		if err == nil || strings.Contains(err.Error(), "hunter2") {
			t.Errorf("#338: got %v", err)
		}
	}
}
