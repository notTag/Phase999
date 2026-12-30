package cli

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"

	"github.com/notTag/Phase999/server/internal/adapter"
)

type edit map[string]any

var updateOptions = []string{
	"title", "description-file", "append-description-file", "branch", "worktree",
	"labels", "images-file", "next-lane", "story-points", "waits-for", "hold-lane", "request-start", "to", "from",
}

var checklistOptions = []string{"add", "done", "undone", "file"}

func listLanes(_ context.Context, board board, options options, _ []string) (any, error) {
	lanes := board.lanes
	if options.has("lane") {
		reference, err := options.required("lane")
		if err != nil {
			return nil, err
		}
		laneID, err := board.laneIDOf(reference)
		if err != nil {
			return nil, err
		}
		lanes = []lane{*board.laneWithID(laneID)}
	}
	if !options.has("fields") {
		return lanes, nil
	}
	names, err := requestedFields(options)
	if err != nil {
		return nil, err
	}
	if err := adapter.RequireKnownFields(names, adapter.LaneFieldNames); err != nil {
		return nil, err
	}
	selected := make([]orderedFields, 0, len(lanes))
	for _, lane := range lanes {
		selected = append(selected, orderedFields{names: names, values: lane.fields})
	}
	return selected, nil
}

func listTickets(ctx context.Context, board board, options options, _ []string) (any, error) {
	filters, err := board.ticketFilters(ctx, options)
	if err != nil {
		return nil, err
	}
	if options.has("fields") {
		names, err := requestedFields(options)
		if err != nil {
			return nil, err
		}
		var tickets []adapter.Object
		if err := board.listTickets(ctx, filters, names, &tickets); err != nil {
			return nil, err
		}
		selected := make([]orderedFields, 0, len(tickets))
		for _, ticket := range tickets {
			selected = append(selected, orderedFields{names: names, values: ticket})
		}
		return selected, nil
	}
	var tickets []ticket
	if err := board.listTickets(ctx, filters, summaryFields, &tickets); err != nil {
		return nil, err
	}
	summaries := make([]summary, 0, len(tickets))
	for _, ticket := range tickets {
		summaries = append(summaries, board.summaryOf(ticket))
	}
	return summaries, nil
}

func (board board) ticketFilters(ctx context.Context, options options) (url.Values, error) {
	filters := url.Values{}
	for optionName, parameter := range map[string]string{"lane": "lane", "watch-lane": "watchLane"} {
		if !options.has(optionName) {
			continue
		}
		reference, err := options.required(optionName)
		if err != nil {
			return nil, err
		}
		laneID, err := board.laneIDWithTickets(ctx, reference)
		if err != nil {
			return nil, err
		}
		filters.Set(parameter, laneID)
	}
	if options.has("numbers") {
		numbers, err := parseTicketNumbers([]string{options["numbers"]})
		if err != nil {
			return nil, err
		}
		tokens := make([]string, 0, len(numbers))
		for _, number := range numbers {
			tokens = append(tokens, strconv.FormatInt(number, 10))
		}
		filters.Set("numbers", strings.Join(tokens, ","))
	}
	for _, name := range []string{"search", "limit"} {
		if !options.has(name) {
			continue
		}
		if _, err := options.required(name); err != nil {
			return nil, err
		}
		filters.Set(name, options[name])
	}
	return filters, nil
}

func (board board) laneIDWithTickets(ctx context.Context, reference string) (string, error) {
	laneID, errNotOnBoard := board.laneIDOf(reference)
	if errNotOnBoard == nil {
		return laneID, nil
	}
	var ticketsInMissingLane []adapter.Object
	filters := url.Values{"lane": {reference}, "limit": {"1"}}
	if err := board.listTickets(ctx, filters, []string{"id"}, &ticketsInMissingLane); err != nil {
		return "", err
	}
	if len(ticketsInMissingLane) == 0 {
		return "", errNotOnBoard
	}
	return reference, nil
}

