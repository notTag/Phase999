package adapter

import (
	"context"
	"path"
	"regexp"
	"slices"
	"strings"
)

const (
	laneStoreTable        = "lane_store"
	laneStoreVersionTable = "lane_store_versions"
)

type LaneStoreEntry struct {
	ID                string `json:"id"`
	LaneID            string `json:"laneId"`
	OriginProjectPath string `json:"originProjectPath"`
	Name              string `json:"name"`
	CreatedAt         string `json:"createdAt"`
	UpdatedAt         string `json:"updatedAt"`
	LinkedBoardCount  int    `json:"linkedBoardCount"`
}

type LaneStoreVersion struct {
	ID                     string `json:"id"`
	EntryID                string `json:"entryId"`
	PublishedAt            string `json:"publishedAt"`
	PublishedByProjectPath string `json:"publishedByProjectPath"`
	PublishedByName        string `json:"publishedByName"`
	IsCurrent              bool   `json:"isCurrent"`
}

func (adapter *Adapter) ListLaneStore(ctx context.Context) ([]LaneStoreEntry, error) {
	var entries []LaneStoreEntry
	err := adapter.gateway.InSnapshot(ctx, func(reader Reader) error {
		var err error
		entries, err = laneStoreEntries(ctx, reader, nil)
		return err
	})
	return entries, err
}

func laneStoreEntries(ctx context.Context, reader Reader, match Row) ([]LaneStoreEntry, error) {
	rows, err := reader.Rows(ctx, Selection{
		Table:   laneStoreTable,
		Columns: []string{"id", "lane_id", "origin_project_path", "name", "created_at", "updated_at"},
		Match:   match,
	})
	if err != nil {
		return nil, err
	}
	boardsByEntry, err := linkedBoardsByEntry(ctx, reader)
	if err != nil {
		return nil, err
	}
	entries := make([]LaneStoreEntry, 0, len(rows))
	for _, row := range sortedByName(rows) {
		entries = append(entries, LaneStoreEntry{
			ID:                textOf(row["id"]),
			LaneID:            textOf(row["lane_id"]),
			OriginProjectPath: textOf(row["origin_project_path"]),
			Name:              textOf(row["name"]),
			CreatedAt:         textOf(row["created_at"]),
			UpdatedAt:         textOf(row["updated_at"]),
			LinkedBoardCount:  len(boardsByEntry[textOf(row["id"])]),
		})
	}
	return entries, nil
}

func laneStoreEntry(ctx context.Context, reader Reader, entryID string) (LaneStoreEntry, error) {
	entries, err := laneStoreEntries(ctx, reader, Row{"id": entryID})
	if err != nil {
		return LaneStoreEntry{}, err
	}
	if len(entries) == 0 {
		return LaneStoreEntry{}, missingLaneStoreEntry()
	}
	return entries[0], nil
}

func missingLaneStoreEntry() error {
	return Refuse(ErrNotFound, "That store entry no longer exists.")
}

func linkedBoardsByEntry(ctx context.Context, reader Reader) (map[string]map[string]bool, error) {
	liveLanes, err := reader.Rows(ctx, Selection{Table: "swim_lanes", Columns: []string{"project_path", "store_entry_id"}})
	if err != nil {
		return nil, err
	}
	workflows, err := reader.Rows(ctx, Selection{Table: "workflows", Columns: []string{"project_path", "lanes_json"}})
	if err != nil {
		return nil, err
	}
	boardsByEntry := map[string]map[string]bool{}
	addLinks := func(lanes []Row, projectPath string) {
		for _, lane := range lanes {
			entryID := textOf(lane["store_entry_id"])
			if entryID == "" {
				continue
			}
			if boardsByEntry[entryID] == nil {
				boardsByEntry[entryID] = map[string]bool{}
			}
			boardsByEntry[entryID][projectPath] = true
		}
	}
	for _, lane := range liveLanes {
		addLinks([]Row{lane}, textOf(lane["project_path"]))
	}
	for _, workflow := range workflows {
		addLinks(readableStoredLanes(workflow["lanes_json"]), textOf(workflow["project_path"]))
	}
	return boardsByEntry, nil
}

