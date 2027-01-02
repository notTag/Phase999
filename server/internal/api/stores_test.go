package api_test

import (
	"context"
	"encoding/json"
	"io"
	"maps"
	"strings"
	"testing"

	"github.com/notTag/Phase999/server/internal/adapter"
	"github.com/notTag/Phase999/server/internal/api"
	"github.com/notTag/Phase999/server/internal/migration"
	"github.com/notTag/Phase999/server/internal/postgres"
	"github.com/notTag/Phase999/server/internal/testsupport"
)

type (
	object map[string]any
	list   []map[string]any
)

func prompts(agent, orchestrator string, laneIDs ...string) object {
	byLane := object{}
	for _, laneID := range laneIDs {
		byLane[laneID] = object{"agent": agent, "orchestrator": orchestrator}
	}
	return byLane
}

func (body object) with(more object) object {
	merged := maps.Clone(body)
	maps.Copy(merged, more)
	return merged
}

func (body object) json(t *testing.T) string {
	t.Helper()
	encoded, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	return string(encoded)
}

func (server boardServer) post(path string, body object) object {
	server.t.Helper()
	var result object
	server.accepts("POST", path, body.json(server.t), &result)
	return result
}

func (server boardServer) prepare(path string, body object) object {
	server.t.Helper()
	before := server.text(allTables)
	prepared := server.post(path, body)
	if server.text(allTables) != before {
		server.t.Fatalf("#340: preparing %s changed something", path)
	}
	if prepared["revision"] == nil {
		server.t.Fatalf("#340: preparing %s gave %v", path, prepared)
	}
	return prepared
}

func (server boardServer) refusesPost(path string, body object, status int, message string) {
	server.t.Helper()
	server.rejects("POST", path, body.json(server.t), status, message)
}

func (server boardServer) skips(path string, body object, reason string) {
	server.t.Helper()
	before := server.text(allTables)
	server.equal("the reason", server.post(path, body).json(server.t), `{"skipped":"`+reason+`"}`)
	if server.text(allTables) != before {
		server.t.Errorf("#340: a skipped update changed something")
	}
}

func (server boardServer) publishDev() string {
	server.t.Helper()
	entry := server.post("/v1/lane-store", object{"project": "/repo-a", "laneId": "dev", "prompts": prompts("agent <1>", "orc 1", "dev")})
	return entry["id"].(string)
}

