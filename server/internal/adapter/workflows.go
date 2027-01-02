package adapter

import (
	"cmp"
	"context"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"math/big"
	"slices"
)

type WorkflowSummary struct {
	ID            string   `json:"id"`
	Name          string   `json:"name"`
	DisplayNumber string   `json:"displayNumber,omitempty"`
	Lanes         []Object `json:"lanes"`
	StoreEntryID  string   `json:"storeEntryId,omitempty"`
	PublishedAt   string   `json:"publishedAt,omitempty"`
	UpdatePending *bool    `json:"updatePending,omitempty"`
	Locked        bool     `json:"locked,omitempty"`
	Active        bool     `json:"active,omitempty"`
}

type PromptPaths struct {
	AgentFilePath        string `json:"agentFilePath"`
	OrchestratorFilePath string `json:"orchestratorFilePath"`
}

var workflowLaneFields = slices.DeleteFunc(slices.Clone(laneFields), func(field field) bool {
	return !slices.Contains([]string{"id", "name", "orchestratorHost"}, field.name)
})

var laneTextFields = slices.DeleteFunc(slices.Clone(laneFields), func(field field) bool {
	heldTextNames := []string{
		"agentPrompt", "currentAgentOrchestratorPrompt", "orchestratorPrompt", "agentFilePath", "orchestratorFilePath",
		"agentScriptPath", "orchestratorScriptPath",
	}
	return !slices.Contains(heldTextNames, field.name)
})

func isNewerThanSync(entryUpdatedAt, syncedAt any) bool {
	return syncedAt == nil || textOf(entryUpdatedAt) > textOf(syncedAt)
}

func (board boardReader) workflowSummaries(ctx context.Context, lanesOf func([]Row) []Object) ([]WorkflowSummary, error) {
	workflows, err := board.workflows(ctx)
	if err != nil {
		return nil, err
	}
	project, err := board.project(ctx)
	if err != nil {
		return nil, err
	}
	liveLanes, err := board.lanes(ctx)
	if err != nil {
		return nil, err
	}
	entries, err := board.Rows(ctx, Selection{
		Table:   "workflow_store",
		Columns: []string{"id", "updated_at"},
		Match:   Row{"id": textsIn(workflows, "store_entry_id")},
	})
	if err != nil {
		return nil, err
	}
	summaries := make([]WorkflowSummary, 0, len(workflows))
	for _, workflow := range workflows {
		isActive := workflow["id"] == project["active_workflow_id"]
		lanes := liveLanes
		if !isActive {
			lanes = readableStoredLanes(workflow["lanes_json"])
		}
		summary := WorkflowSummary{
			ID:            textOf(workflow["id"]),
			Name:          textOf(workflow["name"]),
			DisplayNumber: textOf(workflow["display_number"]),
			Lanes:         lanesOf(inOrder(namedLanes(lanes))),
			Locked:        isSet(workflow["locked"]),
			Active:        isActive,
		}
		if entry := rowWithID(entries, textOf(workflow["store_entry_id"])); entry != nil {
			updatePending := isNewerThanSync(entry["updated_at"], workflow["synced_at"])
			summary.StoreEntryID = textOf(entry["id"])
			summary.PublishedAt = textOf(entry["updated_at"])
			summary.UpdatePending = &updatePending
		}
		summaries = append(summaries, summary)
	}
	return summaries, nil
}

func workflowLanes(lanes []Row) []Object {
	objects := make([]Object, 0, len(lanes))
	for _, lane := range lanes {
		objects = append(objects, objectFrom(workflowLaneFields, lane))
	}
	return objects
}

func (board boardReader) workflowSummary(ctx context.Context, workflowID string) (WorkflowSummary, error) {
	summaries, err := board.workflowSummaries(ctx, workflowLanes)
	if err != nil {
		return WorkflowSummary{}, err
	}
	index := slices.IndexFunc(summaries, func(summary WorkflowSummary) bool { return summary.ID == workflowID })
	if index < 0 {
		return WorkflowSummary{}, missingWorkflow(workflowID)
	}
	return summaries[index], nil
}