func (adapter *Adapter) LaneStoreHistory(ctx context.Context, entryID string) ([]LaneStoreVersion, error) {
	history := []LaneStoreVersion{}
	err := adapter.gateway.InSnapshot(ctx, func(reader Reader) error {
		versions, err := reader.Rows(ctx, Selection{
			Table:   laneStoreVersionTable,
			Columns: []string{"id", "entry_id", "published_at", "published_by_project_path"},
			Match:   Row{"entry_id": entryID},
			OrderBy: []string{"published_at", "sequence"},
		})
		if err != nil {
			return err
		}
		projects, err := reader.Rows(ctx, Selection{
			Table:   "projects",
			Columns: []string{"path AS id", "name"},
			Match:   Row{"path": textsIn(versions, "published_by_project_path")},
		})
		slices.Reverse(versions)
		for index, version := range versions {
			projectPath := textOf(version["published_by_project_path"])
			projectName := path.Base(projectPath)
			if project := rowWithID(projects, projectPath); project != nil {
				projectName = textOf(project["name"])
			}
			history = append(history, LaneStoreVersion{
				ID:                     textOf(version["id"]),
				EntryID:                textOf(version["entry_id"]),
				PublishedAt:            textOf(version["published_at"]),
				PublishedByProjectPath: projectPath,
				PublishedByName:        projectName,
				IsCurrent:              index == 0,
			})
		}
		return err
	})
	return history, err
}

func (adapter *Adapter) LaneUpdates(ctx context.Context) (map[string][]string, error) {
	return adapter.waitingUpdates(ctx, "swim_lanes", laneStoreTable, Row{})
}

func (adapter *Adapter) waitingUpdates(ctx context.Context, table, storeTable string, match Row) (map[string][]string, error) {
	updates := map[string][]string{}
	err := adapter.gateway.InSnapshot(ctx, func(reader Reader) error {
		entries, err := reader.Rows(ctx, Selection{Table: storeTable, Columns: []string{"id", "updated_at"}})
		if err != nil {
			return err
		}
		linkedRows, err := reader.Rows(ctx, Selection{
			Table:   table,
			Columns: []string{"id", "project_path", "store_entry_id", "synced_at"},
			Match:   withColumns(match, Row{"store_entry_id": textsIn(entries, "id")}),
			OrderBy: []string{"project_path", "position", "id"},
		})
		for _, linkedRow := range linkedRows {
			entry := rowWithID(entries, textOf(linkedRow["store_entry_id"]))
			if isNewerThanSync(entry["updated_at"], linkedRow["synced_at"]) {
				projectPath := textOf(linkedRow["project_path"])
				updates[projectPath] = append(updates[projectPath], textOf(linkedRow["id"]))
			}
		}
		return err
	})
	return updates, err
}

