package adapter

import (
	"context"
	"slices"
)

var laneEditFields = fieldsExcept(swimLaneFields, "id")

func splitProject(body Object) (projectPath string, fields Object, err error) {
	projectPath, err = requiredString(body, "project")
	fields = Object{}
	for name, value := range body {
		if name != "project" {
			fields[name] = value
		}
	}
	return projectPath, fields, err
}

func (adapter *Adapter) AddLane(ctx context.Context, body Object) (Object, error) {
	projectPath, fields, err := splitProject(body)
	if err != nil {
		return nil, err
	}
	columns, err := newLaneColumns(fields)
	if err != nil {
		return nil, err
	}
	laneID := textOf(columns["id"])
	return adapter.editLane(ctx, projectPath, laneID, func(board board) error {
		if err := board.requireActiveUnlocked(ctx); err != nil {
			return err
		}
		lanes, err := board.lanes(ctx)
		if err != nil {
			return err
		}
		if rowWithID(lanes, laneID) != nil {
			return Refuse(ErrGuardFailed, "Lane %s already exists.", laneID)
		}
		columns["position"] = nextPosition(namedLanes(lanes))
		return board.saveLane(ctx, columns)
	})
}

func newLaneColumns(lane Object) (Row, error) {
	columns, err := everyColumn(swimLaneFields, lane)
	if err != nil {
		return nil, err
	}
	if columns["id"] == "" {
		return nil, Refuse(ErrInvalid, "id %v", errNeedsFilledText)
	}
	return columns, requireLaneNextLaneTargets(columns)
}

func laneEditColumns(fields Object) (Row, error) {
	changes, err := sentColumns(laneEditFields, fields)
	if err != nil {
		return nil, err
	}
	return changes, requireLaneNextLaneTargets(changes)
}

func (adapter *Adapter) editLane(ctx context.Context, projectPath, laneID string, edit func(board) error) (Object, error) {
	var edited Object
	err := adapter.changeBoard(ctx, projectPath, func(board board) error {
		if err := edit(board); err != nil {
			return err
		}
		if err := board.saveActiveWorkflow(ctx); err != nil {
			return err
		}
		lane, err := board.lane(ctx, laneID)
		edited = swimLane(lane)
		return err
	})
	return edited, err
}

func (adapter *Adapter) EditLane(ctx context.Context, laneID string, body Object) (Object, error) {
	projectPath, fields, err := splitProject(body)
	if err != nil {
		return nil, err
	}
	changes, err := laneEditColumns(fields)
	if err != nil {
		return nil, err
	}
	return adapter.editLane(ctx, projectPath, laneID, func(board board) error {
		if err := board.requireActiveUnlocked(ctx); err != nil {
			return err
		}
		return board.changeLiveLane(ctx, laneID, changes)
	})
}

func (board board) changeLiveLane(ctx context.Context, laneID string, changes Row) error {
	lane, err := board.findLane(ctx, laneID)
	if err != nil {
		return err
	}
	if lane != nil {
		return board.updateLane(ctx, laneID, changes)
	}
	if laneID != UnassignedLaneID {
		return missingLane(laneID)
	}
	return board.saveLane(ctx, withColumns(newUnassignedLane(), changes))
}

func newUnassignedLane() Row {
	return Row{
		"id":              UnassignedLaneID,
		"name":            "No status",
		"agent_prompt":    "",
		"agent_file_path": "",
		"position":        int64(-1),
		"is_unassigned":   int64(1),
	}
}

func (adapter *Adapter) ReorderLanes(ctx context.Context, body Object) ([]Object, error) {
	projectPath, fields, err := splitProject(body)
	if err != nil {
		return nil, err
	}
	if err := requireOnly(fields, "laneIds"); err != nil {
		return nil, err
	}
	listedIDs, err := requiredTextList(fields, "laneIds")
	if err != nil {
		return nil, err
	}
	var reordered []Object
	err = adapter.changeBoard(ctx, projectPath, func(board board) error {
		if err := board.requireActiveUnlocked(ctx); err != nil {
			return err
		}
		lanes, err := board.lanes(ctx)
		if err != nil {
			return err
		}
		storedIDs := laneIDsOf(namedLanes(lanes))
		for position, laneID := range orderedIDs(storedIDs, listedIDs) {
			if err := board.updateLane(ctx, laneID, Row{"position": int64(position)}); err != nil {
				return err
			}
		}
		if err := board.saveActiveWorkflow(ctx); err != nil {
			return err
		}
		lanes, err = board.lanes(ctx)
		reordered = swimLanes(namedLanes(lanes))
		return err
	})
	return reordered, err
}

func orderedIDs(storedIDs, listedIDs []string) []string {
	var ordered []string
	for _, laneID := range slices.Concat(listedIDs, storedIDs) {
		if slices.Contains(storedIDs, laneID) && !slices.Contains(ordered, laneID) {
			ordered = append(ordered, laneID)
		}
	}
	return ordered
}

func (adapter *Adapter) DeleteLane(ctx context.Context, projectPath, laneID string) error {
	return adapter.changeBoard(ctx, projectPath, func(board board) error {
		if err := board.requireActiveUnlocked(ctx); err != nil {
			return err
		}
		if err := board.tx.Delete(ctx, "swim_lanes", board.laneMatch(laneID)); err != nil {
			return err
		}
		return board.saveActiveWorkflow(ctx)
	})
}

func requireOnly(body Object, validNames ...string) error {
	names := make([]string, 0, len(body))
	for name := range body {
		names = append(names, name)
	}
	return RequireKnownFields(names, validNames)
}

func requiredTextList(body Object, name string) ([]string, error) {
	if !isTextList(body[name]) {
		return nil, invalidField(name, errNeedsTextList)
	}
	entries, _ := decode[[]string](body[name])
	return entries, nil
}
