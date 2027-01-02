package adapter

import (
	"context"
	"fmt"
	"path"
	"slices"
)

const (
	workflowStoreTable        = "workflow_store"
	workflowStoreVersionTable = "workflow_store_versions"
)

type WorkflowStoreEntry struct {
	ID                string `json:"id"`
	WorkflowID        string `json:"workflowId"`
	OriginProjectPath string `json:"originProjectPath"`
	Name              string `json:"name"`
	LaneCount         int    `json:"laneCount"`
	CreatedAt         string `json:"createdAt"`
	UpdatedAt         string `json:"updatedAt"`
}

type WorkflowStoreVersion struct {
	ID                     string `json:"id"`
	VersionNumber          int    `json:"versionNumber"`
	PublishedAt            string `json:"publishedAt"`
	PublishedByProjectPath string `json:"publishedByProjectPath"`
	IsCurrent              bool   `json:"isCurrent"`
}

func (adapter *Adapter) ListWorkflowStore(ctx context.Context) ([]WorkflowStoreEntry, error) {
	entries := []WorkflowStoreEntry{}
	err := adapter.gateway.InSnapshot(ctx, func(reader Reader) error {
		rows, err := reader.Rows(ctx, Selection{
			Table:   workflowStoreTable,
			Columns: []string{"id", "workflow_id", "origin_project_path", "name", "lanes_json", "created_at", "updated_at"},
		})
		for _, row := range sortedByName(rows) {
			entries = append(entries, workflowStoreEntryFrom(row))
		}
		return err
	})
	return entries, err
}

func workflowStoreEntryFrom(row Row) WorkflowStoreEntry {
	return WorkflowStoreEntry{
		ID:                textOf(row["id"]),
		WorkflowID:        textOf(row["workflow_id"]),
		OriginProjectPath: textOf(row["origin_project_path"]),
		Name:              textOf(row["name"]),
		LaneCount:         len(readableStoredLanes(row["lanes_json"])),
		CreatedAt:         textOf(row["created_at"]),
		UpdatedAt:         textOf(row["updated_at"]),
	}
}

func (adapter *Adapter) WorkflowStoreHistory(ctx context.Context, entryID string) ([]WorkflowStoreVersion, error) {
	var history []WorkflowStoreVersion
	err := adapter.gateway.InSnapshot(ctx, func(reader Reader) error {
		var err error
		history, err = workflowStoreHistory(ctx, reader, entryID)
		return err
	})
	return history, err
}

func workflowStoreHistory(ctx context.Context, reader Reader, entryID string) ([]WorkflowStoreVersion, error) {
	oldestFirst, err := reader.Rows(ctx, Selection{
		Table:   workflowStoreVersionTable,
		Columns: []string{"id", "published_by_project_path", "published_at"},
		Match:   Row{"entry_id": entryID},
		OrderBy: []string{"sequence"},
	})
	history := make([]WorkflowStoreVersion, 0, len(oldestFirst))
	for index, version := range oldestFirst {
		history = append(history, WorkflowStoreVersion{
			ID:                     textOf(version["id"]),
			VersionNumber:          index + 1,
			PublishedAt:            textOf(version["published_at"]),
			PublishedByProjectPath: textOf(version["published_by_project_path"]),
			IsCurrent:              index == len(oldestFirst)-1,
		})
	}
	slices.Reverse(history)
	return history, err
}

func (adapter *Adapter) WorkflowUpdates(ctx context.Context) (map[string][]string, error) {
	return adapter.waitingUpdates(ctx, "workflows", workflowStoreTable, Row{"locked": int64(0)})
}

func (adapter *Adapter) LockedWorkflowUpdates(ctx context.Context) (map[string][]string, error) {
	return adapter.waitingUpdates(ctx, "workflows", workflowStoreTable, Row{"locked": int64(1)})
}

func (board boardReader) workflowStoreRow(ctx context.Context, entryID any) (Row, error) {
	return onlyRow(ctx, board, Selection{Table: workflowStoreTable, Match: Row{"id": entryID}})
}

func (board boardReader) requiredWorkflowStoreRow(ctx context.Context, entryID any) (Row, error) {
	entry, err := board.workflowStoreRow(ctx, entryID)
	if err == nil && entry == nil {
		return nil, Refuse(ErrNotFound, "That published workflow no longer exists.")
	}
	return entry, err
}

