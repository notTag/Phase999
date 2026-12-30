package cli

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
)

var askOptions = []string{"asker", "text-file", "recommendation-file", "ticket", "lane", "session", "outlives-lane"}

func askQuestion(ctx context.Context, board board, options options, _ []string) (any, error) {
	asker, err := options.required("asker")
	if err != nil {
		return nil, err
	}
	textFile, err := options.required("text-file")
	if err != nil {
		return nil, err
	}
	question := edit{"project": board.projectPath, "asker": asker, "sessionId": textOrNull(options["session"])}
	if question["question"], err = readTextFile(textFile); err != nil {
		return nil, err
	}
	if options.has("recommendation-file") {
		if question["recommendation"], err = readTextFile(options["recommendation-file"]); err != nil {
			return nil, err
		}
	}
	if question["outlivesLane"], err = options.trueOrFalse("outlives-lane"); err != nil {
		return nil, err
	}
	ticketLaneID := ""
	if options.has("ticket") {
		ticket, err := board.findTicket(ctx, options["ticket"])
		if err != nil {
			return nil, err
		}
		question["ticketId"] = ticket.ID
		ticketLaneID = ticket.LaneID
	}
	if options.has("lane") {
		if question["laneId"], err = board.askedLaneID(options, ticketLaneID); err != nil {
			return nil, err
		}
	}
	var asked json.RawMessage
	err = board.client.send(ctx, http.MethodPost, "/v1/questions", question, &asked)
	return asked, err
}

func (board board) askedLaneID(options options, ticketLaneID string) (string, error) {
	reference, err := options.required("lane")
	if err != nil || reference == ticketLaneID {
		return reference, err
	}
	return board.laneIDOf(reference)
}

func (options options) trueOrFalse(name string) (bool, error) {
	if !options.has(name) {
		return false, nil
	}
	switch options[name] {
	case "true":
		return true, nil
	case "false":
		return false, nil
	}
	return false, fmt.Errorf("--%s must be true or false.", name)
}

func getQuestion(ctx context.Context, board board, _ options, positionals []string) (any, error) {
	_, question, err := board.findQuestion(ctx, positionals)
	return question, err
}

func confirmAnswer(ctx context.Context, board board, _ options, positionals []string) (any, error) {
	return board.changeQuestion(ctx, positionals, "confirm")
}

func withdrawQuestion(ctx context.Context, board board, _ options, positionals []string) (any, error) {
	return board.changeQuestion(ctx, positionals, "withdraw")
}

func (board board) findQuestion(ctx context.Context, positionals []string) (path string, question json.RawMessage, err error) {
	id := strings.TrimSpace(firstOf(positionals))
	if id == "" {
		return "", nil, errors.New("Missing question id.")
	}
	path = "/v1/questions/" + url.PathEscape(id)
	if err := board.client.send(ctx, http.MethodGet, path, nil, &question); err != nil {
		return "", nil, err
	}
	var owner struct {
		ProjectPath string `json:"projectPath"`
	}
	if err := json.Unmarshal(question, &owner); err != nil {
		return "", nil, err
	}
	if owner.ProjectPath != board.projectPath {
		return "", nil, fmt.Errorf("Question %s does not exist.", id)
	}
	return path, question, nil
}

func (board board) changeQuestion(ctx context.Context, positionals []string, action string) (any, error) {
	path, _, err := board.findQuestion(ctx, positionals)
	if err != nil {
		return nil, err
	}
	var change json.RawMessage
	err = board.client.send(ctx, http.MethodPost, path+"/"+action, nil, &change)
	return change, err
}
