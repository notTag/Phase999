package cli

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"strings"

	"github.com/notTag/Phase999/server/internal/adapter"
)

const unassignedLaneName = "No status"

type board struct {
	client          client
	projectPath     string
	attachmentsRoot string
	savedLanes      []adapter.Object
	lanes           []lane
}

type lane struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Position   int64  `json:"position"`
	nextLaneID string
	fields     adapter.Object
}

type ticket struct {
	ID               string          `json:"id"`
	Number           int64           `json:"number"`
	Title            string          `json:"title"`
	LaneID           string          `json:"laneId"`
	MoveToLaneID     string          `json:"moveToLaneId"`
	BranchName       *string         `json:"branchName"`
	WorktreePath     *string         `json:"worktreePath"`
	PullRequestURL   *string         `json:"pullRequestUrl"`
	PullRequestState *string         `json:"pullRequestState"`
	FullAuto         bool            `json:"fullAuto"`
	UpdatedAt        *string         `json:"updatedAt"`
	StartRequest     json.RawMessage `json:"startRequest"`
	StartRefusal     json.RawMessage `json:"startRefusal"`
	NextLaneRules    []struct {
		Rule   string `json:"rule"`
		LaneID string `json:"laneId"`
	} `json:"nextLaneRules"`
}

type summary struct {
	Number           int64           `json:"number"`
	ID               string          `json:"id"`
	Title            string          `json:"title"`
	LaneID           string          `json:"laneId"`
	LaneName         *string         `json:"laneName"`
	NextLaneID       *string         `json:"nextLaneId"`
	NextLaneName     *string         `json:"nextLaneName"`
	BranchName       *string         `json:"branchName"`
	WorktreePath     *string         `json:"worktreePath"`
	PullRequestURL   *string         `json:"pullRequestUrl"`
	PullRequestState *string         `json:"pullRequestState"`
	FullAuto         bool            `json:"fullAuto"`
	UpdatedAt        *string         `json:"updatedAt"`
	StartRequest     json.RawMessage `json:"startRequest"`
	StartRefusal     json.RawMessage `json:"startRefusal"`
}

type movedSummary struct {
	summary
	From string `json:"from"`
	To   string `json:"to"`
}

var summaryFields = []string{
	"id", "number", "title", "laneId", "moveToLaneId", "branchName", "worktreePath",
	"pullRequestUrl", "pullRequestState", "fullAuto", "updatedAt", "nextLaneRules",
	"startRequest", "startRefusal",
}

func openBoard(ctx context.Context, client client, projectPath, attachmentsRoot string) (board, error) {
	board := board{client: client, projectPath: projectPath, attachmentsRoot: attachmentsRoot}
	query := url.Values{"project": {projectPath}}
	if err := client.send(ctx, http.MethodGet, "/v1/lanes?"+query.Encode(), nil, &board.savedLanes); err != nil {
		return board, err
	}
	for _, fields := range board.savedLanes {
		lane := lane{fields: fields}
		json.Unmarshal(fields["id"], &lane.ID)
		json.Unmarshal(fields["name"], &lane.Name)
		json.Unmarshal(fields["position"], &lane.Position)
		json.Unmarshal(fields["nextLaneId"], &lane.nextLaneID)
		board.lanes = append(board.lanes, lane)
	}
	if board.laneWithID(adapter.UnassignedLaneID) == nil {
		unassigned := lane{ID: adapter.UnassignedLaneID, Name: unassignedLaneName, Position: -1}
		unassigned.fields = adapter.Object{
			"id":       json.RawMessage(`"` + adapter.UnassignedLaneID + `"`),
			"name":     json.RawMessage(`"` + unassignedLaneName + `"`),
			"position": json.RawMessage("-1"),
		}
		board.lanes = slices.Insert(board.lanes, 0, unassigned)
	}
	if board.laneWithID(adapter.NoWorkflowLaneID) == nil {
		noWorkflow := lane{ID: adapter.NoWorkflowLaneID, Name: adapter.NoWorkflowLaneName, Position: -2}
		noWorkflow.fields = adapter.Object{
			"id":       json.RawMessage(`"` + adapter.NoWorkflowLaneID + `"`),
			"name":     json.RawMessage(`"` + adapter.NoWorkflowLaneName + `"`),
			"position": json.RawMessage("-2"),
		}
		board.lanes = slices.Insert(board.lanes, 0, noWorkflow)
	}
	return board, nil
}

func (board board) laneWithID(id string) *lane {
	index := slices.IndexFunc(board.lanes, func(lane lane) bool { return lane.ID == id })
	if index < 0 {
		return nil
	}
	return &board.lanes[index]
}

