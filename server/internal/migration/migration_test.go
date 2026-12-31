package migration

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"

	"github.com/notTag/Phase999/server/internal/adapter"
	"github.com/notTag/Phase999/server/internal/postgres"
	"github.com/notTag/Phase999/server/internal/testsupport"
)

var ctx = context.Background()

const boardRows = `
	INSERT INTO projects (path, name, status, priority, notes, source, has_git, has_package_json, has_readme, last_scanned_at)
	VALUES ('/p', 'p', 's', 'p', '', 's', 1, 0, 0, 'now');
	INSERT INTO swim_lanes (id, project_path, name, agent_prompt, agent_file_path, position, closes_ticket)
	VALUES ('todo', '/p', 'Todo', '', '', 0, 0), ('done', '/p', 'Done', '', '', 1, 1);
	INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at, images_json, story_points)
	VALUES ('open', '/p', 'todo', 1, 'Ünïcode ✓', '', 'created', '["/x/Phase999/attachments/t302-rename-to-project999.md"]', 5),
	       ('closed', '/p', 'done', 2, 't', '{broken json', 'created', NULL, NULL);
	UPDATE tickets SET closed_at = '2020-01-01T00:00:00.000Z' WHERE id = 'closed';
	UPDATE ticket_lane_visits SET id = id + 40, entered_at = '2020-01-01T00:00:00.000Z', backfilled = 1;
	INSERT INTO workflows (id, project_path, name, position, lanes_json, display_number) VALUES ('w', '/p', 'w', 0, '[]', '123');
	INSERT INTO lane_store VALUES ('entry', 'todo', '/p', 'Todo', '{}', '', '', 'a', 'a');
	INSERT INTO lane_store_versions (rowid, id, entry_id, lane_json, published_by_project_path, published_at)
	VALUES (3, 'z-first', 'entry', '{}', '/p', 'same'), (7, 'm-second', 'entry', '{}', '/p', 'same'), (9, 'a-third', 'entry', '{}', '/p', 'same')`

const (
	savedTicket = `'{"id":"trashed","project_path":"/p","number":7,"title":"Trashed ✓","lane_id":"todo","description":"","created_at":"c","lane_position":9007199254740993,"model":"","full_auto":0,"added_by_a_later_app":1}'`
	savedVisits = `'[{"lane_id":"todo","entered_at":"e","left_at":null,"backfilled":1}]'`
)

func trashWith(ticketJSON, laneVisitsJSON string) string {
	return "INSERT INTO trashed_tickets VALUES ('trashed', '/p', 7, 't', 'todo', 'Todo', 'd', " + ticketJSON + ", " + laneVisitsJSON + ")"
}

type fixture struct {
	source      *sql.DB
	sourcePath  string
	databaseURL string
	gateway     *postgres.Gateway
}

func newFixture(t *testing.T) fixture {
	t.Helper()
	t.Setenv("TMPDIR", t.TempDir())
	source, sourcePath := testsupport.NewSQLite(t)
	testsupport.ExecSQLite(t, source, boardRows)
	databaseURL := testsupport.NewPostgresURL(t)
	gateway, err := postgres.Open(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(gateway.Close)
	return fixture{source: source, sourcePath: sourcePath, databaseURL: databaseURL, gateway: gateway}
}

func (fixture fixture) query(t *testing.T, query string) []string {
	t.Helper()
	rows, err := testsupport.ConnectPostgres(t, fixture.databaseURL).Query(ctx, query)
	if err != nil {
		t.Fatalf("#338: %v", err)
	}
	lines, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		t.Fatalf("#338: %v", err)
	}
	return lines
}

func (fixture fixture) requireEmptyTarget(t *testing.T) {
	t.Helper()
	tables := fixture.query(t, "SELECT tablename::text FROM pg_tables WHERE schemaname = 'public'")
	if len(tables) > 0 {
		t.Fatalf("#338: the refused migration left tables %q", tables)
	}
}

func requireNoSnapshot(t *testing.T) {
	t.Helper()
	leftovers, err := filepath.Glob(filepath.Join(os.TempDir(), "phase999-migration-*"))
	if err != nil || len(leftovers) > 0 {
		t.Fatalf("#338: snapshots left behind: %q %v", leftovers, err)
	}
}

func fileHash(t *testing.T, path string) [32]byte {
	t.Helper()
	content, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	return sha256.Sum256(content)
}

