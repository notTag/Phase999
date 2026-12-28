package adapter

import (
	"context"
	"slices"
	"strings"
)

const (
	defaultWorkflowID   = "default"
	defaultWorkflowName = "Development Workflow"
)

type boardReader struct {
	Reader
	projectPath string
}

type board struct {
	boardReader
	tx Transaction
}

func (adapter *Adapter) changeBoard(ctx context.Context, projectPath string, change func(board) error) error {
	return adapter.gateway.InExclusiveTransaction(ctx, func(tx Transaction) error {
		board, err := lockBoard(ctx, tx, projectPath)
		if err != nil {
			return err
		}
		return change(board)
	})
}

func lockBoard(ctx context.Context, tx Transaction, projectPath string) (board, error) {
	projectExists, err := tx.LockProject(ctx, projectPath)
	if err != nil {
		return board{}, err
	}
	if !projectExists {
		return board{}, noProject(projectPath)
	}
	return boardIn(tx, projectPath), nil
}

func boardIn(tx Transaction, projectPath string) board {
	return board{boardReader: boardReader{Reader: tx, projectPath: projectPath}, tx: tx}
}

func lockProjects(ctx context.Context, tx Transaction, projectPaths []string) (existing map[string]bool, err error) {
	existing = map[string]bool{}
	inPathOrder := slices.Compact(slices.Sorted(slices.Values(projectPaths)))
	for _, projectPath := range inPathOrder {
		if existing[projectPath], err = tx.LockProject(ctx, projectPath); err != nil {
			return nil, err
		}
	}
	return existing, nil
}

func onlyRow(ctx context.Context, reader Reader, selection Selection) (Row, error) {
	rows, err := reader.Rows(ctx, selection)
	if err != nil || len(rows) == 0 {
		return nil, err
	}
	return rows[0], nil
}

func (board boardReader) lanes(ctx context.Context) ([]Row, error) {
	return board.Rows(ctx, Selection{
		Table:   "swim_lanes",
		Match:   Row{"project_path": board.projectPath},
		OrderBy: []string{"position", "id"},
	})
}

func (board boardReader) laneMatch(laneID string) Row {
	return Row{"project_path": board.projectPath, "id": laneID}
}

func (board boardReader) findLane(ctx context.Context, laneID string) (Row, error) {
	return onlyRow(ctx, board, Selection{Table: "swim_lanes", Match: board.laneMatch(laneID)})
}

func (board boardReader) lane(ctx context.Context, laneID string) (Row, error) {
	lane, err := board.findLane(ctx, laneID)
	if err == nil && lane == nil {
		return nil, missingLane(laneID)
	}
	return lane, err
}

func missingLane(laneID string) error {
	return Refuse(ErrNotFound, "Lane %s does not exist.", laneID)
}

func (board boardReader) project(ctx context.Context) (Row, error) {
	return onlyRow(ctx, board, Selection{Table: "projects", Match: Row{"path": board.projectPath}})
}

func (board boardReader) activeWorkflowID(ctx context.Context) (string, error) {
	project, err := board.project(ctx)
	if err != nil {
		return "", err
	}
	if activeID, isStored := project["active_workflow_id"].(string); isStored {
		return activeID, nil
	}
	return defaultWorkflowID, nil
}

func (board boardReader) workflowMatch(workflowID string) Row {
	return Row{"project_path": board.projectPath, "id": workflowID}
}

func (board boardReader) findWorkflow(ctx context.Context, workflowID string) (Row, error) {
	return onlyRow(ctx, board, Selection{Table: "workflows", Match: board.workflowMatch(workflowID)})
}

func (board boardReader) workflow(ctx context.Context, workflowID string) (Row, error) {
	workflow, err := board.findWorkflow(ctx, workflowID)
	if err == nil && workflow == nil {
		return nil, missingWorkflow(workflowID)
	}
	return workflow, err
}

func missingWorkflow(workflowID string) error {
	return Refuse(ErrNotFound, "Workflow %s does not exist.", workflowID)
}

func (board boardReader) workflows(ctx context.Context) ([]Row, error) {
	return board.Rows(ctx, Selection{
		Table:   "workflows",
		Match:   Row{"project_path": board.projectPath},
		OrderBy: []string{"position", "id"},
	})
}

func (board boardReader) requireUnlocked(ctx context.Context, workflowID string) error {
	workflow, err := board.findWorkflow(ctx, workflowID)
	if err != nil || !isSet(workflow["locked"]) {
		return err
	}
	return Refuse(ErrWorkflowLocked, "\"%s\" is locked. Unlock it in Settings → Workflows first.", workflow["name"])
}

func (board boardReader) requireActiveUnlocked(ctx context.Context) error {
	activeID, err := board.activeWorkflowID(ctx)
	if err != nil {
		return err
	}
	return board.requireUnlocked(ctx, activeID)
}

func (board boardReader) isActiveLocked(ctx context.Context) (bool, error) {
	activeID, err := board.activeWorkflowID(ctx)
	if err != nil {
		return false, err
	}
	workflow, err := board.findWorkflow(ctx, activeID)
	return isSet(workflow["locked"]), err
}

func (board board) saveWorkflowLanes(ctx context.Context, workflowID string, lanes []Row) error {
	return board.tx.Update(ctx, "workflows", board.workflowMatch(workflowID), Row{"lanes_json": lanesJSON(lanes)})
}

func lanesJSON(lanes []Row) string {
	if lanes == nil {
		return "[]"
	}
	return string(encodeJSON(lanes))
}

func (board board) saveActiveWorkflow(ctx context.Context) error {
	project, err := board.project(ctx)
	if err != nil {
		return err
	}
	activeID, isStored := project["active_workflow_id"].(string)
	if !isStored {
		return nil
	}
	lanes, err := board.lanes(ctx)
	if err != nil {
		return err
	}
	return board.saveWorkflowLanes(ctx, activeID, lanes)
}

func (board board) saveLane(ctx context.Context, columns Row) error {
	lane := withColumns(columns, Row{
		"project_path":  board.projectPath,
		"is_unassigned": flagFrom(columns["id"] == UnassignedLaneID),
	})
	return board.tx.Save(ctx, "swim_lanes", []string{"project_path", "id"}, lane)
}

func flagFrom(isOn bool) int64 {
	if isOn {
		return 1
	}
	return 0
}

func (board board) insertStoredLane(ctx context.Context, lane Row) error {
	boardLane := withColumns(onlyColumns(lane, liveLaneColumns...), Row{"project_path": board.projectPath})
	return board.tx.Insert(ctx, "swim_lanes", boardLane)
}

func (board board) updateLane(ctx context.Context, laneID string, columns Row) error {
	changes := withoutColumns(onlyColumns(columns, liveLaneColumns...), "project_path", "id")
	return board.tx.Update(ctx, "swim_lanes", board.laneMatch(laneID), changes)
}

func nextPosition(lanes []Row) int64 {
	position := int64(0)
	for _, lane := range lanes {
		position = max(position, lane["position"].(int64)+1)
	}
	return position
}

func sameName(first, second string) bool {
	return lowerASCII(first) == lowerASCII(second)
}

func lowerASCII(text string) string {
	return strings.Map(func(character rune) rune {
		if character >= 'A' && character <= 'Z' {
			return character + ('a' - 'A')
		}
		return character
	}, text)
}
