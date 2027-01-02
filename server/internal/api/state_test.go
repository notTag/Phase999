package api_test

import (
	"bufio"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/notTag/Phase999/server/internal/adapter"
	"github.com/notTag/Phase999/server/internal/api"
	"github.com/notTag/Phase999/server/internal/migration"
	"github.com/notTag/Phase999/server/internal/postgres"
	"github.com/notTag/Phase999/server/internal/testsupport"
)

const allTables = `SELECT concat(
	(SELECT json_agg(projects ORDER BY path) FROM projects),
	(SELECT json_agg(project_members ORDER BY project_path, user_id) FROM project_members),
	(SELECT json_agg(swim_lanes ORDER BY project_path, id) FROM swim_lanes),
	(SELECT json_agg(tickets ORDER BY id) FROM tickets),
	(SELECT json_agg(workflows ORDER BY project_path, id) FROM workflows),
	(SELECT json_agg(lane_store ORDER BY id) FROM lane_store),
	(SELECT json_agg(lane_store_versions ORDER BY id) FROM lane_store_versions),
	(SELECT json_agg(workflow_store ORDER BY id) FROM workflow_store),
	(SELECT json_agg(workflow_store_versions ORDER BY id) FROM workflow_store_versions),
	(SELECT json_agg(user_settings ORDER BY user_id, key) FROM user_settings),
	(SELECT json_agg(user_paths ORDER BY user_id, kind, path) FROM user_paths),
	(SELECT json_agg(project_paths ORDER BY kind, path) FROM project_paths),
	(SELECT json_agg(users ORDER BY id) FROM users))`

func newMemberServer(t *testing.T) boardServer {
	t.Helper()
	server := newBoardServer(t)
	server.exec("INSERT INTO users (id, name, created_at) VALUES ('local', 'Nick', '" + longAgo + "') ON CONFLICT DO NOTHING")
	server.exec("INSERT INTO project_members (project_path, user_id, joined_at) SELECT path, 'local', 'now' FROM projects")
	return server
}

func (server boardServer) noContent(method, path, body string) {
	server.t.Helper()
	response := server.send(method, path, body)
	if response.Code != http.StatusNoContent || response.Body.Len() != 0 {
		server.t.Fatalf("#340: %s %s %s gave %d %s", method, path, body, response.Code, response.Body)
	}
}

func (server boardServer) rejects(method, path, body string, status int, message string) {
	server.t.Helper()
	before := server.text(allTables)
	server.refuses(method, path, body, status, message)
	if server.text(allTables) != before {
		server.t.Errorf("#340: %s %s %s was refused but changed the data", method, path, body)
	}
}

func readFixture(t *testing.T, name string) []byte {
	t.Helper()
	content, err := os.ReadFile(filepath.Join("..", "..", "testdata", name))
	if err != nil {
		t.Fatal(err)
	}
	return content
}

func TestStateMatchesPeekState(t *testing.T) {
	t.Setenv("TMPDIR", t.TempDir())
	source, sourcePath := testsupport.NewSQLite(t)
	testsupport.ExecSQLite(t, source, string(readFixture(t, "state-seed.sql")))
	gateway, err := postgres.Open(context.Background(), testsupport.NewPostgresURL(t))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(gateway.Close)
	if err := migration.Run(context.Background(), sourcePath, gateway, io.Discard); err != nil {
		t.Fatal(err)
	}
	server := boardServer{t: t, handler: api.NewHandler(adapter.New(gateway), apiToken)}
	var state, expected map[string]any
	server.accepts("GET", "/v1/state", "", &state)
	if err := json.Unmarshal(readFixture(t, "state.json"), &expected); err != nil {
		t.Fatal(err)
	}
	requireSameJSON(t, "state", state, expected)

	var onlyDirectories map[string][]string
	server.accepts("GET", "/v1/state?fields=scanDirectories", "", &onlyDirectories)
	if !reflect.DeepEqual(onlyDirectories, map[string][]string{"scanDirectories": {"/A", "/z"}}) {
		t.Errorf("#340: got %v", onlyDirectories)
	}
}

func requireSameJSON(t *testing.T, path string, actual, expected any) {
	t.Helper()
	actualObject, isObject := actual.(map[string]any)
	expectedObject, expectsObject := expected.(map[string]any)
	if isObject && expectsObject {
		for name := range expectedObject {
			requireSameJSON(t, path+"."+name, actualObject[name], expectedObject[name])
		}
		for name, value := range actualObject {
			if _, isExpected := expectedObject[name]; !isExpected {
				t.Errorf("#340: %s.%s is %v, and peekState has no such field", path, name, value)
			}
		}
		return
	}
	if !reflect.DeepEqual(actual, expected) {
		t.Errorf("#340: %s is\n%v\nwant\n%v", path, actual, expected)
	}
}