func TestLanesArePublishedAddedAndUpdated(t *testing.T) {
	server := newWorkflowServer(t)
	server.exec("UPDATE swim_lanes SET next_lane_id = 'pr', auto_run_host = 'mini', next_lane_rules_json = '[{\"rule\":\"\",\"laneId\":\"pr\"},{\"rule\":\"x\",\"laneId\":\"unassigned\"}]' WHERE id = 'dev'")
	server.refusesPost("/v1/lane-store", object{"project": "/repo-a", "laneId": "unassigned", "prompts": object{}}, 400, "The No status lane cannot be published.")
	server.refusesPost("/v1/lane-store", object{"project": "/repo-a", "laneId": "none", "prompts": object{}}, 404, "Lane none does not exist.")
	server.refusesPost("/v1/lane-store", object{"project": "/repo-a", "laneId": "dev", "prompts": prompts("", "", "dev", "pr")}, 409, "The lanes changed")
	entryID := server.publishDev()
	add := "/v1/lane-store/" + entryID + "/add"
	server.refusesPost(add, object{"project": "/repo-a"}, 409, `This lane is already on this board as "Development".`)
	server.refusesPost("/v1/lane-store/none/add", object{"project": "/repo-b"}, 404, "That store entry no longer exists.")

	prepared := server.prepare(add, object{"project": "/repo-b"})
	lane := prepared["lanes"].([]any)[0].(map[string]any)
	if lane["id"] != "dev" || lane["fullAuto"] != true || lane["autoRunHost"] != nil || lane["nextLaneId"] != nil || prepared["workflowName"] != "Development Workflow" {
		t.Errorf("#340: got %v", prepared)
	}
	server.equal("the prompts", object(prepared["prompts"].(map[string]any)).json(t), prompts("agent <1>", "orc 1", "dev").json(t))
	save := object{"project": "/repo-b", "revision": prepared["revision"], "written": prompts("kept by the app", "orc 1", "dev"),
		"paths": object{"dev": object{"agentFilePath": "/separate.md", "orchestratorFilePath": "/orc.md"}}}
	server.refusesPost(add, save.with(object{"written": object{}}), 409, "The lanes changed")
	server.refusesPost(add, save.with(object{"paths": object{"pr": object{"agentFilePath": "", "orchestratorFilePath": ""}}}), 400, "paths names lane pr")
	added := server.post(add, save)
	if added["agentFilePath"] != "/separate.md" || added["orchestratorFilePath"] != "/orc.md" {
		t.Errorf("#340: got %v", added)
	}
	server.equal("the kept rule", server.text("SELECT next_lane_rules_json FROM swim_lanes WHERE project_path = '/repo-b'"), `[{"rule":"x","laneId":"unassigned"}]`)

	update := "/v1/lanes/dev/store-update"
	current := object{"project": "/repo-b", "currentPrompts": prompts("kept by the app", "orc 1", "dev")}
	server.skips(update, current, "up-to-date")
	server.accepts("PATCH", "/v1/lanes/dev", `{"project":"/repo-a","name":"Dev 2"}`, &object{})
	if republished := server.post("/v1/lane-store", object{"project": "/repo-a", "laneId": "dev", "prompts": prompts("agent 2", "orc 2", "dev")}); republished["id"] != entryID ||
		republished["name"] != "Dev 2" || republished["linkedBoardCount"] != 2.0 {
		t.Errorf("#340: got %v", republished)
	}
	var updates map[string][]string
	server.accepts("GET", "/v1/lane-store/updates", "", &updates)
	if len(updates) != 1 || len(updates["/repo-b"]) != 1 || updates["/repo-b"][0] != "dev" {
		t.Errorf("#340: got %v", updates)
	}
	server.refusesPost("/v1/lane-store", object{"project": "/repo-b", "laneId": "dev", "prompts": prompts("", "", "dev")}, 409, "The store has a newer version of this lane.")
	server.refusesPost(update, object{"project": "/repo-b"}, 400, "currentPrompts is required.")
	server.skips(update, object{"project": "/repo-b", "currentPrompts": prompts("edited", "orc 1", "dev")}, "edited")
	prepared = server.prepare(update, current)
	if replaced := prepared["replacedLanes"].([]any); len(replaced) != 1 {
		t.Errorf("#340: got %v", replaced)
	}
	save = current.with(object{"revision": prepared["revision"], "written": prompts("agent 2", "orc 2", "dev")})
	updated := server.post(update, save)
	if updated["name"] != "Dev 2" || updated["agentFilePath"] != "/separate.md" {
		t.Errorf("#340: got %v", updated)
	}
	server.refusesPost(update, save, 409, "Nothing was saved.")

	var history list
	server.accepts("GET", "/v1/lane-store/"+entryID+"/versions", "", &history)
	if len(history) != 2 || history[0]["isCurrent"] != true || history[1]["isCurrent"] != false || history[0]["publishedByName"] != "/repo-a" {
		t.Fatalf("#340: got %v", history)
	}
	oldVersion := history[1]["id"].(string)
	server.refusesPost("/v1/lane-store/"+entryID+"/versions/none/restore", object{"project": "/repo-a"}, 404, "That version no longer exists.")
	server.equal("the restored name", server.post("/v1/lane-store/"+entryID+"/versions/"+oldVersion+"/restore", object{"project": "/repo-a"})["name"].(string), "Development")
	server.skips(update, object{"project": "/repo-b", "currentPrompts": prompts("other", "orc 2", "dev")}, "edited")
	forced := object{"project": "/repo-b", "force": true}
	prepared = server.prepare(update, forced)
	server.post(update, forced.with(object{"revision": prepared["revision"], "written": prompts("agent <1>", "orc 1", "dev")}))
	server.skips(update, current, "up-to-date")

	server.accepts("PATCH", "/v1/lanes/dev", `{"project":"/repo-a","name":"Moved"}`, &object{})
	server.noContent("DELETE", "/v1/lanes/dev?project=/repo-b", "")
	server.exec("INSERT INTO swim_lanes (project_path, id, name, agent_prompt, agent_file_path, position) VALUES ('/repo-b', 'other', ' Development/', '', '', 0)")
	server.refusesPost(add, object{"project": "/repo-b", "versionId": oldVersion}, 409, `already uses the "Development" prompt folder`)
	server.exec("UPDATE swim_lanes SET name = 'Other' WHERE id = 'other'")
	prepared = server.prepare(add, object{"project": "/repo-b", "versionId": oldVersion})
	server.post(add, object{"project": "/repo-b", "versionId": oldVersion, "revision": prepared["revision"], "written": prompts("agent <1>", "orc 1", "dev")})
	server.equal("the copy's link", server.text("SELECT store_entry_id FROM swim_lanes WHERE project_path = '/repo-b' AND id = 'dev'"), "<null>")
	server.refusesPost(update, forced, 409, "This lane is not published.")
}