func (adapter *Adapter) PublishLane(ctx context.Context, body Object) (LaneStoreEntry, error) {
	projectPath, fields, err := splitProject(body)
	if err != nil {
		return LaneStoreEntry{}, err
	}
	if err := requireOnly(fields, "laneId", "prompts"); err != nil {
		return LaneStoreEntry{}, err
	}
	laneID, err := requiredString(fields, "laneId")
	if err != nil {
		return LaneStoreEntry{}, err
	}
	if laneID == UnassignedLaneID {
		return LaneStoreEntry{}, Refuse(ErrInvalid, "The No status lane cannot be published.")
	}
	prompts, err := promptsFrom(fields, "prompts")
	if err != nil {
		return LaneStoreEntry{}, err
	}
	var published LaneStoreEntry
	err = adapter.changeBoard(ctx, projectPath, func(board board) error {
		lane, err := board.lane(ctx, laneID)
		if err != nil {
			return err
		}
		entry, err := board.laneStoreRow(ctx, lane["store_entry_id"])
		if err != nil {
			return err
		}
		if entry != nil && isNewerThanSync(entry["updated_at"], lane["synced_at"]) {
			return Refuse(ErrGuardFailed, "The store has a newer version of this lane. Get the update first.")
		}
		if err := requirePromptsOfLanes(prompts, []Row{lane}); err != nil {
			return err
		}
		publishedAt := timestamp()
		payload := lanePayload(string(encodeJSON(sharedLane(lane))), prompts[laneID])
		entryID, err := board.saveLaneStoreEntry(ctx, lane, entry, payload, publishedAt)
		if err != nil {
			return err
		}
		if err := board.insertLaneStoreVersion(ctx, entryID, payload, publishedAt); err != nil {
			return err
		}
		if err := board.linkLane(ctx, laneID, storeLink(entryID, publishedAt, laneFingerprint(lane, prompts[laneID]))); err != nil {
			return err
		}
		published, err = laneStoreEntry(ctx, board, entryID)
		return err
	})
	return published, err
}

func lanePayload(laneJSON string, prompts LanePrompts) Row {
	return Row{"lane_json": laneJSON, "agent_markdown": prompts.Agent, "orchestrator_markdown": prompts.Orchestrator}
}

func storeLink(entryID, syncedAt, fingerprint any) Row {
	return Row{"store_entry_id": entryID, "synced_at": syncedAt, "synced_fingerprint": fingerprint}
}

func (board boardReader) laneStoreRow(ctx context.Context, entryID any) (Row, error) {
	return onlyRow(ctx, board, Selection{Table: laneStoreTable, Match: Row{"id": entryID}})
}

func (board boardReader) requiredLaneStoreRow(ctx context.Context, entryID any) (Row, error) {
	entry, err := board.laneStoreRow(ctx, entryID)
	if err == nil && entry == nil {
		return nil, missingLaneStoreEntry()
	}
	return entry, err
}

func (board boardReader) laneStoreVersion(ctx context.Context, entryID, versionID string) (Row, error) {
	version, err := onlyRow(ctx, board, Selection{Table: laneStoreVersionTable, Match: Row{"entry_id": entryID, "id": versionID}})
	if err == nil && version == nil {
		return nil, Refuse(ErrNotFound, "That version no longer exists.")
	}
	return version, err
}

func (board board) saveLaneStoreEntry(ctx context.Context, lane, linkedEntry, payload Row, publishedAt string) (string, error) {
	entry := linkedEntry
	if entry == nil {
		var err error
		if entry, err = board.entrySavedBeforeLinking(ctx, lane["id"]); err != nil {
			return "", err
		}
	}
	if entry != nil {
		entryID := textOf(entry["id"])
		return entryID, board.updateLaneStoreEntry(ctx, entryID, payload, publishedAt)
	}
	entryID := newID()
	return entryID, board.tx.Insert(ctx, laneStoreTable, withColumns(payload, Row{
		"id":                  entryID,
		"lane_id":             lane["id"],
		"origin_project_path": board.projectPath,
		"name":                lane["name"],
		"created_at":          publishedAt,
		"updated_at":          publishedAt,
	}))
}

func (board boardReader) entrySavedBeforeLinking(ctx context.Context, laneID any) (Row, error) {
	entriesOfSameLane, err := board.Rows(ctx, Selection{
		Table:   laneStoreTable,
		Match:   Row{"origin_project_path": board.projectPath, "lane_id": laneID},
		OrderBy: []string{"created_at", "id"},
	})
	if err != nil {
		return nil, err
	}
	linkedEntryIDs, err := board.linkedEntryIDs(ctx)
	if err != nil {
		return nil, err
	}
	for _, entry := range entriesOfSameLane {
		if !linkedEntryIDs[textOf(entry["id"])] {
			return entry, nil
		}
	}
	return nil, nil
}

