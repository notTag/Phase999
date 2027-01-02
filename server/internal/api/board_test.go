package api_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func newWorkflowServer(t *testing.T) boardServer {
	t.Helper()
	server := newMemberServer(t)
	server.exec(`INSERT INTO workflows (id, project_path, name, position, lanes_json, display_number) VALUES
		('live', '/repo-a', 'Live', 0, '[]', '00000001'),
		('held', '/repo-a', 'Held', 1, '[{"id":"prd","name":"Held PRD","agent_prompt":"p","agent_file_path":"/p.md","position":0,"is_unassigned":0,"closes_ticket":0,"auto_run_host":"stored","nope":1},{"id":"ship","name":"Ship","agent_prompt":"","agent_file_path":"","position":1,"is_unassigned":0,"closes_ticket":1}]', '00000002')`)
	server.exec("UPDATE projects SET active_workflow_id = 'live' WHERE path = '/repo-a'")
	return server
}

func (server boardServer) lock(workflowID string) {
	server.exec("UPDATE workflows SET locked = 1 WHERE id = $1", workflowID)
}

const (
	laneIDs   = "SELECT string_agg(id, ',' ORDER BY position, id) FROM swim_lanes WHERE project_path = '/repo-a'"
	heldLanes = "SELECT string_agg(lane->>'id', ',') FROM workflows, json_array_elements(lanes_json::json) lane WHERE workflows.id = "
)

func TestBoardAndStoreRoutesNeedTheToken(t *testing.T) {
	server := newBoardServer(t)
	routes := []string{
		"GET /v1/tickets", "POST /v1/tickets", "POST /v1/tickets/version", "GET /v1/tickets/x", "PATCH /v1/tickets/x",
		"DELETE /v1/tickets/x", "POST /v1/tickets/x/move", "PUT /v1/tickets/x/next-lane", "GET /v1/lanes",
		"POST /v1/lanes", "PUT /v1/lanes/order", "PATCH /v1/lanes/x", "DELETE /v1/lanes/x", "POST /v1/releases",
		"GET /v1/trash", "POST /v1/trash/delete", "POST /v1/trash/x/restore",
		"GET /v1/state", "POST /v1/state/changes", "GET /v1/events", "GET /v1/projects", "PATCH /v1/projects",
		"GET /v1/settings/x", "PUT /v1/settings/x", "GET /v1/workflows", "POST /v1/workflows", "PATCH /v1/workflows/x",
		"DELETE /v1/workflows/x", "POST /v1/workflows/x/activate", "PATCH /v1/workflows/x/lanes/y",
		"POST /v1/lanes/x/store-update", "GET /v1/lane-store", "POST /v1/lane-store", "GET /v1/lane-store/updates",
		"DELETE /v1/lane-store/x", "POST /v1/lane-store/x/add", "GET /v1/lane-store/x/versions",
		"POST /v1/lane-store/x/versions/y/restore", "POST /v1/workflows/x/store-restore", "POST /v1/workflows/x/store-update",
		"POST /v1/workflows/x/store-clone", "GET /v1/workflow-store/locked-updates",
		"GET /v1/workflow-store", "POST /v1/workflow-store", "GET /v1/workflow-store/updates", "DELETE /v1/workflow-store/x",
		"POST /v1/workflow-store/x/add", "GET /v1/workflow-store/x/versions",
		"GET /v1/metrics/closed", "GET /v1/metrics/completed",
	}
	for _, route := range routes {
		method, path, _ := strings.Cut(route, " ")
		response := httptest.NewRecorder()
		server.handler.ServeHTTP(response, httptest.NewRequest(method, path, strings.NewReader("{}")))
		if response.Code != http.StatusUnauthorized {
			t.Errorf("#340: %s without a token gave %d", route, response.Code)
		}
		if withToken := server.send(method, path, "{}"); withToken.Code == http.StatusMethodNotAllowed || strings.Contains(withToken.Body.String(), "no such route") {
			t.Errorf("#340: %s is not a route", route)
		}
	}
}

