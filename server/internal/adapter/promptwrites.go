package adapter

import (
	"cmp"
	"context"
	"errors"
	"slices"
	"strings"
)

const (
	skippedLocked   = "locked"
	skippedUnlocked = "unlocked"
	skippedUpToDate = "up-to-date"
	skippedEdited   = "edited"
)

var (
	errPrepared        = errors.New("prepared, nothing to save")
	errChangedMeantime = Refuse(ErrGuardFailed, "The store or the board changed while the prompts were written. Nothing was saved.")
)

type promptWriteRequest struct {
	projectPath    string
	fields         Object
	force          bool
	currentPrompts PromptsByLane
	isSave         bool
	revision       string
	written        PromptsByLane
	paths          map[string]PromptPaths
}

type promptWritePlan struct {
	workflowName  string
	lanes         []Row
	prompts       PromptsByLane
	replacedLanes []Row
	save          func(writtenLanes []Row) (saved any, err error)
}

type PreparedPromptWrite struct {
	Revision      string        `json:"revision"`
	WorkflowName  string        `json:"workflowName"`
	Lanes         []Object      `json:"lanes"`
	Prompts       PromptsByLane `json:"prompts"`
	ReplacedLanes []Object      `json:"replacedLanes"`
}

type SkippedUpdate struct {
	Skipped string `json:"skipped"`
}

type storeSource struct {
	entryTable string
	entryID    string
	versionID  string
	workflowID string
}

func promptWriteRequestFrom(body Object, validNames ...string) (promptWriteRequest, error) {
	projectPath, fields, err := splitProject(body)
	request := promptWriteRequest{projectPath: projectPath, fields: fields}
	if err != nil {
		return request, err
	}
	if err := requireOnly(fields, append(validNames, "revision", "written", "paths")...); err != nil {
		return request, err
	}
	if sentForce, isSent := fields["force"]; isSent {
		force, err := storeSentFlag(sentForce)
		if err != nil {
			return request, invalidField("force", err)
		}
		request.force = isSet(force)
	}
	if _, isSent := fields["currentPrompts"]; isSent {
		if request.currentPrompts, err = promptsFrom(fields, "currentPrompts"); err != nil {
			return request, err
		}
	}
	if _, request.isSave = fields["revision"]; !request.isSave {
		if fields["written"] != nil || fields["paths"] != nil {
			return request, Refuse(ErrInvalid, "Send revision with written and paths.")
		}
		return request, nil
	}
	if request.revision, err = requiredString(fields, "revision"); err != nil {
		return request, err
	}
	if request.written, err = promptsFrom(fields, "written"); err != nil {
		return request, err
	}
	sentPaths, err := optionalObject(fields, "paths")
	if err != nil {
		return request, err
	}
	request.paths = map[string]PromptPaths{}
	for laneID, sentLanePaths := range sentPaths {
		if request.paths[laneID], err = lanePromptPathsFrom(laneID, sentLanePaths); err != nil {
			return request, err
		}
	}
	return request, nil
}

func promptsFrom(body Object, name string) (PromptsByLane, error) {
	sentPrompts, isObject := decode[Object](body[name])
	if !isObject {
		return nil, Refuse(ErrInvalid, "%s must be an object with the prompt text of each lane.", name)
	}
	prompts := PromptsByLane{}
	for laneID, sentLanePrompts := range sentPrompts {
		lanePrompts, _ := decode[Object](sentLanePrompts)
		agent, hasAgent := decode[string](lanePrompts["agent"])
		orchestrator, hasOrchestrator := decode[string](lanePrompts["orchestrator"])
		if !hasAgent || !hasOrchestrator || len(lanePrompts) != 2 {
			return nil, Refuse(ErrInvalid, "%s of lane %s must be an object with agent and orchestrator text.", name, laneID)
		}
		prompts[laneID] = LanePrompts{Agent: agent, Orchestrator: orchestrator}
	}
	return prompts, nil
}