func getTicket(ctx context.Context, board board, options options, positionals []string) (any, error) {
	if !options.has("fields") {
		ticket, err := board.findTicket(ctx, firstOf(positionals))
		return board.summaryOf(ticket), err
	}
	names, err := requestedFields(options)
	if err != nil {
		return nil, err
	}
	values, err := board.ticketFields(ctx, firstOf(positionals), names)
	return orderedFields{names: names, values: values}, err
}

func getAgentRun(ctx context.Context, board board, options options, positionals []string) (any, error) {
	fields, err := board.ticketFields(ctx, firstOf(positionals), []string{"number", "agentRun"})
	if err != nil {
		return nil, err
	}
	run := fields["agentRun"]
	if string(run) == "null" {
		return nil, fmt.Errorf("Ticket #%s has no agent run.", fields["number"])
	}
	if !options.has("path") {
		return run, nil
	}
	path, err := options.required("path")
	if err != nil {
		return nil, err
	}
	return valueAtPath(run, path)
}

func valueAtPath(root json.RawMessage, path string) (json.RawMessage, error) {
	value := root
	for _, key := range strings.Split(path, ".") {
		children := childrenOf(value)
		child, exists := children[key]
		if !exists {
			availableKeys := strings.Join(slices.Sorted(maps.Keys(children)), ", ")
			if availableKeys == "" {
				availableKeys = "none"
			}
			return nil, fmt.Errorf("No %q at --path %s. Keys there: %s", key, path, availableKeys)
		}
		value = child
	}
	return value, nil
}

func childrenOf(value json.RawMessage) adapter.Object {
	var children adapter.Object
	if err := json.Unmarshal(value, &children); err == nil {
		return children
	}
	var entries []json.RawMessage
	if err := json.Unmarshal(value, &entries); err != nil {
		return nil
	}
	children = adapter.Object{}
	for index, entry := range entries {
		children[strconv.Itoa(index)] = entry
	}
	return children
}

func createTicket(ctx context.Context, board board, options options, _ []string) (any, error) {
	if len(board.savedLanes) == 0 {
		return nil, fmt.Errorf("Project %s has no saved lanes yet. Add its first ticket in the app.", board.projectPath)
	}
	title, err := options.required("title")
	if err != nil {
		return nil, err
	}
	fields := edit{"project": board.projectPath, "title": title}
	if options.has("lane") {
		if fields["laneId"], err = board.laneIDOf(options["lane"]); err != nil {
			return nil, err
		}
	}
	if options.has("description-file") {
		if fields["description"], err = readTextFile(options["description-file"]); err != nil {
			return nil, err
		}
	}
	if labels := splitList(options["labels"]); len(labels) > 0 {
		fields["labels"] = labels
	}
	if err := board.addWait(ctx, edit(fields), options); err != nil {
		return nil, err
	}
	var created ticket
	if err := board.client.send(ctx, http.MethodPost, "/v1/tickets", fields, &created); err != nil {
		return nil, err
	}
	return board.summaryOf(created), nil
}

func moveTicket(ctx context.Context, board board, options options, positionals []string) (any, error) {
	if _, err := options.required("to"); err != nil {
		return nil, err
	}
	return board.saveEdit(ctx, edit{}, options, positionals)
}

func updateTicket(ctx context.Context, board board, options options, positionals []string) (any, error) {
	if options.has("description-file") && options.has("append-description-file") {
		return nil, errors.New("Pass --description-file or --append-description-file, not both.")
	}
	if options.has("next-lane") && options.has("to") {
		return nil, errors.New("--next-lane cannot be combined with --to: the move clears it.")
	}
	edit, err := board.editFrom(ctx, options)
	if err != nil {
		return nil, err
	}
	if len(edit) == 0 && !options.has("to") {
		return nil, errors.New("Nothing to update.")
	}
	return board.saveEdit(ctx, edit, options, positionals)
}