func TestAnUnlinkedLaneIsPublishedIntoTheOldestUnlinkedEntry(t *testing.T) {
	server := newWorkflowServer(t)
	unlinkDev := func() {
		server.exec("UPDATE swim_lanes SET store_entry_id = NULL, synced_at = NULL, synced_fingerprint = NULL WHERE project_path = '/repo-a' AND id = 'dev'")
	}
	originalID := server.publishDev()
	server.exec("UPDATE lane_store SET created_at = '2001' WHERE id = $1", originalID)
	server.exec(`UPDATE workflows SET lanes_json = '[{"id":"dev","name":"D","position":0,"store_entry_id":"' || $1 || '"}]' WHERE id = 'held'`, originalID)
	unlinkDev()
	separateID := server.publishDev()
	if separateID == originalID {
		t.Fatal("#474: publishing overwrote an entry that a stored workflow is linked to")
	}
	server.exec("UPDATE lane_store SET created_at = '2002' WHERE id = $1", separateID)
	server.exec("UPDATE workflows SET lanes_json = '[]' WHERE id = 'held'")
	unlinkDev()
	server.equal("the oldest unlinked entry", server.publishDev(), originalID)
	server.exec("UPDATE lane_store SET created_at = '2000' WHERE id = $1", separateID)
	unlinkDev()
	server.equal("the entry the stale active copy names", server.publishDev(), separateID)
}

func TestDeletingAStoredLaneUnlinksEveryCopy(t *testing.T) {
	server := newWorkflowServer(t)
	entryID := server.publishDev()
	server.exec(`UPDATE workflows SET lanes_json = '[{"id":"dev","name":"D","position":0,"store_entry_id":"' || $1 || '","synced_at":"x","synced_fingerprint":"y"}]' WHERE id = 'held'`, entryID)
	var entries list
	server.accepts("GET", "/v1/lane-store", "", &entries)
	if len(entries) != 1 || entries[0]["laneId"] != "dev" || entries[0]["linkedBoardCount"] != 1.0 {
		t.Errorf("#340: got %v", entries)
	}
	server.noContent("DELETE", "/v1/lane-store/"+entryID, "")
	if strings.Contains(server.text(allTables), entryID) {
		t.Error("#340: something still links to the deleted entry")
	}
	server.accepts("GET", "/v1/lane-store", "", &entries)
	if len(entries) != 0 {
		t.Errorf("#340: got %v", entries)
	}
}

func (server boardServer) publishHeld(mode, agent string) object {
	server.t.Helper()
	return server.post("/v1/workflow-store", object{"project": "/repo-a", "workflowId": "held", "mode": mode, "prompts": prompts(agent, "", "prd", "ship")})
}

func (server boardServer) saveAdded(path string, body, written object) object {
	server.t.Helper()
	prepared := server.prepare(path, body)
	return server.post(path, body.with(object{"revision": prepared["revision"], "written": written}))
}