func TestStateOfAnEmptyDatabase(t *testing.T) {
	server := newBoardServer(t)
	server.exec("DELETE FROM projects")
	response := server.send("GET", "/v1/state", "")
	for _, expected := range []string{`"users":[{"id":"local","name":"Local"}]`, `"projects":[]`, `"failures":[]`, `"scanDirectories":[]`, `"boards":{}`, `"version":1`} {
		if !strings.Contains(response.Body.String(), expected) {
			t.Errorf("#340: %s is missing from %s", expected, response.Body)
		}
	}
	if strings.Contains(response.Body.String(), "defaultAgentOrchestratorPrompt") {
		t.Errorf("#340: got a default prompt nobody saved: %s", response.Body)
	}
}

const newProject = `{"path":"/new","name":"New","status":"hidden","statusBeforeHidden":"paused","priority":"none","notes":"","source":"scan","hasGit":true,"hasPackageJson":false,"hasReadme":true,"lastScannedAt":"now"}`

func TestChangeStateSavesEveryKindOfRow(t *testing.T) {
	server := newMemberServer(t)
	server.exec("INSERT INTO workflows (id, project_path, name, position, lanes_json) VALUES ('w', '/repo-a', 'W', 0, '[]')")
	server.exec("UPDATE projects SET active_workflow_id = 'w' WHERE path = '/repo-a'")
	server.exec("INSERT INTO user_paths VALUES ('local', 'scan', '/old')")
	server.noContent("POST", "/v1/state/changes", `{
		"projects": {"save": [`+newProject+`], "delete": ["/repo-b", "/missing"]},
		"boards": {
			"/repo-a": {
				"lanes": {"save": [{"position": 5, "lane": {"id": "prd", "name": "Renamed", "agentPrompt": "", "agentFilePath": ""}}], "delete": ["pr"]},
				"tickets": {"save": [
					{"ticket": {"id": "a1", "number": 1, "laneId": "prd", "title": "Changed", "description": "stale", "createdAt": "x"}, "changed": ["title", "labels"]},
					{"ticket": {"id": "n1", "number": 2, "laneId": "dev", "title": "New", "description": "", "createdAt": "2026-02-02"}, "changed": []}
				], "delete": ["a3"]}
			},
			"/new": {"tickets": {"save": [{"ticket": {"id": "n2", "number": 7, "laneId": "x", "title": "T", "description": "", "createdAt": "c", "fullAuto": true}, "changed": []}]}}
		},
		"scanDirectories": {"added": ["/scan"], "removed": ["/old"]},
		"hiddenPaths": {"added": ["/hide", "/hide"]},
		"thirdPartyPaths": {"added": ["/vendor"]},
		"settings": {"theme": "dark", "onboarding_skipped": "true"}
	}`)
	checks := map[string]string{
		"SELECT string_agg(path, ',' ORDER BY path) FROM projects":                                       "/new,/repo-a",
		"SELECT user_id FROM project_members WHERE project_path = '/new'":                                "local",
		"SELECT string_agg(id || position, ',' ORDER BY position) FROM swim_lanes":                       "dev1,prd5",
		"SELECT string_agg(lane->>'id', ',') FROM workflows, json_array_elements(lanes_json::json) lane": "dev,prd",
		"SELECT title || '|' || description || '|' || updated_at FROM tickets WHERE id = 'a1'":           "Changed|Original|2026-01-03T00:00:00.000Z",
		"SELECT number || '|' || full_auto || '|' || created_at FROM tickets WHERE id = 'n1'":            "4|1|2026-02-02",
		"SELECT number || '|' || full_auto || '|' || project_path FROM tickets WHERE id = 'n2'":          "7|1|/new",
		"SELECT count(*)::text FROM tickets WHERE id = 'a3'":                                             "0",
		"SELECT string_agg(path, ',') FROM user_paths":                                                   "/scan",
		"SELECT string_agg(kind || path, ',' ORDER BY kind) FROM project_paths":                          "hidden/hide,third_party/vendor",
		"SELECT value FROM user_settings WHERE key = 'theme'":                                            "dark",
	}
	for query, expected := range checks {
		server.equal(query, server.text(query), expected)
	}
	state := server.send("GET", "/v1/state", "").Body.String()
	for _, expected := range []string{`"status":"hidden"`, `"statusBeforeHidden":"paused"`, `"onboardingSkipped":true`} {
		if !strings.Contains(state, expected) {
			t.Errorf("#374: %s is missing from %s", expected, state)
		}
	}
}

