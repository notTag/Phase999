package adapter

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
)

const (
	defaultHoldLaneID = "in-development"
	waitsForGuard     = "fromWaitsFor"
)

var waitColumns = []string{"waits_for_json", "hold_lane_id"}

var errNeedsTicketNumbers = errors.New("must be a list of ticket numbers")

func ticketNumbersFrom(value json.RawMessage) ([]int64, bool) {
	numbers, isList := decode[[]int64](value)
	hasInvalidNumber := slices.ContainsFunc(numbers, func(number int64) bool { return number < 1 || number > maxSafeInteger })
	return numbers, isList && !hasInvalidNumber
}

func readTicketNumbers(stored any) json.RawMessage {
	numbers, valid := ticketNumbersFrom(readJSON(stored))
	if !valid || len(numbers) == 0 {
		return nil
	}
	return encodeJSON(numbers)
}

func storeTicketNumbers(value json.RawMessage) (any, error) {
	numbers, valid := ticketNumbersFrom(value)
	if !valid {
		return nil, errNeedsTicketNumbers
	}
	if len(numbers) == 0 {
		return nil, nil
	}
	return string(encodeJSON(numbers)), nil
}

func awaitedNumbers(ticket Row) []int64 {
	numbers, _ := ticketNumbersFrom(readTicketNumbers(ticket["waits_for_json"]))
	return numbers
}

func takeWaitsForGuard(body Object) (awaited []int64, isSent bool, err error) {
	sentGuard, isSent := body[waitsForGuard]
	if !isSent {
		return nil, false, nil
	}
	delete(body, waitsForGuard)
	awaited, valid := ticketNumbersFrom(sentGuard)
	if !valid {
		return nil, true, invalidField(waitsForGuard, errNeedsTicketNumbers)
	}
	return awaited, true, nil
}

func requireAwaited(ticket Row, expectedNumbers []int64) error {
	if slices.Equal(awaitedNumbers(ticket), expectedNumbers) {
		return nil
	}
	return Refuse(ErrGuardFailed, "What ticket #%d waits for has changed. Nothing was changed.", ticket["number"])
}

func changesWait(changes Row) bool {
	return slices.ContainsFunc(waitColumns, func(column string) bool {
		_, isSent := changes[column]
		return isSent
	})
}

func requireAllowedWait(ctx context.Context, tx Transaction, projectPath string, current, changes Row) error {
	if !changesWait(changes) {
		return nil
	}
	next := withColumns(current, changes)
	currentNumbers, nextNumbers := awaitedNumbers(current), awaitedNumbers(next)
	addedNumbers := slices.DeleteFunc(slices.Clone(nextNumbers), func(number int64) bool {
		return slices.Contains(currentNumbers, number)
	})
	if len(addedNumbers) > 0 {
		if _, err := tx.LockProject(ctx, projectPath); err != nil {
			return err
		}
		if err := requireNoLoop(ctx, tx, projectPath, next["number"].(int64), addedNumbers); err != nil {
			return err
		}
	}
	return requireHoldLane(ctx, tx, projectPath, current, next, len(addedNumbers) > 0)
}

func requireNoLoop(ctx context.Context, tx Transaction, projectPath string, ticketNumber int64, addedNumbers []int64) error {
	rows, err := tx.Rows(ctx, Selection{
		Table:   "tickets",
		Columns: []string{"number", "waits_for_json"},
		Match:   Row{"project_path": projectPath},
	})
	if err != nil {
		return err
	}
	waitsByNumber := map[int64][]int64{}
	for _, row := range rows {
		waitsByNumber[row["number"].(int64)] = awaitedNumbers(row)
	}
	for _, number := range addedNumbers {
		if number == ticketNumber {
			return Refuse(ErrInvalid, "A ticket can't wait for itself.")
		}
		if _, isOnBoard := waitsByNumber[number]; !isOnBoard {
			return Refuse(ErrInvalid, "No ticket #%d in project %s", number, projectPath)
		}
		if chain := waitChain(waitsByNumber, number, ticketNumber, map[int64]bool{}); chain != nil {
			return loopRefusal(append([]int64{ticketNumber}, chain...))
		}
	}
	return nil
}

func waitChain(waitsByNumber map[int64][]int64, from, to int64, visited map[int64]bool) []int64 {
	if from == to {
		return []int64{from}
	}
	if visited[from] {
		return nil
	}
	visited[from] = true
	for _, awaited := range waitsByNumber[from] {
		if restOfChain := waitChain(waitsByNumber, awaited, to, visited); restOfChain != nil {
			return append([]int64{from}, restOfChain...)
		}
	}
	return nil
}

func loopRefusal(chain []int64) error {
	links := make([]string, 0, len(chain))
	for index, awaited := range chain[1:] {
		links = append(links, fmt.Sprintf("#%d waits for #%d", chain[index], awaited))
	}
	return Refuse(ErrInvalid, "That makes a loop: %s. Clear one of those waits first.", strings.Join(links, ", "))
}

func requireHoldLane(ctx context.Context, tx Transaction, projectPath string, current, next Row, addsNumbers bool) error {
	pickedLaneID, previousLaneID := optionalTextOf(next["hold_lane_id"]), optionalTextOf(current["hold_lane_id"])
	isPickChanged := pickedLaneID != previousLaneID
	if !isPickChanged && !addsNumbers {
		return nil
	}
	isOnBoard := func(laneID string) (bool, error) {
		if laneID == "" || laneID == UnassignedLaneID {
			return laneID != "", nil
		}
		lane, err := tx.LockLane(ctx, projectPath, laneID)
		return lane != nil, err
	}
	hasPickedLane, err := isOnBoard(pickedLaneID)
	if err != nil {
		return err
	}
	if isPickChanged && pickedLaneID != "" && !hasPickedLane {
		return noLane(pickedLaneID)
	}
	if !addsNumbers || hasPickedLane {
		return nil
	}
	boardLanes, err := tx.Rows(ctx, Selection{Table: "swim_lanes", Columns: []string{"id"}, Match: Row{"project_path": projectPath}})
	if err != nil {
		return err
	}
	hasDefaultLane, err := isOnBoard(laneIDWithBase(laneIDsOf(boardLanes), defaultHoldLaneID))
	if err != nil || hasDefaultLane {
		return err
	}
	return Refuse(ErrInvalid, "This board has no default hold lane. Add --hold-lane <lane>.")
}

func optionalTextOf(value any) string {
	text, _ := value.(string)
	return text
}