func TestLanesCanBeAddedEditedReorderedAndDeleted(t *testing.T) {
	server := newWorkflowServer(t)
	var lane map[string]any
	server.accepts("POST", "/v1/lanes", `{"project":"/repo-a","id":"qa","name":"QA","agentPrompt":"","agentFilePath":""}`, &lane)
	if lane["id"] != "qa" || lane["orchestratorPollMinutes"] != 2.0 || lane["autoRunWorktrees"] != true || lane["position"] != nil {
		t.Errorf("#340: got lane %v", lane)
	}
	server.equal("the lanes", server.text(laneIDs), "prd,dev,pr,qa")
	server.rejects("POST", "/v1/lanes", `{"project":"/repo-a","id":"qa","name":"QA","agentPrompt":"","agentFilePath":""}`, 409, "Lane qa already exists.")
	server.rejects("POST", "/v1/lanes", `{"project":"/repo-a","id":"x"}`, 400, "must be text")
	server.rejects("POST", "/v1/lanes", `{"project":"/none","id":"x","name":"","agentPrompt":"","agentFilePath":""}`, 404, "Project /none does not exist.")

	server.accepts("PATCH", "/v1/lanes/qa", `{"project":"/repo-a","name":"Quality","nextLaneId":"dev"}`, &lane)
	if lane["name"] != "Quality" || lane["nextLaneId"] != "dev" {
		t.Errorf("#340: got lane %v", lane)
	}
	server.rejects("PATCH", "/v1/lanes/none", `{"project":"/repo-a","name":"x"}`, 404, "Lane none does not exist.")
	server.rejects("PATCH", "/v1/lanes/qa", `{"project":"/repo-a","position":4}`, 400, "Unknown field position")

	server.accepts("PATCH", "/v1/lanes/unassigned", `{"project":"/repo-a","agentPrompt":"Sort it"}`, &lane)
	if lane["id"] != "unassigned" || lane["name"] != "No status" || lane["agentPrompt"] != "Sort it" {
		t.Errorf("#340: got lane %v", lane)
	}

	var lanes []map[string]any
	server.accepts("PUT", "/v1/lanes/order", `{"project":"/repo-a","laneIds":["pr","gone","prd","pr"]}`, &lanes)
	if len(lanes) != 4 || lanes[0]["id"] != "pr" || lanes[1]["id"] != "prd" || lanes[2]["id"] != "dev" {
		t.Errorf("#340: got lanes %v", lanes)
	}
	server.equal("the lanes", server.text(laneIDs), "unassigned,pr,prd,dev,qa")
	server.noContent("DELETE", "/v1/lanes/dev?project=/repo-a", "")
	server.equal("the lanes", server.text(laneIDs), "unassigned,pr,prd,qa")
	server.equal("the active workflow's copy", server.text(heldLanes+"'live'"), "unassigned,pr,prd,qa")
}

func TestALockedWorkflowRefusesLaneAndNameEdits(t *testing.T) {
	server := newWorkflowServer(t)
	server.lock("live")
	message := `"Live" is locked. Unlock it in Settings → Workflows first.`
	refused := []struct{ method, path, body string }{
		{"POST", "/v1/lanes", `{"project":"/repo-a","id":"x","name":"X","agentPrompt":"","agentFilePath":""}`},
		{"PATCH", "/v1/lanes/prd", `{"project":"/repo-a","name":"x"}`},
		{"PUT", "/v1/lanes/order", `{"project":"/repo-a","laneIds":[]}`},
		{"DELETE", "/v1/lanes/prd?project=/repo-a", ""},
		{"PATCH", "/v1/workflows/live", `{"project":"/repo-a","name":"x"}`},
		{"DELETE", "/v1/workflows/live?project=/repo-a", ""},
		{"PATCH", "/v1/workflows/live/lanes/prd", `{"project":"/repo-a","name":"x"}`},
	}
	for _, write := range refused {
		server.rejects(write.method, write.path, write.body, 409, message)
	}
	server.exec("UPDATE tickets SET lane_id = 'in-dev' WHERE id = 'a1'")
	var result any
	server.accepts("POST", "/v1/releases", `{"project":"/repo-a","ticketIds":["a1"],"version":"1.0.0"}`, &result)
	server.accepts("PATCH", "/v1/projects", `{"project":"/repo-a","notes":"x"}`, &result)
	server.accepts("POST", "/v1/workflows", `{"project":"/repo-a","mode":"empty","name":"Extra"}`, &result)
	server.accepts("POST", "/v1/workflows/held/activate", `{"project":"/repo-a"}`, &result)
	server.accepts("PATCH", "/v1/workflows/live", `{"project":"/repo-a","locked":false}`, &result)
	server.accepts("PATCH", "/v1/workflows/live", `{"project":"/repo-a","name":"Unlocked"}`, &result)
}

