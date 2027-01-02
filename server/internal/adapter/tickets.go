package adapter

import (
	"cmp"
	"context"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"maps"
	"regexp"
	"slices"
	"strings"
)

type TicketQuery struct {
	Project   string
	Number    int64
	Numbers   []int64
	Lane      string
	WatchLane string
	Search    string
	Fields    []string
	Limit     int
}

type MovedTicket struct {
	Ticket     Object `json:"ticket"`
	FromLaneID string `json:"fromLaneId"`
}

type VersionChange struct {
	Number int64  `json:"number"`
	Title  string `json:"title"`
	From   any    `json:"from"`
	To     string `json:"to"`
}

var ticketID = regexp.MustCompile(`^[A-Za-z0-9_-]+$`)

func (adapter *Adapter) requireProject(ctx context.Context, projectPath string) error {
	exists, err := adapter.gateway.HasProject(ctx, projectPath)
	if err != nil {
		return err
	}
	if !exists {
		return noProject(projectPath)
	}
	return nil
}

func noProject(projectPath string) error {
	return Refuse(ErrNotFound, "Project %s does not exist.", projectPath)
}

func noTicket(id string) error {
	return Refuse(ErrNotFound, "Ticket %s does not exist.", id)
}

func noLane(laneID string) error {
	return Refuse(ErrInvalid, "Lane %s does not exist.", laneID)
}

func (adapter *Adapter) ListLanes(ctx context.Context, projectPath, laneID string) ([]Object, error) {
	if err := adapter.requireProject(ctx, projectPath); err != nil {
		return nil, err
	}
	rows, err := adapter.gateway.ListLanes(ctx, projectPath, columnsOf(laneFields))
	if err != nil {
		return nil, err
	}
	lanes := []Object{}
	for _, row := range rows {
		if laneID == "" || row["id"] == laneID {
			lanes = append(lanes, objectFrom(laneFields, row))
		}
	}
	return lanes, nil
}

func (adapter *Adapter) ListTickets(ctx context.Context, query TicketQuery) ([]Object, error) {
	columns, err := columnsForTicketFields(query.Fields)
	if err != nil {
		return nil, err
	}
	if err := adapter.requireProject(ctx, query.Project); err != nil {
		return nil, err
	}
	databaseQuery := query
	if query.WatchLane != "" {
		columns = append(columns, "number", "lane_id", "agent_run_json")
		databaseQuery.Limit = 0
	}
	slices.Sort(columns)
	rows, err := adapter.gateway.ListTickets(ctx, databaseQuery, slices.Compact(columns))
	if err != nil {
		return nil, err
	}
	if query.WatchLane != "" {
		rows = slices.DeleteFunc(rows, func(row Row) bool { return !isWatched(row, query) })
	}
	if query.Limit > 0 && len(rows) > query.Limit {
		rows = rows[:query.Limit]
	}
	tickets := make([]Object, 0, len(rows))
	for _, row := range rows {
		tickets = append(tickets, selectedTicketFields(row, query.Fields))
	}
	return tickets, nil
}

func isWatched(row Row, query TicketQuery) bool {
	if slices.Contains(query.Numbers, row["number"].(int64)) {
		return true
	}
	runLaneID, _ := decode[string](ticketValue(row, agentRunPrefix+"laneId"))
	return row["lane_id"] == query.WatchLane && runLaneID == query.WatchLane
}

func (adapter *Adapter) Ticket(ctx context.Context, id string) (Object, error) {
	row, err := adapter.gateway.ReadTicket(ctx, id, columnsOf(ticketFields))
	if err != nil {
		return nil, err
	}
	if row == nil {
		return nil, noTicket(id)
	}
	return ticketFrom(row), nil
}

func (adapter *Adapter) DeleteTicket(ctx context.Context, id string) error {
	return adapter.gateway.InTransaction(ctx, func(tx Transaction) error {
		ticket, err := tx.LockTicket(ctx, id)
		if err != nil || ticket == nil {
			return err
		}
		return boardIn(tx, textOf(ticket["project_path"])).trashTicket(ctx, ticket)
	})
}