func TestWorkflowsArePublishedAddedUpdatedAndRestored(t *testing.T) {
	server := newWorkflowServer(t)
	server.post("/v1/workflows/held/activate", object{"project": "/repo-a"})
	server.post("/v1/workflows/live/activate", object{"project": "/repo-a"})
	server.accepts("PATCH", "/v1/lanes/unassigned", `{"project":"/repo-b","agentPrompt":"sort"}`, &object{})
	publish := object{"project": "/repo-a", "workflowId": "held", "mode": "overwrite", "prompts": prompts("", "", "prd")}
	server.refusesPost("/v1/workflow-store", publish, 409, "The lanes changed")
	server.refusesPost("/v1/workflow-store", publish.with(object{"mode": "other"}), 400, "mode must be one of")
	server.refusesPost("/v1/workflow-store", publish.with(object{"workflowId": "none"}), 404, "Workflow none does not exist.")
	entry := server.publishHeld("overwrite", "one")
	entryID := entry["id"].(string)
	if entry["laneCount"] != 2.0 || entry["name"] != "Held" || entry["workflowId"] != "held" {
		t.Errorf("#340: got %v", entry)
	}
	add := "/v1/workflow-store/" + entryID + "/add"
	server.refusesPost(add, object{"project": "/repo-a"}, 409, `This workflow is already on this board as "Held".`)
	server.refusesPost("/v1/workflow-store/none/add", object{"project": "/repo-a"}, 404, "That published workflow no longer exists.")

	first := prompts("one", "", "prd", "ship")
	added := server.saveAdded(add, object{"project": "/repo-b"}, first)
	workflowID := added["id"].(string)
	if added["name"] != "Held" || added["storeEntryId"] != entryID || added["updatePending"] != false {
		t.Errorf("#340: got %v", added)
	}
	server.equal("the added lanes", server.text(heldLanes+"$1", workflowID), "unassigned,prd,ship")
	server.post("/v1/workflows/"+workflowID+"/activate", object{"project": "/repo-b"})

	update := "/v1/workflows/" + workflowID + "/store-update"
	current := object{"project": "/repo-b", "currentPrompts": first}
	server.skips(update, current, "up-to-date")
	server.noContent("PATCH", "/v1/workflows/held/lanes/prd", `{"project":"/repo-a","agentPrompt":"changed"}`)
	server.publishHeld("overwrite", "two")
	var updates map[string][]string
	server.accepts("GET", "/v1/workflow-store/updates", "", &updates)
	if len(updates) != 1 || updates["/repo-b"][0] != workflowID {
		t.Errorf("#340: got %v", updates)
	}
	server.exec("UPDATE workflows SET locked = 1 WHERE id = $1", workflowID)
	server.skips(update, current, "locked")
	server.refusesPost(update, object{"project": "/repo-b", "force": true}, 409, "is locked")
	var updatesWhileLocked map[string][]string
	server.accepts("GET", "/v1/workflow-store/updates", "", &updatesWhileLocked)
	if len(updatesWhileLocked) != 0 {
		t.Errorf("#340: a locked workflow is offered an update: %v", updatesWhileLocked)
	}
	server.exec("UPDATE workflows SET locked = 0 WHERE id = $1", workflowID)
	server.skips(update, object{"project": "/repo-b", "currentPrompts": prompts("edited", "", "prd", "ship")}, "edited")
	server.exec("UPDATE swim_lanes SET agent_prompt = 'edited here' WHERE project_path = '/repo-b' AND id = 'ship'")
	server.skips(update, current, "edited")
	server.exec("UPDATE swim_lanes SET agent_prompt = '', auto_run_host = 'mini' WHERE project_path = '/repo-b' AND id = 'ship'")

	second := prompts("two", "", "prd", "ship")
	prepared := server.prepare(update, current)
	save := current.with(object{"revision": prepared["revision"], "written": second,
		"paths": object{"prd": object{"agentFilePath": "/new.md", "orchestratorFilePath": ""}}})
	server.exec("UPDATE swim_lanes SET agent_prompt = 'meanwhile' WHERE project_path = '/repo-b' AND id = 'prd'")
	server.refusesPost(update, save, 409, "Nothing was saved.")
	server.exec("UPDATE swim_lanes SET agent_prompt = 'p' WHERE project_path = '/repo-b' AND id = 'prd'")
	server.post(update, save)
	server.equal("the live lanes", server.text("SELECT string_agg(concat_ws(':', id, agent_prompt, agent_file_path, auto_run_host), ',' ORDER BY position) FROM swim_lanes WHERE project_path = '/repo-b'"),
		"unassigned:sort::,prd:changed:/new.md:,ship:::mini")

	var history list
	server.accepts("GET", "/v1/workflow-store/"+entryID+"/versions", "", &history)
	if len(history) != 2 || history[0]["versionNumber"] != 2.0 || history[0]["isCurrent"] != true {
		t.Fatalf("#340: got %v", history)
	}
	restore := "/v1/workflows/" + workflowID + "/store-restore"
	body := object{"project": "/repo-b", "versionId": history[1]["id"], "currentPrompts": second}
	server.refusesPost(restore, body.with(object{"versionId": history[0]["id"]}), 409, "This version is already current.")
	server.refusesPost(restore, body.with(object{"versionId": "none"}), 404, "That version is not in this workflow's history.")
	server.refusesPost(restore, body.with(object{"currentPrompts": first}), 409, "Publish this workflow's edits before restoring.")
	server.refusesPost("/v1/workflows/default/store-restore", body, 409, "This workflow is not published.")
	prepared = server.prepare(restore, body)
	server.equal("the restored prompts", object(prepared["prompts"].(map[string]any)).json(t), first.json(t))
	restored := server.post(restore, body.with(object{"revision": prepared["revision"], "written": first}))
	if restored["updatePending"] != false {
		t.Errorf("#340: got %v", restored)
	}
	server.accepts("GET", "/v1/workflow-store/"+entryID+"/versions", "", &history)
	if len(history) != 3 || history[0]["publishedByProjectPath"] != "/repo-b" {
		t.Errorf("#340: got %v", history)
	}
	server.refusesPost("/v1/workflow-store", publish.with(object{"prompts": first}), 409, "The store has a newer version of this workflow.")

	copied := server.saveAdded(add, object{"project": "/repo-a", "versionId": history[1]["id"]}, second)
	if copied["name"] != "Held (v2)" || copied["storeEntryId"] != nil {
		t.Errorf("#340: got %v", copied)
	}
	server.saveAdded("/v1/workflows/held/store-update", object{"project": "/repo-a", "force": true}, first)
	if separate := server.publishHeld("new", "one"); separate["id"] == entryID {
		t.Error("#340: publishing as new overwrote the entry")
	}
	var entries list
	server.accepts("GET", "/v1/workflow-store", "", &entries)
	if len(entries) != 2 {
		t.Errorf("#340: got %v", entries)
	}
	server.noContent("DELETE", "/v1/workflow-store/"+entryID, "")
	server.equal("the links", server.text("SELECT count(*)::text FROM workflows WHERE store_entry_id = $1", entryID), "0")
}