func TestReleaseMovesEveryTicketOrNone(t *testing.T) {
	server := newMemberServer(t)
	server.exec(`UPDATE tickets SET lane_id = 'in-dev', move_to_lane_id = 'dev', ready_lane_id = 'dev',
		next_lane_rules_json = '[{"rule":"","laneId":"dev"}]' WHERE id = 'a1'`)
	server.exec(`UPDATE tickets SET lane_id = 'in-dev', next_lane_rules_json = '[{"rule":"if red","laneId":"dev"}]' WHERE id = 'a2'`)
	server.rejects("POST", "/v1/releases", `{"project":"/repo-a","ticketIds":["a1","a2","a3"],"version":"1.0.0"}`, 409,
		"1 of 3 tickets left the lane during the release. None were moved.")
	server.rejects("POST", "/v1/releases", `{"project":"/repo-b","ticketIds":["a1"],"version":"1.0.0"}`, 409, "1 of 1 tickets")
	server.rejects("POST", "/v1/releases", `{"project":"/repo-a","ticketIds":["a1"],"version":"one"}`, 400, "Not a semantic version")
	var tickets []map[string]any
	server.accepts("POST", "/v1/releases", `{"project":"/repo-a","ticketIds":["a1","a2"],"version":"v1.2.0"}`, &tickets)
	if len(tickets) != 2 || tickets[0]["version"] != "1.2.0" {
		t.Errorf("#340: got %v", tickets)
	}
	released := "SELECT concat_ws('|', lane_id, version, move_to_lane_id, ready_lane_id, next_lane_rules_json) FROM tickets WHERE id = "
	server.equal("the first ticket", server.text(released+"'a1'"), "in-production|1.2.0")
	server.equal("the second ticket", server.text(released+"'a2'"), `in-production|1.2.0|[{"rule":"if red","laneId":"dev"}]`)
}