func (adapter *Adapter) CreateTicket(ctx context.Context, body Object) (Object, error) {
	projectPath, err := requiredString(body, "project")
	if err != nil {
		return nil, err
	}
	values, err := newTicketValues(body)
	if err != nil {
		return nil, err
	}
	values["project_path"] = projectPath
	id := values["id"].(string)
	laneID := values["lane_id"].(string)

	var created Row
	err = adapter.gateway.InTransaction(ctx, func(tx Transaction) error {
		projectExists, err := tx.LockProject(ctx, projectPath)
		if err != nil {
			return err
		}
		if !projectExists {
			return noProject(projectPath)
		}
		lane, err := laneOnBoard(ctx, tx, projectPath, laneID)
		if err != nil {
			return err
		}
		if _, isSent := values["full_auto"]; !isSent {
			values["full_auto"] = cmp.Or(lane["full_auto"], any(int64(0)))
		}
		existing, err := tx.LockTicket(ctx, id)
		if err != nil {
			return err
		}
		if existing != nil {
			return Refuse(ErrGuardFailed, "Ticket %s already exists.", id)
		}
		isInTrash, err := isTrashed(ctx, tx, id)
		if err != nil {
			return err
		}
		if isInTrash {
			return Refuse(ErrGuardFailed, "Ticket %s is in the trash.", id)
		}
		clearNextStepsInNoWorkflow(Row{}, values)
		values["number"], err = tx.NextTicketNumber(ctx, projectPath)
		if err != nil {
			return err
		}
		if err := requireAllowedWait(ctx, tx, projectPath, Row{}, values); err != nil {
			return err
		}
		if err := ensureAssignee(ctx, tx, values); err != nil {
			return err
		}
		if err := tx.Insert(ctx, "tickets", values); err != nil {
			return err
		}
		created, err = tx.ReadTicket(ctx, id, columnsOf(ticketFields))
		return err
	})
	if err != nil {
		return nil, err
	}
	return ticketFrom(created), nil
}

func newTicketValues(body Object) (Row, error) {
	fields := maps.Clone(body)
	delete(fields, "project")
	if _, isSent := fields["number"]; isSent {
		return nil, Refuse(ErrInvalid, "Leave out number: the server picks it.")
	}
	validNames := append([]string{"project", "id", "createdAt"}, editableTicketFieldNames()...)
	if err := RequireKnownFields(slices.Collect(maps.Keys(fields)), validNames); err != nil {
		return nil, err
	}
	if _, isSent := fields["title"]; !isSent {
		return nil, Refuse(ErrInvalid, "title is required.")
	}
	sentValues, err := sentColumns(ticketFields, fields)
	if err != nil {
		return nil, err
	}
	now := timestamp()
	values := Row{
		"id":          newID(),
		"lane_id":     UnassignedLaneID,
		"description": "",
		"created_at":  now,
		"updated_at":  now,
	}
	maps.Copy(values, sentValues)
	if !ticketID.MatchString(values["id"].(string)) {
		return nil, Refuse(ErrInvalid, "id can hold only letters, digits, - and _.")
	}
	return values, nil
}

func newID() string {
	var random [16]byte
	rand.Read(random[:])
	random[6] = random[6]&0x0f | 0x40
	random[8] = random[8]&0x3f | 0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", random[0:4], random[4:6], random[6:8], random[8:10], random[10:16])
}

func laneOnBoard(ctx context.Context, tx Transaction, projectPath, laneID string) (Row, error) {
	lane, err := tx.LockLane(ctx, projectPath, laneID)
	if err != nil {
		return nil, err
	}
	isBuiltIn := laneID == UnassignedLaneID || laneID == NoWorkflowLaneID
	if lane == nil && !isBuiltIn {
		return nil, noLane(laneID)
	}
	return lane, nil
}

func ensureAssignee(ctx context.Context, tx Transaction, values Row) error {
	assigneeID, isAssigned := values["assignee_id"].(string)
	if !isAssigned {
		return nil
	}
	return tx.EnsureUser(ctx, assigneeID)
}

func requireLane(ticket Row, expectedLaneID string) error {
	if expectedLaneID == "" || ticket["lane_id"] == expectedLaneID {
		return nil
	}
	return Refuse(ErrGuardFailed, "Ticket #%d is in lane %q, not %q. Nothing was changed.",
		ticket["number"], ticket["lane_id"], expectedLaneID)
}