func requirePromptsOfLanes(prompts PromptsByLane, lanes []Row) error {
	if holdsExactly(prompts, laneIDsOf(lanes)) {
		return nil
	}
	return Refuse(ErrGuardFailed, "The lanes changed while their prompts were read. Nothing was changed.")
}

func (request promptWriteRequest) requireCurrentPromptsOf(lanes []Row) error {
	if request.currentPrompts == nil {
		return Refuse(ErrInvalid, "currentPrompts is required.")
	}
	return requirePromptsOfLanes(request.currentPrompts, lanes)
}

type planPromptWrite func(board board) (plan *promptWritePlan, skipped string, err error)

func (adapter *Adapter) writePrompts(ctx context.Context, request promptWriteRequest, sourceOf func(board) (storeSource, error), planFor planPromptWrite) (any, error) {
	var result any
	err := adapter.changeBoard(ctx, request.projectPath, func(board board) error {
		source, err := sourceOf(board)
		if err != nil {
			return err
		}
		revision, err := board.revision(ctx, source)
		if err != nil {
			return err
		}
		if request.isSave && request.revision != revision {
			return errChangedMeantime
		}
		plan, skipped, err := planFor(board)
		if err != nil {
			return err
		}
		if skipped != "" {
			result = SkippedUpdate{Skipped: skipped}
			return errPrepared
		}
		if !request.isSave {
			result = PreparedPromptWrite{
				Revision:      revision,
				WorkflowName:  plan.workflowName,
				Lanes:         swimLanes(plan.lanes),
				Prompts:       plan.prompts,
				ReplacedLanes: swimLanes(plan.replacedLanes),
			}
			return errPrepared
		}
		if err := requirePromptsOfLanes(request.written, plan.lanes); err != nil {
			return err
		}
		for laneID := range request.paths {
			if rowWithID(plan.lanes, laneID) == nil {
				return Refuse(ErrInvalid, "paths names lane %s, which is not being written.", laneID)
			}
		}
		result, err = plan.save(request.withWrittenPaths(plan.lanes))
		return err
	})
	if err != nil && !errors.Is(err, errPrepared) {
		return nil, err
	}
	return result, nil
}

func (request promptWriteRequest) withWrittenPaths(lanes []Row) []Row {
	return mapRows(lanes, func(lane Row) Row {
		paths, isMoved := request.paths[textOf(lane["id"])]
		if !isMoved {
			return lane
		}
		return withColumns(lane, paths.columns())
	})
}

func (board boardReader) revision(ctx context.Context, source storeSource) (string, error) {
	lanes, err := board.lanes(ctx)
	if err != nil {
		return "", err
	}
	project, err := board.project(ctx)
	if err != nil {
		return "", err
	}
	workflow, err := board.findWorkflow(ctx, source.workflowID)
	if err != nil {
		return "", err
	}
	entry, err := onlyRow(ctx, board, Selection{Table: source.entryTable, Match: Row{"id": source.entryID}})
	if err != nil {
		return "", err
	}
	versions, err := board.Rows(ctx, Selection{
		Table:   source.entryTable + "_versions",
		Columns: []string{"id"},
		Match:   Row{"entry_id": source.entryID},
		OrderBy: []string{"sequence"},
	})
	if err != nil {
		return "", err
	}
	version, err := onlyRow(ctx, board, Selection{Table: source.entryTable + "_versions", Match: Row{"id": source.versionID}})
	if err != nil {
		return "", err
	}
	return hashOf([]any{lanes, project["active_workflow_id"], workflow, entry, versions, version}), nil
}

func sortedByName(entries []Row) []Row {
	return slices.SortedStableFunc(slices.Values(entries), func(first, second Row) int {
		return cmp.Or(
			strings.Compare(lowerASCII(textOf(first["name"])), lowerASCII(textOf(second["name"]))),
			strings.Compare(textOf(first["origin_project_path"]), textOf(second["origin_project_path"])),
			strings.Compare(textOf(first["id"]), textOf(second["id"])),
		)
	})
}