func TestProjectsAndSettings(t *testing.T) {
	server := newWorkflowServer(t)
	server.exec("DELETE FROM project_members WHERE project_path = '/repo-b'")
	var projects []map[string]any
	server.accepts("GET", "/v1/projects", "", &projects)
	if len(projects) != 1 || projects[0]["path"] != "/repo-a" || projects[0]["hasGit"] != true {
		t.Errorf("#340: got %v", projects)
	}
	server.accepts("GET", "/v1/projects?path=/repo-a", "", &projects)
	server.rejects("GET", "/v1/projects?path=/repo-b", "", 404, "Project /repo-b does not exist.")

	var project map[string]any
	server.accepts("PATCH", "/v1/projects", `{"project":"/repo-a","notes":"N","priority":"high","status":"paused","globalAgentRules":["a"],
		"globalOrchestratorRules":[],"standingAnswers":["  one \n  two  ","   "],"variables":[{"key":" A ","value":"x \n <&>"}],"leadOrchestratorPrompt":"","defaultWorkflowId":"held",
		"leadOrchestratorSettings":{"orchestratorPollMinutes":5,"orchestratorPollActive":false,"orchestratorModel":"opus"}}`, &project)
	if project["notes"] != "N" || project["priority"] != "high" || project["status"] != "paused" {
		t.Errorf("#340: got %v", project)
	}
	server.equal("the saved project", server.text(`SELECT concat_ws('|', global_agent_rules_json, global_orchestrator_rules_json, standing_answers_json, variables_json,
		lead_orchestrator_prompt, default_workflow_id, lead_orchestrator_poll_minutes, lead_orchestrator_poll_active, lead_orchestrator_model)
		FROM projects WHERE path = '/repo-a'`), `["a"]|[]|["one two"]|[{"key":"A","value":"x <&>"}]||held|5|0|opus`)
	refused := map[string]string{
		`{"project":"/repo-a"}`:                                                               "Nothing to update.",
		`{"project":"/repo-a","name":"x"}`:                                                    "Unknown field name",
		`{"project":"/repo-a","priority":"urgent"}`:                                           "priority must be one of",
		`{"project":"/repo-a","variables":[{"key":"A"}]}`:                                     "variables must be a list of variables",
		`{"project":"/repo-a","variables":null}`:                                              "variables must be a list of variables",
		`{"project":"/repo-a","variables":[{"key":"a-b","value":"x"}]}`:                       "variables must have keys of letters",
		`{"project":"/repo-a","variables":[{"key":"A","value":"x"},{"key":"a","value":"y"}]}`: "variables must not repeat the key a",
		`{"project":"/repo-a","variables":[{"key":"A","value":" "}]}`:                         "variables must have a value for A",
		`{"project":"/repo-a","leadOrchestratorSettings":{"orchestratorPollMinutes":0}}`:      "orchestratorPollMinutes must be a whole number",
	}
	for body, message := range refused {
		server.rejects("PATCH", "/v1/projects", body, 400, message)
	}
	server.rejects("PATCH", "/v1/projects", `{"project":"/repo-a","notes":"x","defaultWorkflowId":"none"}`, 404, "Workflow none does not exist.")
	server.accepts("PATCH", "/v1/projects", `{"project":"/repo-a","defaultWorkflowId":null}`, &project)
	server.equal("the default", server.text("SELECT default_workflow_id FROM projects WHERE path = '/repo-a'"), "<null>")

	var setting map[string]string
	server.rejects("GET", "/v1/settings/theme", "", 404, "Setting theme is not saved.")
	server.accepts("PUT", "/v1/settings/theme", `{"value":"dark"}`, &setting)
	server.accepts("GET", "/v1/settings/theme", "", &setting)
	server.equal("the setting", setting["value"], "dark")
	server.rejects("PUT", "/v1/settings/theme", `{"value":5}`, 400, "value must be text")
}

func TestMetricsCountVisibleProjects(t *testing.T) {
	server := newMemberServer(t)
	server.exec("UPDATE swim_lanes SET closes_ticket = 1 WHERE id = 'pr'")
	server.exec("UPDATE tickets SET closed_at = '2026-06-15T00:00:00.000Z' WHERE id = 'a2'")
	server.exec("UPDATE tickets SET closed_at = '2026-01-15T00:00:00.000Z' WHERE id = 'a1'")
	windows := "&today=2026-06-16T00:00:00.000Z&week=2026-06-14T20:00:00-04:00&month=2026-06-01T00:00:00Z&year=2026-01-01T00:00:00Z"
	var metrics []struct {
		ProjectPath     string
		HasClosingLanes bool
		Closed          map[string]int
	}
	server.accepts("GET", "/v1/metrics/closed?project=/repo-a&project=/repo-b"+windows, "", &metrics)
	if len(metrics) != 2 || !metrics[0].HasClosingLanes || metrics[1].HasClosingLanes {
		t.Fatalf("#340: got %v", metrics)
	}
	counts, _ := json.Marshal(metrics[0].Closed)
	server.equal("the counts", string(counts), `{"month":1,"today":0,"week":1,"year":2}`)
	server.rejects("GET", "/v1/metrics/closed?project=/repo-a&today=x", "", 400, "today needs one start time")

	var work struct {
		Name  string
		Items []map[string]any
	}
	server.accepts("GET", "/v1/metrics/completed?project=/repo-a", "", &work)
	if work.Name != "/repo-a" || len(work.Items) != 2 || work.Items[0]["number"] != 1.0 || work.Items[0]["closedAt"] == nil {
		t.Errorf("#340: got %v", work)
	}
	server.exec("UPDATE projects SET archived = 1 WHERE path = '/repo-a'")
	server.exec("DELETE FROM project_members WHERE project_path = '/repo-b'")
	server.accepts("GET", "/v1/metrics/closed?project=/repo-a&project=/repo-b"+windows, "", &metrics)
	if len(metrics) != 0 {
		t.Errorf("#340: archived or hidden projects are counted: %v", metrics)
	}
	for _, path := range []string{"/repo-a", "/repo-b", "/none"} {
		server.rejects("GET", "/v1/metrics/completed?project="+path, "", 404, "does not exist")
	}
}