func (adapter *Adapter) ListWorkflows(ctx context.Context, projectPath string, withFullLanes bool) ([]WorkflowSummary, error) {
	if err := adapter.requireProject(ctx, projectPath); err != nil {
		return nil, err
	}
	lanesOf := workflowLanes
	if withFullLanes {
		lanesOf = swimLanes
	}
	var summaries []WorkflowSummary
	err := adapter.gateway.InSnapshot(ctx, func(reader Reader) error {
		var err error
		summaries, err = boardReader{Reader: reader, projectPath: projectPath}.workflowSummaries(ctx, lanesOf)
		return err
	})
	return summaries, err
}

func (board board) ensureActiveWorkflow(ctx context.Context) (string, error) {
	activeID, err := board.activeWorkflowID(ctx)
	if err != nil {
		return "", err
	}
	activeWorkflow, err := board.findWorkflow(ctx, activeID)
	if err != nil {
		return "", err
	}
	if activeWorkflow == nil {
		lanes, err := board.lanes(ctx)
		if err != nil {
			return "", err
		}
		if err := board.insertWorkflow(ctx, activeID, recoveredWorkflowName(activeID), lanes); err != nil {
			return "", err
		}
	}
	return activeID, board.setActiveWorkflow(ctx, activeID)
}

func recoveredWorkflowName(workflowID string) string {
	if workflowID == defaultWorkflowID {
		return defaultWorkflowName
	}
	return "Recovered " + workflowID[:min(8, len(workflowID))]
}

func (board board) setActiveWorkflow(ctx context.Context, workflowID string) error {
	return board.tx.Update(ctx, "projects", Row{"path": board.projectPath}, Row{"active_workflow_id": workflowID})
}

func (board board) insertWorkflow(ctx context.Context, workflowID, name string, lanes []Row) error {
	workflows, err := board.workflows(ctx)
	if err != nil {
		return err
	}
	displayNumber, err := board.unusedDisplayNumber(ctx)
	if err != nil {
		return err
	}
	return board.tx.Insert(ctx, "workflows", Row{
		"project_path":   board.projectPath,
		"id":             workflowID,
		"name":           name,
		"position":       nextPosition(workflows),
		"lanes_json":     lanesJSON(lanes),
		"display_number": displayNumber,
	})
}

func (board board) unusedDisplayNumber(ctx context.Context) (string, error) {
	const displayNumberCount = 100_000_000
	for {
		random, err := rand.Int(rand.Reader, big.NewInt(displayNumberCount))
		if err != nil {
			return "", err
		}
		displayNumber := fmt.Sprintf("%08d", random)
		holder, err := onlyRow(ctx, board, Selection{Table: "workflows", Match: Row{"display_number": displayNumber}})
		if err != nil || holder == nil {
			return displayNumber, err
		}
	}
}

func workflowName(name string) (string, error) {
	trimmedName := trimSpace(name)
	if trimmedName == "" {
		return "", Refuse(ErrInvalid, "A workflow needs a name.")
	}
	return trimmedName, nil
}

func workflowNameFrom(value json.RawMessage) (string, error) {
	name, _ := decode[string](value)
	return workflowName(name)
}

func (board boardReader) requireFreeWorkflowName(ctx context.Context, name, exceptWorkflowID string) error {
	workflows, err := board.workflows(ctx)
	if err != nil {
		return err
	}
	otherWorkflows := slices.DeleteFunc(workflows, func(workflow Row) bool { return workflow["id"] == exceptWorkflowID })
	if isNameTaken(otherWorkflows, name) {
		return Refuse(ErrGuardFailed, "A workflow named \"%s\" already exists on this board.", name)
	}
	return nil
}

func isNameTaken(workflows []Row, name string) bool {
	return slices.ContainsFunc(workflows, func(workflow Row) bool { return sameName(textOf(workflow["name"]), name) })
}