func (board boardReader) historyVersion(ctx context.Context, entryID, versionID string) (WorkflowStoreVersion, Row, error) {
	history, err := workflowStoreHistory(ctx, board, entryID)
	if err != nil {
		return WorkflowStoreVersion{}, nil, err
	}
	index := slices.IndexFunc(history, func(version WorkflowStoreVersion) bool { return version.ID == versionID })
	if index < 0 {
		return WorkflowStoreVersion{}, nil, Refuse(ErrNotFound, "That version is not in this workflow's history.")
	}
	payload, err := onlyRow(ctx, board, Selection{
		Table:   workflowStoreVersionTable,
		Columns: []string{"lanes_json", "prompts_json"},
		Match:   Row{"id": versionID},
	})
	return history[index], payload, err
}

func (board boardReader) hasWaitingUpdate(ctx context.Context, workflow Row) (bool, error) {
	entry, err := board.workflowStoreRow(ctx, workflow["store_entry_id"])
	return entry != nil && isNewerThanSync(entry["updated_at"], workflow["synced_at"]), err
}

func (board boardReader) requireNoWaitingUpdate(ctx context.Context, workflow Row) error {
	isWaiting, err := board.hasWaitingUpdate(ctx, workflow)
	if err == nil && isWaiting {
		return Refuse(ErrGuardFailed, "The store has a newer version of this workflow. Get the update first.")
	}
	return err
}

func (adapter *Adapter) PublishWorkflow(ctx context.Context, body Object) (WorkflowStoreEntry, error) {
	projectPath, fields, err := splitProject(body)
	if err != nil {
		return WorkflowStoreEntry{}, err
	}
	if err := requireOnly(fields, "workflowId", "mode", "prompts"); err != nil {
		return WorkflowStoreEntry{}, err
	}
	workflowID, err := requiredString(fields, "workflowId")
	if err != nil {
		return WorkflowStoreEntry{}, err
	}
	mode, _ := decode[string](fields["mode"])
	if mode != "overwrite" && mode != "new" {
		return WorkflowStoreEntry{}, Refuse(ErrInvalid, "mode must be one of overwrite, new.")
	}
	prompts, err := promptsFrom(fields, "prompts")
	if err != nil {
		return WorkflowStoreEntry{}, err
	}
	var published WorkflowStoreEntry
	err = adapter.changeBoard(ctx, projectPath, func(board board) error {
		if _, err := board.ensureActiveWorkflow(ctx); err != nil {
			return err
		}
		if err := board.saveActiveWorkflow(ctx); err != nil {
			return err
		}
		workflow, err := board.workflow(ctx, workflowID)
		if err != nil {
			return err
		}
		if err := board.requireNoWaitingUpdate(ctx, workflow); err != nil {
			return err
		}
		lanes := sharedLanes(readableStoredLanes(workflow["lanes_json"]))
		if len(lanes) == 0 {
			return Refuse(ErrGuardFailed, "Add lanes to this workflow before publishing it.")
		}
		if err := requirePromptsOfLanes(prompts, lanes); err != nil {
			return err
		}
		entry, err := board.saveWorkflowStoreEntry(ctx, workflow, mode, Row{
			"name":         workflow["name"],
			"lanes_json":   lanesJSON(lanes),
			"prompts_json": string(encodeJSON(prompts)),
			"updated_at":   timestamp(),
		})
		if err != nil {
			return err
		}
		if err := board.recordWorkflowVersion(ctx, entry); err != nil {
			return err
		}
		published = workflowStoreEntryFrom(entry)
		link := storeLink(entry["id"], entry["updated_at"], newFingerprint(lanes, prompts))
		return board.tx.Update(ctx, "workflows", board.workflowMatch(workflowID), link)
	})
	return published, err
}

func (board board) saveWorkflowStoreEntry(ctx context.Context, workflow Row, mode string, payload Row) (Row, error) {
	linkedEntry, err := board.workflowStoreRow(ctx, workflow["store_entry_id"])
	if err != nil {
		return nil, err
	}
	if linkedEntry != nil && mode == "overwrite" {
		entry := withColumns(linkedEntry, payload)
		return entry, board.tx.Update(ctx, workflowStoreTable, Row{"id": entry["id"]}, payload)
	}
	entry := withColumns(payload, Row{
		"id":                  newID(),
		"workflow_id":         workflow["id"],
		"origin_project_path": board.projectPath,
		"created_at":          payload["updated_at"],
	})
	return entry, board.tx.Insert(ctx, workflowStoreTable, entry)
}