type workflowSummary struct {
	ID, Name, DisplayNumber string
	Active, Locked          bool
	Lanes                   []map[string]any
}

func TestWorkflowsAreListedAndNothingIsCreated(t *testing.T) {
	server := newWorkflowServer(t)
	var workflows []workflowSummary
	server.accepts("GET", "/v1/workflows?project=/repo-a", "", &workflows)
	if len(workflows) != 2 || !workflows[0].Active || workflows[1].Active || len(workflows[0].Lanes) != 3 || len(workflows[1].Lanes[0]) != 2 {
		t.Errorf("#340: got %v", workflows)
	}
	server.accepts("GET", "/v1/workflows?project=/repo-a&lanes=full", "", &workflows)
	if workflows[1].Lanes[0]["agentPrompt"] != "p" {
		t.Errorf("#340: got %v", workflows[1].Lanes)
	}
	before := server.text(allTables)
	server.accepts("GET", "/v1/workflows?project=/repo-b", "", &workflows)
	if len(workflows) != 0 || server.text(allTables) != before {
		t.Errorf("#340: listing created %v", workflows)
	}
}

func TestWorkflowsAreCreatedEmptyClonedOrByDefault(t *testing.T) {
	server := newMemberServer(t)
	server.accepts("PATCH", "/v1/lanes/unassigned", `{"project":"/repo-a","agentFilePath":"/no.md"}`, &map[string]any{})
	var workflow workflowSummary
	server.accepts("POST", "/v1/workflows", `{"project":"/repo-a","mode":"empty","name":"  Empty  "}`, &workflow)
	if workflow.Name != "Empty" || len(workflow.Lanes) != 0 || len(workflow.DisplayNumber) != 8 || workflow.Active {
		t.Errorf("#340: got %v", workflow)
	}
	server.equal("the empty workflow", server.text(heldLanes+"$1", workflow.ID), "unassigned")
	server.equal("the board's own workflow", server.text("SELECT name FROM workflows WHERE id = 'default'"), "Development Workflow")
	server.rejects("POST", "/v1/workflows", `{"project":"/repo-a","mode":"empty","name":"EMPTY"}`, 409, `A workflow named "EMPTY" already exists on this board.`)
	server.rejects("POST", "/v1/workflows", `{"project":"/repo-a","mode":"empty","name":" "}`, 400, "A workflow needs a name.")
	server.rejects("POST", "/v1/workflows", `{"project":"/repo-a","mode":"other"}`, 400, "mode must be one of")

	clone := `{"project":"/repo-a","mode":"clone","name":"Clone","promptPaths":{"unassigned":null,"prd":{"agentFilePath":"/a.md","orchestratorFilePath":"/o.md"},"dev":null%s},"laneIds":{"prd":"prd--1","dev":"dev--1","pr":"pr--1"}}`
	server.rejects("POST", "/v1/workflows", strings.Replace(clone, "%s", "", 1), 409, "Nothing was cloned.")
	server.rejects("POST", "/v1/workflows", strings.Replace(clone, "%s", `,"pr":null,"extra":null`, 1), 409, "Nothing was cloned.")
	server.exec("UPDATE swim_lanes SET store_entry_id = 'entry', synced_at = 'then', synced_fingerprint = 'print' WHERE project_path = '/repo-a' AND id IN ('prd', 'dev')")
	server.accepts("POST", "/v1/workflows", strings.Replace(clone, "%s", `,"pr":null`, 1), &workflow)
	server.equal("the clone's swimlane links", server.text(`SELECT count(*)::text FROM workflows, json_array_elements(lanes_json::json) lane
		WHERE workflows.id = $1 AND concat(lane->>'store_entry_id', lane->>'synced_at', lane->>'synced_fingerprint') <> ''`, workflow.ID), "0")
	server.equal("the source's swimlane links", server.text("SELECT string_agg(id || store_entry_id || synced_at || synced_fingerprint, ',' ORDER BY id) FROM swim_lanes WHERE project_path = '/repo-a'"),
		"deventrythenprint,prdentrythenprint")
	server.equal("the cloned paths", server.text(`SELECT string_agg(concat(lane->>'agent_file_path', lane->>'orchestrator_file_path'), ',')
		FROM workflows, json_array_elements(lanes_json::json) lane WHERE workflows.id = $1`, workflow.ID), "/no.md,/a.md/o.md,,")

	server.exec("DELETE FROM tickets WHERE project_path = '/repo-b'")
	server.accepts("POST", "/v1/workflows", `{"project":"/repo-b","mode":"default"}`, &workflow)
	if workflow.ID != "default" || !workflow.Active || len(workflow.Lanes) != 7 {
		t.Errorf("#340: got %v", workflow)
	}
	server.equal("the closing lanes", server.text("SELECT string_agg(id, ',' ORDER BY position) FROM swim_lanes WHERE project_path = '/repo-b' AND closes_ticket = 1"),
		"in-dev,in-qa,in-production")
}

