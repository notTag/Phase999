package adapter

import (
	"encoding/json"
	"maps"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode"
)

const (
	appendDescriptionAction = "appendDescription"
	checklistAction         = "checklistChange"
	pullRequestAction       = "pullRequest"
	nextLaneAction          = "nextLane"
	fromGuard               = "from"
)

var fieldsWrittenByAction = map[string][]string{
	appendDescriptionAction: {"description"},
	checklistAction:         {"checklist"},
	pullRequestAction:       {"pullRequestUrl", "pullRequestState", "pullRequestMergedAt"},
	nextLaneAction:          {"moveToLaneId", "nextLaneRules"},
}

var fieldsSetByMove = []string{"laneId", "moveToLaneId", "readyLaneId", nextLaneAction}

var webURL = regexp.MustCompile(`^https?://`)

type ticketEdit struct {
	columns         Row
	addedText       string
	checklistChange *checklistChange
	pullRequest     *pullRequest
	nextLane        *nextLane
}

type checklistChange struct {
	addedText string
	positions []int
	done      bool
}

type pullRequest struct {
	url   string
	state string
}

type nextLane struct {
	id any
}

func timestamp() string {
	return time.Now().UTC().Format("2006-01-02T15:04:05.000Z")
}

func ticketEditFrom(body Object) (ticketEdit, error) {
	edit := ticketEdit{}
	if len(body) == 0 {
		return edit, Refuse(ErrInvalid, "Nothing to update.")
	}
	if err := requireEditableFields(body); err != nil {
		return edit, err
	}
	plainFields := maps.Clone(body)
	for action := range fieldsWrittenByAction {
		value, isPresent := body[action]
		if !isPresent {
			continue
		}
		delete(plainFields, action)
		if err := edit.addAction(action, value); err != nil {
			return edit, err
		}
	}
	columns, err := ticketColumnsFrom(plainFields)
	edit.columns = columns
	return edit, err
}

func requireEditableFields(body Object) error {
	for _, name := range readOnlyTicketFields {
		if _, isPresent := body[name]; isPresent {
			return Refuse(ErrInvalid, "%s can't be edited. Valid fields: %s", name, strings.Join(editNames(), ", "))
		}
	}
	if err := RequireKnownFields(slices.Collect(maps.Keys(body)), editNames()); err != nil {
		return err
	}
	for action, writtenFields := range fieldsWrittenByAction {
		if _, isPresent := body[action]; !isPresent {
			continue
		}
		for _, name := range writtenFields {
			if _, isAlsoPlain := body[name]; isAlsoPlain {
				return Refuse(ErrInvalid, "Send %s or %s, not both.", action, name)
			}
		}
	}
	return nil
}

func editNames() []string {
	actions := slices.Sorted(maps.Keys(fieldsWrittenByAction))
	return append(editableTicketFieldNames(), actions...)
}

func ticketColumnsFrom(fields Object) (Row, error) {
	columns := Row{}
	for name, value := range fields {
		field, _ := ticketFieldNamed(name)
		stored, err := field.store(value)
		if err != nil {
			return nil, invalidField(name, err)
		}
		columns[field.column] = stored
	}
	return columns, nil
}

func invalidField(name string, err error) error {
	if _, isRefusal := err.(*Refusal); isRefusal {
		return err
	}
	return Refuse(ErrInvalid, "%s %v", name, err)
}

func (edit *ticketEdit) addAction(action string, value json.RawMessage) error {
	switch action {
	case appendDescriptionAction:
		text, err := storeRequiredText(value)
		if err != nil {
			return invalidField(action, err)
		}
		edit.addedText = text.(string)
	case checklistAction:
		change, err := checklistChangeFrom(value)
		edit.checklistChange = change
		return err
	case pullRequestAction:
		pullRequest, err := pullRequestFrom(value)
		edit.pullRequest = pullRequest
		return err
	case nextLaneAction:
		laneID, err := optionalText.store(value)
		if err != nil {
			return invalidField(action, err)
		}
		edit.nextLane = &nextLane{id: laneID}
	}
	return nil
}

func checklistChangeFrom(value json.RawMessage) (*checklistChange, error) {
	errOneChange := Refuse(ErrInvalid, "%s takes one of add, done or undone.", checklistAction)
	body, isObject := decode[Object](value)
	if !isObject || len(body) != 1 {
		return nil, errOneChange
	}
	if addition, isAddition := body["add"]; isAddition {
		text, err := storeFilledText(addition)
		if err != nil {
			return nil, invalidField(checklistAction+".add", err)
		}
		return &checklistChange{addedText: text.(string)}, nil
	}
	donePositions, isDone := body["done"]
	undonePositions, isUndone := body["undone"]
	if !isDone && !isUndone {
		return nil, errOneChange
	}
	sentPositions := donePositions
	if isUndone {
		sentPositions = undonePositions
	}
	positions, valid := decode[[]int](sentPositions)
	if !valid || len(positions) == 0 {
		return nil, Refuse(ErrInvalid, "Checklist positions must be a list of whole numbers, starting at 1.")
	}
	return &checklistChange{positions: positions, done: isDone}, nil
}