func (adapter *Adapter) changeWorkflow(ctx context.Context, projectPath string, change func(board) (workflowID string, err error)) (WorkflowSummary, error) {
	var summary WorkflowSummary
	err := adapter.changeBoard(ctx, projectPath, func(board board) error {
		workflowID, err := change(board)
		if err != nil {
			return err
		}
		summary, err = board.workflowSummary(ctx, workflowID)
		return err
	})
	return summary, err
}

func (adapter *Adapter) CreateWorkflow(ctx context.Context, body Object) (WorkflowSummary, error) {
	projectPath, fields, err := splitProject(body)
	if err != nil {
		return WorkflowSummary{}, err
	}
	mode, _ := decode[string](fields["mode"])
	switch mode {
	case "default":
		if err := requireOnly(fields, "mode"); err != nil {
			return WorkflowSummary{}, err
		}
		return adapter.changeWorkflow(ctx, projectPath, func(board board) (string, error) {
			if err := board.saveDefaultLanesOfUnsavedBoard(ctx); err != nil {
				return "", err
			}
			return board.ensureActiveWorkflow(ctx)
		})
	case "empty":
		if err := requireOnly(fields, "mode", "name"); err != nil {
			return WorkflowSummary{}, err
		}
		return adapter.createNamedWorkflow(ctx, projectPath, fields, noStatusLanesOnly)
	case "clone":
		if err := requireOnly(fields, "mode", "name", "promptPaths", "laneIds"); err != nil {
			return WorkflowSummary{}, err
		}
		promptPaths, err := copiedPromptPathsFrom(fields["promptPaths"])
		if err != nil {
			return WorkflowSummary{}, err
		}
		clonedIDs, err := clonedLaneIDsFrom(fields["laneIds"])
		if err != nil {
			return WorkflowSummary{}, err
		}
		return adapter.createNamedWorkflow(ctx, projectPath, fields, func(board board, lanes []Row) ([]Row, error) {
			if err := board.requireUsableClonedIDs(ctx, lanes, clonedIDs); err != nil {
				return nil, err
			}
			return clonedLanes(lanes, promptPaths, clonedIDs)
		})
	}
	return WorkflowSummary{}, Refuse(ErrInvalid, "mode must be one of empty, clone, default.")
}

func (adapter *Adapter) createNamedWorkflow(ctx context.Context, projectPath string, fields Object, lanesFrom func(board board, liveLanes []Row) ([]Row, error)) (WorkflowSummary, error) {
	name, err := workflowNameFrom(fields["name"])
	if err != nil {
		return WorkflowSummary{}, err
	}
	return adapter.changeWorkflow(ctx, projectPath, func(board board) (string, error) {
		if _, err := board.ensureActiveWorkflow(ctx); err != nil {
			return "", err
		}
		if err := board.requireFreeWorkflowName(ctx, name, ""); err != nil {
			return "", err
		}
		liveLanes, err := board.lanes(ctx)
		if err != nil {
			return "", err
		}
		lanes, err := lanesFrom(board, liveLanes)
		if err != nil {
			return "", err
		}
		workflowID := newID()
		return workflowID, board.insertWorkflow(ctx, workflowID, name, lanes)
	})
}

func noStatusLanesOnly(_ board, liveLanes []Row) ([]Row, error) {
	return noStatusLanes(liveLanes), nil
}

func copiedPromptPathsFrom(value json.RawMessage) (map[string]*PromptPaths, error) {
	sentPaths, isObject := decode[Object](value)
	if !isObject {
		return nil, Refuse(ErrInvalid, "promptPaths must be an object with one entry per lane: its new paths, or null.")
	}
	promptPaths := map[string]*PromptPaths{}
	for laneID, sentLanePaths := range sentPaths {
		promptPaths[laneID] = nil
		if isNull(sentLanePaths) {
			continue
		}
		lanePaths, err := lanePromptPathsFrom(laneID, sentLanePaths)
		if err != nil {
			return nil, err
		}
		promptPaths[laneID] = &lanePaths
	}
	return promptPaths, nil
}