func (board board) editFrom(ctx context.Context, options options) (edit, error) {
	edit := edit{}
	var err error
	if options.has("title") {
		if edit["title"], err = options.required("title"); err != nil {
			return nil, err
		}
	}
	for optionName, fieldName := range map[string]string{"description-file": "description", "append-description-file": "appendDescription"} {
		if !options.has(optionName) {
			continue
		}
		if edit[fieldName], err = readTextFile(options[optionName]); err != nil {
			return nil, err
		}
	}
	for optionName, fieldName := range map[string]string{"branch": "branchName", "worktree": "worktreePath"} {
		if options.has(optionName) {
			edit[fieldName] = textOrNull(options[optionName])
		}
	}
	if options.has("labels") {
		edit["labels"] = nil
		if labels := splitList(options["labels"]); len(labels) > 0 {
			edit["labels"] = labels
		}
	}
	if options.has("images-file") {
		if edit["images"], err = readImagePaths(options["images-file"], board.attachmentsRoot); err != nil {
			return nil, err
		}
	}
	if options.has("story-points") {
		edit["storyPoints"] = numberOrText(options["story-points"])
	}
	if options.has("next-lane") {
		edit["nextLane"] = nil
		if options["next-lane"] != "" {
			if edit["nextLane"], err = board.laneIDOf(options["next-lane"]); err != nil {
				return nil, err
			}
		}
	}
	if options.has("request-start") {
		edit["startRequest"] = nil
		if options["request-start"] != "" {
			laneID, err := board.laneIDOf(options["request-start"])
			if err != nil {
				return nil, err
			}
			edit["startRequest"] = map[string]string{"id": rand.Text(), "laneId": laneID}
		}
	}
	return edit, board.addWait(ctx, edit, options)
}

func (board board) addWait(ctx context.Context, edit edit, options options) error {
	if options.has("waits-for") {
		edit["waitsFor"] = nil
		if len(splitList(options["waits-for"])) > 0 {
			numbers, err := parseTicketNumbers([]string{options["waits-for"]})
			if err != nil {
				return err
			}
			for _, number := range numbers {
				if _, err := board.ticketFields(ctx, strconv.FormatInt(number, 10), []string{"id"}); err != nil {
					return err
				}
			}
			edit["waitsFor"] = numbers
		}
	}
	if options.has("hold-lane") {
		edit["holdLaneId"] = nil
		if options["hold-lane"] != "" {
			laneID, err := board.laneIDOf(options["hold-lane"])
			if err != nil {
				return err
			}
			edit["holdLaneId"] = laneID
		}
	}
	return nil
}

func numberOrText(text string) any {
	number, err := strconv.ParseInt(strings.TrimSpace(text), 10, 64)
	if err != nil {
		return textOrNull(text)
	}
	return number
}

func textOrNull(text string) any {
	trimmed := strings.TrimSpace(text)
	if trimmed == "" {
		return nil
	}
	return trimmed
}

func setPullRequest(ctx context.Context, board board, options options, positionals []string) (any, error) {
	pullRequestURL, err := options.required("url")
	if err != nil {
		return nil, err
	}
	pullRequest := map[string]string{"url": pullRequestURL}
	if options.has("state") {
		pullRequest["state"] = options["state"]
	}
	return board.saveEdit(ctx, edit{"pullRequest": pullRequest}, options, positionals)
}

func (board board) saveEdit(ctx context.Context, edit edit, options options, positionals []string) (any, error) {
	ticket, err := board.findTicket(ctx, firstOf(positionals))
	if err != nil {
		return nil, err
	}
	expectedLaneID, err := board.expectedLaneID(options, ticket.LaneID)
	if err != nil {
		return nil, err
	}
	if options.has("to") {
		return board.moveWithEdit(ctx, ticket.ID, edit, options, expectedLaneID)
	}
	if expectedLaneID != "" {
		edit["from"] = expectedLaneID
	}
	updated, err := board.patchTicket(ctx, ticket.ID, edit)
	return board.summaryOf(updated), err
}

