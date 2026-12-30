package api_test

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"strings"
	"sync"
	"testing"

	"github.com/jackc/pgx/v5"

	"github.com/notTag/Phase999/server/internal/adapter"
	"github.com/notTag/Phase999/server/internal/api"
	"github.com/notTag/Phase999/server/internal/postgres"
	"github.com/notTag/Phase999/server/internal/testsupport"
)

const (
	apiToken = "t339-token"
	longAgo  = "2026-01-01T00:00:00.000Z"
)

const boardRows = `
	INSERT INTO projects (path, name, status, priority, notes, source, has_git, has_package_json, has_readme, last_scanned_at)
	SELECT path, path, 'active', 'none', '', 'scan', 1, 1, 1, '` + longAgo + `' FROM unnest(ARRAY['/repo-a', '/repo-b']) AS path;
	INSERT INTO swim_lanes (project_path, id, name, agent_prompt, agent_file_path, position, full_auto, next_lane_id) VALUES
		('/repo-a', 'prd', 'PRD', 'Write it', '', 0, 0, 'dev'),
		('/repo-a', 'dev', 'Development', '', '', 1, 1, NULL),
		('/repo-a', 'pr', 'Review', '', '', 2, 0, NULL);
	INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at, updated_at) VALUES
		('a1', '/repo-a', 'prd', 1, 'First', 'Original', '` + longAgo + `', '2026-01-03T00:00:00.000Z'),
		('a2', '/repo-a', 'dev', 2, 'Second', '100% done_now \ ok', '` + longAgo + `', '2026-01-02T00:00:00.000Z'),
		('a3', '/repo-a', 'gone', 3, 'Third', '', '` + longAgo + `', '` + longAgo + `'),
		('b1', '/repo-b', 'prd', 1, 'Other', '', '` + longAgo + `', '` + longAgo + `')`

type boardServer struct {
	t        *testing.T
	handler  http.Handler
	database *pgx.Conn
}