func TestTwoClientsKeepTheirOwnTicketFields(t *testing.T) {
	server := newMemberServer(t)
	save := func(title, description, changed string) {
		server.noContent("POST", "/v1/state/changes", `{"boards":{"/repo-a":{"tickets":{"save":[{"ticket":
			{"id":"a1","number":1,"laneId":"prd","title":"`+title+`","description":"`+description+`","createdAt":"x"},"changed":["`+changed+`"]}]}}}}`)
	}
	save("Mine", "Original", "title")
	save("First", "Theirs", "description")
	server.equal("the ticket", server.text("SELECT title || '|' || description FROM tickets WHERE id = 'a1'"), "Mine|Theirs")
}

func TestOneBadRowSavesNothing(t *testing.T) {
	server := newMemberServer(t)
	goodRow := `"settings":{"theme":"dark"},`
	ticket := func(fields, changed string) string {
		return `{` + goodRow + `"boards":{"/repo-a":{"tickets":{"save":[{"ticket":` + fields + `,"changed":` + changed + `}]}}}}`
	}
	cases := []struct{ body, message string }{
		{`{` + goodRow + `"boards":{"/missing":{}}}`, "Board /missing: Project /missing does not exist."},
		{`{` + goodRow + `"projects":{"save":[{"path":"/x"}]}}`, "Project /x: "},
		{`{` + goodRow + `"boards":{"/repo-a":{"lanes":{"save":[{"position":0,"lane":{"id":"bad","agentPrompt":"","agentFilePath":""}}]}}}}`, "Lane bad: name must be text"},
		{ticket(`{"id":"a1","title":5}`, `["title"]`), "Ticket a1: title must be text"},
		{ticket(`{"id":"a1","number":2}`, `["number"]`), "Ticket a1: The database refused the row"},
		{ticket(`{"id":"zz","number":9,"laneId":"prd","description":"","createdAt":"c"}`, `[]`), "Ticket zz: title must be text"},
		{ticket(`{"id":"a1"}`, `["nope"]`), "Ticket a1: Unknown field nope"},
		{ticket(`{}`, `[]`), "Ticket number 1 in the list: id must be text"},
		{`{"settings":{"theme":5}}`, "Setting theme must be text"},
		{`{"other":{}}`, "Unknown field other"},
	}
	for _, testCase := range cases {
		server.rejects("POST", "/v1/state/changes", testCase.body, 400, testCase.message)
	}
}

func TestALockedBoardKeepsItsLanesAndSavesTheRest(t *testing.T) {
	server := newMemberServer(t)
	server.exec("INSERT INTO workflows (id, project_path, name, position, lanes_json, locked) VALUES ('w', '/repo-a', 'W', 0, '[]', 1)")
	server.exec("UPDATE projects SET active_workflow_id = 'w' WHERE path = '/repo-a'")
	lanes := "SELECT json_agg(swim_lanes ORDER BY project_path, id)::text FROM swim_lanes"
	before := server.text(lanes)
	server.noContent("POST", "/v1/state/changes", `{"boards":{"/repo-a":{
		"lanes":{"save":[{"position":0,"lane":{"id":"prd","name":"X","agentPrompt":"","agentFilePath":""}}],"delete":["dev"]},
		"tickets":{"delete":["a1"]}}}}`)
	server.equal("the lanes", server.text(lanes), before)
	server.equal("the ticket", server.text("SELECT count(*)::text FROM tickets WHERE id = 'a1'"), "0")
}

const streamHangLimit = 30 * time.Second

type eventStream struct {
	t     *testing.T
	lines chan string
}

func (stream eventStream) next() string {
	stream.t.Helper()
	select {
	case line, isOpen := <-stream.lines:
		if !isOpen {
			return "closed"
		}
		return line
	case <-time.After(streamHangLimit):
		return "nothing within " + streamHangLimit.String()
	}
}

func (stream eventStream) expects(expected string) {
	stream.t.Helper()
	if line := stream.next(); line != expected {
		stream.t.Fatalf("#340: the stream sent %q, want %q", line, expected)
	}
}

func newStreamServer(t *testing.T) (boardServer, *httptest.Server) {
	t.Helper()
	server := newMemberServer(t)
	gateway, err := postgres.Open(context.Background(), server.database.Config().ConnString())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(gateway.Close)
	boardAdapter := adapter.New(gateway)
	ctx, stop := context.WithCancel(context.Background())
	isStopped := make(chan struct{})
	go func() {
		boardAdapter.RelayChanges(ctx)
		close(isStopped)
	}()
	server.handler = api.NewHandler(boardAdapter, apiToken)
	listener := httptest.NewServer(server.handler)
	t.Cleanup(func() {
		stop()
		<-isStopped
		listener.Close()
	})
	return server, listener
}