func TestAClonePointsAtItsOwnLanes(t *testing.T) {
	server := newWorkflowServer(t)
	server.exec(`UPDATE swim_lanes SET next_lane_id = 'dev', agent_prompt = 'Move the ticket to dev.', orchestrator_prompt = 'the pr lane',
		next_lane_rules_json = '[{"rule":"the pr lane is red","laneId":"pr"},{"rule":"x","laneId":"gone"},{"rule":"y","laneId":"unassigned"}]' WHERE id = 'prd'`)
	server.exec("UPDATE swim_lanes SET next_lane_id = 'gone' WHERE id = 'dev'")
	clone := func(laneIDs string) string {
		return `{"project":"/repo-a","mode":"clone","name":"Clone","promptPaths":{"prd":null,"dev":null,"pr":null}` + laneIDs + `}`
	}
	before := server.text(allTables)
	refusals := []struct {
		laneIDs string
		status  int
		message string
	}{
		{"", 400, "Update the app to clone workflows."},
		{`,"laneIds":[]`, 400, "laneIds must be an object"},
		{`,"laneIds":{"prd":"a","dev":"a","pr":"b"}`, 400, "a new id of its own"},
		{`,"laneIds":{"prd":" ","dev":"a","pr":"b"}`, 400, "a new id of its own"},
		{`,"laneIds":{"prd":"a","dev":"b"}`, 409, "Nothing was cloned."},
		{`,"laneIds":{"prd":"a","dev":"b","pr":"c","unassigned":"d"}`, 409, "Nothing was cloned."},
		{`,"laneIds":{"prd":"a","dev":"b","pr":"dev"}`, 409, "already used on this board"},
		{`,"laneIds":{"prd":"a","dev":"b","pr":"ship"}`, 409, "already used on this board"},
		{`,"laneIds":{"prd":"a","dev":"b","pr":"unassigned"}`, 409, "already used on this board"},
		{`,"laneIds":{"prd":"a","dev":"b","pr":"no-workflow"}`, 409, "already used on this board"},
	}
	for _, refusal := range refusals {
		server.rejects("POST", "/v1/workflows", clone(refusal.laneIDs), refusal.status, refusal.message)
	}
	if server.text(allTables) != before {
		t.Error("#471: a refused clone changed something")
	}
	var workflow workflowSummary
	server.accepts("POST", "/v1/workflows", clone(`,"laneIds":{"prd":"prd--1","dev":"dev--1","pr":"pr--1"}`), &workflow)
	lane := func(column, laneID string) string {
		return server.text(`SELECT coalesce(lane->>$2, '') FROM workflows, json_array_elements(lanes_json::json) lane
			WHERE workflows.id = $1 AND lane->>'id' = $3`, workflow.ID, column, laneID)
	}
	server.equal("#471 the clone's lanes", server.text(heldLanes+"$1", workflow.ID), "prd--1,dev--1,pr--1")
	server.equal("#471 the board's lanes", server.text(laneIDs), "prd,dev,pr")
	server.equal("#471 Next Lane", lane("next_lane_id", "prd--1"), "dev--1")
	server.equal("#471 a missing Next Lane", lane("next_lane_id", "dev--1"), "")
	server.equal("#471 the agent prompt", lane("agent_prompt", "prd--1"), "Move the ticket to dev--1.")
	server.equal("#471 the orchestrator prompt", lane("orchestrator_prompt", "prd--1"), "the pr--1 lane")
	server.equal("#471 the rules", lane("next_lane_rules_json", "prd--1"), `[{"rule":"the pr--1 lane is red","laneId":"pr--1"},{"rule":"y","laneId":"unassigned"}]`)
}