func (board board) recordWorkflowVersion(ctx context.Context, entry Row) error {
	return board.tx.Insert(ctx, workflowStoreVersionTable, Row{
		"id":                        newID(),
		"entry_id":                  entry["id"],
		"lanes_json":                entry["lanes_json"],
		"prompts_json":              entry["prompts_json"],
		"published_by_project_path": board.projectPath,
		"published_at":              entry["updated_at"],
	})
}

func (adapter *Adapter) DeleteWorkflowStoreEntry(ctx context.Context, entryID string) error {
	return adapter.gateway.InExclusiveTransaction(ctx, func(tx Transaction) error {
		linkedWorkflows := Row{"store_entry_id": entryID}
		workflows, err := tx.Rows(ctx, Selection{Table: "workflows", Columns: []string{"project_path"}, Match: linkedWorkflows})
		if err != nil {
			return err
		}
		if _, err := lockProjects(ctx, tx, textsIn(workflows, "project_path")); err != nil {
			return err
		}
		if err := tx.Delete(ctx, workflowStoreTable, Row{"id": entryID}); err != nil {
			return err
		}
		return tx.Update(ctx, "workflows", linkedWorkflows, storeLink(nil, nil, nil))
	})
}

func (adapter *Adapter) AddWorkflowFromStore(ctx context.Context, entryID string, body Object) (any, error) {
	request, err := promptWriteRequestFrom(body, "versionId")
	if err != nil {
		return nil, err
	}
	versionID, err := optionalString(request.fields, "versionId")
	if err != nil {
		return nil, err
	}
	isLinked := versionID == ""
	sourceOf := func(board board) (storeSource, error) {
		activeID, err := board.activeWorkflowID(ctx)
		return storeSource{entryTable: workflowStoreTable, entryID: entryID, versionID: versionID, workflowID: activeID}, err
	}
	return adapter.writePrompts(ctx, request, sourceOf, func(board board) (*promptWritePlan, string, error) {
		entry, err := board.requiredWorkflowStoreRow(ctx, entryID)
		if err != nil {
			return nil, "", err
		}
		if _, err := board.ensureActiveWorkflow(ctx); err != nil {
			return nil, "", err
		}
		source := entry
		if isLinked {
			err = board.requireWorkflowNotOnBoard(ctx, entryID)
		} else {
			source, err = board.versionCopySource(ctx, entry, versionID)
		}
		if err != nil {
			return nil, "", err
		}
		name, err := workflowName(textOf(source["name"]))
		if err != nil {
			return nil, "", err
		}
		if err := board.requireFreeWorkflowName(ctx, name, ""); err != nil {
			return nil, "", err
		}
		liveLanes, err := board.lanes(ctx)
		if err != nil {
			return nil, "", err
		}
		plan, err := board.workflowWritePlan(source, name, noStatusLanes(liveLanes), func(writtenLanes []Row) (any, error) {
			workflowID := newID()
			if err := board.insertWorkflow(ctx, workflowID, name, writtenLanes); err != nil {
				return nil, err
			}
			if isLinked {
				if err := board.linkWorkflow(ctx, workflowID, entry, writtenLanes, request.written); err != nil {
					return nil, err
				}
			}
			return board.workflowSummary(ctx, workflowID)
		})
		return plan, "", err
	})
}

func (board boardReader) requireWorkflowNotOnBoard(ctx context.Context, entryID string) error {
	linked, err := onlyRow(ctx, board, Selection{Table: "workflows", Match: Row{"project_path": board.projectPath, "store_entry_id": entryID}})
	if err == nil && linked != nil {
		return Refuse(ErrGuardFailed, "This workflow is already on this board as \"%s\".", linked["name"])
	}
	return err
}

func (board boardReader) versionCopySource(ctx context.Context, entry Row, versionID string) (Row, error) {
	version, payload, err := board.historyVersion(ctx, textOf(entry["id"]), versionID)
	if err != nil {
		return nil, err
	}
	copyName := fmt.Sprintf("%s (v%d)", entry["name"], version.VersionNumber)
	return withColumns(entry, withColumns(payload, Row{"name": copyName})), nil
}

