package adapter

import "context"

const (
	releaseLaneID  = "in-dev"
	releasedLaneID = "in-production"
)

func (adapter *Adapter) ReleaseTickets(ctx context.Context, body Object) ([]Object, error) {
	projectPath, fields, err := splitProject(body)
	if err != nil {
		return nil, err
	}
	if err := requireOnly(fields, "ticketIds", "version"); err != nil {
		return nil, err
	}
	ticketIDs, err := requiredTextList(fields, "ticketIds")
	if err != nil {
		return nil, err
	}
	versionInput, err := requiredString(fields, "version")
	if err != nil {
		return nil, err
	}
	version, err := normalizeVersion(versionInput)
	if err != nil {
		return nil, err
	}
	released := []Object{}
	err = adapter.changeBoard(ctx, projectPath, func(board board) error {
		releasedAt := timestamp()
		unmovedCount := 0
		for _, ticketID := range ticketIDs {
			ticket, err := board.tx.LockTicket(ctx, ticketID)
			if err != nil {
				return err
			}
			laneID := textOf(ticket["lane_id"])
			if ticket["project_path"] != projectPath || baseLaneID(laneID) != releaseLaneID {
				unmovedCount++
				continue
			}
			changes := Row{"version": version, "updated_at": releasedAt}
			landInLane(ticket, changes, siblingLaneID(laneID, releasedLaneID))
			if err := board.tx.Update(ctx, "tickets", Row{"id": ticketID}, changes); err != nil {
				return err
			}
			landed, err := board.tx.ReadTicket(ctx, ticketID, columnsOf(ticketFields))
			if err != nil {
				return err
			}
			released = append(released, ticketFrom(landed))
		}
		if unmovedCount > 0 {
			return Refuse(ErrGuardFailed, "%d of %d tickets left the lane during the release. None were moved.", unmovedCount, len(ticketIDs))
		}
		return nil
	})
	return released, err
}