func requiredString(body Object, name string) (string, error) {
	text, err := storeFilledText(body[name])
	if err != nil {
		return "", invalidField(name, err)
	}
	return text.(string), nil
}

func optionalString(body Object, name string) (string, error) {
	value, isPresent := body[name]
	if !isPresent || isNull(value) {
		return "", nil
	}
	return requiredString(body, name)
}

type ticketChange func(tx Transaction, current Row) (changes Row, err error)

func (adapter *Adapter) changeTicket(ctx context.Context, id string, change ticketChange) (Object, error) {
	var changed Row
	err := adapter.gateway.InTransaction(ctx, func(tx Transaction) error {
		current, err := tx.LockTicket(ctx, id)
		if err != nil {
			return err
		}
		if current == nil {
			return noTicket(id)
		}
		changes, err := change(tx, current)
		if err != nil {
			return err
		}
		if err := requireAllowedNextSteps(current, changes); err != nil {
			return err
		}
		clearNextStepsInNoWorkflow(current, changes)
		clearRefusalOnNewRequest(changes)
		if err := requireAllowedWait(ctx, tx, current["project_path"].(string), current, changes); err != nil {
			return err
		}
		if err := ensureAssignee(ctx, tx, changes); err != nil {
			return err
		}
		if err := tx.Update(ctx, "tickets", Row{"id": id}, changes); err != nil {
			return err
		}
		changed, err = tx.ReadTicket(ctx, id, columnsOf(ticketFields))
		return err
	})
	if err != nil {
		return nil, err
	}
	return ticketFrom(changed), nil
}

func (adapter *Adapter) EditTicket(ctx context.Context, id string, body Object) (Object, error) {
	expectedLaneID, err := optionalString(body, fromGuard)
	if err != nil {
		return nil, err
	}
	editBody := maps.Clone(body)
	delete(editBody, fromGuard)
	expectedNumbers, guardsWait, err := takeWaitsForGuard(editBody)
	if err != nil {
		return nil, err
	}
	expectedRequestID, guardsRequest, err := takeStartRequestGuard(editBody)
	if err != nil {
		return nil, err
	}
	edit, err := ticketEditFrom(editBody)
	if err != nil {
		return nil, err
	}
	return adapter.changeTicket(ctx, id, func(tx Transaction, current Row) (Row, error) {
		if err := requireLane(current, expectedLaneID); err != nil {
			return nil, err
		}
		if guardsWait {
			if err := requireAwaited(current, expectedNumbers); err != nil {
				return nil, err
			}
		}
		if guardsRequest {
			if err := requireWaitingRequest(current, expectedRequestID); err != nil {
				return nil, err
			}
		}
		if edit.nextLane != nil && edit.nextLane.id != nil {
			projectPath := current["project_path"].(string)
			if _, err := laneOnBoard(ctx, tx, projectPath, edit.nextLane.id.(string)); err != nil {
				return nil, err
			}
		}
		return edit.changesTo(current)
	})
}

func (adapter *Adapter) SetNextLane(ctx context.Context, id string, body Object) (Object, error) {
	if err := RequireKnownFields(slices.Collect(maps.Keys(body)), []string{nextLaneAction, fromGuard}); err != nil {
		return nil, err
	}
	if _, isSent := body[nextLaneAction]; !isSent {
		return nil, Refuse(ErrInvalid, "nextLane is required. Send null to clear it.")
	}
	return adapter.EditTicket(ctx, id, body)
}

