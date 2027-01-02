package adapter

import (
	"context"
	"encoding/json"
	"strconv"
	"strings"
)

const (
	versionSetting            = "version"
	updatedAtSetting          = "updated_at"
	scannedAtSetting          = "snapshot_scanned_at"
	scanFailuresSetting       = "snapshot_failures"
	boardPreferencesSetting   = "board_preferences"
	themeSetting              = "theme"
	onboardingSkippedSetting  = "onboarding_skipped"
	orchestratorPromptSetting = "default_agent_orchestrator_prompt"

	scanPathKind       = "scan"
	hiddenPathKind     = "hidden"
	thirdPartyPathKind = "third_party"
)

type State struct {
	UserID                         string            `json:"userId"`
	Users                          []NamedUser       `json:"users"`
	Version                        int64             `json:"version"`
	UpdatedAt                      string            `json:"updatedAt"`
	ScanDirectories                []string          `json:"scanDirectories"`
	HiddenPaths                    []string          `json:"hiddenPaths"`
	ThirdPartyPaths                []string          `json:"thirdPartyPaths"`
	Snapshot                       ProjectSnapshot   `json:"snapshot"`
	Boards                         map[string]*Board `json:"boards"`
	BoardPreferences               json.RawMessage   `json:"boardPreferences"`
	ThemeID                        string            `json:"themeId,omitempty"`
	OnboardingSkipped              bool              `json:"onboardingSkipped,omitempty"`
	DefaultAgentOrchestratorPrompt string            `json:"defaultAgentOrchestratorPrompt,omitempty"`
}

type NamedUser struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type ProjectSnapshot struct {
	Projects  []Object        `json:"projects"`
	ScannedAt string          `json:"scannedAt,omitempty"`
	Failures  json.RawMessage `json:"failures"`
}

type Board struct {
	Lanes                    []Object              `json:"lanes"`
	Tickets                  []Object              `json:"tickets"`
	UnassignedLane           Object                `json:"unassignedLane,omitempty"`
	Workflows                []WorkflowSummary     `json:"workflows,omitempty"`
	ActiveWorkflowID         string                `json:"activeWorkflowId,omitempty"`
	DefaultWorkflowID        string                `json:"defaultWorkflowId,omitempty"`
	GlobalAgentRules         json.RawMessage       `json:"globalAgentRules,omitempty"`
	GlobalOrchestratorRules  json.RawMessage       `json:"globalOrchestratorRules,omitempty"`
	StandingAnswers          json.RawMessage       `json:"standingAnswers,omitempty"`
	Variables                json.RawMessage       `json:"variables,omitempty"`
	LeadOrchestratorPrompt   *string               `json:"leadOrchestratorPrompt,omitempty"`
	LeadOrchestratorSettings Object                `json:"leadOrchestratorSettings"`
	LaneStoreLinks           map[string]*StoreLink `json:"laneStoreLinks,omitempty"`
}

type StoreLink struct {
	StoreEntryID  string `json:"storeEntryId"`
	PublishedAt   string `json:"publishedAt"`
	UpdatePending bool   `json:"updatePending"`
}

func (adapter *Adapter) State(ctx context.Context, user User) (State, error) {
	var state State
	err := adapter.gateway.InSnapshot(ctx, func(reader Reader) error {
		var err error
		state, err = stateFrom(ctx, reader, user)
		return err
	})
	return state, err
}

func (adapter *Adapter) ScanDirectories(ctx context.Context, user User) ([]string, error) {
	var directories []string
	err := adapter.gateway.InSnapshot(ctx, func(reader Reader) error {
		var err error
		directories, err = userPaths(ctx, reader, user)
		return err
	})
	return directories, err
}

func userPaths(ctx context.Context, reader Reader, user User) ([]string, error) {
	return storedPaths(ctx, reader, "user_paths", Row{"user_id": user.ID, "kind": scanPathKind})
}

func storedPaths(ctx context.Context, reader Reader, table string, match Row) ([]string, error) {
	rows, err := reader.Rows(ctx, Selection{Table: table, Columns: []string{"path"}, Match: match, OrderBy: []string{"path"}})
	return textsIn(rows, "path"), err
}

func stateFrom(ctx context.Context, reader Reader, user User) (State, error) {
	settings, err := settingsOf(ctx, reader, user)
	if err != nil {
		return State{}, err
	}
	state := State{
		UserID:            user.ID,
		Users:             []NamedUser{},
		Version:           stateVersion(settings),
		UpdatedAt:         settings[updatedAtSetting],
		Boards:            map[string]*Board{},
		BoardPreferences:  jsonOr(settings[boardPreferencesSetting], "{}"),
		ThemeID:           settings[themeSetting],
		OnboardingSkipped: settings[onboardingSkippedSetting] == "true",
		Snapshot: ProjectSnapshot{
			Projects:  []Object{},
			ScannedAt: settings[scannedAtSetting],
			Failures:  jsonOr(settings[scanFailuresSetting], "[]"),
		},
	}
	if state.UpdatedAt == "" {
		state.UpdatedAt = timestamp()
	}
	if !isBlank(settings[orchestratorPromptSetting]) {
		state.DefaultAgentOrchestratorPrompt = settings[orchestratorPromptSetting]
	}
	users, err := reader.Rows(ctx, Selection{Table: "users", OrderBy: []string{"name", "id"}})
	if err != nil {
		return State{}, err
	}
	for _, row := range users {
		state.Users = append(state.Users, NamedUser{ID: textOf(row["id"]), Name: textOf(row["name"])})
	}
	if state.ScanDirectories, err = userPaths(ctx, reader, user); err != nil {
		return State{}, err
	}
	if state.HiddenPaths, err = storedPaths(ctx, reader, "project_paths", Row{"kind": hiddenPathKind}); err != nil {
		return State{}, err
	}
	if state.ThirdPartyPaths, err = storedPaths(ctx, reader, "project_paths", Row{"kind": thirdPartyPathKind}); err != nil {
		return State{}, err
	}
	projects, err := visibleProjects(ctx, reader, user)
	if err != nil {
		return State{}, err
	}
	for _, project := range projects {
		state.Snapshot.Projects = append(state.Snapshot.Projects, objectFrom(projectFields, project))
		board, err := boardReader{Reader: reader, projectPath: textOf(project["path"])}.boardState(ctx, project)
		if err != nil {
			return State{}, err
		}
		if board != nil {
			state.Boards[textOf(project["path"])] = board
		}
	}
	return state, nil
}