func (board board) linkWorkflow(ctx context.Context, workflowID string, entry Row, writtenLanes []Row, written PromptsByLane) error {
	link := storeLink(entry["id"], entry["updated_at"], newFingerprint(sharedLanes(writtenLanes), written))
	return board.tx.Update(ctx, "workflows", board.workflowMatch(workflowID), link)
}

func (board board) workflowWritePlan(source Row, name string, currentLanes []Row, save func(lanes []Row) (any, error)) (*promptWritePlan, error) {
	sourceLanes, err := storedLanes(source["lanes_json"])
	if err != nil {
		return nil, err
	}
	publishedPrompts := storedPrompts(source["prompts_json"])
	publishedLanes := mapRows(sourceLanes, func(lane Row) Row {
		laneID := textOf(lane["id"])
		boardLane := withColumns(withoutColumns(lane, scriptPathColumns...), onlyColumns(rowWithID(currentLanes, laneID), boardLaneColumns...))
		boardLane["project_path"] = board.projectPath
		if boardLane["store_entry_id"] != nil {
			boardLane["synced_fingerprint"] = laneFingerprint(boardLane, publishedPrompts[laneID])
		}
		return boardLane
	})
	return &promptWritePlan{
		workflowName:  name,
		lanes:         namedLanes(publishedLanes),
		prompts:       publishedPrompts,
		replacedLanes: namedLanes(currentLanes),
		save: func(writtenLanes []Row) (any, error) {
			return save(append(noStatusLanes(currentLanes), writtenLanes...))
		},
	}, nil
}

func storedPrompts(promptsJSON any) PromptsByLane {
	prompts, isReadable := decode[PromptsByLane](readJSON(promptsJSON))
	if !isReadable {
		return PromptsByLane{}
	}
	return prompts
}

func (board board) hasUnpublishedEdits(ctx context.Context, workflow Row, isActive bool, request promptWriteRequest) (bool, error) {
	lanes := readableStoredLanes(workflow["lanes_json"])
	if isActive {
		liveLanes, err := board.lanes(ctx)
		if err != nil {
			return false, err
		}
		if !sameLanes(liveLanes, lanes) {
			return true, nil
		}
	}
	if err := request.requireCurrentPromptsOf(namedLanes(lanes)); err != nil {
		return false, err
	}
	return !matchesFingerprint(workflow["synced_fingerprint"], sharedLanes(lanes), request.currentPrompts), nil
}

func (board board) applyWorkflowPlan(ctx context.Context, request promptWriteRequest, workflow, source Row, isActive bool, saveSource func() (entry Row, err error)) (*promptWritePlan, error) {
	workflowID := textOf(workflow["id"])
	currentLanes, err := storedLanes(workflow["lanes_json"])
	if err != nil {
		return nil, err
	}
	return board.workflowWritePlan(source, textOf(workflow["name"]), currentLanes, func(writtenLanes []Row) (any, error) {
		entry, err := saveSource()
		if err != nil {
			return nil, err
		}
		if err := board.saveWorkflowLanes(ctx, workflowID, writtenLanes); err != nil {
			return nil, err
		}
		if isActive {
			if err := board.replaceLiveLanes(ctx, workflowID, writtenLanes); err != nil {
				return nil, err
			}
		}
		if err := board.linkWorkflow(ctx, workflowID, entry, writtenLanes, request.written); err != nil {
			return nil, err
		}
		return board.workflowSummary(ctx, workflowID)
	})
}

func (adapter *Adapter) writeWorkflowPrompts(ctx context.Context, workflowID, versionID string, request promptWriteRequest, planFor planPromptWrite) (any, error) {
	sourceOf := func(board board) (storeSource, error) {
		workflow, err := board.findWorkflow(ctx, workflowID)
		return storeSource{
			entryTable: workflowStoreTable,
			entryID:    textOf(workflow["store_entry_id"]),
			versionID:  versionID,
			workflowID: workflowID,
		}, err
	}
	return adapter.writePrompts(ctx, request, sourceOf, planFor)
}

func (adapter *Adapter) RestoreWorkflowVersion(ctx context.Context, workflowID string, body Object) (any, error) {
	request, err := promptWriteRequestFrom(body, "versionId", "currentPrompts")
	if err != nil {
		return nil, err
	}
	versionID, err := requiredString(request.fields, "versionId")
	if err != nil {
		return nil, err
	}
	return adapter.writeWorkflowPrompts(ctx, workflowID, versionID, request, func(board board) (*promptWritePlan, string, error) {
		plan, err := board.restoreWorkflowPlan(ctx, workflowID, versionID, request)
		return plan, "", err
	})
}

