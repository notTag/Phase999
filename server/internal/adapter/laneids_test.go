package adapter

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

func TestLaneIDsInPromptsMatchTypeScript(t *testing.T) {
	content, err := os.ReadFile(filepath.Join("..", "..", "testdata", "lane-ids.json"))
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Name, Text, Expected string
		LaneIDs              map[string]string
	}
	if err := json.Unmarshal(content, &cases); err != nil || len(cases) == 0 {
		t.Fatalf("#471: no lane id cases: %v", err)
	}
	for _, testCase := range cases {
		t.Run("#471 "+testCase.Name, func(t *testing.T) {
			if replaced := withLaneIDsReplaced(testCase.Text, testCase.LaneIDs); replaced != testCase.Expected {
				t.Fatalf("got %q, want %q", replaced, testCase.Expected)
			}
		})
	}
}

func TestSiblingLaneIDKeepsTheWorkflowSuffix(t *testing.T) {
	siblings := map[string]string{"in-dev": "in-production", "in-dev--3f9a1c2e": "in-production--3f9a1c2e"}
	for laneID, sibling := range siblings {
		if baseLaneID(laneID) != releaseLaneID || siblingLaneID(laneID, releasedLaneID) != sibling {
			t.Fatalf("#471: %s has base %s and sibling %s", laneID, baseLaneID(laneID), siblingLaneID(laneID, releasedLaneID))
		}
	}
}