func newBoardServer(t *testing.T) boardServer {
	t.Helper()
	databaseURL := testsupport.NewPostgresURL(t)
	gateway, err := postgres.Open(context.Background(), databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(gateway.Close)
	if err := gateway.EnsureSchema(context.Background()); err != nil {
		t.Fatal(err)
	}
	testsupport.ExecPostgres(t, databaseURL, boardRows)
	return boardServer{
		t:        t,
		handler:  api.NewHandler(adapter.New(gateway), apiToken),
		database: testsupport.ConnectPostgres(t, databaseURL),
	}
}

func (server boardServer) send(method, path, body string) *httptest.ResponseRecorder {
	request := httptest.NewRequest(method, path, strings.NewReader(body))
	request.Header.Set("Authorization", "Bearer "+apiToken)
	response := httptest.NewRecorder()
	server.handler.ServeHTTP(response, request)
	return response
}

func (server boardServer) accepts(method, path, body string, result any) {
	server.t.Helper()
	response := server.send(method, path, body)
	if response.Code != http.StatusOK {
		server.t.Fatalf("#339: %s %s %s gave %d %s", method, path, body, response.Code, response.Body)
	}
	if err := json.Unmarshal(response.Body.Bytes(), result); err != nil {
		server.t.Fatalf("#339: %s %s gave %s: %v", method, path, response.Body, err)
	}
}

func (server boardServer) tables() string {
	server.t.Helper()
	return server.text(`SELECT concat(
		(SELECT json_agg(tickets ORDER BY id) FROM tickets),
		(SELECT json_agg(ticket_lane_visits ORDER BY id) FROM ticket_lane_visits),
		(SELECT json_agg(users ORDER BY id) FROM users))`)
}

func (server boardServer) refuses(method, path, body string, status int, message string) {
	server.t.Helper()
	before := server.tables()
	response := server.send(method, path, body)
	var failure struct {
		Error struct{ Code, Message string }
	}
	json.Unmarshal(response.Body.Bytes(), &failure)
	if response.Code != status || !strings.Contains(failure.Error.Message, message) {
		server.t.Errorf("#339: %s %s %s gave %d %s, want %d %q", method, path, body, response.Code, response.Body, status, message)
	}
	if server.tables() != before {
		server.t.Errorf("#339: %s %s %s was refused but changed the data", method, path, body)
	}
}

func (server boardServer) text(query string, arguments ...any) string {
	server.t.Helper()
	var text *string
	if err := server.database.QueryRow(context.Background(), query, arguments...).Scan(&text); err != nil {
		server.t.Fatalf("#339: %s: %v", query, err)
	}
	if text == nil {
		return "<null>"
	}
	return *text
}

func (server boardServer) exec(statement string, arguments ...any) {
	server.t.Helper()
	if _, err := server.database.Exec(context.Background(), statement, arguments...); err != nil {
		server.t.Fatalf("#339: %s: %v", statement, err)
	}
}

func (server boardServer) equal(what, actual, expected string) {
	server.t.Helper()
	if actual != expected {
		server.t.Errorf("#339: %s is %q, want %q", what, actual, expected)
	}
}

type ticketBody struct {
	ID, LaneID, Title, Description, UpdatedAt    string
	BranchName, PullRequestState, MoveToLaneID   string
	PullRequestMergedAt, AssigneeID, ReadyLaneID string
	Number                                       int
	FullAuto                                     bool
	Labels                                       []string
	LaneVisits                                   []struct{ LaneID, EnteredAt, LeftAt string }
}

func (server boardServer) numbersFor(parameters string) string {
	server.t.Helper()
	var tickets []ticketBody
	server.accepts("GET", "/v1/tickets?project=/repo-a&"+parameters, "", &tickets)
	numbers := make([]int, 0, len(tickets))
	for _, ticket := range tickets {
		numbers = append(numbers, ticket.Number)
	}
	return fmt.Sprint(numbers)
}

func TestEveryRouteNeedsTheToken(t *testing.T) {
	handler := api.NewHandler(adapter.New(nil), apiToken)
	for _, route := range []string{
		"GET /v1/tickets", "POST /v1/tickets", "POST /v1/tickets/version", "GET /v1/tickets/a1", "PATCH /v1/tickets/a1",
		"DELETE /v1/tickets/a1", "POST /v1/tickets/a1/move", "PUT /v1/tickets/a1/next-lane", "GET /v1/lanes",
	} {
		method, path, _ := strings.Cut(route, " ")
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(method, path, nil))
		if response.Code != http.StatusUnauthorized {
			t.Errorf("#339: %s without a token gave %d", route, response.Code)
		}
	}
}

