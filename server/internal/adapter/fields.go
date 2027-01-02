package adapter

import (
	"encoding/json"
	"maps"
	"slices"
	"strings"
)

type field struct {
	name   string
	column string
	codec
}

const (
	UnassignedLaneID   = "unassigned"
	NoWorkflowLaneID   = "no-workflow"
	NoWorkflowLaneName = "No Workflow"
	LaneVisitsColumn   = "lane_visits_json"
	agentRunPrefix     = "agentRun."
)

var ticketFields = []field{
	{"id", "id", requiredText},
	{"number", "number", number},
	{"laneId", "lane_id", filledText},
	{"title", "title", filledText},
	{"description", "description", requiredText},
	{"createdAt", "created_at", filledText},
	{"updatedAt", "updated_at", optionalText},
	{"branchName", "branch_name", optionalText},
	{"worktreePath", "worktree_path", optionalText},
	{"pullRequestUrl", "pull_request_url", optionalText},
	{"pullRequestState", "pull_request_state", state},
	{"pullRequestMergedAt", "pull_request_merged_at", optionalText},
	{"assigneeId", "assignee_id", userID},
	{"labels", "labels_json", textList},
	{"checklist", "checklist_json", checklist},
	{"agentRun", "agent_run_json", agentRun},
	{"externalId", "external_id", optionalText},
	{"externalUrl", "external_url", optionalText},
	{"fullAuto", "full_auto", flag},
	{"externalLinks", "external_links_json", textList},
	{"moveToLaneId", "move_to_lane_id", optionalText},
	{"version", "version", version},
	{"agentId", "agent_id", optionalText},
	{"model", "model", textOrBlank},
	{"images", "images_json", textList},
	{"moveRules", "move_rules", optionalText},
	{"moveRulesPassedLaneId", "move_rules_passed_lane_id", optionalText},
	{"readyLaneId", "ready_lane_id", optionalText},
	{"lanePosition", "lane_position", number},
	{"lanePositionLaneId", "lane_position_lane_id", optionalText},
	{"machine", "machine", textOrBlank},
	{"waitsFor", "waits_for_json", ticketNumbers},
	{"holdLaneId", "hold_lane_id", optionalText},
	{"startRequest", startRequestColumn, startRequest},
	{"startRefusal", startRefusalColumn, startRefusal},
	{"nextLaneRules", "next_lane_rules_json", rules},
	{"storyPoints", "story_points", storyPoints},
	{"restoredAt", "restored_at", optionalText},
	{"laneVisits", LaneVisitsColumn, laneVisits},
}

var agentRunFieldNames = []string{
	"at", "laneId", "output", "succeeded", "seenAt", "status", "startedAt", "launchedAt", "mode",
	"sessionId", "cwd", "attempts", "agentId", "terminalId", "tabTitle", "host", "spaceId",
	"runner", "runId", "exitCode",
}

var laneFields = []field{
	{"id", "id", requiredText},
	{"name", "name", requiredText},
	{"position", "position", number},
	{"agentPrompt", "agent_prompt", requiredText},
	{"agentFilePath", "agent_file_path", requiredText},
	{"orchestratorPrompt", "orchestrator_prompt", textOrEmpty},
	{"orchestratorFilePath", "orchestrator_file_path", textOrEmpty},
	{"currentAgentOrchestratorPrompt", "current_agent_orchestrator_prompt", textOrEmpty},
	{"autoRunAgentId", "auto_run_agent_id", optionalText},
	{"autoRunTerminalId", "auto_run_terminal_id", optionalText},
	{"autoRunWorktrees", "auto_run_worktrees", flagUnlessOff},
	{"fullAuto", "full_auto", flag},
	{"closesTicket", "closes_ticket", flag},
	{"autoRunModel", "auto_run_model", textOrBlank},
	{"orchestratorAgentId", "orchestrator_agent_id", optionalText},
	{"orchestratorModel", "orchestrator_model", textOrBlank},
	{"nextLaneId", "next_lane_id", optionalText},
	{"graphPosition", "graph_position_json", graphPoint},
	{"orchestratorPollMinutes", "orchestrator_poll_minutes", pollMinutes},
	{"orchestratorPollActive", "orchestrator_poll_active", flagUnlessOff},
	{"stacksBelowPrevious", "stacks_below_previous", flag},
	{"autoRunHost", "auto_run_host", textOrBlank},
	{"autoRunRemotePaths", "auto_run_remote_paths_json", remotePaths},
	{"orchestratorHost", "orchestrator_host", textOrBlank},
	{"agentRunner", "agent_runner", laneRunner},
	{"orchestratorRunner", "orchestrator_runner", laneRunner},
	{"agentScriptPath", "agent_script_path", textOrBlank},
	{"orchestratorScriptPath", "orchestrator_script_path", textOrBlank},
	{"nextLaneRules", "next_lane_rules_json", rules},
}