func TestMigrationCopiesEverything(t *testing.T) {
	fixture := newFixture(t)
	testsupport.ExecSQLite(t, fixture.source, "PRAGMA wal_checkpoint(TRUNCATE)")
	testsupport.ExecSQLite(t, fixture.source, `
		PRAGMA wal_autocheckpoint = 0;
		ALTER TABLE swim_lanes ADD COLUMN auto_run_json TEXT;
		UPDATE tickets SET description = CAST('from readfile ✓' AS BLOB) WHERE id = 'open';
		UPDATE tickets SET start_request_json = '{"id":"r2","laneId":"todo"}', start_refusal_json = '{"id":"r1","laneId":"todo","reason":"✗"}' WHERE id = 'open';
		UPDATE users SET name = CAST('' AS BLOB);
		INSERT INTO questions (id, project_path, ticket_id, ticket_number, lane_id, asker, session_id, question, recommendation, outlives_lane, state, answer, over_reason, asked_at, answered_at, delivered_at, ended_at) VALUES
			('1', '/p', 'open', 1, 'todo', 'ticket-agent', 's', ' "q" $(x) ✓' || char(10), 'r', 1, 'open', NULL, NULL, 'a', NULL, NULL, NULL),
			('2', '/p', 'open', 1, 'todo', 'lead', NULL, 'q', NULL, 0, 'answered', ' yes ', NULL, 'a', 'b', 'c', NULL),
			('3', '/p', 'gone', 9, 'todo', 'ticket-agent', NULL, 'q', NULL, 0, 'over', NULL, 'deleted', 'a', NULL, NULL, 'd'),
			('4', '/p', NULL, NULL, 'todo', 'lane-orchestrator', NULL, 'q', NULL, 0, 'withdrawn', NULL, NULL, 'a', NULL, NULL, 'd');
		UPDATE tickets SET restored_at = 'r' WHERE id = 'open';
		INSERT INTO trashed_tickets VALUES ('trashed', '/p', 7, 'Trashed ✓', 'todo', 'Todo', 'd', `+savedTicket+`, `+savedVisits+`)`)
	hashBefore := fileHash(t, fixture.sourcePath)
	walHashBefore := fileHash(t, fixture.sourcePath+"-wal")

	var output strings.Builder
	if err := Run(ctx, fixture.sourcePath, fixture.gateway, &output); err != nil {
		t.Fatalf("#338: %v", err)
	}

	if fileHash(t, fixture.sourcePath) != hashBefore || fileHash(t, fixture.sourcePath+"-wal") != walHashBefore {
		t.Error("#338: the source changed")
	}
	requireNoSnapshot(t)
	if !strings.Contains(output.String(), "Skipped swim_lanes.auto_run_json") || !strings.Contains(output.String(), "Migration complete") {
		t.Errorf("#338: output is %s", output.String())
	}

	expectations := []struct {
		query    string
		expected []string
	}{
		{"SELECT id || '|' || title || '|' || description || '|' || coalesce(closed_at, 'null') FROM tickets ORDER BY number",
			[]string{"open|Ünïcode ✓|from readfile ✓|null", "closed|t|{broken json|2020-01-01T00:00:00.000Z"}},
		{"SELECT id || '|' || coalesce(story_points::text, 'not set') FROM tickets ORDER BY number", []string{"open|5", "closed|not set"}},
		{"SELECT id || '|' || ticket_id || '|' || entered_at || '|' || backfilled FROM ticket_lane_visits ORDER BY id",
			[]string{"41|open|2020-01-01T00:00:00.000Z|1", "42|closed|2020-01-01T00:00:00.000Z|1"}},
		{"SELECT id FROM lane_store_versions ORDER BY sequence", []string{"z-first", "m-second", "a-third"}},
		{"SELECT id || '|' || name || '|' || created_at FROM users", []string{"local||2026-01-01T00:00:00.000Z"}},
		{"SELECT start_request_json || start_refusal_json FROM tickets WHERE id = 'open'", []string{`{"id":"r2","laneId":"todo"}{"id":"r1","laneId":"todo","reason":"✗"}`}},
		{`SELECT concat_ws('|', id, ticket_id, ticket_number, lane_id, asker, session_id, question, recommendation, outlives_lane, state, answer, over_reason, asked_at, answered_at, delivered_at, ended_at) FROM questions ORDER BY id`,
			[]string{
				"1|open|1|todo|ticket-agent|s| \"q\" $(x) ✓\n|r|1|open|a",
				"2|open|1|todo|lead|q|0|answered| yes |a|b|c",
				"3|gone|9|todo|ticket-agent|q|0|over|deleted|a|d",
				"4|todo|lane-orchestrator|q|0|withdrawn|a|d",
			}},
		{"SELECT concat_ws('|', id, project_path, number, title, lane_id, lane_name, deleted_at) FROM trashed_tickets", []string{"trashed|/p|7|Trashed ✓|todo|Todo|d"}},
		{"SELECT id || '|' || restored_at FROM tickets WHERE restored_at IS NOT NULL", []string{"open|r"}},
		{"SELECT version::text FROM schema_meta", []string{"16"}},
		{"SELECT tgname::text FROM pg_trigger WHERE tgenabled <> 'O'", nil},
	}
	for _, expectation := range expectations {
		if actual := fixture.query(t, expectation.query); !slices.Equal(actual, expectation.expected) {
			t.Errorf("#338: %s gave %q, want %q", expectation.query, actual, expectation.expected)
		}
	}

	testsupport.ExecPostgres(t, fixture.databaseURL, `
		INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at) VALUES ('new', '/p', 'done', 3, 't', '', 'c');
		INSERT INTO lane_store_versions (id, entry_id, lane_json, published_by_project_path, published_at) VALUES ('new', 'entry', '{}', '/p', 'later');
		INSERT INTO workflow_store VALUES ('flow', 'w', '/p', 'w', '[]', '{}', 'c', 'c');
		INSERT INTO workflow_store_versions (id, entry_id, lanes_json, published_by_project_path, published_at) VALUES ('new', 'flow', '[]', '/p', 'later')`)
	inserted := fixture.query(t, `SELECT visit.id || '|' || (closed_at IS NOT NULL) || '|' || (SELECT max(sequence) FROM lane_store_versions)
		FROM tickets JOIN ticket_lane_visits AS visit ON ticket_id = tickets.id WHERE tickets.id = 'new'`)
	if !slices.Equal(inserted, []string{"43|true|4"}) {
		t.Errorf("#338: rows added after the migration gave %q", inserted)
	}
	if err := fixture.gateway.EnsureSchema(ctx); err != nil {
		t.Errorf("#338: the server refuses the migrated database: %v", err)
	}

	project := adapter.Object{"project": json.RawMessage(`"/p"`)}
	if _, err := adapter.New(fixture.gateway).RestoreTicket(ctx, "trashed", project); err != nil {
		t.Fatalf("#449: %v", err)
	}
	restored := fixture.query(t, `SELECT concat_ws('|', number, title, tickets.lane_id, lane_position, entered_at, backfilled)
		FROM tickets JOIN ticket_lane_visits ON ticket_id = tickets.id WHERE tickets.id = 'trashed'`)
	if !slices.Equal(restored, []string{"7|Trashed ✓|todo|9007199254740993|e|1"}) {
		t.Errorf("#449: the ticket restored after the migration is %q", restored)
	}
}

