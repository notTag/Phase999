package adapter

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"slices"
)

type stateChanges struct {
	savedProjects   []Row
	deletedProjects []string
	boards          []boardChanges
	paths           []pathChanges
	settings        map[string]string
}

type boardChanges struct {
	projectPath    string
	savedLanes     []Row
	deletedLanes   []string
	savedTickets   []savedTicket
	deletedTickets []string
}

type savedTicket struct {
	id      string
	ticket  Object
	changed []string
}

type pathChanges struct {
	table   string
	kind    string
	added   []string
	removed []string
}

var savedTicketFields = fieldsExcept(ticketFields, storeOwnedTicketFields...)

func (adapter *Adapter) ChangeState(ctx context.Context, user User, body Object) error {
	changes, err := stateChangesFrom(body)
	if err != nil {
		return err
	}
	return adapter.gateway.InExclusiveTransaction(ctx, func(tx Transaction) error {
		return changes.apply(ctx, tx, user)
	})
}

func stateChangesFrom(body Object) (stateChanges, error) {
	pathLists := []struct{ name, table, kind string }{
		{"scanDirectories", "user_paths", scanPathKind},
		{"hiddenPaths", "project_paths", hiddenPathKind},
		{"thirdPartyPaths", "project_paths", thirdPartyPathKind},
	}
	validNames := []string{"projects", "boards", "scanDirectories", "hiddenPaths", "thirdPartyPaths", "settings"}
	if err := requireOnly(body, validNames...); err != nil {
		return stateChanges{}, err
	}
	changes := stateChanges{}
	projects, err := optionalObject(body, "projects", "save", "delete")
	if err != nil {
		return changes, err
	}
	if changes.savedProjects, err = savedProjectsFrom(projects["save"]); err != nil {
		return changes, err
	}
	if changes.deletedProjects, err = optionalTextList(projects, "delete"); err != nil {
		return changes, err
	}
	boards, err := optionalObject(body, "boards")
	if err != nil {
		return changes, err
	}
	for _, projectPath := range slices.Sorted(maps.Keys(boards)) {
		board, err := boardChangesFrom(projectPath, boards)
		if err != nil {
			return changes, err
		}
		changes.boards = append(changes.boards, board)
	}
	for _, list := range pathLists {
		sentList, err := optionalObject(body, list.name, "added", "removed")
		if err != nil {
			return changes, err
		}
		added, err := optionalTextList(sentList, "added")
		if err != nil {
			return changes, err
		}
		removed, err := optionalTextList(sentList, "removed")
		if err != nil {
			return changes, err
		}
		changes.paths = append(changes.paths, pathChanges{table: list.table, kind: list.kind, added: added, removed: removed})
	}
	settings, err := optionalObject(body, "settings")
	if err != nil {
		return changes, err
	}
	changes.settings = map[string]string{}
	for key, sentValue := range settings {
		value, err := storeRequiredText(sentValue)
		if err != nil {
			return changes, invalidField("Setting "+key, err)
		}
		changes.settings[key] = value.(string)
	}
	return changes, nil
}

func optionalObject(body Object, name string, validNames ...string) (Object, error) {
	value, isSent := body[name]
	if !isSent {
		return Object{}, nil
	}
	object, isObject := decode[Object](value)
	if !isObject {
		return nil, Refuse(ErrInvalid, "%s must be an object.", name)
	}
	if len(validNames) == 0 {
		return object, nil
	}
	return object, requireOnly(object, validNames...)
}

func optionalTextList(body Object, name string) ([]string, error) {
	if _, isSent := body[name]; !isSent {
		return nil, nil
	}
	return requiredTextList(body, name)
}

func objectList(value json.RawMessage, name string) ([]Object, error) {
	if value == nil {
		return nil, nil
	}
	entries, isList := decode[[]Object](value)
	if !isList || slices.ContainsFunc(entries, func(entry Object) bool { return entry == nil }) {
		return nil, Refuse(ErrInvalid, "%s must be a list of objects.", name)
	}
	return entries, nil
}

func inRow(name string, err error) error {
	var refusal *Refusal
	if !errors.As(err, &refusal) {
		return err
	}
	return Refuse(ErrInvalid, "%s: %s", name, refusal.Error())
}

func savedProjectsFrom(value json.RawMessage) ([]Row, error) {
	projects, err := objectList(value, "projects.save")
	if err != nil {
		return nil, err
	}
	rows := make([]Row, 0, len(projects))
	for index, project := range projects {
		row, err := everyColumn(projectFields, project)
		if err != nil {
			return nil, inRow(rowName("Project", project["path"], index), err)
		}
		rows = append(rows, row)
	}
	return rows, nil
}

func rowName(kind string, sentID json.RawMessage, index int) string {
	if id, isText := decode[string](sentID); isText && id != "" {
		return kind + " " + id
	}
	return fmt.Sprintf("%s number %d in the list", kind, index+1)
}