func TestALockedCopyBecomesACloneBesideTheUpdatedOriginal(t *testing.T) {
	server := newWorkflowServer(t)
	entryID := server.publishHeld("overwrite", "one")["id"].(string)
	first := prompts("one", "", "prd", "ship")
	added := server.saveAdded("/v1/workflow-store/"+entryID+"/add", object{"project": "/repo-b"}, first)
	lockedID := added["id"].(string)
	server.post("/v1/workflows/"+lockedID+"/activate", object{"project": "/repo-b"})
	server.exec("UPDATE projects SET default_workflow_id = $1, name = 'Shop' WHERE path = '/repo-b'", lockedID)
	server.exec("UPDATE swim_lanes SET store_entry_id = 'lane-entry', synced_at = '2025', synced_fingerprint = 'f', agent_prompt = 'edited' WHERE project_path = '/repo-b' AND id = 'prd'")
	server.exec("INSERT INTO workflows (id, project_path, name, position, lanes_json, display_number) VALUES ('taken', '/repo-b', 'HELD - shop', 7, '[]', '00000009')")
	clone := "/v1/workflows/" + lockedID + "/store-clone"
	body := object{"project": "/repo-b"}
	server.skips(clone, body, "unlocked")
	server.lock(lockedID)
	server.skips(clone, body, "up-to-date")
	server.refusesPost("/v1/workflows/none/store-clone", body, 404, "Workflow none does not exist.")

	server.publishHeld("overwrite", "two")
	var unlockedUpdates, lockedUpdates map[string][]string
	server.accepts("GET", "/v1/workflow-store/updates", "", &unlockedUpdates)
	server.accepts("GET", "/v1/workflow-store/locked-updates", "", &lockedUpdates)
	if len(unlockedUpdates) != 0 || len(lockedUpdates) != 1 || lockedUpdates["/repo-b"][0] != lockedID {
		t.Errorf("#475: got %v and %v", unlockedUpdates, lockedUpdates)
	}

	prepared := server.prepare(clone, body)
	if prepared["workflowName"] != "Held" || len(prepared["replacedLanes"].([]any)) != 0 {
		t.Errorf("#475: got %v", prepared)
	}
	second := prompts("two", "", "prd", "ship")
	save := body.with(object{"revision": prepared["revision"], "written": second,
		"paths": object{"prd": object{"agentFilePath": "/new.md", "orchestratorFilePath": ""}}})
	server.exec("UPDATE swim_lanes SET agent_prompt = 'meanwhile' WHERE project_path = '/repo-b' AND id = 'prd'")
	server.refusesPost(clone, save, 409, "Nothing was saved.")
	server.exec("UPDATE swim_lanes SET agent_prompt = 'edited' WHERE project_path = '/repo-b' AND id = 'prd'")
	before := server.text("SELECT concat_ws(':', position, display_number) FROM workflows WHERE id = $1", lockedID)
	original := server.post(clone, save)
	originalID := original["id"].(string)
	if original["name"] != "Held" || original["storeEntryId"] != entryID || original["updatePending"] != false || original["locked"] != nil || originalID == lockedID {
		t.Errorf("#475: got %v", original)
	}

	server.equal("the original's place", server.text("SELECT concat_ws(':', position, display_number) FROM workflows WHERE id = $1", originalID), before)
	server.equal("the clone", server.text("SELECT concat_ws(':', name, locked, position, store_entry_id, synced_at, synced_fingerprint) FROM workflows WHERE id = $1", lockedID), "Held - Shop 2:1:8")
	server.equal("the active and default workflow", server.text("SELECT concat_ws(',', active_workflow_id, default_workflow_id) FROM projects WHERE path = '/repo-b'"), lockedID+","+lockedID)
	storedLanes := "SELECT string_agg(concat_ws(':', lane->>'id', lane->>'agent_prompt', lane->>'agent_file_path', lane->>'store_entry_id'), ',') FROM workflows, json_array_elements(lanes_json::json) lane WHERE lane->>'id' <> 'unassigned' AND workflows.id = $1"
	server.equal("the clone's lanes", server.text(storedLanes, lockedID), "prd:edited:,ship::")
	server.equal("the original's lanes", server.text(storedLanes, originalID), "prd:p:/new.md:lane-entry,ship::")
	server.equal("the live lanes", server.text("SELECT string_agg(concat_ws(':', id, agent_prompt, store_entry_id), ',' ORDER BY position) FROM swim_lanes WHERE project_path = '/repo-b' AND is_unassigned = 0"), "prd:edited,ship:")
	server.skips(clone, body, "up-to-date")
	server.skips("/v1/workflows/"+originalID+"/store-clone", body, "unlocked")
}

