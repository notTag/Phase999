package adapter

import (
	"context"
	"encoding/json"
	"slices"
	"strings"
)

const unassignedLaneName = "No status"

var errUnreadableTrash = Refuse(ErrInvalid, "The trashed ticket can't be read, so it was not restored.")

type RestoredTicket struct {
	Ticket         Object `json:"ticket"`
	GoneLaneName   string `json:"goneLaneName,omitempty"`
	PreviousNumber int64  `json:"previousNumber,omitempty"`
}

type DeletedTrash struct {
	DeletedIDs []string `json:"deletedIds"`
}

var trashFields = []field{
	{"id", "id", requiredText},
	{"number", "number", number},
	{"title", "title", requiredText},
	{"laneId", "lane_id", requiredText},
	{"laneName", "lane_name", requiredText},
	{"deletedAt", "deleted_at", requiredText},
}

func noTrashedTicket(id string) error {
	return Refuse(ErrNotFound, "Ticket %s is not in this project's trash.", id)
}

func (adapter *Adapter) ListTrash(ctx context.Context, projectPath string) ([]Object, error) {
	if err := adapter.requireProject(ctx, projectPath); err != nil {
		return nil, err
	}
	trashedTickets := []Object{}
	err := adapter.gateway.InSnapshot(ctx, func(reader Reader) error {
		rows, err := reader.Rows(ctx, Selection{
			Table:   "trashed_tickets",
			Columns: columnsOf(trashFields),
			Match:   Row{"project_path": projectPath},
			OrderBy: []string{"deleted_at DESC", "number DESC"},
		})
		for _, row := range rows {
			if row["lane_name"] == nil {
				row["lane_name"] = unassignedLaneName
			}
			trashedTickets = append(trashedTickets, objectFrom(trashFields, row))
		}
		return err
	})
	return trashedTickets, err
}

func (adapter *Adapter) DeleteTrashedTickets(ctx context.Context, body Object) (DeletedTrash, error) {
	if err := requireOnly(body, "ids"); err != nil {
		return DeletedTrash{}, err
	}
	ids, err := requiredTextList(body, "ids")
	if err != nil {
		return DeletedTrash{}, err
	}
	deletedIDs := []string{}
	err = adapter.gateway.InTransaction(ctx, func(tx Transaction) error {
		trashedTickets, err := tx.LockTrashedTickets(ctx, ids)
		if err != nil {
			return err
		}
		deletedIDs = append(deletedIDs, textsIn(trashedTickets, "id")...)
		return tx.Delete(ctx, "trashed_tickets", Row{"id": deletedIDs})
	})
	return DeletedTrash{DeletedIDs: deletedIDs}, err
}

func (adapter *Adapter) RestoreTicket(ctx context.Context, id string, body Object) (RestoredTicket, error) {
	if err := requireOnly(body, "project"); err != nil {
		return RestoredTicket{}, err
	}
	projectPath, err := requiredString(body, "project")
	if err != nil {
		return RestoredTicket{}, err
	}
	var restored RestoredTicket
	err = adapter.changeBoard(ctx, projectPath, func(board board) error {
		trashed, err := onlyRow(ctx, board, Selection{Table: "trashed_tickets", Match: Row{"project_path": projectPath, "id": id}})
		if err != nil {
			return err
		}
		if trashed == nil {
			return noTrashedTicket(id)
		}
		restored, err = board.restoreTicket(ctx, trashed)
		return err
	})
	return restored, err
}

func isTrashed(ctx context.Context, tx Transaction, id string) (bool, error) {
	trashed, err := onlyRow(ctx, tx, Selection{Table: "trashed_tickets", Columns: []string{"id"}, Match: Row{"id": id}})
	return trashed != nil, err
}

func (board board) trashTickets(ctx context.Context, ids []string) error {
	for _, id := range ids {
		ticket, err := board.tx.LockTicket(ctx, id)
		if err != nil {
			return err
		}
		if ticket == nil || ticket["project_path"] != board.projectPath {
			continue
		}
		if err := board.trashTicket(ctx, ticket); err != nil {
			return err
		}
	}
	return nil
}

func (board board) trashTicket(ctx context.Context, ticket Row) error {
	laneNames, err := board.laneNames(ctx)
	if err != nil {
		return err
	}
	visits, err := board.Rows(ctx, Selection{
		Table:   "ticket_lane_visits",
		Match:   Row{"ticket_id": ticket["id"]},
		OrderBy: []string{"entered_at", "id"},
	})
	if err != nil {
		return err
	}
	savedVisits := mapRows(visits, func(visit Row) Row { return withoutColumns(visit, "id", "ticket_id") })
	var laneName any
	if name, isKnown := laneNames[textOf(ticket["lane_id"])]; isKnown {
		laneName = name
	}
	trashed := Row{
		"id":               ticket["id"],
		"project_path":     board.projectPath,
		"number":           ticket["number"],
		"title":            ticket["title"],
		"lane_id":          ticket["lane_id"],
		"lane_name":        laneName,
		"deleted_at":       timestamp(),
		"ticket_json":      string(encodeJSON(ticket)),
		"lane_visits_json": lanesJSON(savedVisits),
	}
	if err := board.tx.Save(ctx, "trashed_tickets", []string{"id"}, trashed); err != nil {
		return err
	}
	return board.tx.Delete(ctx, "tickets", Row{"id": ticket["id"]})
}