func lanePromptPathsFrom(laneID string, value json.RawMessage) (PromptPaths, error) {
	paths, _ := decode[Object](value)
	agentFilePath, hasAgentPath := decode[string](paths["agentFilePath"])
	orchestratorFilePath, hasOrchestratorPath := decode[string](paths["orchestratorFilePath"])
	if !hasAgentPath || !hasOrchestratorPath || len(paths) != 2 {
		return PromptPaths{}, Refuse(ErrInvalid, "The paths of lane %s must be an object with agentFilePath and orchestratorFilePath.", laneID)
	}
	return PromptPaths{AgentFilePath: agentFilePath, OrchestratorFilePath: orchestratorFilePath}, nil
}

func (paths PromptPaths) columns() Row {
	return Row{"agent_file_path": paths.AgentFilePath, "orchestrator_file_path": paths.OrchestratorFilePath}
}

func clonedLaneIDsFrom(value json.RawMessage) (map[string]string, error) {
	if value == nil {
		return nil, Refuse(ErrInvalid, "Update the app to clone workflows.")
	}
	clonedIDs, isTextByLane := decode[map[string]string](value)
	if !isTextByLane {
		return nil, Refuse(ErrInvalid, "laneIds must be an object with the new id of each lane.")
	}
	distinctIDs := map[string]bool{}
	for _, clonedID := range clonedIDs {
		if isBlank(clonedID) || distinctIDs[clonedID] {
			return nil, Refuse(ErrInvalid, "Each lane needs a new id of its own.")
		}
		distinctIDs[clonedID] = true
	}
	return clonedIDs, nil
}

var errLanesChangedWhileCloning = Refuse(ErrGuardFailed, "The board's lanes changed while their prompts were copied. Nothing was cloned.")

func (board board) requireUsableClonedIDs(ctx context.Context, liveLanes []Row, clonedIDs map[string]string) error {
	renamedLaneIDs := slices.DeleteFunc(laneIDsOf(liveLanes), keepsIDInClone)
	if !holdsExactly(clonedIDs, renamedLaneIDs) {
		return errLanesChangedWhileCloning
	}
	workflows, err := board.workflows(ctx)
	if err != nil {
		return err
	}
	usedLaneIDs := append(laneIDsOf(liveLanes), UnassignedLaneID, NoWorkflowLaneID)
	for _, workflow := range workflows {
		usedLaneIDs = append(usedLaneIDs, laneIDsOf(readableStoredLanes(workflow["lanes_json"]))...)
	}
	for _, clonedID := range clonedIDs {
		if slices.Contains(usedLaneIDs, clonedID) {
			return Refuse(ErrGuardFailed, "A new lane id is already used on this board. Nothing was cloned. Try again.")
		}
	}
	return nil
}

func withClonedLaneIDs(lane Row, liveLanes []Row, clonedIDs map[string]string) Row {
	clonedIDOf := func(laneID string) string { return cmp.Or(clonedIDs[laneID], laneID) }
	cloned := withColumns(lane, Row{"id": clonedIDOf(textOf(lane["id"])), "next_lane_id": nil, "next_lane_rules_json": nil})
	for _, column := range lanePromptColumns {
		if prompt, isText := lane[column].(string); isText {
			cloned[column] = withLaneIDsReplaced(prompt, clonedIDs)
		}
	}
	if nextLaneID, isOnBoard := nextLaneOnBoard(lane["next_lane_id"], liveLanes); isOnBoard {
		cloned["next_lane_id"] = clonedIDOf(textOf(nextLaneID))
	}
	rules, _, _ := nextLaneRulesFrom(readJSON(nextLaneRulesOnBoard(lane["next_lane_rules_json"], liveLanes)))
	for index, rule := range rules {
		rules[index] = nextLaneRule{Rule: withLaneIDsReplaced(rule.Rule, clonedIDs), LaneID: clonedIDOf(rule.LaneID)}
	}
	if len(rules) > 0 {
		cloned["next_lane_rules_json"] = string(encodeJSON(rules))
	}
	return cloned
}