func pullRequestFrom(value json.RawMessage) (*pullRequest, error) {
	body, isObject := decode[Object](value)
	if !isObject {
		return nil, Refuse(ErrInvalid, "%s must be an object with a url and an optional state.", pullRequestAction)
	}
	if err := RequireKnownFields(slices.Collect(maps.Keys(body)), []string{"url", "state"}); err != nil {
		return nil, err
	}
	url, _ := decode[string](body["url"])
	if !webURL.MatchString(url) {
		return nil, Refuse(ErrInvalid, "Not an http(s) URL: %q", url)
	}
	sentState, hasState := body["state"]
	if !hasState || isNull(sentState) {
		return &pullRequest{url: url}, nil
	}
	state, err := storePullRequestState(sentState)
	if err != nil {
		return nil, Refuse(ErrInvalid, "Unknown state %s. Valid states: %s", sentState, strings.Join(PullRequestStates, ", "))
	}
	return &pullRequest{url: url, state: state.(string)}, nil
}

func (edit ticketEdit) changesTo(current Row) (Row, error) {
	changes := maps.Clone(edit.columns)
	if strings.TrimSpace(edit.addedText) != "" {
		changes["description"] = appendedDescription(current["description"].(string), edit.addedText)
	}
	if edit.checklistChange != nil {
		changedChecklist, err := edit.checklistChange.applyTo(current)
		if err != nil {
			return nil, err
		}
		changes["checklist_json"] = changedChecklist
	}
	if edit.pullRequest != nil {
		maps.Copy(changes, edit.pullRequest.changesTo(current))
	}
	if edit.nextLane != nil {
		changes["move_to_lane_id"] = edit.nextLane.id
		clearUnconditionalNextLane(current, changes)
	}
	if _, isSent := changes["updated_at"]; !isSent {
		changes["updated_at"] = timestamp()
	}
	return changes, nil
}

func appendedDescription(currentDescription, addedText string) string {
	trimmed := strings.TrimRightFunc(currentDescription, unicode.IsSpace)
	if trimmed == "" {
		return addedText
	}
	return trimmed + "\n\n" + addedText
}

func (change checklistChange) applyTo(current Row) (string, error) {
	storedChecklist := current["checklist_json"]
	items, isList := decode[[]json.RawMessage](readJSON(storedChecklist))
	isMalformed := !isList && storedChecklist != nil && storedChecklist != "" && storedChecklist != "null"
	if isMalformed {
		return "", Refuse(ErrInvalid, "Ticket #%d has a checklist that can't be read. Replace the whole checklist instead.", current["number"])
	}
	if change.addedText != "" {
		added := Object{"text": encodeJSON(change.addedText), "done": encodeJSON(false)}
		items = append(items, encodeJSON(added))
	}
	for _, position := range change.positions {
		if position < 1 || position > len(items) {
			return "", Refuse(ErrInvalid, "Ticket #%d has no checklist item %d. It has %d.", current["number"], position, len(items))
		}
		item, isObject := decode[Object](items[position-1])
		if !isObject {
			return "", Refuse(ErrInvalid, "Checklist item %d can't be read. Replace the whole checklist instead.", position)
		}
		item["done"] = encodeJSON(change.done)
		items[position-1] = encodeJSON(item)
	}
	return string(encodeJSON(items)), nil
}

func (pullRequest pullRequest) changesTo(current Row) Row {
	var knownState, knownMergedAt any
	if current["pull_request_url"] == pullRequest.url {
		knownState = current["pull_request_state"]
		knownMergedAt = current["pull_request_merged_at"]
	}
	changes := Row{
		"pull_request_url":       pullRequest.url,
		"pull_request_state":     knownState,
		"pull_request_merged_at": nil,
	}
	if pullRequest.state != "" {
		changes["pull_request_state"] = pullRequest.state
	}
	if changes["pull_request_state"] == "merged" {
		changes["pull_request_merged_at"] = knownMergedAt
		if knownMergedAt == nil {
			changes["pull_request_merged_at"] = timestamp()
		}
	}
	return changes
}

func clearUnconditionalNextLane(ticket, changes Row) {
	if hasUnconditionalNextLane(ticket["next_lane_rules_json"]) {
		changes["next_lane_rules_json"] = nil
	}
}

func landInLane(current, changes Row, laneID string) {
	patched := maps.Clone(current)
	maps.Copy(patched, changes)
	changes["lane_id"] = laneID
	changes["move_to_lane_id"] = nil
	changes["ready_lane_id"] = nil
	clearUnconditionalNextLane(patched, changes)
}
