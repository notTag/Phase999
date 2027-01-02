package adapter

import (
	"cmp"
	"encoding/json"
	"maps"
	"reflect"
	"slices"
	"strconv"
	"strings"
)

var (
	storeLinkColumns   = []string{"store_entry_id", "synced_at", "synced_fingerprint"}
	machineColumns     = []string{"auto_run_host", "auto_run_remote_paths_json", "orchestrator_host"}
	lanePromptColumns  = []string{"agent_prompt", "orchestrator_prompt", "orchestrator_prompt_override", "current_agent_orchestrator_prompt"}
	promptPathColumns  = []string{"agent_file_path", "orchestrator_file_path"}
	scriptPathColumns  = []string{"agent_script_path", "orchestrator_script_path"}
	unsharedColumns    = slices.Concat(machineColumns, scriptPathColumns, storeLinkColumns)
	boardLaneColumns   = slices.Concat(unsharedColumns, promptPathColumns)
	defaultLaneRunners = Row{"agent_runner": "", "orchestrator_runner": ""}
	boardLayoutColumns = []string{"project_path", "position", "graph_position_json", "stacks_below_previous", "is_unassigned"}
	otherLaneColumns   = []string{
		"project_path", "output_target", "orchestrator_prompt_override", "is_unassigned", "agent_sets_version",
		"waits_for_pull_request_merge", "store_entry_id", "synced_at", "synced_fingerprint",
	}
	liveLaneColumns = append(columnsOf(laneFields), otherLaneColumns...)
)

func mapRows(rows []Row, change func(Row) Row) []Row {
	changed := make([]Row, 0, len(rows))
	for _, row := range rows {
		changed = append(changed, change(row))
	}
	return changed
}

func withColumns(row, columns Row) Row {
	merged := maps.Clone(row)
	maps.Copy(merged, columns)
	return merged
}

func withoutColumns(row Row, columns ...string) Row {
	kept := maps.Clone(row)
	for _, column := range columns {
		delete(kept, column)
	}
	return kept
}

func onlyColumns(row Row, columns ...string) Row {
	kept := Row{}
	for _, column := range columns {
		if value, isPresent := row[column]; isPresent {
			kept[column] = value
		}
	}
	return kept
}

func textOf(value any) string {
	text, _ := value.(string)
	return text
}

func isMissing(row Row) bool {
	return row == nil
}

func isBlank(value any) bool {
	return strings.TrimSpace(textOf(value)) == ""
}

func isSet(flag any) bool {
	return flag == int64(1)
}

func storedLanes(lanesJSON any) ([]Row, error) {
	text := textOf(lanesJSON)
	decoder := json.NewDecoder(strings.NewReader(text))
	decoder.UseNumber()
	var lanes []Row
	err := decoder.Decode(&lanes)
	isOneList := err == nil && lanes != nil && json.Valid([]byte(text))
	if !isOneList || slices.ContainsFunc(lanes, isMissing) {
		return nil, Refuse(ErrGuardFailed, "Workflow lanes are not a list.")
	}
	return mapRows(lanes, currentLaneShape), nil
}

func readableStoredLanes(lanesJSON any) []Row {
	lanes, _ := storedLanes(lanesJSON)
	return lanes
}

func storedLane(laneJSON any) (Row, error) {
	lanes, err := storedLanes("[" + textOf(laneJSON) + "]")
	if err != nil || len(lanes) != 1 {
		return nil, Refuse(ErrGuardFailed, "The stored lane can't be read.")
	}
	return lanes[0], nil
}

func currentLaneShape(storedLane Row) Row {
	lane := withoutColumns(storedLane, legacyDefaultPromptColumn)
	for column, value := range lane {
		if storedNumber, isNumber := value.(json.Number); isNumber {
			lane[column] = wholeNumberOr(storedNumber)
		}
	}
	savedDefault := storedLane[legacyDefaultPromptColumn]
	if !isBlank(savedDefault) && isBlank(lane["current_agent_orchestrator_prompt"]) {
		lane["current_agent_orchestrator_prompt"] = savedDefault
	}
	return lane
}

func wholeNumberOr(storedNumber json.Number) any {
	wholeNumber, err := strconv.ParseInt(storedNumber.String(), 10, 64)
	if err != nil {
		return storedNumber
	}
	return wholeNumber
}

func positionOf(lane Row) float64 {
	switch position := lane["position"].(type) {
	case int64:
		return float64(position)
	case json.Number:
		fraction, _ := position.Float64()
		return fraction
	}
	return 0
}

func byPositionThenID(first, second Row) int {
	return cmp.Or(
		cmp.Compare(positionOf(first), positionOf(second)),
		strings.Compare(textOf(first["id"]), textOf(second["id"])),
	)
}

func inOrder(lanes []Row) []Row {
	return slices.SortedStableFunc(slices.Values(lanes), byPositionThenID)
}

func namedLanes(lanes []Row) []Row {
	return slices.DeleteFunc(slices.Clone(lanes), func(lane Row) bool { return isSet(lane["is_unassigned"]) })
}

func noStatusLanes(lanes []Row) []Row {
	return slices.DeleteFunc(slices.Clone(lanes), func(lane Row) bool { return !isSet(lane["is_unassigned"]) })
}

func laneIDsOf(lanes []Row) []string {
	laneIDs := make([]string, 0, len(lanes))
	for _, lane := range lanes {
		laneIDs = append(laneIDs, textOf(lane["id"]))
	}
	return laneIDs
}

func rowWithID(rows []Row, id string) Row {
	index := slices.IndexFunc(rows, func(row Row) bool { return row["id"] == id })
	if index < 0 {
		return nil
	}
	return rows[index]
}

func withBlankPromptPaths(lane Row) Row {
	return withColumns(lane, Row{"agent_file_path": "", "orchestrator_file_path": ""})
}

func sharedLane(lane Row) Row {
	portableLane := withoutColumns(lane, slices.Concat(boardLayoutColumns, unsharedColumns)...)
	return withBlankPromptPaths(portableLane)
}

func sharedLanes(lanes []Row) []Row {
	return mapRows(inOrder(namedLanes(lanes)), func(lane Row) Row {
		portableLane := withoutColumns(lane, slices.Concat([]string{"project_path"}, unsharedColumns)...)
		return withBlankPromptPaths(portableLane)
	})
}

func sameLanes(liveLanes, savedLanes []Row) bool {
	if len(liveLanes) != len(savedLanes) {
		return false
	}
	ignoredColumns := append([]string{"project_path"}, boardLaneColumns...)
	orderedLiveLanes := inOrder(liveLanes)
	for index, savedLane := range inOrder(savedLanes) {
		for column, savedValue := range withoutColumns(savedLane, ignoredColumns...) {
			if !reflect.DeepEqual(savedValue, orderedLiveLanes[index][column]) {
				return false
			}
		}
	}
	return true
}

func swimLane(lane Row) Object {
	return objectFrom(swimLaneFields, lane)
}

func swimLanes(lanes []Row) []Object {
	objects := make([]Object, 0, len(lanes))
	for _, lane := range lanes {
		objects = append(objects, swimLane(lane))
	}
	return objects
}
