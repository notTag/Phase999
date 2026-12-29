package adapter

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

type fingerprintCase struct {
	Name        string
	Lanes       json.RawMessage
	Prompts     PromptsByLane
	Fingerprint string
}

func fingerprintCases(t *testing.T) []fingerprintCase {
	t.Helper()
	content, err := os.ReadFile(filepath.Join("..", "..", "testdata", "fingerprints.json"))
	if err != nil {
		t.Fatal(err)
	}
	var cases []fingerprintCase
	if err := json.Unmarshal(content, &cases); err != nil || len(cases) == 0 {
		t.Fatalf("#340: no fingerprint cases: %v", err)
	}
	return cases
}

func rawLanes(t *testing.T, lanesJSON json.RawMessage) []Row {
	t.Helper()
	var lanes []Row
	if err := json.Unmarshal(lanesJSON, &lanes); err != nil {
		t.Fatal(err)
	}
	return lanes
}

func TestFingerprintsMatchTypeScript(t *testing.T) {
	for _, testCase := range fingerprintCases(t) {
		t.Run("#340 "+testCase.Name, func(t *testing.T) {
			lanes := rawLanes(t, testCase.Lanes)
			if fingerprint := sharedLanesFingerprint(lanes, testCase.Prompts); fingerprint != testCase.Fingerprint {
				t.Fatalf("got %s, want %s", fingerprint, testCase.Fingerprint)
			}
			if !matchesFingerprint(testCase.Fingerprint, lanes, testCase.Prompts) {
				t.Fatal("the stored fingerprint is not accepted for the lanes it was made from")
			}
		})
	}
}

func TestTheDroppedAutoRunColumnIsNotAnEdit(t *testing.T) {
	fingerprints := map[string]string{}
	var lanes []Row
	var prompts PromptsByLane
	for _, testCase := range fingerprintCases(t) {
		fingerprints[testCase.Name] = testCase.Fingerprint
		if testCase.Name == "several lanes" {
			lanes = rawLanes(t, testCase.Lanes)
			prompts = testCase.Prompts
		}
	}
	madeWithTheColumn := fingerprints["several lanes with auto_run_json"]
	if !matchesFingerprint(madeWithTheColumn, lanes, prompts) {
		t.Fatal("#340: lanes without auto_run_json don't match a fingerprint made with it")
	}
	if newFingerprint(withNullAutoRunColumn(lanes), prompts) != fingerprints["several lanes"] {
		t.Fatal("#340: a new fingerprint includes auto_run_json")
	}
	editedLanes := mapRows(lanes, func(lane Row) Row { return withColumns(lane, Row{"agent_prompt": "edited"}) })
	if matchesFingerprint(madeWithTheColumn, editedLanes, prompts) {
		t.Fatal("#340: edited lanes match")
	}
}

func TestStoredLanesKeepUnknownKeysAndNumbers(t *testing.T) {
	const lanesJSON = `[{"future":{"a":1.50},"id":"a","large":9007199254740993,"position":0,"ratio":1.10}]`
	lanes, err := storedLanes(lanesJSON)
	if err != nil {
		t.Fatal(err)
	}
	if rewritten := string(encodeJSON(lanes)); rewritten != lanesJSON {
		t.Fatalf("#340: got %s", rewritten)
	}
}

func TestSameLanesIgnoresOnlyTheNullAutoRunColumn(t *testing.T) {
	live := []Row{{"id": "a", "position": int64(0), "name": "A", "auto_run_host": "here"}}
	saved := func(columns Row) []Row {
		return []Row{withColumns(Row{"id": "a", "position": int64(0), "name": "A", "auto_run_host": "there"}, columns)}
	}
	if !sameLanes(live, saved(Row{droppedAutoRunColumn: nil})) {
		t.Error("#340: a null auto_run_json counts as an edit")
	}
	if sameLanes(live, saved(Row{droppedAutoRunColumn: "{}"})) || sameLanes(live, saved(Row{"name": "B"})) {
		t.Error("#340: an edit is missed")
	}
}

func TestSavedLegacyDefaultBecomesTheCurrentPrompt(t *testing.T) {
	lanes, err := storedLanes(`[{"id":"a","default_agent_orchestrator_prompt":"mine","current_agent_orchestrator_prompt":""},
		{"id":"b","default_agent_orchestrator_prompt":"old","current_agent_orchestrator_prompt":"new"}]`)
	if err != nil {
		t.Fatal(err)
	}
	if lanes[0]["current_agent_orchestrator_prompt"] != "mine" || lanes[1]["current_agent_orchestrator_prompt"] != "new" {
		t.Fatalf("#340: got %v", lanes)
	}
	if _, isPresent := lanes[0][legacyDefaultPromptColumn]; isPresent {
		t.Fatal("#340: the legacy column is still there")
	}
}