func settingsOf(ctx context.Context, reader Reader, user User) (map[string]string, error) {
	rows, err := reader.Rows(ctx, Selection{Table: "user_settings", Match: Row{"user_id": user.ID}})
	settings := map[string]string{}
	for _, row := range rows {
		settings[textOf(row["key"])] = textOf(row["value"])
	}
	return settings, err
}

func stateVersion(settings map[string]string) int64 {
	const firstVersion = 1
	version, err := strconv.ParseInt(strings.TrimSpace(settings[versionSetting]), 10, 64)
	if err != nil {
		return firstVersion
	}
	return version
}

func jsonOr(stored any, fallback string) json.RawMessage {
	if value := readJSON(stored); value != nil {
		return value
	}
	return json.RawMessage(fallback)
}

func (board boardReader) boardState(ctx context.Context, project Row) (*Board, error) {
	lanes, err := board.lanes(ctx)
	if err != nil {
		return nil, err
	}
	tickets, err := board.Rows(ctx, Selection{
		Table:   "tickets",
		Columns: columnsOf(ticketFields),
		Match:   Row{"project_path": board.projectPath},
		OrderBy: []string{"number"},
	})
	if err != nil {
		return nil, err
	}
	workflows, err := board.workflowSummaries(ctx, workflowLanes)
	if err != nil {
		return nil, err
	}
	state := &Board{
		Lanes:                    swimLanes(namedLanes(lanes)),
		Tickets:                  make([]Object, 0, len(tickets)),
		ActiveWorkflowID:         textOf(project["active_workflow_id"]),
		LeadOrchestratorSettings: objectFrom(leadSettingFields, project),
	}
	for _, ticket := range tickets {
		state.Tickets = append(state.Tickets, ticketFrom(ticket))
	}
	if noStatus := noStatusLanes(lanes); len(noStatus) > 0 {
		state.UnassignedLane = swimLane(noStatus[len(noStatus)-1])
	}
	for _, workflow := range workflows {
		if workflow.ID == project["default_workflow_id"] {
			state.DefaultWorkflowID = workflow.ID
		}
		workflow.Active = false
		state.Workflows = append(state.Workflows, workflow)
	}
	hasRules := project["global_agent_rules_json"] != nil ||
		project["global_orchestrator_rules_json"] != nil ||
		project["standing_answers_json"] != nil ||
		project["variables_json"] != nil
	if hasRules {
		state.GlobalAgentRules = jsonOr(project["global_agent_rules_json"], "[]")
		state.GlobalOrchestratorRules = jsonOr(project["global_orchestrator_rules_json"], "[]")
		state.StandingAnswers = jsonOr(project["standing_answers_json"], "[]")
		state.Variables = jsonOr(project["variables_json"], "[]")
	}
	if leadPrompt, isSaved := project["lead_orchestrator_prompt"].(string); isSaved {
		state.LeadOrchestratorPrompt = &leadPrompt
	}
	if state.LaneStoreLinks, err = board.laneStoreLinks(ctx, lanes); err != nil {
		return nil, err
	}
	isEmpty := len(lanes) == 0 && len(tickets) == 0 && len(workflows) == 0 && state.LaneStoreLinks == nil &&
		state.ActiveWorkflowID == "" && !hasRules && state.LeadOrchestratorPrompt == nil
	if isEmpty {
		return nil, nil
	}
	return state, nil
}

func (board boardReader) laneStoreLinks(ctx context.Context, lanes []Row) (map[string]*StoreLink, error) {
	var entryIDs []string
	for _, lane := range lanes {
		if entryID, isLinked := lane["store_entry_id"].(string); isLinked {
			entryIDs = append(entryIDs, entryID)
		}
	}
	if len(entryIDs) == 0 {
		return nil, nil
	}
	entries, err := board.Rows(ctx, Selection{
		Table:   "lane_store",
		Columns: []string{"id", "updated_at"},
		Match:   Row{"id": entryIDs},
	})
	if err != nil {
		return nil, err
	}
	links := map[string]*StoreLink{}
	for _, lane := range lanes {
		entry := rowWithID(entries, textOf(lane["store_entry_id"]))
		if entry == nil {
			continue
		}
		links[textOf(lane["id"])] = &StoreLink{
			StoreEntryID:  textOf(entry["id"]),
			PublishedAt:   textOf(entry["updated_at"]),
			UpdatePending: isNewerThanSync(entry["updated_at"], lane["synced_at"]),
		}
	}
	return links, nil
}