func boardChangesFrom(projectPath string, boards Object) (boardChanges, error) {
	changes := boardChanges{projectPath: projectPath}
	inBoard := func(err error) error { return inRow("Board "+projectPath, err) }
	board, err := optionalObject(boards, projectPath, "lanes", "tickets")
	if err != nil {
		return changes, inBoard(err)
	}
	lanes, err := optionalObject(board, "lanes", "save", "delete")
	if err != nil {
		return changes, inBoard(err)
	}
	if changes.savedLanes, err = savedLanesFrom(lanes["save"]); err != nil {
		return changes, inBoard(err)
	}
	if changes.deletedLanes, err = optionalTextList(lanes, "delete"); err != nil {
		return changes, inBoard(err)
	}
	tickets, err := optionalObject(board, "tickets", "save", "delete")
	if err != nil {
		return changes, inBoard(err)
	}
	if changes.savedTickets, err = savedTicketsFrom(tickets["save"]); err != nil {
		return changes, inBoard(err)
	}
	if changes.deletedTickets, err = optionalTextList(tickets, "delete"); err != nil {
		return changes, inBoard(err)
	}
	return changes, nil
}

func savedLanesFrom(value json.RawMessage) ([]Row, error) {
	entries, err := objectList(value, "lanes.save")
	if err != nil {
		return nil, err
	}
	lanes := make([]Row, 0, len(entries))
	for index, entry := range entries {
		sentLane, _ := decode[Object](entry["lane"])
		name := rowName("Lane", sentLane["id"], index)
		if err := requireOnly(entry, "lane", "position"); err != nil {
			return nil, inRow(name, err)
		}
		position, err := storeWholeNumber(entry["position"])
		if err != nil {
			return nil, inRow(name, invalidField("position", err))
		}
		lane, err := newLaneColumns(sentLane)
		if err != nil {
			return nil, inRow(name, err)
		}
		lane["position"] = position
		lanes = append(lanes, lane)
	}
	return lanes, nil
}

func savedTicketsFrom(value json.RawMessage) ([]savedTicket, error) {
	entries, err := objectList(value, "tickets.save")
	if err != nil {
		return nil, err
	}
	tickets := make([]savedTicket, 0, len(entries))
	for index, entry := range entries {
		sentTicket, _ := decode[Object](entry["ticket"])
		name := rowName("Ticket", sentTicket["id"], index)
		if err := requireOnly(entry, "ticket", "changed"); err != nil {
			return nil, inRow(name, err)
		}
		id, err := requiredString(sentTicket, "id")
		if err != nil {
			return nil, inRow(name, err)
		}
		if err := requireOnly(sentTicket, namesOf(ticketFields)...); err != nil {
			return nil, inRow(name, err)
		}
		changed, err := requiredTextList(entry, "changed")
		if err != nil {
			return nil, inRow(name, err)
		}
		if err := RequireKnownFields(changed, namesOf(fieldsExcept(savedTicketFields, "id"))); err != nil {
			return nil, inRow(name, err)
		}
		for _, name := range storeOwnedTicketFields {
			delete(sentTicket, name)
		}
		tickets = append(tickets, savedTicket{id: id, ticket: sentTicket, changed: changed})
	}
	return tickets, nil
}

func (changes stateChanges) apply(ctx context.Context, tx Transaction, user User) error {
	if err := tx.EnsureUser(ctx, user.ID); err != nil {
		return err
	}
	projectPaths := append(textsIn(changes.savedProjects, "path"), changes.deletedProjects...)
	for _, board := range changes.boards {
		projectPaths = append(projectPaths, board.projectPath)
	}
	if _, err := lockProjects(ctx, tx, projectPaths); err != nil {
		return err
	}
	for _, project := range changes.savedProjects {
		if err := saveProject(ctx, tx, user, project); err != nil {
			return inRow("Project "+textOf(project["path"]), err)
		}
	}
	for _, boardChanges := range changes.boards {
		if err := boardChanges.save(ctx, tx); err != nil {
			return inRow("Board "+boardChanges.projectPath, err)
		}
	}
	for _, boardChanges := range changes.boards {
		if err := boardIn(tx, boardChanges.projectPath).trashTickets(ctx, boardChanges.deletedTickets); err != nil {
			return err
		}
	}
	if len(changes.deletedProjects) > 0 {
		deletedProjects, err := visibleProjects(ctx, tx, user, changes.deletedProjects...)
		if err != nil {
			return err
		}
		if err := tx.Delete(ctx, "projects", Row{"path": textsIn(deletedProjects, "path")}); err != nil {
			return err
		}
	}
	for _, paths := range changes.paths {
		if err := paths.save(ctx, tx, user); err != nil {
			return err
		}
	}
	for _, key := range slices.Sorted(maps.Keys(changes.settings)) {
		if err := saveSetting(ctx, tx, user, Setting{Key: key, Value: changes.settings[key]}); err != nil {
			return inRow("Setting "+key, err)
		}
	}
	return nil
}