func (board boardReader) linkedEntryIDs(ctx context.Context) (map[string]bool, error) {
	boardLanes, err := board.lanes(ctx)
	if err != nil {
		return nil, err
	}
	workflows, err := board.workflows(ctx)
	if err != nil {
		return nil, err
	}
	activeID, err := board.activeWorkflowID(ctx)
	if err != nil {
		return nil, err
	}
	for _, workflow := range workflows {
		if workflow["id"] != activeID {
			boardLanes = append(boardLanes, readableStoredLanes(workflow["lanes_json"])...)
		}
	}
	linkedEntryIDs := map[string]bool{}
	for _, lane := range boardLanes {
		if entryID := textOf(lane["store_entry_id"]); entryID != "" {
			linkedEntryIDs[entryID] = true
		}
	}
	return linkedEntryIDs, nil
}

func (board board) updateLaneStoreEntry(ctx context.Context, entryID string, payload Row, updatedAt string) error {
	changes := withColumns(payload, Row{"updated_at": updatedAt})
	lane, _ := decode[Object](readJSON(payload["lane_json"]))
	if name, _ := decode[string](lane["name"]); name != "" {
		changes["name"] = name
	}
	return board.tx.Update(ctx, laneStoreTable, Row{"id": entryID}, changes)
}

func (board board) insertLaneStoreVersion(ctx context.Context, entryID string, payload Row, publishedAt string) error {
	return board.tx.Insert(ctx, laneStoreVersionTable, withColumns(payload, Row{
		"id":                        newID(),
		"entry_id":                  entryID,
		"published_by_project_path": board.projectPath,
		"published_at":              publishedAt,
	}))
}

func (board board) linkLane(ctx context.Context, laneID string, link Row) error {
	if err := board.updateLane(ctx, laneID, link); err != nil {
		return err
	}
	return board.saveActiveWorkflow(ctx)
}

func (adapter *Adapter) DeleteLaneStoreEntry(ctx context.Context, entryID string) error {
	return adapter.gateway.InExclusiveTransaction(ctx, func(tx Transaction) error {
		linkedLanes, err := tx.Rows(ctx, Selection{Table: "swim_lanes", Match: Row{"store_entry_id": entryID}})
		if err != nil {
			return err
		}
		workflows, err := tx.Rows(ctx, Selection{Table: "workflows", Columns: []string{"id", "project_path", "lanes_json"}})
		if err != nil {
			return err
		}
		linkedWorkflows := slices.DeleteFunc(workflows, func(workflow Row) bool {
			return !strings.Contains(textOf(workflow["lanes_json"]), entryID)
		})
		projectPaths := append(textsIn(linkedLanes, "project_path"), textsIn(linkedWorkflows, "project_path")...)
		if _, err := lockProjects(ctx, tx, projectPaths); err != nil {
			return err
		}
		if err := tx.Delete(ctx, laneStoreTable, Row{"id": entryID}); err != nil {
			return err
		}
		unlinked := storeLink(nil, nil, nil)
		for _, workflow := range linkedWorkflows {
			lanes := mapRows(readableStoredLanes(workflow["lanes_json"]), func(lane Row) Row {
				if lane["store_entry_id"] != entryID {
					return lane
				}
				return withColumns(lane, unlinked)
			})
			board := boardIn(tx, textOf(workflow["project_path"]))
			if err := board.saveWorkflowLanes(ctx, textOf(workflow["id"]), lanes); err != nil {
				return err
			}
		}
		for _, lane := range linkedLanes {
			board := boardIn(tx, textOf(lane["project_path"]))
			if err := board.linkLane(ctx, textOf(lane["id"]), unlinked); err != nil {
				return err
			}
		}
		return nil
	})
}