func TestListTickets(t *testing.T) {
	server := newBoardServer(t)
	server.exec(`UPDATE tickets SET agent_run_json = '{"laneId":"dev","status":"running","output":"x"}', labels_json = '["Quote\"d","ünï"]' WHERE id = 'a2'`)
	server.exec(`INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at, agent_run_json)
		VALUES ('a4', '/repo-a', 'dev', 4, 'Fourth', '', '` + longAgo + `', '{"laneId":')`)

	for parameters, expected := range map[string]string{
		"":                                     "[1 2 3 4]",
		"limit=2":                              "[1 2]",
		"number=2":                             "[2]",
		"numbers=3,1":                          "[1 3]",
		"lane=dev":                             "[2 4]",
		"lane=gone":                            "[3]",
		"watchLane=dev":                        "[2]",
		"watchLane=dev&numbers=3":              "[2 3]",
		"watchLane=dev&numbers=3,4":            "[2 3 4]",
		"watchLane=dev&limit=1":                "[2]",
		"watchLane=dev&lane=prd":               "[]",
		"watchLane=pr&numbers=1&number=2":      "[]",
		"search=FIRST":                         "[1]",
		"search=" + url.QueryEscape("%"):       "[2]",
		"search=" + url.QueryEscape("_"):       "[2]",
		"search=" + url.QueryEscape(`\`):       "[2]",
		"search=" + url.QueryEscape(`quote"D`): "[2]",
		"search=" + url.QueryEscape("ünï"):     "[2]",
		"search=" + url.QueryEscape("ÜNÏ"):     "[]",
	} {
		server.equal(parameters, server.numbersFor(parameters), expected)
	}

	var relabelled ticketBody
	server.accepts("PATCH", "/v1/tickets/a1", `{"labels":["\u00fcber"]}`, &relabelled)
	server.equal("the search for an escaped label", server.numbersFor("search="+url.QueryEscape("über")), "[1]")

	response := server.send("GET", "/v1/tickets?project=/repo-a&number=2&fields=agentRun.status,agentRun.seenAt,version,title", "")
	server.equal("the chosen fields", response.Body.String(), `[{"agentRun.seenAt":null,"agentRun.status":"running","title":"Second","version":null}]`+"\n")

	server.refuses("GET", "/v1/tickets", "", 400, "project is required")
	server.refuses("GET", "/v1/tickets?project=/none", "", 404, "Project /none does not exist")
	server.refuses("GET", "/v1/tickets?project=/repo-a&lanes=dev", "", 400, "Valid parameters: project, number")
	server.refuses("GET", "/v1/tickets?project=/repo-a&lane=", "", 400, "lane needs one value")
	server.refuses("GET", "/v1/tickets?project=/repo-a&limit=0", "", 400, "limit must be")
	server.refuses("GET", "/v1/tickets?project=/repo-a&search=%00", "", 400, "NUL")
	server.refuses("GET", "/v1/tickets?project=/repo-a&fields=pr_url", "", 400, "pullRequestUrl")
	server.refuses("GET", "/v1/tickets?project=/repo-a&fields=agentRun.state", "", 400, "agentRun.status")
}

func TestReadTicketKeepsAMissingLane(t *testing.T) {
	server := newBoardServer(t)
	var ticket ticketBody
	server.accepts("GET", "/v1/tickets/a3", "", &ticket)
	server.equal("the missing lane", ticket.LaneID, "gone")
	if len(ticket.LaneVisits) != 1 || ticket.LaneVisits[0].LaneID != "gone" {
		t.Errorf("#339: lane visits are %v", ticket.LaneVisits)
	}
	if body := server.send("GET", "/v1/tickets/a3", "").Body.String(); strings.Contains(body, "null") {
		t.Errorf("#339: absent fields are present: %s", body)
	}
	server.refuses("GET", "/v1/tickets/none", "", 404, "Ticket none does not exist")
}

func TestCreateTicket(t *testing.T) {
	server := newBoardServer(t)
	var created ticketBody
	server.accepts("POST", "/v1/tickets", `{"project":"/repo-a","laneId":"dev","title":"New","labels":["x"],"assigneeId":"sam"}`, &created)
	if created.Number != 4 || !created.FullAuto || created.UpdatedAt == "" || created.AssigneeID != "sam" {
		t.Errorf("#339: created %+v", created)
	}
	server.accepts("POST", "/v1/tickets", `{"project":"/repo-a","laneId":"dev","title":"Manual","fullAuto":false}`, &created)
	if created.FullAuto {
		t.Error("#339: fullAuto false was ignored")
	}
	server.accepts("POST", "/v1/tickets", `{"project":"/repo-a","title":"Loose","id":"own-id","createdAt":"`+longAgo+`","updatedAt":null}`, &created)
	server.equal("the default lane", created.LaneID, "unassigned")
	server.equal("the sent id", created.ID, "own-id")

	server.refuses("POST", "/v1/tickets", `{"project":"/repo-a","title":"x","number":9}`, 400, "the server picks it")
	server.refuses("POST", "/v1/tickets", `{"project":"/repo-a","title":"x","id":"a1"}`, 409, "already exists")
	server.refuses("POST", "/v1/tickets", `{"project":"/repo-a","title":"x","id":"../up"}`, 400, "id can hold")
	server.refuses("POST", "/v1/tickets", `{"project":"/repo-a","title":" "}`, 400, "title must be text that isn't blank")
	server.refuses("POST", "/v1/tickets", `{"project":"/repo-a"}`, 400, "title is required")
	server.refuses("POST", "/v1/tickets", `{"project":"/repo-a","title":"x","laneId":"nope"}`, 400, "Lane nope does not exist")
	server.refuses("POST", "/v1/tickets", `{"project":"/none","title":"x"}`, 404, "Project /none does not exist")
	server.refuses("POST", "/v1/tickets", `{"title":"x"}`, 400, "project")
	server.refuses("POST", "/v1/tickets", `[]`, 400, "JSON object")
	server.refuses("POST", "/v1/tickets", `null`, 400, "JSON object")
	server.refuses("POST", "/v1/tickets", `{"title":`, 400, "JSON object")
}

func TestSimultaneousWritesAllLand(t *testing.T) {
	server := newBoardServer(t)
	const writerCount = 8
	inParallel := func(write func(writer int)) {
		var writers sync.WaitGroup
		for writer := range writerCount {
			writers.Go(func() { write(writer) })
		}
		writers.Wait()
	}

	numbers := make([]int, writerCount)
	inParallel(func(writer int) {
		var created ticketBody
		response := server.send("POST", "/v1/tickets", `{"project":"/repo-a","title":"x"}`)
		json.Unmarshal(response.Body.Bytes(), &created)
		numbers[writer] = created.Number
	})
	slices.Sort(numbers)
	server.equal("the new numbers", fmt.Sprint(numbers), "[4 5 6 7 8 9 10 11]")

	inParallel(func(writer int) {
		server.send("PATCH", "/v1/tickets/a1", fmt.Sprintf(`{"appendDescription":"note-%d","checklistChange":{"add":"item-%d"}}`, writer, writer))
	})
	description := server.text("SELECT description FROM tickets WHERE id = 'a1'")
	checklist := server.text("SELECT checklist_json FROM tickets WHERE id = 'a1'")
	for writer := range writerCount {
		if !strings.Contains(description, fmt.Sprintf("note-%d", writer)) || !strings.Contains(checklist, fmt.Sprintf("item-%d", writer)) {
			t.Errorf("#339: writer %d is missing from %q or %s", writer, description, checklist)
		}
	}
}

func TestEditTicket(t *testing.T) {
	server := newBoardServer(t)
	var ticket ticketBody
	server.exec(`UPDATE tickets SET checklist_json = '[{"text":', agent_run_json = '{"laneId":"prd","future":{"b":1,"a":[2]}}' WHERE id = 'a1'`)
	storedRun := server.text("SELECT agent_run_json FROM tickets WHERE id = 'a1'")

	const awkwardText = `<b> & "quotes" 'single' 🎉 \ é`
	sent, _ := json.Marshal(map[string]any{"title": awkwardText, "description": awkwardText, "labels": []string{awkwardText}, "from": "prd"})
	server.accepts("PATCH", "/v1/tickets/a1", string(sent), &ticket)
	server.equal("the title", ticket.Title, awkwardText)
	server.equal("the label", ticket.Labels[0], awkwardText)
	server.equal("the stored description", server.text("SELECT description FROM tickets WHERE id = 'a1'"), awkwardText)
	server.equal("the malformed checklist", server.text("SELECT checklist_json FROM tickets WHERE id = 'a1'"), `[{"text":`)
	server.equal("the run", server.text("SELECT agent_run_json FROM tickets WHERE id = 'a1'"), storedRun)
	if ticket.UpdatedAt <= "2026-01-03T00:00:00.000Z" {
		t.Errorf("#339: updatedAt was not stamped: %s", ticket.UpdatedAt)
	}
	server.accepts("PATCH", "/v1/tickets/a1", `{"labels":["<b>&"]}`, &ticket)
	server.equal("the stored label", server.text("SELECT labels_json FROM tickets WHERE id = 'a1'"), `["<b>&"]`)

	server.accepts("PATCH", "/v1/tickets/a1", `{"agentRun":{"laneId":"prd","seenAt":"now","future":1},"updatedAt":"`+longAgo+`"}`, &ticket)
	server.equal("the sent updatedAt", ticket.UpdatedAt, longAgo)
	server.equal("the replaced run", server.text("SELECT agent_run_json FROM tickets WHERE id = 'a1'"), `{"laneId":"prd","seenAt":"now","future":1}`)
	server.accepts("PATCH", "/v1/tickets/a1", `{"branchName":"b","updatedAt":null}`, &ticket)
	server.equal("the cleared updated_at", server.text("SELECT updated_at FROM tickets WHERE id = 'a1'"), "<null>")
	server.accepts("PATCH", "/v1/tickets/a1", `{"branchName":null,"labels":null,"model":null,"fullAuto":null,"assigneeId":"sam","version":"v1.2.3","laneId":"parked"}`, &ticket)
	server.equal("the cleared branch", server.text("SELECT branch_name FROM tickets WHERE id = 'a1'"), "<null>")
	server.equal("the version", server.text("SELECT version FROM tickets WHERE id = 'a1'"), "1.2.3")
	server.equal("the plain lane", ticket.LaneID, "parked")

	for body, message := range map[string]string{
		`{}`:                                          "Nothing to update",
		`{"from":"prd"}`:                              "Nothing to update",
		`{"pr_url":"x"}`:                              "pullRequestUrl",
		`{"number":7}`:                                "number can't be edited",
		`{"laneVisits":[]}`:                           "laneVisits can't be edited",
		`{"title":null}`:                              "title must be text",
		`{"description":null}`:                        "description must be text",
		`{"labels":["a",null]}`:                       "labels must be a list of text",
		`{"checklist":[{"text":"x"}]}`:                "checklist must be a list of items",
		`{"nextLaneRules":[{"rule":"x"}]}`:            "nextLaneRules must be a list of rules",
		`{"fullAuto":"yes"}`:                          "fullAuto must be true or false",
		`{"lanePosition":1.5}`:                        "lanePosition must be a whole number",
		`{"version":"1.2"}`:                           "Not a semantic version",
		`{"pullRequestState":"done"}`:                 "open, draft, merged, closed",
		`{"description":"a","appendDescription":"b"}`: "not both",
		`{"checklistChange":{"add":"x"}}`:             "can't be read",
		`{"checklistChange":{"add":"x","done":[1]}}`:  "one of add, done or undone",
		`{"title":"\u0000"}`:                          "NUL",
	} {
		server.refuses("PATCH", "/v1/tickets/a1", body, 400, message)
	}
	server.refuses("PATCH", "/v1/tickets/a1", `{"branchName":"b","from":"dev"}`, 409, `is in lane "parked", not "dev"`)
	server.refuses("PATCH", "/v1/tickets/none", `{"branchName":"b"}`, 404, "does not exist")
}

func TestStoryPoints(t *testing.T) {
	server := newBoardServer(t)
	stored := func() string { return server.text("SELECT story_points::text FROM tickets WHERE id = 'a1'") }
	for _, points := range []string{"1", "2", "3", "5", "8", "13"} {
		var ticket struct{ StoryPoints json.Number }
		server.accepts("PATCH", "/v1/tickets/a1", `{"storyPoints":`+points+`}`, &ticket)
		server.equal("#438 the returned points", ticket.StoryPoints.String(), points)
		server.equal("#438 the stored points", stored(), points)
	}
	for _, refused := range []string{`4`, `0`, `2.5`, `"3"`, `true`} {
		server.refuses("PATCH", "/v1/tickets/a1", `{"storyPoints":`+refused+`}`, 400, "storyPoints must be one of 1, 2, 3, 5, 8, 13")
	}
	server.equal("#438 the points after refusals", stored(), "13")

	var cleared map[string]json.RawMessage
	server.accepts("PATCH", "/v1/tickets/a1", `{"storyPoints":null}`, &cleared)
	server.equal("#438 the cleared points", stored(), "<null>")

	server.exec("UPDATE tickets SET story_points = 4 WHERE id = 'a1'")
	var renamed map[string]json.RawMessage
	server.accepts("PATCH", "/v1/tickets/a1", `{"title":"Renamed"}`, &renamed)
	if _, isShown := renamed["storyPoints"]; isShown {
		t.Errorf("#438: points outside the scale were returned: %s", renamed["storyPoints"])
	}
}

func TestChecklistChange(t *testing.T) {
	server := newBoardServer(t)
	stored := func() string { return server.text("SELECT checklist_json FROM tickets WHERE id = 'a1'") }
	server.exec(`UPDATE tickets SET checklist_json = '[{"text":"one","done":false,"extra":1},{"text":"two","done":true}]' WHERE id = 'a1'`)
	var ticket ticketBody
	server.accepts("PATCH", "/v1/tickets/a1", `{"checklistChange":{"done":[1]}}`, &ticket)
	server.accepts("PATCH", "/v1/tickets/a1", `{"checklistChange":{"undone":[2]}}`, &ticket)
	server.accepts("PATCH", "/v1/tickets/a1", `{"checklistChange":{"add":"<three>"}}`, &ticket)
	server.equal("the checklist", stored(), `[{"done":true,"extra":1,"text":"one"},{"done":false,"text":"two"},{"done":false,"text":"<three>"}]`)
	server.refuses("PATCH", "/v1/tickets/a1", `{"checklistChange":{"done":[1,4]}}`, 400, "no checklist item 4")
	server.refuses("PATCH", "/v1/tickets/a1", `{"checklistChange":{"done":[0]}}`, 400, "no checklist item 0")
}

func TestPullRequest(t *testing.T) {
	server := newBoardServer(t)
	const first, second = "https://github.com/o/r/pull/1", "https://github.com/o/r/pull/2"
	save := func(url, state string) ticketBody {
		var ticket ticketBody
		server.accepts("PATCH", "/v1/tickets/a1", fmt.Sprintf(`{"pullRequest":{"url":%q%s}}`, url, state), &ticket)
		return ticket
	}
	merged := save(first, `,"state":"merged"`)
	if merged.PullRequestMergedAt == "" {
		t.Error("#339: the merge has no time")
	}
	server.exec("UPDATE tickets SET pull_request_merged_at = $1 WHERE id = 'a1'", longAgo)
	server.equal("the kept merge time", save(first, "").PullRequestMergedAt, longAgo)
	server.equal("the merge time after merged again", save(first, `,"state":"merged"`).PullRequestMergedAt, longAgo)
	replaced := save(second, "")
	server.equal("the state of a new pull request", replaced.PullRequestState+replaced.PullRequestMergedAt, "")
	save(second, `,"state":"merged"`)
	server.equal("the merge time once open", save(second, `,"state":"open"`).PullRequestMergedAt, "")
	server.refuses("PATCH", "/v1/tickets/a1", `{"pullRequest":{"url":"pull/1"}}`, 400, "Not an http(s) URL")
	server.refuses("PATCH", "/v1/tickets/a1", `{"pullRequest":{"url":"https://x.dev","state":"done"}}`, 400, "open, draft, merged, closed")
}

func TestNextLane(t *testing.T) {
	server := newBoardServer(t)
	const unconditional, conditional = `[{"rule":" ","laneId":"dev"}]`, `[{"rule":"has UI","laneId":"dev"}]`
	storedRules := func() string { return server.text("SELECT next_lane_rules_json FROM tickets WHERE id = 'a1'") }
	setRules := func(rules string) { server.exec("UPDATE tickets SET next_lane_rules_json = $1 WHERE id = 'a1'", rules) }
	var ticket ticketBody

	setRules(unconditional)
	server.accepts("PUT", "/v1/tickets/a1/next-lane", `{"nextLane":"pr","from":"prd"}`, &ticket)
	server.equal("the next lane", ticket.MoveToLaneID, "pr")
	server.equal("the unconditional rule", storedRules(), "<null>")
	setRules(conditional)
	server.accepts("PUT", "/v1/tickets/a1/next-lane", `{"nextLane":"unassigned"}`, &ticket)
	server.accepts("PUT", "/v1/tickets/a1/next-lane", `{"nextLane":null}`, &ticket)
	server.equal("the cleared next lane", server.text("SELECT move_to_lane_id FROM tickets WHERE id = 'a1'"), "<null>")
	server.equal("the conditional rule", storedRules(), conditional)
	server.accepts("PATCH", "/v1/tickets/a1", `{"nextLane":"dev","branchName":"b"}`, &ticket)
	server.equal("the next lane with an edit", ticket.MoveToLaneID+ticket.BranchName, "devb")

	server.refuses("PUT", "/v1/tickets/a1/next-lane", `{"nextLane":"nope"}`, 400, "Lane nope does not exist")
	server.refuses("PUT", "/v1/tickets/a1/next-lane", `{"nextLane":"pr","from":"dev"}`, 409, `not "dev"`)
	server.refuses("PUT", "/v1/tickets/a1/next-lane", `{}`, 400, "nextLane is required")
	server.refuses("PUT", "/v1/tickets/a1/next-lane", `{"nextLane":"pr","title":"x"}`, 400, "Unknown field title")
	server.refuses("PATCH", "/v1/tickets/a1", `{"nextLane":"dev","moveToLaneId":"pr"}`, 400, "not both")
}

func TestMoveTicket(t *testing.T) {
	server := newBoardServer(t)
	server.exec(`UPDATE tickets SET move_to_lane_id = 'dev', ready_lane_id = 'prd', next_lane_rules_json = '[{"rule":"","laneId":"dev"}]' WHERE id = 'a1'`)
	server.exec(`UPDATE tickets SET next_lane_rules_json = '[{"rule":"has UI","laneId":"pr"}]' WHERE id = 'a2'`)

	server.refuses("POST", "/v1/tickets/a1/move", `{"to":"dev","from":"pr"}`, 409, `is in lane "prd", not "pr"`)
	server.refuses("POST", "/v1/tickets/a1/move", `{"to":"prd"}`, 409, `already in lane "prd"`)
	server.refuses("POST", "/v1/tickets/a1/move", `{"to":"nope","edit":{"branchName":"b"}}`, 400, "Lane nope does not exist")
	server.refuses("POST", "/v1/tickets/a1/move", `{"to":"dev","edit":{"nextLane":"pr"}}`, 400, "can't be sent with a move")
	server.refuses("POST", "/v1/tickets/a1/move", `{"to":"dev","edit":{"checklistChange":{"done":[1]}}}`, 400, "no checklist item 1")
	server.refuses("POST", "/v1/tickets/a1/move", `{}`, 400, "to must be text")
	server.refuses("POST", "/v1/tickets/none/move", `{"to":"dev"}`, 404, "does not exist")

	var moved struct {
		Ticket     ticketBody
		FromLaneID string
	}
	server.accepts("POST", "/v1/tickets/a1/move", `{"to":"dev","from":"prd","edit":{"appendDescription":"More"}}`, &moved)
	server.equal("the move", moved.FromLaneID+">"+moved.Ticket.LaneID, "prd>dev")
	server.equal("the description", moved.Ticket.Description, "Original\n\nMore")
	server.equal("the cleared fields", server.text(
		"SELECT concat_ws(',', move_to_lane_id, ready_lane_id, next_lane_rules_json) FROM tickets WHERE id = 'a1'"), "")
	server.equal("the visits", server.text(
		"SELECT string_agg(lane_id || CASE WHEN left_at IS NULL THEN ' open' ELSE ' left' END, ',' ORDER BY id) FROM ticket_lane_visits WHERE ticket_id = 'a1'"), "prd left,dev open")

	server.accepts("POST", "/v1/tickets/a2/move", `{"to":"unassigned"}`, &moved)
	server.equal("the conditional rule", server.text("SELECT next_lane_rules_json FROM tickets WHERE id = 'a2'"), `[{"rule":"has UI","laneId":"pr"}]`)
	server.accepts("POST", "/v1/tickets/a3/move", `{"to":"pr","from":"gone"}`, &moved)
	server.equal("the lane left behind", moved.FromLaneID, "gone")
}

func TestDeleteTicket(t *testing.T) {
	server := newBoardServer(t)
	var nothing struct{}
	server.accepts("DELETE", "/v1/tickets/a1", "", &nothing)
	server.accepts("DELETE", "/v1/tickets/a1", "", &nothing)
	server.equal("the remaining tickets", server.numbersFor(""), "[2 3]")
}

func TestSetVersion(t *testing.T) {
	server := newBoardServer(t)
	server.refuses("POST", "/v1/tickets/version", `{"project":"/repo-a","version":"1.0.0","numbers":[1,8,9]}`, 404, "No tickets #8, #9 in project /repo-a. Nothing was changed.")
	server.refuses("POST", "/v1/tickets/version", `{"project":"/repo-a","version":"1.0","numbers":[1]}`, 400, "Not a semantic version")
	server.refuses("POST", "/v1/tickets/version", `{"project":"/repo-a","version":"1.0.0","numbers":[]}`, 400, "numbers must be")
	server.refuses("POST", "/v1/tickets/version", `{"project":"/none","version":"1.0.0","numbers":[1]}`, 404, "Project /none")
	server.exec("UPDATE tickets SET version = '0.9.0' WHERE id = 'a2'")
	response := server.send("POST", "/v1/tickets/version", `{"project":"/repo-a","version":"v1.0.0","numbers":[2,1,2]}`)
	server.equal("the changes", response.Body.String(),
		`[{"number":2,"title":"Second","from":"0.9.0","to":"1.0.0"},{"number":1,"title":"First","from":null,"to":"1.0.0"}]`+"\n")
	server.equal("the other project", server.text("SELECT version FROM tickets WHERE id = 'b1'"), "<null>")
}

func TestListLanes(t *testing.T) {
	server := newBoardServer(t)
	var lanes []struct {
		ID, Name, AgentPrompt, NextLaneID string
		Position                          int
		FullAuto                          bool
	}
	server.accepts("GET", "/v1/lanes?project=/repo-a", "", &lanes)
	if len(lanes) != 3 || lanes[0].ID != "prd" || lanes[0].AgentPrompt != "Write it" || lanes[0].NextLaneID != "dev" || !lanes[1].FullAuto {
		t.Errorf("#339: the lanes are %+v", lanes)
	}
	server.accepts("GET", "/v1/lanes?project=/repo-a&id=dev", "", &lanes)
	if len(lanes) != 1 || lanes[0].Position != 1 {
		t.Errorf("#339: the lane is %+v", lanes)
	}
	server.accepts("GET", "/v1/lanes?project=/repo-b", "", &lanes)
	if len(lanes) != 0 {
		t.Errorf("#339: a board without lanes gave %+v", lanes)
	}
	server.refuses("GET", "/v1/lanes?project=/none", "", 404, "Project /none does not exist")
}