func (board board) laneIDOf(reference string) (string, error) {
	if lane := board.laneWithID(reference); lane != nil {
		return lane.ID, nil
	}
	wantedName := strings.TrimSpace(reference)
	var matchingIDs, laneList []string
	for _, lane := range board.lanes {
		laneList = append(laneList, fmt.Sprintf("%s (%s)", lane.ID, lane.Name))
		if strings.EqualFold(strings.TrimSpace(lane.Name), wantedName) {
			matchingIDs = append(matchingIDs, lane.ID)
		}
	}
	if len(matchingIDs) == 1 {
		return matchingIDs[0], nil
	}
	problem := "Unknown"
	if len(matchingIDs) > 1 {
		problem = "Ambiguous"
	}
	return "", fmt.Errorf("%s lane %q. Lanes: %s", problem, reference, strings.Join(laneList, ", "))
}

func (board board) laneNameOf(laneID string) *string {
	lane := board.laneWithID(laneID)
	if lane == nil {
		return nil
	}
	return &lane.Name
}

func (board board) nextLaneIDOf(ticket ticket) string {
	if ticket.LaneID == adapter.NoWorkflowLaneID {
		return ""
	}
	hasUnconditionalRule := len(ticket.NextLaneRules) == 1 && strings.TrimSpace(ticket.NextLaneRules[0].Rule) == ""
	candidates := []string{ticket.MoveToLaneID}
	if hasUnconditionalRule {
		candidates = append(candidates, ticket.NextLaneRules[0].LaneID)
	}
	isUsableTarget := func(laneID string) bool { return laneID != "" && laneID != adapter.NoWorkflowLaneID }
	for _, laneID := range candidates {
		if isUsableTarget(laneID) && laneID != ticket.LaneID {
			return laneID
		}
	}
	if lane := board.laneWithID(ticket.LaneID); lane != nil && isUsableTarget(lane.nextLaneID) {
		return lane.nextLaneID
	}
	return ""
}

func (board board) summaryOf(ticket ticket) summary {
	var nextLaneID *string
	if laneID := board.nextLaneIDOf(ticket); laneID != "" {
		nextLaneID = &laneID
	}
	summary := summary{
		Number:           ticket.Number,
		ID:               ticket.ID,
		Title:            ticket.Title,
		LaneID:           ticket.LaneID,
		LaneName:         board.laneNameOf(ticket.LaneID),
		NextLaneID:       nextLaneID,
		BranchName:       ticket.BranchName,
		WorktreePath:     ticket.WorktreePath,
		PullRequestURL:   ticket.PullRequestURL,
		PullRequestState: ticket.PullRequestState,
		FullAuto:         ticket.FullAuto,
		UpdatedAt:        ticket.UpdatedAt,
		StartRequest:     ticket.StartRequest,
		StartRefusal:     ticket.StartRefusal,
	}
	if nextLaneID != nil {
		summary.NextLaneName = board.laneNameOf(*nextLaneID)
	}
	return summary
}

func (board board) listTickets(ctx context.Context, filters url.Values, fields []string, tickets any) error {
	filters.Set("project", board.projectPath)
	filters.Set("fields", strings.Join(fields, ","))
	return board.client.send(ctx, http.MethodGet, "/v1/tickets?"+filters.Encode(), nil, tickets)
}

func (board board) ticketFields(ctx context.Context, numberToken string, fields []string) (adapter.Object, error) {
	number, err := parseTicketNumber(numberToken)
	if err != nil {
		return nil, err
	}
	var tickets []adapter.Object
	filters := url.Values{"number": {fmt.Sprint(number)}}
	if err := board.listTickets(ctx, filters, fields, &tickets); err != nil {
		return nil, err
	}
	if len(tickets) == 0 {
		return nil, fmt.Errorf("No ticket #%d in project %s", number, board.projectPath)
	}
	return tickets[0], nil
}

func (board board) findTicket(ctx context.Context, numberToken string) (ticket, error) {
	var found ticket
	fields, err := board.ticketFields(ctx, numberToken, summaryFields)
	if err != nil {
		return found, err
	}
	content, err := encoded(fields)
	if err != nil {
		return found, err
	}
	return found, json.Unmarshal(content, &found)
}

type orderedFields struct {
	names  []string
	values adapter.Object
}

func (fields orderedFields) MarshalJSON() ([]byte, error) {
	var content bytes.Buffer
	content.WriteByte('{')
	for index, name := range fields.names {
		if index > 0 {
			content.WriteByte(',')
		}
		encodedName, err := encoded(name)
		if err != nil {
			return nil, err
		}
		value := fields.values[name]
		if value == nil {
			value = json.RawMessage("null")
		}
		content.Write(encodedName)
		content.WriteByte(':')
		content.Write(value)
	}
	content.WriteByte('}')
	return content.Bytes(), nil
}