func (adapter *Adapter) RestoreLaneStoreVersion(ctx context.Context, entryID, versionID string, body Object) (LaneStoreEntry, error) {
	projectPath, fields, err := splitProject(body)
	if err != nil {
		return LaneStoreEntry{}, err
	}
	if err := requireOnly(fields); err != nil {
		return LaneStoreEntry{}, err
	}
	var restored LaneStoreEntry
	err = adapter.changeBoard(ctx, projectPath, func(board board) error {
		if _, err := board.requiredLaneStoreRow(ctx, entryID); err != nil {
			return err
		}
		version, err := board.laneStoreVersion(ctx, entryID, versionID)
		if err != nil {
			return err
		}
		payload := onlyColumns(version, "lane_json", "agent_markdown", "orchestrator_markdown")
		restoredAt := timestamp()
		if err := board.insertLaneStoreVersion(ctx, entryID, payload, restoredAt); err != nil {
			return err
		}
		if err := board.updateLaneStoreEntry(ctx, entryID, payload, restoredAt); err != nil {
			return err
		}
		restored, err = laneStoreEntry(ctx, board, entryID)
		return err
	})
	return restored, err
}

func (adapter *Adapter) AddLaneFromStore(ctx context.Context, entryID string, body Object) (any, error) {
	request, err := promptWriteRequestFrom(body, "versionId")
	if err != nil {
		return nil, err
	}
	versionID, err := optionalString(request.fields, "versionId")
	if err != nil {
		return nil, err
	}
	sourceOf := func(board board) (storeSource, error) {
		activeID, err := board.activeWorkflowID(ctx)
		return storeSource{entryTable: laneStoreTable, entryID: entryID, versionID: versionID, workflowID: activeID}, err
	}
	return adapter.writePrompts(ctx, request, sourceOf, func(board board) (*promptWritePlan, string, error) {
		if err := board.requireActiveUnlocked(ctx); err != nil {
			return nil, "", err
		}
		entry, err := board.requiredLaneStoreRow(ctx, entryID)
		if err != nil {
			return nil, "", err
		}
		payload := entry
		if versionID != "" {
			if payload, err = board.laneStoreVersion(ctx, entryID, versionID); err != nil {
				return nil, "", err
			}
		}
		isLinked := versionID == ""
		if err := board.insertLaneFromStore(ctx, entry, payload, isLinked); err != nil {
			return nil, "", err
		}
		plan, err := board.laneWritePlan(ctx, textOf(entry["lane_id"]), payload, func(writtenLane Row) Row {
			if !isLinked {
				return Row{}
			}
			return linkToEntry(entry, writtenLane, request.written)
		})
		return plan, "", err
	})
}

func linkToEntry(entry, writtenLane Row, written PromptsByLane) Row {
	fingerprint := laneFingerprint(writtenLane, written[textOf(writtenLane["id"])])
	return storeLink(entry["id"], entry["updated_at"], fingerprint)
}

func (board board) insertLaneFromStore(ctx context.Context, entry, payload Row, isLinked bool) error {
	lanes, err := board.lanes(ctx)
	if err != nil {
		return err
	}
	for _, lane := range lanes {
		if isLinked && lane["store_entry_id"] == entry["id"] {
			return Refuse(ErrGuardFailed, "This lane is already on this board as \"%s\".", lane["name"])
		}
	}
	laneID := textOf(entry["lane_id"])
	if rowWithID(lanes, laneID) != nil {
		return Refuse(ErrGuardFailed, "A lane with that id is already in this workflow.")
	}
	storedLane, err := storedLane(payload["lane_json"])
	if err != nil {
		return err
	}
	laneName, hasName := storedLane["name"].(string)
	if !hasName {
		laneName = textOf(entry["name"])
	}
	if err := requireFreePromptFolder(laneName, namedLanes(lanes)); err != nil {
		return err
	}
	nextLaneID, _ := nextLaneOnBoard(storedLane["next_lane_id"], lanes)
	return board.insertStoredLane(ctx, withColumns(withoutColumns(storedLane, slices.Concat(storeLinkColumns, scriptPathColumns)...), Row{
		"id":                         laneID,
		"name":                       laneName,
		"position":                   nextPosition(namedLanes(lanes)),
		"is_unassigned":              int64(0),
		"next_lane_id":               nextLaneID,
		"next_lane_rules_json":       nextLaneRulesOnBoard(storedLane["next_lane_rules_json"], lanes),
		"agent_file_path":            "",
		"orchestrator_file_path":     "",
		"graph_position_json":        nil,
		"stacks_below_previous":      int64(0),
		"auto_run_host":              "",
		"auto_run_remote_paths_json": nil,
		"orchestrator_host":          "",
	}))
}