func TestMigrationRefusesUnsoundSources(t *testing.T) {
	const orphanVisit = "PRAGMA foreign_keys = OFF; INSERT INTO ticket_lane_visits (ticket_id, lane_id, entered_at) VALUES ('ghost', 'todo', 'x')"
	cases := []struct {
		name       string
		statements string
		messages   []string
	}{
		{"older version", "UPDATE schema_meta SET version = 14", []string{"[14]", openInApp}},
		{"newer version", "UPDATE schema_meta SET version = 17", []string{"[17]", "server build that matches"}},
		{"no version", "DROP TABLE schema_meta", []string{"no schema version"}},
		{"orphaned lane visit", orphanVisit, []string{"ticket_lane_visits", openInApp}},
		{"ticket of a deleted project", "PRAGMA foreign_keys = OFF; UPDATE tickets SET project_path = '/gone' WHERE id = 'open'", []string{`tickets row id="open"`, openInApp, deletesTheRow}},
		{"unknown assignee", "PRAGMA foreign_keys = OFF; UPDATE tickets SET assignee_id = 'ghost' WHERE id = 'open'", []string{`tickets row id="open"`, "assignee_id", "does not repair"}},
		{"old attachments folder", `UPDATE tickets SET images_json = '["/x/Project999/attachments/a.png"]' WHERE id = 'open'`, []string{`tickets ["open"]`, "attachments folder", openInApp, correctThePath}},
		{"oldest attachments folder", `UPDATE tickets SET images_json = CAST('["/x/Project Tracker/attachments/a.png"]' AS BLOB) WHERE id = 'open'`, []string{"attachments folder"}},
		{"#449 trashed ticket in an old attachments folder", trashWith(`'{"images_json":"[\"/x/Project999/attachments/a.png\"]"}'`, savedVisits), []string{`tickets ["trashed"]`, "attachments folder"}},
		{"#449 trashed ticket that is not JSON", trashWith("'{broken'", savedVisits), []string{`trashed ticket "trashed"`, "tickets are not valid JSON"}},
		{"#449 trashed ticket that is not a row", trashWith("'null'", savedVisits), []string{`trashed ticket "trashed"`, "tickets are not rows"}},
		{"#449 trashed lane visits that are not JSON", trashWith(savedTicket, "'[{'"), []string{"ticket_lane_visits are not valid JSON"}},
		{"#449 trashed lane visits that are not rows", trashWith(savedTicket, "'null'"), []string{"ticket_lane_visits are not rows"}},
		{"#449 trashed ticket with a NUL character", trashWith(`'{"title":"a\u0000b"}'`, savedVisits), []string{"tickets.title", "NUL"}},
		{"#449 trashed ticket with a fraction", trashWith(`'{"lane_position":1.5}'`, savedVisits), []string{"tickets.lane_position", "1.5"}},
		{"unnumbered workflow", "UPDATE workflows SET display_number = NULL", []string{"display number", openInApp}},
		{"unversioned store entry", "DELETE FROM lane_store_versions", []string{"lane store entries have no version", openInApp}},
		{"unversioned workflow entry", "INSERT INTO workflow_store VALUES ('f', 'w', '/p', 'w', '[]', '{}', 'c', 'c')", []string{"workflow store entries have no version"}},
		{"filled unknown column", "ALTER TABLE tickets ADD COLUMN mystery TEXT; UPDATE tickets SET mystery = 'x' WHERE id = 'open'", []string{"tickets.mystery", "1 rows"}},
		{"filled unknown table", "CREATE TABLE extra (note TEXT); INSERT INTO extra VALUES ('x')", []string{"extra.note"}},
		{"missing column", "ALTER TABLE tickets DROP COLUMN machine", []string{"tickets.machine is missing"}},
		{"missing table", "DROP TABLE project_paths", []string{"project_paths is missing"}},
		{"missing local user", "UPDATE users SET id = 'someone'", []string{`"local" user is missing`}},
		{"NUL character", "UPDATE tickets SET title = 'a' || char(0) || 'b' WHERE id = 'open'", []string{"tickets.title", `id="open"`, "NUL"}},
		{"NUL character in a BLOB", "UPDATE tickets SET title = x'610062' WHERE id = 'open'", []string{"tickets.title", "NUL"}},
		{"invalid UTF-8", "UPDATE tickets SET title = CAST(x'ff61' AS TEXT) WHERE id = 'open'", []string{"tickets.title", "UTF-8"}},
		{"text in an integer column", "UPDATE tickets SET number = 'one' WHERE id = 'open'", []string{"tickets.number", "text in an integer column"}},
		{"fraction in an integer column", "UPDATE swim_lanes SET position = 1.5 WHERE id = 'todo'", []string{"swim_lanes.position", `project_path="/p" id="todo"`, "1.5"}},
		{"flag of 2", "UPDATE tickets SET full_auto = 2 WHERE id = 'open'", []string{"tickets.full_auto", "only 0 or 1"}},
		{"null user key", "INSERT INTO users VALUES (NULL, 'n', 'c')", []string{"users.id", "id=NULL rowid=", "null"}},
	}
	for _, testCase := range cases {
		t.Run("#338 "+testCase.name, func(t *testing.T) {
			fixture := newFixture(t)
			testsupport.ExecSQLite(t, fixture.source, testCase.statements)
			err := Run(ctx, fixture.sourcePath, fixture.gateway, io.Discard)
			if err == nil {
				t.Fatal("the source was accepted")
			}
			for _, message := range testCase.messages {
				if !strings.Contains(err.Error(), message) {
					t.Errorf("the message lacks %q: %v", message, err)
				}
			}
			fixture.requireEmptyTarget(t)
			requireNoSnapshot(t)
		})
	}
}