func (board board) restoreTicket(ctx context.Context, trashed Row) (RestoredTicket, error) {
	savedTicket, err := savedRow(trashed["ticket_json"])
	if err != nil {
		return RestoredTicket{}, err
	}
	savedVisits, err := savedRows(trashed["lane_visits_json"])
	if err != nil {
		return RestoredTicket{}, err
	}
	laneNames, err := board.laneNames(ctx)
	if err != nil {
		return RestoredTicket{}, err
	}
	savedNumber, _ := savedTicket["number"].(int64)
	number, err := board.numberForRestore(ctx, savedNumber)
	if err != nil {
		return RestoredTicket{}, err
	}

	id := textOf(trashed["id"])
	ticket := withColumns(savedTicket, Row{
		"number":           number,
		startRequestColumn: nil,
		startRefusalColumn: nil,
		"restored_at":      timestamp(),
	})
	if err := ensureAssignee(ctx, board.tx, ticket); err != nil {
		return RestoredTicket{}, err
	}
	if err := board.tx.InsertSaved(ctx, "tickets", ticket); err != nil {
		return RestoredTicket{}, err
	}
	if err := board.replaceLaneVisits(ctx, id, savedVisits); err != nil {
		return RestoredTicket{}, err
	}

	restored := RestoredTicket{}
	_, hasLane := laneNames[textOf(savedTicket["lane_id"])]
	if hasLane {
		err = board.closeAsLaneDoes(ctx, savedTicket)
	} else {
		restored.GoneLaneName = textOf(trashed["lane_name"])
		err = board.parkInNoStatus(ctx, id)
	}
	if err != nil {
		return RestoredTicket{}, err
	}
	if number != savedNumber {
		restored.PreviousNumber = savedNumber
		if err := board.tx.Update(ctx, "questions", Row{"ticket_id": id}, Row{"ticket_number": number}); err != nil {
			return RestoredTicket{}, err
		}
	}
	if err := board.tx.Delete(ctx, "trashed_tickets", Row{"id": id}); err != nil {
		return RestoredTicket{}, err
	}
	stored, err := board.tx.ReadTicket(ctx, id, columnsOf(ticketFields))
	if err != nil {
		return RestoredTicket{}, err
	}
	restored.Ticket = ticketFrom(stored)
	return restored, nil
}

func (board board) numberForRestore(ctx context.Context, savedNumber int64) (int64, error) {
	isTaken, err := board.holdsTicketNumber(ctx, "tickets", savedNumber)
	if err != nil || !isTaken {
		return savedNumber, err
	}
	return board.tx.NextTicketNumber(ctx, board.projectPath)
}

func (board board) replaceLaneVisits(ctx context.Context, ticketID string, savedVisits []Row) error {
	if err := board.tx.Delete(ctx, "ticket_lane_visits", Row{"ticket_id": ticketID}); err != nil {
		return err
	}
	for _, visit := range savedVisits {
		if err := board.tx.InsertSaved(ctx, "ticket_lane_visits", withColumns(visit, Row{"ticket_id": ticketID})); err != nil {
			return err
		}
	}
	return nil
}

func (board board) parkInNoStatus(ctx context.Context, ticketID string) error {
	ticketRow := Row{"id": ticketID}
	if err := board.tx.Update(ctx, "tickets", ticketRow, Row{"lane_id": UnassignedLaneID}); err != nil {
		return err
	}
	openVisit, err := onlyRow(ctx, board, Selection{Table: "ticket_lane_visits", Match: Row{"ticket_id": ticketID, "left_at": nil}})
	if err != nil {
		return err
	}
	return board.tx.Update(ctx, "tickets", ticketRow, Row{"restored_at": openVisit["entered_at"]})
}

func (board board) closeAsLaneDoes(ctx context.Context, savedTicket Row) error {
	liveLane, err := board.findLane(ctx, textOf(savedTicket["lane_id"]))
	if err != nil {
		return err
	}
	closedAt := savedTicket["closed_at"]
	if liveLane != nil {
		closedAt = closedAtInLane(liveLane, savedTicket)
	}
	return board.tx.Update(ctx, "tickets", Row{"id": savedTicket["id"]}, Row{"closed_at": closedAt})
}

func closedAtInLane(lane, savedTicket Row) any {
	if !isSet(lane["closes_ticket"]) {
		return nil
	}
	for _, column := range []string{"closed_at", "updated_at"} {
		if savedTicket[column] != nil {
			return savedTicket[column]
		}
	}
	return savedTicket["created_at"]
}

func savedRow(stored any) (Row, error) {
	rows, err := savedRows("[" + textOf(stored) + "]")
	if err == nil && len(rows) != 1 {
		return nil, errUnreadableTrash
	}
	if err != nil {
		return nil, err
	}
	return rows[0], nil
}

func savedRows(stored any) ([]Row, error) {
	text := textOf(stored)
	decoder := json.NewDecoder(strings.NewReader(text))
	decoder.UseNumber()
	var rows []Row
	err := decoder.Decode(&rows)
	isOneList := err == nil && rows != nil && json.Valid([]byte(text))
	if !isOneList || slices.ContainsFunc(rows, isMissing) {
		return nil, errUnreadableTrash
	}
	for _, row := range rows {
		if err := readWholeNumbers(row); err != nil {
			return nil, err
		}
	}
	return rows, nil
}

func readWholeNumbers(row Row) error {
	for column, value := range row {
		savedNumber, isNumber := value.(json.Number)
		if !isNumber {
			continue
		}
		wholeNumber, err := savedNumber.Int64()
		if err != nil {
			return Refuse(ErrInvalid, "The trashed ticket's %s must be a whole number, not %s.", column, savedNumber)
		}
		row[column] = wholeNumber
	}
	return nil
}