func (board board) laneWritePlan(ctx context.Context, laneID string, payload Row, linkFor func(writtenLane Row) Row) (*promptWritePlan, error) {
	lane, err := board.lane(ctx, laneID)
	if err != nil {
		return nil, err
	}
	workflowName, err := board.activeWorkflowName(ctx)
	if err != nil {
		return nil, err
	}
	storedPrompts := LanePrompts{Agent: textOf(payload["agent_markdown"]), Orchestrator: textOf(payload["orchestrator_markdown"])}
	return &promptWritePlan{
		workflowName: workflowName,
		lanes:        []Row{lane},
		prompts:      PromptsByLane{laneID: storedPrompts},
		save: func(writtenLanes []Row) (any, error) {
			writtenLane := writtenLanes[0]
			changes := withColumns(onlyColumns(writtenLane, promptPathColumns...), linkFor(writtenLane))
			if err := board.linkLane(ctx, laneID, changes); err != nil {
				return nil, err
			}
			saved, err := board.lane(ctx, laneID)
			return swimLane(saved), err
		},
	}, nil
}

func (board boardReader) activeWorkflowName(ctx context.Context) (string, error) {
	activeID, err := board.activeWorkflowID(ctx)
	if err != nil {
		return "", err
	}
	workflow, err := board.findWorkflow(ctx, activeID)
	if err != nil || workflow == nil {
		return defaultWorkflowName, err
	}
	return textOf(workflow["name"]), nil
}

func isLaneOnBoard(laneID string, lanes []Row) bool {
	return laneID == UnassignedLaneID || rowWithID(lanes, laneID) != nil
}

func nextLaneOnBoard(storedNextLaneID any, lanes []Row) (nextLaneID any, isOnBoard bool) {
	laneID, isStored := storedNextLaneID.(string)
	if !isStored || !isLaneOnBoard(laneID, lanes) {
		return nil, false
	}
	return laneID, true
}

func nextLaneRulesOnBoard(storedRules any, lanes []Row) any {
	validRules, _, _ := nextLaneRulesFrom(readJSON(storedRules))
	onBoardRules := slices.DeleteFunc(validRules, func(rule nextLaneRule) bool { return !isLaneOnBoard(rule.LaneID, lanes) })
	if len(onBoardRules) == 0 {
		return nil
	}
	return string(encodeJSON(onBoardRules))
}

func (adapter *Adapter) UpdateLaneFromStore(ctx context.Context, laneID string, body Object) (any, error) {
	request, err := promptWriteRequestFrom(body, "force", "currentPrompts")
	if err != nil {
		return nil, err
	}
	sourceOf := func(board board) (storeSource, error) {
		activeID, err := board.activeWorkflowID(ctx)
		if err != nil {
			return storeSource{}, err
		}
		lane, err := board.findLane(ctx, laneID)
		return storeSource{entryTable: laneStoreTable, entryID: textOf(lane["store_entry_id"]), workflowID: activeID}, err
	}
	return adapter.writePrompts(ctx, request, sourceOf, func(board board) (*promptWritePlan, string, error) {
		lane, entry, skipped, err := board.laneToUpdate(ctx, laneID, request)
		if err != nil || skipped != "" {
			return nil, skipped, err
		}
		if err := board.applyLaneStoreEntry(ctx, lane, entry); err != nil {
			return nil, "", err
		}
		plan, err := board.laneWritePlan(ctx, laneID, entry, func(writtenLane Row) Row {
			return linkToEntry(entry, writtenLane, request.written)
		})
		if err != nil {
			return nil, "", err
		}
		plan.replacedLanes = []Row{lane}
		return plan, "", nil
	})
}