func saveProject(ctx context.Context, tx Transaction, user User, project Row) error {
	if err := tx.Save(ctx, "projects", []string{"path"}, project); err != nil {
		return err
	}
	membership := Row{"project_path": project["path"], "user_id": user.ID, "joined_at": timestamp()}
	return tx.InsertIfMissing(ctx, "project_members", membership)
}

func (changes boardChanges) save(ctx context.Context, tx Transaction) error {
	board, err := lockBoard(ctx, tx, changes.projectPath)
	if err != nil {
		return err
	}
	if err := changes.saveLanes(ctx, board); err != nil {
		return err
	}
	for _, ticket := range changes.savedTickets {
		if err := board.saveTicket(ctx, ticket); err != nil {
			return inRow("Ticket "+ticket.id, err)
		}
	}
	return nil
}

func (changes boardChanges) saveLanes(ctx context.Context, board board) error {
	if len(changes.savedLanes) == 0 && len(changes.deletedLanes) == 0 {
		return nil
	}
	isLocked, err := board.isActiveLocked(ctx)
	if err != nil || isLocked {
		return err
	}
	for _, lane := range changes.savedLanes {
		if err := board.saveLane(ctx, lane); err != nil {
			return inRow("Lane "+textOf(lane["id"]), err)
		}
	}
	deletedLanes := Row{"project_path": board.projectPath, "id": changes.deletedLanes}
	if err := board.tx.Delete(ctx, "swim_lanes", deletedLanes); err != nil {
		return err
	}
	return board.saveActiveWorkflow(ctx)
}

func (board board) saveTicket(ctx context.Context, saved savedTicket) error {
	current, err := board.tx.LockTicket(ctx, saved.id)
	if err != nil {
		return err
	}
	if current == nil {
		isInTrash, err := isTrashed(ctx, board.tx, saved.id)
		if err != nil || isInTrash {
			return err
		}
		return board.insertTicket(ctx, saved.ticket)
	}
	changedFields := Object{}
	for _, name := range saved.changed {
		changedFields[name] = orNull(saved.ticket[name])
	}
	changes, err := sentColumns(savedTicketFields, changedFields)
	if err != nil {
		return err
	}
	if err := ensureAssignee(ctx, board.tx, changes); err != nil {
		return err
	}
	changes["project_path"] = board.projectPath
	clearNextStepsInNoWorkflow(current, changes)
	return board.tx.Update(ctx, "tickets", Row{"id": saved.id}, changes)
}

func (board board) insertTicket(ctx context.Context, ticket Object) error {
	values, err := everyColumn(savedTicketFields, ticket)
	if err != nil {
		return err
	}
	values["project_path"] = board.projectPath
	if err := ensureAssignee(ctx, board.tx, values); err != nil {
		return err
	}
	if ticket["fullAuto"] == nil {
		lane, err := board.findLane(ctx, textOf(values["lane_id"]))
		if err != nil {
			return err
		}
		values["full_auto"] = flagFrom(isSet(lane["full_auto"]))
	}
	isFree, err := board.isTicketNumberFree(ctx, values["number"])
	if err != nil {
		return err
	}
	if !isFree {
		if values["number"], err = board.tx.NextTicketNumber(ctx, board.projectPath); err != nil {
			return err
		}
	}
	clearNextStepsInNoWorkflow(Row{}, values)
	return board.tx.Insert(ctx, "tickets", values)
}

func (board board) isTicketNumberFree(ctx context.Context, number any) (bool, error) {
	if number == nil {
		return false, nil
	}
	for _, table := range []string{"tickets", "trashed_tickets"} {
		isTaken, err := board.holdsTicketNumber(ctx, table, number)
		if err != nil || isTaken {
			return false, err
		}
	}
	return true, nil
}

func (board board) holdsTicketNumber(ctx context.Context, table string, number any) (bool, error) {
	holder, err := onlyRow(ctx, board, Selection{
		Table:   table,
		Columns: []string{"id"},
		Match:   Row{"project_path": board.projectPath, "number": number},
	})
	return holder != nil, err
}

func (paths pathChanges) save(ctx context.Context, tx Transaction, user User) error {
	pathRow := func(path string) Row {
		row := Row{"kind": paths.kind, "path": path}
		if paths.table == "user_paths" {
			row["user_id"] = user.ID
		}
		return row
	}
	for _, path := range paths.added {
		if err := tx.InsertIfMissing(ctx, paths.table, pathRow(path)); err != nil {
			return inRow("Path "+path, err)
		}
	}
	for _, path := range paths.removed {
		if err := tx.Delete(ctx, paths.table, pathRow(path)); err != nil {
			return err
		}
	}
	return nil
}