func openStream(t *testing.T, listener *httptest.Server) eventStream {
	t.Helper()
	deadline := time.Now().Add(streamHangLimit)
	for {
		request, err := http.NewRequest("GET", listener.URL+"/v1/events", nil)
		if err != nil {
			t.Fatal(err)
		}
		request.Header.Set("Authorization", "Bearer "+apiToken)
		response, err := http.DefaultClient.Do(request)
		if err != nil {
			t.Fatal(err)
		}
		if response.StatusCode != http.StatusOK {
			response.Body.Close()
			if time.Now().After(deadline) {
				t.Fatalf("#340: the stream gave %d", response.StatusCode)
			}
			time.Sleep(20 * time.Millisecond)
			continue
		}
		t.Cleanup(func() { response.Body.Close() })
		stream := eventStream{t: t, lines: make(chan string, 100)}
		go func() {
			defer close(stream.lines)
			scanner := bufio.NewScanner(response.Body)
			for scanner.Scan() {
				if data, isData := strings.CutPrefix(scanner.Text(), "data: "); isData {
					stream.lines <- data
				}
			}
		}()
		stream.expects("{}")
		return stream
	}
}

func (server boardServer) sendAs(clientID, method, path, body string) int {
	request := httptest.NewRequest(method, path, strings.NewReader(body))
	request.Header.Set("Authorization", "Bearer "+apiToken)
	request.Header.Set("X-Client-Id", clientID)
	response := httptest.NewRecorder()
	server.handler.ServeHTTP(response, request)
	return response.Code
}

func TestWritesReachOpenStreams(t *testing.T) {
	server, listener := newStreamServer(t)
	streams := []eventStream{openStream(t, listener), openStream(t, listener)}
	writes := []struct{ method, path, body, event string }{
		{"PATCH", "/v1/tickets/a1", `{"title":"x"}`, `{"project":"/repo-a","clientId":"one"}`},
		{"POST", "/v1/tickets/a1/move", `{"to":"dev"}`, `{"project":"/repo-a","clientId":"one"}`},
		{"DELETE", "/v1/tickets/b1", "", `{"project":"/repo-b","clientId":"one"}`},
		{"PATCH", "/v1/lanes/prd", `{"project":"/repo-a","name":"x"}`, `{"project":"/repo-a","clientId":"one"}`},
		{"PUT", "/v1/settings/theme", `{"value":"x"}`, `{"clientId":"one"}`},
		{"POST", "/v1/state/changes", `{"boards":{"/repo-a":{"tickets":{"delete":["a2"]}},"/repo-b":{}}}`, `{"clientId":"one"}`},
	}
	for _, write := range writes {
		server.sendAs("one", write.method, write.path, write.body)
		for _, stream := range streams {
			stream.expects(write.event)
		}
	}
}

func TestRefusedAndEmptyWritesSendNoEvent(t *testing.T) {
	server, listener := newStreamServer(t)
	stream := openStream(t, listener)
	server.sendAs("bad", "POST", "/v1/state/changes", `{"settings":{"theme":"x"},"boards":{"/repo-a":{"tickets":{"save":[{"ticket":{"id":"a1","number":2},"changed":["number"]}]}}}}`)
	server.sendAs("bad", "DELETE", "/v1/tickets/missing", "")
	server.sendAs("bad", "POST", "/v1/releases", `{"project":"/repo-a","ticketIds":["a1"],"version":"1.0.0"}`)
	server.sendAs("good", "PATCH", "/v1/tickets/a1", `{"title":"x"}`)
	stream.expects(`{"project":"/repo-a","clientId":"good"}`)
}

func TestALongProjectPathIsLeftOutOfTheEvent(t *testing.T) {
	server, listener := newStreamServer(t)
	stream := openStream(t, listener)
	longPath := "/" + strings.Repeat("x", 8000)
	server.sendAs("one", "POST", "/v1/state/changes", `{"projects":{"save":[`+strings.Replace(newProject, "/new", longPath, 1)+`]}}`)
	stream.expects(`{"clientId":"one"}`)
	if status := server.sendAs(strings.Repeat("x", 201), "PATCH", "/v1/tickets/a1", `{"title":"y"}`); status != 400 {
		t.Errorf("#340: a long client id gave %d", status)
	}
}

func TestLosingTheListeningConnectionClosesStreams(t *testing.T) {
	server, listener := newStreamServer(t)
	stream := openStream(t, listener)
	server.exec("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND query LIKE 'LISTEN%'")
	stream.expects("closed")
	reopened := openStream(t, listener)
	server.sendAs("one", "PATCH", "/v1/tickets/a1", `{"title":"x"}`)
	reopened.expects(`{"project":"/repo-a","clientId":"one"}`)
}

func TestEventsNeedAListeningServer(t *testing.T) {
	server := newMemberServer(t)
	server.rejects("GET", "/v1/events", "", 503, "not listening for changes yet")
}