func (adapter *Adapter) MoveTicket(ctx context.Context, id string, body Object) (MovedTicket, error) {
	if err := RequireKnownFields(slices.Collect(maps.Keys(body)), []string{"to", fromGuard, "edit"}); err != nil {
		return MovedTicket{}, err
	}
	toLaneID, err := requiredString(body, "to")
	if err != nil {
		return MovedTicket{}, err
	}
	expectedLaneID, err := optionalString(body, fromGuard)
	if err != nil {
		return MovedTicket{}, err
	}
	edit, err := editForMove(body["edit"])
	if err != nil {
		return MovedTicket{}, err
	}
	var fromLaneID string
	ticket, err := adapter.changeTicket(ctx, id, func(tx Transaction, current Row) (Row, error) {
		fromLaneID = current["lane_id"].(string)
		if err := requireLane(current, expectedLaneID); err != nil {
			return nil, err
		}
		if fromLaneID == toLaneID {
			return nil, Refuse(ErrGuardFailed, "Ticket #%d is already in lane %q. Nothing was changed.", current["number"], toLaneID)
		}
		if _, err := laneOnBoard(ctx, tx, current["project_path"].(string), toLaneID); err != nil {
			return nil, err
		}
		changes, err := edit.changesTo(current)
		if err != nil {
			return nil, err
		}
		if toLaneID == NoWorkflowLaneID {
			if err := refuseNextSteps(current, changes); err != nil {
				return nil, err
			}
		}
		landInLane(current, changes, toLaneID)
		return changes, nil
	})
	return MovedTicket{Ticket: ticket, FromLaneID: fromLaneID}, err
}

func editForMove(value json.RawMessage) (ticketEdit, error) {
	if len(value) == 0 || isNull(value) {
		return ticketEdit{columns: Row{}}, nil
	}
	body, isObject := decode[Object](value)
	if !isObject {
		return ticketEdit{}, Refuse(ErrInvalid, "edit must be an object.")
	}
	if len(body) == 0 {
		return ticketEdit{columns: Row{}}, nil
	}
	for _, name := range fieldsSetByMove {
		if _, isPresent := body[name]; isPresent {
			return ticketEdit{}, Refuse(ErrInvalid, "%s can't be sent with a move: the move sets or clears it.", name)
		}
	}
	return ticketEditFrom(body)
}

func (adapter *Adapter) SetVersion(ctx context.Context, body Object) ([]VersionChange, error) {
	if err := RequireKnownFields(slices.Collect(maps.Keys(body)), []string{"project", "version", "numbers"}); err != nil {
		return nil, err
	}
	projectPath, err := requiredString(body, "project")
	if err != nil {
		return nil, err
	}
	versionInput, err := requiredString(body, "version")
	if err != nil {
		return nil, err
	}
	version, err := normalizeVersion(versionInput)
	if err != nil {
		return nil, err
	}
	sentNumbers, valid := decode[[]int64](body["numbers"])
	if !valid || len(sentNumbers) == 0 || slices.Min(sentNumbers) < 1 {
		return nil, Refuse(ErrInvalid, "numbers must be a list of ticket numbers.")
	}
	if err := adapter.requireProject(ctx, projectPath); err != nil {
		return nil, err
	}
	numbers := withoutRepeats(sentNumbers)
	changeByNumber := map[int64]VersionChange{}
	err = adapter.gateway.InTransaction(ctx, func(tx Transaction) error {
		rows, err := tx.LockTickets(ctx, projectPath, numbers)
		if err != nil {
			return err
		}
		updatedAt := timestamp()
		for _, row := range rows {
			number := row["number"].(int64)
			changeByNumber[number] = VersionChange{Number: number, Title: row["title"].(string), From: row["version"], To: version}
		}
		if err := requireEveryNumber(numbers, changeByNumber, projectPath); err != nil {
			return err
		}
		for _, row := range rows {
			changes := Row{"version": version, "updated_at": updatedAt}
			if err := tx.Update(ctx, "tickets", Row{"id": row["id"]}, changes); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	changes := make([]VersionChange, 0, len(numbers))
	for _, number := range numbers {
		changes = append(changes, changeByNumber[number])
	}
	return changes, nil
}

func withoutRepeats(numbers []int64) []int64 {
	var uniqueNumbers []int64
	for _, number := range numbers {
		if !slices.Contains(uniqueNumbers, number) {
			uniqueNumbers = append(uniqueNumbers, number)
		}
	}
	return uniqueNumbers
}

func requireEveryNumber(numbers []int64, changeByNumber map[int64]VersionChange, projectPath string) error {
	var missingNumbers []string
	for _, number := range numbers {
		if _, isFound := changeByNumber[number]; !isFound {
			missingNumbers = append(missingNumbers, fmt.Sprintf("#%d", number))
		}
	}
	if len(missingNumbers) == 0 {
		return nil
	}
	return Refuse(ErrNotFound, "No tickets %s in project %s. Nothing was changed.", strings.Join(missingNumbers, ", "), projectPath)
}
