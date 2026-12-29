package adapter

import (
	"crypto/sha256"
	"encoding/hex"
	"maps"
	"slices"
)

const (
	legacyDefaultPromptColumn = "default_agent_orchestrator_prompt"
	droppedAutoRunColumn      = "auto_run_json"
)

type LanePrompts struct {
	Agent        string `json:"agent"`
	Orchestrator string `json:"orchestrator"`
}

type PromptsByLane map[string]LanePrompts

func sharedLanesFingerprint(sharedLanes []Row, prompts PromptsByLane) string {
	canonicalLanes := make([]Row, 0, len(sharedLanes))
	for _, lane := range sharedLanes {
		canonicalLane := Row{legacyDefaultPromptColumn: ""}
		maps.Copy(canonicalLane, withoutDefaultRunners(lane))
		canonicalLanes = append(canonicalLanes, canonicalLane)
	}
	canonicalPrompts := make([][]string, 0, len(prompts))
	for _, laneID := range slices.Sorted(maps.Keys(prompts)) {
		lanePrompts := prompts[laneID]
		canonicalPrompts = append(canonicalPrompts, []string{laneID, lanePrompts.Agent, lanePrompts.Orchestrator})
	}
	return hashOf([]any{canonicalLanes, canonicalPrompts})
}

func withoutDefaultRunners(lane Row) Row {
	chosen := maps.Clone(lane)
	maps.DeleteFunc(chosen, func(column string, runner any) bool {
		_, isRunnerColumn := defaultLaneRunners[column]
		return isRunnerColumn && runner == ""
	})
	return chosen
}

func hashOf(value any) string {
	hash := sha256.Sum256(encodeJSON(value))
	return hex.EncodeToString(hash[:])
}

func newFingerprint(sharedLanes []Row, prompts PromptsByLane) string {
	return sharedLanesFingerprint(withoutAutoRunColumn(sharedLanes), prompts)
}

func matchesFingerprint(storedFingerprint any, sharedLanes []Row, prompts PromptsByLane) bool {
	acceptedShapes := [][]Row{sharedLanes, withoutAutoRunColumn(sharedLanes), withNullAutoRunColumn(sharedLanes)}
	return slices.ContainsFunc(acceptedShapes, func(lanes []Row) bool {
		return sharedLanesFingerprint(lanes, prompts) == storedFingerprint
	})
}

func withoutAutoRunColumn(lanes []Row) []Row {
	return mapRows(lanes, func(lane Row) Row { return withoutColumns(lane, droppedAutoRunColumn) })
}

func withNullAutoRunColumn(lanes []Row) []Row {
	return mapRows(lanes, func(lane Row) Row { return withColumns(lane, Row{droppedAutoRunColumn: nil}) })
}

func laneFingerprint(lane Row, prompts LanePrompts) string {
	return newFingerprint([]Row{sharedLane(lane)}, PromptsByLane{textOf(lane["id"]): prompts})
}

func matchesLaneFingerprint(lane Row, prompts LanePrompts) bool {
	return matchesFingerprint(lane["synced_fingerprint"], []Row{sharedLane(lane)}, PromptsByLane{textOf(lane["id"]): prompts})
}