func (board board) restoreWorkflowPlan(ctx context.Context, workflowID, versionID string, request promptWriteRequest) (*promptWritePlan, error) {
	activeID, err := board.ensureActiveWorkflow(ctx)
	if err != nil {
		return nil, err
	}
	if err := board.requireUnlocked(ctx, workflowID); err != nil {
		return nil, err
	}
	if err := board.saveActiveWorkflow(ctx); err != nil {
		return nil, err
	}
	workflow, err := board.linkedWorkflow(ctx, workflowID)
	if err != nil {
		return nil, err
	}
	version, restored, err := board.historyVersion(ctx, textOf(workflow["store_entry_id"]), versionID)
	if err != nil {
		return nil, err
	}
	if version.IsCurrent {
		return nil, Refuse(ErrGuardFailed, "This version is already current.")
	}
	if err := board.requireNoWaitingUpdate(ctx, workflow); err != nil {
		return nil, err
	}
	isActive := workflowID == activeID
	isEdited, err := board.hasUnpublishedEdits(ctx, workflow, isActive, request)
	if err != nil {
		return nil, err
	}
	if isEdited {
		return nil, Refuse(ErrGuardFailed, "Publish this workflow's edits before restoring.")
	}
	entry, err := board.requiredWorkflowStoreRow(ctx, workflow["store_entry_id"])
	if err != nil {
		return nil, err
	}
	return board.applyWorkflowPlan(ctx, request, workflow, restored, isActive, func() (Row, error) {
		changes := withColumns(restored, Row{"updated_at": timestamp()})
		restoredEntry := withColumns(entry, changes)
		if err := board.tx.Update(ctx, workflowStoreTable, Row{"id": entry["id"]}, changes); err != nil {
			return nil, err
		}
		return restoredEntry, board.recordWorkflowVersion(ctx, restoredEntry)
	})
}

func (board boardReader) linkedWorkflow(ctx context.Context, workflowID string) (Row, error) {
	workflow, err := board.workflow(ctx, workflowID)
	if err == nil && workflow["store_entry_id"] == nil {
		return nil, Refuse(ErrGuardFailed, "This workflow is not published.")
	}
	return workflow, err
}

func (adapter *Adapter) UpdateWorkflowFromStore(ctx context.Context, workflowID string, body Object) (any, error) {
	request, err := promptWriteRequestFrom(body, "force", "currentPrompts")
	if err != nil {
		return nil, err
	}
	return adapter.writeWorkflowPrompts(ctx, workflowID, "", request, func(board board) (*promptWritePlan, string, error) {
		activeID, err := board.ensureActiveWorkflow(ctx)
		if err != nil {
			return nil, "", err
		}
		isActive := workflowID == activeID
		workflow, skipped, err := board.workflowToUpdate(ctx, workflowID, isActive, request)
		if err != nil || skipped != "" {
			return nil, skipped, err
		}
		entry, err := board.requiredWorkflowStoreRow(ctx, workflow["store_entry_id"])
		if err != nil {
			return nil, "", err
		}
		unchangedEntry := func() (Row, error) { return entry, nil }
		plan, err := board.applyWorkflowPlan(ctx, request, workflow, entry, isActive, unchangedEntry)
		return plan, "", err
	})
}

func (board board) workflowToUpdate(ctx context.Context, workflowID string, isActive bool, request promptWriteRequest) (workflow Row, skipped string, err error) {
	if request.force {
		if err := board.requireUnlocked(ctx, workflowID); err != nil {
			return nil, "", err
		}
		workflow, err = board.linkedWorkflow(ctx, workflowID)
		return workflow, "", err
	}
	if workflow, err = board.workflow(ctx, workflowID); err != nil {
		return nil, "", err
	}
	if isSet(workflow["locked"]) {
		return nil, skippedLocked, nil
	}
	isWaiting, err := board.hasWaitingUpdate(ctx, workflow)
	if err != nil {
		return nil, "", err
	}
	if !isWaiting {
		return nil, skippedUpToDate, nil
	}
	isEdited, err := board.hasUnpublishedEdits(ctx, workflow, isActive, request)
	if err != nil {
		return nil, "", err
	}
	if isEdited {
		return nil, skippedEdited, nil
	}
	return workflow, "", nil
}