func TestACloneReleasesAndHoldsInItsOwnLanes(t *testing.T) {
	server := newMemberServer(t)
	server.exec("UPDATE tickets SET lane_id = 'in-dev--3f9a1c2e' WHERE id = 'a1'")
	var tickets []map[string]any
	server.accepts("POST", "/v1/releases", `{"project":"/repo-a","ticketIds":["a1"],"version":"1.2.0"}`, &tickets)
	server.equal("#471 the released ticket", server.text("SELECT lane_id FROM tickets WHERE id = 'a1'"), "in-production--3f9a1c2e")
	server.exec("UPDATE swim_lanes SET id = 'in-development--3f9a1c2e' WHERE project_path = '/repo-a' AND id = 'dev'")
	server.accepts("PATCH", "/v1/tickets/a2", `{"waitsFor":[3]}`, &map[string]any{})
}

func TestActivatingAWorkflowSwapsTheBoard(t *testing.T) {
	server := newWorkflowServer(t)
	server.exec("UPDATE swim_lanes SET auto_run_host = 'mini' WHERE id = 'prd'")
	server.exec("UPDATE tickets SET lane_id = 'ship' WHERE id = 'a2'")
	var workflow workflowSummary
	server.accepts("POST", "/v1/workflows/held/activate", `{"project":"/repo-a"}`, &workflow)
	if !workflow.Active || workflow.ID != "held" {
		t.Errorf("#340: got %v", workflow)
	}
	server.equal("the lanes", server.text(laneIDs), "prd,ship")
	server.equal("the kept machine", server.text("SELECT auto_run_host || name FROM swim_lanes WHERE id = 'prd'"), "miniHeld PRD")
	server.equal("the previous workflow's copy", server.text(heldLanes+"'live'"), "prd,dev,pr")
	server.equal("the closed ticket", server.text("SELECT (closed_at IS NOT NULL)::text FROM tickets WHERE id = 'a2'"), "true")
	before := server.text(allTables)
	server.accepts("POST", "/v1/workflows/held/activate", `{"project":"/repo-a"}`, &workflow)
	if server.text(allTables) != before {
		t.Error("#340: activating the active workflow changed something")
	}
	server.rejects("POST", "/v1/workflows/none/activate", `{"project":"/repo-a"}`, 404, "Workflow none does not exist.")
	for _, brokenLanes := range []string{"{broken", `[] [{"id":"prd"}]`} {
		server.exec("UPDATE workflows SET lanes_json = $1 WHERE id = 'live'", brokenLanes)
		server.rejects("POST", "/v1/workflows/live/activate", `{"project":"/repo-a"}`, 409, "Workflow lanes are not a list.")
	}
}