func TestAnUnreadableStoredWorkflowLeavesTheBoardAlone(t *testing.T) {
	server := newWorkflowServer(t)
	entryID := server.publishHeld("overwrite", "one")["id"].(string)
	server.post("/v1/workflows/held/activate", object{"project": "/repo-a"})
	update := object{"project": "/repo-a", "force": true}
	for _, unreadableLanes := range []string{"{", "[null]", "{}"} {
		server.exec("UPDATE workflow_store SET lanes_json = $1", unreadableLanes)
		server.refusesPost("/v1/workflows/held/store-update", update, 409, "Workflow lanes are not a list.")
		server.refusesPost("/v1/workflow-store/"+entryID+"/add", object{"project": "/repo-b"}, 409, "Workflow lanes are not a list.")
	}
}

func TestALockedBoardFollowsTheStoreRules(t *testing.T) {
	server := newWorkflowServer(t)
	entryID := server.publishDev()
	workflowEntryID := server.publishHeld("overwrite", "one")["id"].(string)
	server.lock("live")
	server.exec("UPDATE lane_store SET updated_at = '9999'")
	server.refusesPost("/v1/lane-store/"+entryID+"/add", object{"project": "/repo-a"}, 409, "is locked")
	server.refusesPost("/v1/lanes/dev/store-update", object{"project": "/repo-a", "force": true}, 409, "is locked")
	server.skips("/v1/lanes/dev/store-update", object{"project": "/repo-a", "currentPrompts": prompts("agent <1>", "orc 1", "dev")}, "locked")
	server.exec("UPDATE lane_store SET updated_at = '2000'")
	server.publishDev()
	server.lock("held")
	server.refusesPost("/v1/workflows/held/store-restore", object{"project": "/repo-a", "versionId": "x", "currentPrompts": object{}}, 409, "is locked")
	server.publishHeld("overwrite", "two")
	server.noContent("DELETE", "/v1/lane-store/"+entryID, "")
	server.noContent("DELETE", "/v1/workflow-store/"+workflowEntryID, "")
}