func clonedLanes(liveLanes []Row, promptPaths map[string]*PromptPaths, clonedIDs map[string]string) ([]Row, error) {
	if !holdsExactly(promptPaths, laneIDsOf(liveLanes)) {
		return nil, errLanesChangedWhileCloning
	}
	unlinked := storeLink(nil, nil, nil)
	return mapRows(liveLanes, func(lane Row) Row {
		clonedLane := withColumns(withClonedLaneIDs(lane, liveLanes, clonedIDs), unlinked)
		copiedPaths := promptPaths[textOf(lane["id"])]
		if copiedPaths == nil {
			return clonedLane
		}
		return withColumns(clonedLane, copiedPaths.columns())
	}), nil
}

func holdsExactly[Value any](byLaneID map[string]Value, laneIDs []string) bool {
	return len(byLaneID) == len(laneIDs) && !slices.ContainsFunc(laneIDs, func(laneID string) bool {
		_, isPresent := byLaneID[laneID]
		return !isPresent
	})
}

func (board board) saveDefaultLanesOfUnsavedBoard(ctx context.Context) error {
	for _, table := range []string{"swim_lanes", "tickets", "workflows"} {
		saved, err := onlyRow(ctx, board, Selection{Table: table, Columns: []string{"id"}, Match: Row{"project_path": board.projectPath}})
		if err != nil || saved != nil {
			return err
		}
	}
	for position, lane := range defaultLanes {
		columns := Row{
			"id":              lane.id,
			"name":            lane.name,
			"agent_prompt":    "",
			"agent_file_path": "",
			"position":        int64(position),
			"closes_ticket":   flagFrom(lane.closesTicket),
		}
		if err := board.saveLane(ctx, columns); err != nil {
			return err
		}
	}
	return nil
}

var defaultLanes = []struct {
	id           string
	name         string
	closesTicket bool
}{
	{"idea", "Idea", false},
	{"prd", "PRD", false},
	{"in-development", "In Development", false},
	{"in-pr", "In PR", false},
	{"in-dev", "In Dev", true},
	{"in-qa", "In QA", true},
	{"in-production", "In Production", true},
}

func (adapter *Adapter) ActivateWorkflow(ctx context.Context, workflowID string, body Object) (WorkflowSummary, error) {
	projectPath, fields, err := splitProject(body)
	if err != nil {
		return WorkflowSummary{}, err
	}
	if err := requireOnly(fields); err != nil {
		return WorkflowSummary{}, err
	}
	return adapter.changeWorkflow(ctx, projectPath, func(board board) (string, error) {
		activeID, err := board.ensureActiveWorkflow(ctx)
		if err != nil || workflowID == activeID {
			return workflowID, err
		}
		target, err := board.workflow(ctx, workflowID)
		if err != nil {
			return "", err
		}
		if err := board.saveActiveWorkflow(ctx); err != nil {
			return "", err
		}
		lanes, err := storedLanes(target["lanes_json"])
		if err != nil {
			return "", err
		}
		return workflowID, board.replaceLiveLanes(ctx, workflowID, lanes)
	})
}

func (board board) replaceLiveLanes(ctx context.Context, workflowID string, lanes []Row) error {
	liveLanes, err := board.lanes(ctx)
	if err != nil {
		return err
	}
	if err := board.tx.Delete(ctx, "swim_lanes", Row{"project_path": board.projectPath}); err != nil {
		return err
	}
	for _, lane := range lanes {
		liveMachines := onlyColumns(rowWithID(liveLanes, textOf(lane["id"])), machineColumns...)
		if err := board.insertStoredLane(ctx, withColumns(lane, liveMachines)); err != nil {
			return err
		}
	}
	openLanes, err := board.Rows(ctx, Selection{
		Table:   "swim_lanes",
		Columns: []string{"id"},
		Match:   Row{"project_path": board.projectPath, "closes_ticket": int64(0)},
	})
	if err != nil {
		return err
	}
	ticketsInOpenLanes := Row{"project_path": board.projectPath, "lane_id": laneIDsOf(openLanes)}
	if err := board.tx.Update(ctx, "tickets", ticketsInOpenLanes, Row{"closed_at": nil}); err != nil {
		return err
	}
	return board.setActiveWorkflow(ctx, workflowID)
}