func TestMigrationDecodesKeysStoredAsBlobs(t *testing.T) {
	fixture := newFixture(t)
	testsupport.ExecSQLite(t, fixture.source, `
		PRAGMA foreign_keys = OFF;
		UPDATE tickets SET project_path = CAST(project_path AS BLOB) WHERE id = 'open';
		UPDATE lane_store_versions SET entry_id = CAST(entry_id AS BLOB)`)
	if err := Run(ctx, fixture.sourcePath, fixture.gateway, io.Discard); err != nil {
		t.Fatalf("#338: %v", err)
	}
	decodedKeys := fixture.query(t, "SELECT project_path FROM tickets WHERE id = 'open' UNION ALL SELECT DISTINCT entry_id FROM lane_store_versions")
	if !slices.Equal(decodedKeys, []string{"/p", "entry"}) {
		t.Fatalf("#338: decoded keys are %q", decodedKeys)
	}
}

func TestMigrationRefusesATargetWithData(t *testing.T) {
	fixture := newFixture(t)
	if err := fixture.gateway.EnsureSchema(ctx); err != nil {
		t.Fatal(err)
	}
	testsupport.ExecPostgres(t, fixture.databaseURL, `INSERT INTO projects (path, name, status, priority, notes, source, has_git, has_package_json, has_readme, last_scanned_at)
		VALUES ('/existing', 'p', 's', 'p', '', 's', 1, 0, 0, 'now')`)
	const state = "SELECT path FROM projects UNION ALL SELECT id || created_at FROM users UNION ALL SELECT tgname::text || tgenabled::text FROM pg_trigger"
	before := fixture.query(t, state)
	err := Run(ctx, fixture.sourcePath, fixture.gateway, io.Discard)
	if err == nil || !strings.Contains(err.Error(), "already has data in projects") {
		t.Fatalf("#338: got %v", err)
	}
	if after := fixture.query(t, state); !slices.Equal(before, after) {
		t.Fatalf("#338: the target changed from %q to %q", before, after)
	}
}