func (board board) expectedLaneID(options options, currentLaneID string) (string, error) {
	if !options.has("from") {
		return "", nil
	}
	reference, err := options.required("from")
	if err != nil || reference == currentLaneID {
		return reference, err
	}
	return board.laneIDOf(reference)
}

func (board board) moveWithEdit(ctx context.Context, ticketID string, edit edit, options options, expectedLaneID string) (any, error) {
	reference, err := options.required("to")
	if err != nil {
		return nil, err
	}
	toLaneID, err := board.laneIDOf(reference)
	if err != nil {
		return nil, err
	}
	move := map[string]any{"to": toLaneID, "edit": edit}
	if expectedLaneID != "" {
		move["from"] = expectedLaneID
	}
	var moved struct {
		Ticket     ticket `json:"ticket"`
		FromLaneID string `json:"fromLaneId"`
	}
	if err := board.client.send(ctx, http.MethodPost, ticketPath(ticketID)+"/move", move, &moved); err != nil {
		return nil, err
	}
	return movedSummary{summary: board.summaryOf(moved.Ticket), From: moved.FromLaneID, To: toLaneID}, nil
}

func (board board) patchTicket(ctx context.Context, ticketID string, edit edit) (ticket, error) {
	var updated ticket
	err := board.client.send(ctx, http.MethodPatch, ticketPath(ticketID), edit, &updated)
	return updated, err
}

func ticketPath(ticketID string) string {
	return "/v1/tickets/" + url.PathEscape(ticketID)
}

func runChecklist(ctx context.Context, board board, options options, positionals []string) (any, error) {
	var requestedChanges []string
	for _, name := range checklistOptions {
		if options.has(name) {
			requestedChanges = append(requestedChanges, "--"+name)
		}
	}
	if len(requestedChanges) > 1 {
		return nil, fmt.Errorf("Pass one of %s, not several.", strings.Join(requestedChanges, ", "))
	}
	fields, err := board.ticketFields(ctx, firstOf(positionals), []string{"id", "checklist"})
	if err != nil {
		return nil, err
	}
	if len(requestedChanges) == 0 {
		return checklistOrEmpty(fields["checklist"]), nil
	}
	edit, err := checklistEditFrom(options)
	if err != nil {
		return nil, err
	}
	var ticketID string
	if err := json.Unmarshal(fields["id"], &ticketID); err != nil {
		return nil, err
	}
	var updated adapter.Object
	if err := board.client.send(ctx, http.MethodPatch, ticketPath(ticketID), edit, &updated); err != nil {
		return nil, err
	}
	return checklistOrEmpty(updated["checklist"]), nil
}

func checklistEditFrom(options options) (edit, error) {
	if options.has("file") {
		checklist, err := readJSONFile(options["file"])
		return edit{"checklist": checklist}, err
	}
	if options.has("add") {
		text, err := options.required("add")
		return edit{"checklistChange": edit{"add": text}}, err
	}
	change := "done"
	if options.has("undone") {
		change = "undone"
	}
	positions, err := parsePositions(options[change])
	return edit{"checklistChange": edit{change: positions}}, err
}

func checklistOrEmpty(checklist json.RawMessage) json.RawMessage {
	if len(checklist) == 0 || string(checklist) == "null" {
		return json.RawMessage("[]")
	}
	return checklist
}

func setVersion(ctx context.Context, board board, _ options, positionals []string) (any, error) {
	if len(positionals) == 0 {
		return nil, errors.New("Missing version.")
	}
	numbers, err := parseTicketNumbers(positionals[1:])
	if err != nil {
		return nil, err
	}
	body := map[string]any{"project": board.projectPath, "version": positionals[0], "numbers": numbers}
	var changes []adapter.VersionChange
	err = board.client.send(ctx, http.MethodPost, "/v1/tickets/version", body, &changes)
	return changes, err
}