func (adapter *Adapter) CloneLockedWorkflow(ctx context.Context, workflowID string, body Object) (any, error) {
	request, err := promptWriteRequestFrom(body)
	if err != nil {
		return nil, err
	}
	return adapter.writeWorkflowPrompts(ctx, workflowID, "", request, func(board board) (*promptWritePlan, string, error) {
		activeID, err := board.ensureActiveWorkflow(ctx)
		if err != nil {
			return nil, "", err
		}
		if err := board.saveActiveWorkflow(ctx); err != nil {
			return nil, "", err
		}
		lockedWorkflow, err := board.workflow(ctx, workflowID)
		if err != nil {
			return nil, "", err
		}
		if !isSet(lockedWorkflow["locked"]) {
			return nil, skippedUnlocked, nil
		}
		isWaiting, err := board.hasWaitingUpdate(ctx, lockedWorkflow)
		if err != nil {
			return nil, "", err
		}
		if !isWaiting {
			return nil, skippedUpToDate, nil
		}
		plan, err := board.cloneLockedPlan(ctx, lockedWorkflow, workflowID == activeID, request.written)
		return plan, "", err
	})
}

func (board board) cloneLockedPlan(ctx context.Context, lockedWorkflow Row, isActive bool, written PromptsByLane) (*promptWritePlan, error) {
	entry, err := board.requiredWorkflowStoreRow(ctx, lockedWorkflow["store_entry_id"])
	if err != nil {
		return nil, err
	}
	lockedLanes, err := storedLanes(lockedWorkflow["lanes_json"])
	if err != nil {
		return nil, err
	}
	name := textOf(lockedWorkflow["name"])
	plan, err := board.workflowWritePlan(entry, name, lockedLanes, func(writtenLanes []Row) (any, error) {
		if err := board.turnIntoClone(ctx, lockedWorkflow, lockedLanes, isActive); err != nil {
			return nil, err
		}
		originalID := newID()
		if err := board.insertWorkflow(ctx, originalID, name, writtenLanes); err != nil {
			return nil, err
		}
		keptPlace := onlyColumns(lockedWorkflow, "position", "display_number")
		if err := board.tx.Update(ctx, "workflows", board.workflowMatch(originalID), keptPlace); err != nil {
			return nil, err
		}
		if err := board.linkWorkflow(ctx, originalID, entry, writtenLanes, written); err != nil {
			return nil, err
		}
		return board.workflowSummary(ctx, originalID)
	})
	if err != nil {
		return nil, err
	}
	plan.replacedLanes = nil
	return plan, nil
}

func (board board) turnIntoClone(ctx context.Context, workflow Row, lanes []Row, isActive bool) error {
	workflows, err := board.workflows(ctx)
	if err != nil {
		return err
	}
	cloneName, err := board.freeCloneName(ctx, workflows, textOf(workflow["name"]))
	if err != nil {
		return err
	}
	displayNumber, err := board.unusedDisplayNumber(ctx)
	if err != nil {
		return err
	}
	unlinked := storeLink(nil, nil, nil)
	unlinkedLanes := mapRows(lanes, func(lane Row) Row { return withColumns(lane, unlinked) })
	clone := withColumns(unlinked, Row{
		"name":           cloneName,
		"position":       nextPosition(workflows),
		"display_number": displayNumber,
		"lanes_json":     lanesJSON(unlinkedLanes),
	})
	if err := board.tx.Update(ctx, "workflows", board.workflowMatch(textOf(workflow["id"])), clone); err != nil {
		return err
	}
	if !isActive {
		return nil
	}
	return board.tx.Update(ctx, "swim_lanes", Row{"project_path": board.projectPath}, unlinked)
}

func (board boardReader) freeCloneName(ctx context.Context, workflows []Row, workflowName string) (string, error) {
	project, err := board.project(ctx)
	if err != nil {
		return "", err
	}
	projectName := trimSpace(textOf(project["name"]))
	if projectName == "" {
		projectName = path.Base(board.projectPath)
	}
	baseName := workflowName + " - " + projectName
	cloneName := baseName
	for suffix := 2; isNameTaken(workflows, cloneName); suffix++ {
		cloneName = fmt.Sprintf("%s %d", baseName, suffix)
	}
	return cloneName, nil
}