func TestMigrationFillsADatabaseTheServerCreated(t *testing.T) {
	fixture := newFixture(t)
	if err := fixture.gateway.EnsureSchema(ctx); err != nil {
		t.Fatal(err)
	}
	if err := Run(ctx, fixture.sourcePath, fixture.gateway, io.Discard); err != nil {
		t.Fatalf("#338: %v", err)
	}
	if users := fixture.query(t, "SELECT name FROM users"); !slices.Equal(users, []string{"Nick"}) {
		t.Fatalf("#338: users are %q", users)
	}
}

func TestMigrationRollsBackACountMismatch(t *testing.T) {
	fixture := newFixture(t)
	snapshot, err := takeSnapshot(ctx, fixture.sourcePath)
	if err != nil {
		t.Fatal(err)
	}
	defer snapshot.discard()
	countOneTooMany := func(ctx context.Context, tableName string) (int64, error) {
		count, err := snapshot.countRows(ctx, tableName)
		if tableName == "tickets" {
			count++
		}
		return count, err
	}
	err = migrate(ctx, snapshot, countOneTooMany, fixture.gateway, io.Discard)
	if err == nil || !strings.Contains(err.Error(), "[tickets]") {
		t.Fatalf("#338: got %v", err)
	}
	fixture.requireEmptyTarget(t)
}

func TestCancelledMigrationDeletesTheSnapshot(t *testing.T) {
	fixture := newFixture(t)
	cancellable, cancel := context.WithCancel(ctx)
	cancelOnFirstOutput := writerFunc(func(content []byte) (int, error) {
		cancel()
		return len(content), nil
	})
	if err := Run(cancellable, fixture.sourcePath, fixture.gateway, cancelOnFirstOutput); err == nil {
		t.Fatal("#338: the cancelled migration succeeded")
	}
	requireNoSnapshot(t)
	fixture.requireEmptyTarget(t)
}

type writerFunc func(content []byte) (int, error)

func (write writerFunc) Write(content []byte) (int, error) { return write(content) }

func TestSnapshotIsPrivate(t *testing.T) {
	fixture := newFixture(t)
	snapshot, err := takeSnapshot(ctx, fixture.sourcePath)
	if err != nil {
		t.Fatal(err)
	}
	defer snapshot.discard()
	info, err := os.Stat(snapshot.folder)
	if err != nil || info.Mode().Perm() != 0o700 {
		t.Fatalf("#338: folder mode is %v, %v", info.Mode(), err)
	}
}

func TestMigrationRefusesPathsThatAreNotDatabases(t *testing.T) {
	fixture := newFixture(t)
	textFile := filepath.Join(t.TempDir(), "notes.txt")
	if err := os.WriteFile(textFile, []byte(strings.Repeat("not a database ", 100)), 0o600); err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{textFile, t.TempDir(), filepath.Join(t.TempDir(), "missing.sqlite")} {
		if err := Run(ctx, path, fixture.gateway, io.Discard); err == nil {
			t.Errorf("#338: %s was accepted", path)
		}
	}
	requireNoSnapshot(t)
	fixture.requireEmptyTarget(t)
}