func TestAnUneditedWorkflowIsNotEditedAfterTheMigration(t *testing.T) {
	var cases []struct {
		Name, Fingerprint string
		Lanes             json.RawMessage
		Prompts           object
	}
	if err := json.Unmarshal(readFixture(t, "fingerprints.json"), &cases); err != nil {
		t.Fatal(err)
	}
	t.Setenv("TMPDIR", t.TempDir())
	source, sourcePath := testsupport.NewSQLite(t)
	testsupport.ExecSQLite(t, source, boardRowsForSQLite)
	for _, testCase := range cases {
		if testCase.Name != "several lanes with auto_run_json" {
			continue
		}
		_, err := source.Exec(`INSERT INTO workflows (id, project_path, name, position, lanes_json, display_number, store_entry_id, synced_at, synced_fingerprint)
			VALUES ('linked', '/p', 'Linked', 0, ?, '1', 'entry', '2025', ?)`, string(testCase.Lanes), testCase.Fingerprint)
		if err != nil {
			t.Fatal(err)
		}
		gateway, err := postgres.Open(context.Background(), testsupport.NewPostgresURL(t))
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(gateway.Close)
		if err := migration.Run(context.Background(), sourcePath, gateway, io.Discard); err != nil {
			t.Fatal(err)
		}
		server := boardServer{t: t, handler: api.NewHandler(adapter.New(gateway), apiToken)}
		result := server.post("/v1/workflows/linked/store-update", object{"project": "/p", "currentPrompts": testCase.Prompts})
		if result["revision"] == nil {
			t.Fatalf("#340: the unedited workflow gave %v", result)
		}
		return
	}
	t.Fatal("#340: the fingerprint case is missing")
}

const boardRowsForSQLite = `
	ALTER TABLE swim_lanes ADD COLUMN auto_run_json TEXT;
	INSERT INTO projects (path, name, status, priority, notes, source, has_git, has_package_json, has_readme, last_scanned_at)
	VALUES ('/p', 'p', 's', 'p', '', 's', 1, 0, 0, 'now');
	INSERT INTO workflow_store VALUES ('entry', 'w', '/p', 'W', '[]', '{}', '2026', '2026');
	INSERT INTO workflow_store_versions VALUES ('version', 'entry', '[]', '{}', '/p', '2026')`