func (adapter *Adapter) EditWorkflow(ctx context.Context, workflowID string, body Object) (WorkflowSummary, error) {
	projectPath, fields, err := splitProject(body)
	if err != nil {
		return WorkflowSummary{}, err
	}
	if err := requireOnly(fields, "name", "locked"); err != nil {
		return WorkflowSummary{}, err
	}
	if len(fields) != 1 {
		return WorkflowSummary{}, Refuse(ErrInvalid, "Send name or locked, one at a time.")
	}
	if sentLock, isLock := fields["locked"]; isLock {
		locked, err := storeSentFlag(sentLock)
		if err != nil {
			return WorkflowSummary{}, invalidField("locked", err)
		}
		return adapter.setWorkflowLock(ctx, projectPath, workflowID, locked)
	}
	name, err := workflowNameFrom(fields["name"])
	if err != nil {
		return WorkflowSummary{}, err
	}
	return adapter.renameWorkflow(ctx, projectPath, workflowID, name)
}

func (adapter *Adapter) setWorkflowLock(ctx context.Context, projectPath, workflowID string, locked any) (WorkflowSummary, error) {
	return adapter.changeWorkflow(ctx, projectPath, func(board board) (string, error) {
		if err := board.requireStoredWorkflow(ctx, workflowID); err != nil {
			return "", err
		}
		return workflowID, board.tx.Update(ctx, "workflows", board.workflowMatch(workflowID), Row{"locked": locked})
	})
}

func (adapter *Adapter) renameWorkflow(ctx context.Context, projectPath, workflowID, name string) (WorkflowSummary, error) {
	return adapter.changeWorkflow(ctx, projectPath, func(board board) (string, error) {
		if _, err := board.ensureActiveWorkflow(ctx); err != nil {
			return "", err
		}
		if err := board.requireUnlocked(ctx, workflowID); err != nil {
			return "", err
		}
		if err := board.requireFreeWorkflowName(ctx, name, workflowID); err != nil {
			return "", err
		}
		return workflowID, board.tx.Update(ctx, "workflows", board.workflowMatch(workflowID), Row{"name": name})
	})
}

func (adapter *Adapter) DeleteWorkflow(ctx context.Context, projectPath, workflowID string) error {
	return adapter.changeBoard(ctx, projectPath, func(board board) error {
		activeID, err := board.ensureActiveWorkflow(ctx)
		if err != nil {
			return err
		}
		deletedWorkflow, err := board.workflow(ctx, workflowID)
		if err != nil {
			return err
		}
		fallback, err := board.workflowAfterDeleting(ctx, workflowID)
		if err != nil {
			return err
		}
		if err := board.requireUnlocked(ctx, workflowID); err != nil {
			return err
		}
		deletedLaneIDs := laneIDsOf(readableStoredLanes(deletedWorkflow["lanes_json"]))
		if workflowID == activeID {
			liveLanes, err := board.lanes(ctx)
			if err != nil {
				return err
			}
			deletedLaneIDs = append(deletedLaneIDs, laneIDsOf(liveLanes)...)
			fallbackLanes, err := storedLanes(fallback["lanes_json"])
			if err != nil {
				return err
			}
			if err := board.replaceLiveLanes(ctx, textOf(fallback["id"]), fallbackLanes); err != nil {
				return err
			}
		}
		if err := board.tx.Delete(ctx, "workflows", board.workflowMatch(workflowID)); err != nil {
			return err
		}
		starredHere := Row{"path": projectPath, "default_workflow_id": workflowID}
		if err := board.tx.Update(ctx, "projects", starredHere, Row{"default_workflow_id": nil}); err != nil {
			return err
		}
		return board.moveOrphanedTickets(ctx, deletedLaneIDs)
	})
}