func (board board) laneToUpdate(ctx context.Context, laneID string, request promptWriteRequest) (lane, entry Row, skipped string, err error) {
	if request.force {
		if err := board.requireActiveUnlocked(ctx); err != nil {
			return nil, nil, "", err
		}
		if lane, err = board.lane(ctx, laneID); err != nil {
			return nil, nil, "", err
		}
		if lane["store_entry_id"] == nil {
			return nil, nil, "", Refuse(ErrGuardFailed, "This lane is not published.")
		}
		entry, err = board.requiredLaneStoreRow(ctx, lane["store_entry_id"])
		return lane, entry, "", err
	}
	isLocked, err := board.isActiveLocked(ctx)
	if err != nil {
		return nil, nil, "", err
	}
	if isLocked {
		return nil, nil, skippedLocked, nil
	}
	if lane, err = board.lane(ctx, laneID); err != nil {
		return nil, nil, "", err
	}
	if entry, err = board.laneStoreRow(ctx, lane["store_entry_id"]); err != nil {
		return nil, nil, "", err
	}
	if entry == nil || !isNewerThanSync(entry["updated_at"], lane["synced_at"]) {
		return nil, nil, skippedUpToDate, nil
	}
	if err := request.requireCurrentPromptsOf([]Row{lane}); err != nil {
		return nil, nil, "", err
	}
	if !matchesLaneFingerprint(lane, request.currentPrompts[laneID]) {
		return nil, nil, skippedEdited, nil
	}
	return lane, entry, "", nil
}

func (board board) applyLaneStoreEntry(ctx context.Context, lane, entry Row) error {
	storedLane, err := storedLane(entry["lane_json"])
	if err != nil {
		return err
	}
	lanes, err := board.lanes(ctx)
	if err != nil {
		return err
	}
	nextLaneID, isOnBoard := nextLaneOnBoard(storedLane["next_lane_id"], lanes)
	if !isOnBoard {
		nextLaneID = lane["next_lane_id"]
	}
	changes := withColumns(withColumns(defaultLaneRunners, storedLane), onlyColumns(lane, slices.Concat(boardLayoutColumns, boardLaneColumns)...))
	changes["next_lane_id"] = nextLaneID
	changes["next_lane_rules_json"] = nextLaneRulesOnBoard(storedLane["next_lane_rules_json"], lanes)
	return board.updateLane(ctx, textOf(lane["id"]), changes)
}

var (
	folderNameBreaks    = regexp.MustCompile(`[\s\v\p{Z}\x{feff}/\\]+`)
	forbiddenInFileName = regexp.MustCompile(`[:*?"<>|]`)
	repeatedHyphens     = regexp.MustCompile(`-{2,}`)
)

func laneFolderName(laneName string) string {
	hyphenated := folderNameBreaks.ReplaceAllString(trimSpace(laneName), "-")
	withoutForbidden := forbiddenInFileName.ReplaceAllString(hyphenated, "")
	collapsed := repeatedHyphens.ReplaceAllString(withoutForbidden, "-")
	folderName := strings.TrimRight(strings.TrimLeft(collapsed, ".-"), "-")
	if folderName == "" {
		return "lane"
	}
	return folderName
}

func requireFreePromptFolder(laneName string, lanes []Row) error {
	folderName := laneFolderName(laneName)
	for _, lane := range lanes {
		if laneFolderName(textOf(lane["name"])) == folderName {
			return Refuse(ErrGuardFailed, "Another lane on this board already uses the \"%s\" prompt folder.", folderName)
		}
	}
	return nil
}