func TestWorkflowsAreRenamedAndLockedOneAtATime(t *testing.T) {
	server := newWorkflowServer(t)
	var workflow workflowSummary
	server.accepts("PATCH", "/v1/workflows/held", `{"project":"/repo-a","name":"HELD"}`, &workflow)
	server.equal("the name", workflow.Name, "HELD")
	server.rejects("PATCH", "/v1/workflows/held", `{"project":"/repo-a","name":"live"}`, 409, `A workflow named "live" already exists`)
	server.rejects("PATCH", "/v1/workflows/held", `{"project":"/repo-a","name":"x","locked":true}`, 400, "one at a time")
	server.rejects("PATCH", "/v1/workflows/none", `{"project":"/repo-a","name":"x"}`, 404, "Workflow none does not exist.")
	server.accepts("PATCH", "/v1/workflows/held", `{"project":"/repo-a","locked":true}`, &workflow)
	if !workflow.Locked {
		t.Errorf("#340: got %v", workflow)
	}
}

func TestDeletingAWorkflowRehomesItsTickets(t *testing.T) {
	server := newWorkflowServer(t)
	server.exec("UPDATE projects SET default_workflow_id = 'live' WHERE path = '/repo-a'")
	server.noContent("DELETE", "/v1/workflows/live?project=/repo-a", "")
	server.equal("the lanes", server.text(laneIDs), "prd,ship")
	server.equal("the tickets", server.text("SELECT string_agg(id || ':' || lane_id, ',' ORDER BY id) FROM tickets WHERE project_path = '/repo-a'"),
		"a1:prd,a2:unassigned,a3:gone")
	server.equal("the project", server.text("SELECT concat(active_workflow_id, default_workflow_id) FROM projects WHERE path = '/repo-a'"), "held")
	server.rejects("DELETE", "/v1/workflows/held?project=/repo-a", "", 409, "A board needs at least one workflow.")
	server.rejects("DELETE", "/v1/workflows/none?project=/repo-a", "", 404, "Workflow none does not exist.")
}

func TestLanesOfAnyWorkflowCanBeEdited(t *testing.T) {
	server := newWorkflowServer(t)
	var lane map[string]any
	server.accepts("PATCH", "/v1/workflows/live/lanes/prd", `{"project":"/repo-a","name":"Live PRD"}`, &lane)
	server.equal("the live lane", lane["name"].(string), "Live PRD")
	server.noContent("PATCH", "/v1/workflows/held/lanes/prd", `{"project":"/repo-a","agentPrompt":"new","orchestratorFilePath":null}`)
	server.noContent("PATCH", "/v1/workflows/held/lanes/unassigned", `{"project":"/repo-a","agentPrompt":"sort"}`)
	server.equal("the held lanes", server.text(`SELECT string_agg(concat_ws(':', lane->>'id', lane->>'agent_prompt', lane->>'nope'), ',')
		FROM workflows, json_array_elements(lanes_json::json) lane WHERE workflows.id = 'held'`), "unassigned:sort,prd:new:1,ship:")
	server.rejects("PATCH", "/v1/workflows/held/lanes/prd", `{"project":"/repo-a","name":"x"}`, 400, `Lane field "name" can't be changed in a workflow that isn't active.`)
	server.rejects("PATCH", "/v1/workflows/held/lanes/none", `{"project":"/repo-a","agentPrompt":"x"}`, 404, "Lane none does not exist.")
	server.rejects("PATCH", "/v1/workflows/none/lanes/prd", `{"project":"/repo-a","agentPrompt":"x"}`, 404, "Workflow none does not exist.")
}