func (board boardReader) workflowAfterDeleting(ctx context.Context, deletedID string) (Row, error) {
	workflows, err := board.workflows(ctx)
	if err != nil {
		return nil, err
	}
	remaining := slices.DeleteFunc(workflows, func(workflow Row) bool { return workflow["id"] == deletedID })
	if len(remaining) == 0 {
		return nil, Refuse(ErrGuardFailed, "A board needs at least one workflow.")
	}
	project, err := board.project(ctx)
	if err != nil {
		return nil, err
	}
	if starred := rowWithID(remaining, textOf(project["default_workflow_id"])); starred != nil {
		return starred, nil
	}
	return remaining[0], nil
}

func (board boardReader) laneNames(ctx context.Context) (map[string]string, error) {
	workflows, err := board.workflows(ctx)
	if err != nil {
		return nil, err
	}
	liveLanes, err := board.lanes(ctx)
	if err != nil {
		return nil, err
	}
	var lanesLiveLast []Row
	for _, workflow := range workflows {
		lanesLiveLast = append(lanesLiveLast, readableStoredLanes(workflow["lanes_json"])...)
	}
	lanesLiveLast = append(lanesLiveLast, liveLanes...)
	names := map[string]string{}
	for _, lane := range lanesLiveLast {
		names[textOf(lane["id"])] = textOf(lane["name"])
	}
	names[UnassignedLaneID] = unassignedLaneName
	names[NoWorkflowLaneID] = NoWorkflowLaneName
	return names, nil
}

func (board board) moveOrphanedTickets(ctx context.Context, candidateLaneIDs []string) error {
	laneNames, err := board.laneNames(ctx)
	if err != nil {
		return err
	}
	orphanedLaneIDs := slices.DeleteFunc(candidateLaneIDs, func(laneID string) bool {
		_, isKept := laneNames[laneID]
		return isKept
	})
	orphans := Row{"project_path": board.projectPath, "lane_id": orphanedLaneIDs}
	return board.tx.Update(ctx, "tickets", orphans, Row{"lane_id": UnassignedLaneID, "updated_at": timestamp()})
}

func (adapter *Adapter) EditWorkflowLane(ctx context.Context, workflowID, laneID string, body Object) (Object, error) {
	projectPath, fields, err := splitProject(body)
	if err != nil {
		return nil, err
	}
	changes, err := laneEditColumns(fields)
	if err != nil {
		return nil, err
	}
	var liveLane Object
	err = adapter.changeBoard(ctx, projectPath, func(board board) error {
		if err := board.requireUnlocked(ctx, workflowID); err != nil {
			return err
		}
		activeID, err := board.activeWorkflowID(ctx)
		if err != nil {
			return err
		}
		if workflowID != activeID {
			return board.changeStoredLane(ctx, workflowID, laneID, fields, changes)
		}
		if err := board.changeLiveLane(ctx, laneID, changes); err != nil {
			return err
		}
		if err := board.saveActiveWorkflow(ctx); err != nil {
			return err
		}
		lane, err := board.lane(ctx, laneID)
		liveLane = swimLane(lane)
		return err
	})
	return liveLane, err
}

func (board board) changeStoredLane(ctx context.Context, workflowID, laneID string, fields Object, changes Row) error {
	workflow, err := board.workflow(ctx, workflowID)
	if err != nil {
		return err
	}
	lanes, err := storedLanes(workflow["lanes_json"])
	if err != nil {
		return err
	}
	lane := rowWithID(lanes, laneID)
	if lane == nil && laneID != UnassignedLaneID {
		return missingLane(laneID)
	}
	for name := range fields {
		if _, isHeldText := fieldNamed(laneTextFields, name); !isHeldText {
			return Refuse(ErrInvalid, "Lane field \"%s\" can't be changed in a workflow that isn't active.", name)
		}
	}
	if lane == nil {
		lane = withColumns(newUnassignedLane(), Row{"project_path": board.projectPath})
	}
	otherLanes := slices.DeleteFunc(lanes, func(other Row) bool { return other["id"] == laneID })
	changedLanes := append(otherLanes, withColumns(lane, changes))
	return board.saveWorkflowLanes(ctx, workflowID, inOrder(changedLanes))
}