var storeOwnedTicketFields = []string{"laneVisits", "restoredAt"}

var readOnlyTicketFields = append([]string{"id", "number", "createdAt"}, storeOwnedTicketFields...)

var LaneFieldNames = namesOf(laneFields)

var swimLaneFields = fieldsExcept(laneFields, "position")

func namesOf(fields []field) []string {
	names := make([]string, 0, len(fields))
	for _, field := range fields {
		names = append(names, field.name)
	}
	return names
}

func columnsOf(fields []field) []string {
	columns := make([]string, 0, len(fields))
	for _, field := range fields {
		columns = append(columns, field.column)
	}
	return columns
}

func fieldNamed(fields []field, name string) (field, bool) {
	index := slices.IndexFunc(fields, func(field field) bool { return field.name == name })
	if index < 0 {
		return field{}, false
	}
	return fields[index], true
}

func ticketFieldNamed(name string) (field, bool) {
	return fieldNamed(ticketFields, name)
}

func fieldsExcept(fields []field, names ...string) []field {
	return slices.DeleteFunc(slices.Clone(fields), func(field field) bool { return slices.Contains(names, field.name) })
}

func sentColumns(fields []field, body Object) (Row, error) {
	if err := RequireKnownFields(slices.Collect(maps.Keys(body)), namesOf(fields)); err != nil {
		return nil, err
	}
	columns := Row{}
	for name, value := range body {
		field, _ := fieldNamed(fields, name)
		stored, err := field.store(value)
		if err != nil {
			return nil, invalidField(name, err)
		}
		columns[field.column] = stored
	}
	return columns, nil
}

func everyColumn(fields []field, body Object) (Row, error) {
	complete := Object{}
	for _, field := range fields {
		complete[field.name] = json.RawMessage("null")
	}
	maps.Copy(complete, body)
	return sentColumns(fields, complete)
}

func editableTicketFieldNames() []string {
	return slices.DeleteFunc(namesOf(ticketFields), func(name string) bool {
		return slices.Contains(readOnlyTicketFields, name)
	})
}

func selectableTicketFieldNames() []string {
	names := namesOf(ticketFields)
	for _, name := range agentRunFieldNames {
		names = append(names, agentRunPrefix+name)
	}
	return names
}

func RequireKnownFields(names, validNames []string) error {
	var unknownNames []string
	for _, name := range names {
		if !slices.Contains(validNames, name) {
			unknownNames = append(unknownNames, name)
		}
	}
	if len(unknownNames) == 0 {
		return nil
	}
	slices.Sort(unknownNames)
	return Refuse(ErrInvalid, "Unknown field %s. Valid fields: %s",
		strings.Join(unknownNames, ", "), strings.Join(validNames, ", "))
}

func columnsForTicketFields(names []string) ([]string, error) {
	if len(names) == 0 {
		return columnsOf(ticketFields), nil
	}
	if err := RequireKnownFields(names, selectableTicketFieldNames()); err != nil {
		return nil, err
	}
	var columns []string
	for _, name := range names {
		rootName, _, _ := strings.Cut(name, ".")
		field, _ := ticketFieldNamed(rootName)
		columns = append(columns, field.column)
	}
	return columns, nil
}

func objectFrom(fields []field, row Row) Object {
	object := Object{}
	for _, field := range fields {
		if value := field.read(row[field.column]); value != nil {
			object[field.name] = value
		}
	}
	return object
}

func ticketFrom(row Row) Object {
	return objectFrom(ticketFields, row)
}

func selectedTicketFields(row Row, names []string) Object {
	if len(names) == 0 {
		return ticketFrom(row)
	}
	object := Object{}
	for _, name := range names {
		object[name] = orNull(ticketValue(row, name))
	}
	return object
}

func ticketValue(row Row, name string) json.RawMessage {
	if runFieldName, isRunField := strings.CutPrefix(name, agentRunPrefix); isRunField {
		run, _ := decode[Object](readJSON(row["agent_run_json"]))
		return run[runFieldName]
	}
	field, _ := ticketFieldNamed(name)
	return field.read(row[field.column])
}

func orNull(value json.RawMessage) json.RawMessage {
	if value == nil {
		return json.RawMessage("null")
	}
	return value
}
