package adapter

import (
	"context"
	"encoding/json"
	"errors"
	"maps"
	"slices"
	"strings"
)

type QuestionChange struct {
	Changed  bool   `json:"changed"`
	Question Object `json:"question"`
}

var questionAskers = []string{"ticket-agent", "lane-orchestrator", "lead"}

var (
	optionalFilledText = codec{read: readValue, store: optional(storeFilledText)}
	asker              = codec{read: readValue, store: storeAsker}
	questionText       = codec{read: readValue, store: storeQuestionText}
)

var askedFields = []field{
	{"ticketId", "ticket_id", optionalFilledText},
	{"laneId", "lane_id", optionalFilledText},
	{"asker", "asker", asker},
	{"sessionId", "session_id", optionalFilledText},
	{"question", "question", questionText},
	{"recommendation", "recommendation", optionalText},
	{"outlivesLane", "outlives_lane", flag},
}

var questionFields = append([]field{
	{"id", "id", requiredText},
	{"projectPath", "project_path", requiredText},
	{"ticketNumber", "ticket_number", number},
	{"state", "state", requiredText},
	{"answer", "answer", questionText},
	{"overReason", "over_reason", optionalText},
	{"askedAt", "asked_at", requiredText},
	{"answeredAt", "answered_at", optionalText},
	{"deliveredAt", "delivered_at", optionalText},
	{"endedAt", "ended_at", optionalText},
}, askedFields...)

func storeAsker(value json.RawMessage) (any, error) {
	name, _ := decode[string](value)
	if !slices.Contains(questionAskers, name) {
		return nil, errors.New("must be one of " + strings.Join(questionAskers, ", "))
	}
	return name, nil
}

func storeQuestionText(value json.RawMessage) (any, error) {
	text, _ := decode[string](value)
	if strings.Trim(text, " \t\r\n") == "" {
		return nil, errNeedsFilledText
	}
	return text, nil
}

func questionFrom(row Row) Object {
	return objectFrom(questionFields, row)
}

func noQuestion(id string) error {
	return Refuse(ErrNotFound, "Question %s does not exist.", id)
}

func (adapter *Adapter) questionRows(ctx context.Context, match Row) ([]Row, error) {
	var rows []Row
	err := adapter.gateway.InSnapshot(ctx, func(reader Reader) error {
		var err error
		rows, err = reader.Rows(ctx, Selection{Table: "questions", Match: match, OrderBy: []string{"asked_at", "id"}})
		return err
	})
	return rows, err
}

func (adapter *Adapter) ListQuestions(ctx context.Context, projectPath string) ([]Object, error) {
	if err := adapter.requireProject(ctx, projectPath); err != nil {
		return nil, err
	}
	rows, err := adapter.questionRows(ctx, Row{"project_path": projectPath})
	if err != nil {
		return nil, err
	}
	questions := make([]Object, 0, len(rows))
	for _, row := range rows {
		questions = append(questions, questionFrom(row))
	}
	return questions, nil
}

func (adapter *Adapter) Question(ctx context.Context, id string) (Object, error) {
	rows, err := adapter.questionRows(ctx, Row{"id": id})
	if err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, noQuestion(id)
	}
	return questionFrom(rows[0]), nil
}

func (adapter *Adapter) AskQuestion(ctx context.Context, body Object) (Object, error) {
	projectPath, err := requiredString(body, "project")
	if err != nil {
		return nil, err
	}
	sentFields := maps.Clone(body)
	delete(sentFields, "project")
	question, err := everyColumn(askedFields, sentFields)
	if err != nil {
		return nil, err
	}
	question["id"] = newID()
	question["project_path"] = projectPath
	question["state"] = "open"

	err = adapter.gateway.InTransaction(ctx, func(tx Transaction) error {
		if err := placeQuestion(ctx, tx, question); err != nil {
			return err
		}
		question["asked_at"] = timestamp()
		return tx.Insert(ctx, "questions", question)
	})
	if err != nil {
		return nil, err
	}
	return questionFrom(question), nil
}

func placeQuestion(ctx context.Context, tx Transaction, question Row) error {
	if question["ticket_id"] == nil {
		return placeBoardQuestion(ctx, tx, question)
	}
	ticketID := question["ticket_id"].(string)
	ticket, err := tx.LockTicket(ctx, ticketID)
	if err != nil {
		return err
	}
	if ticket == nil || ticket["project_path"] != question["project_path"] {
		return noTicket(ticketID)
	}
	question["ticket_number"] = ticket["number"]
	if question["lane_id"] == nil {
		question["lane_id"] = ticket["lane_id"]
	}
	if question["outlives_lane"] == int64(1) {
		return nil
	}
	return requireLane(ticket, question["lane_id"].(string))
}

func placeBoardQuestion(ctx context.Context, tx Transaction, question Row) error {
	hasLane := question["lane_id"] != nil
	switch {
	case question["asker"] == "ticket-agent":
		return Refuse(ErrInvalid, "A ticket agent's question needs a ticket.")
	case question["asker"] == "lane-orchestrator" && !hasLane:
		return Refuse(ErrInvalid, "A lane orchestrator's question about the board needs a lane.")
	case question["asker"] == "lead" && hasLane:
		return Refuse(ErrInvalid, "The Lead's question about the board can't have a lane.")
	}
	projectPath := question["project_path"].(string)
	projectExists, err := tx.LockProject(ctx, projectPath)
	if err != nil {
		return err
	}
	if !projectExists {
		return noProject(projectPath)
	}
	return nil
}

func (adapter *Adapter) changeQuestion(ctx context.Context, id string, applies func(question Row) bool, changesAt func(now string) Row) (QuestionChange, error) {
	var change QuestionChange
	err := adapter.gateway.InTransaction(ctx, func(tx Transaction) error {
		question, err := tx.LockQuestion(ctx, id)
		if err != nil {
			return err
		}
		if question == nil {
			return noQuestion(id)
		}
		change.Changed = applies(question)
		if change.Changed {
			changes := changesAt(timestamp())
			maps.Copy(question, changes)
			err = tx.Update(ctx, "questions", Row{"id": id}, changes)
		}
		change.Question = questionFrom(question)
		return err
	})
	return change, err
}

func isInState(state string) func(question Row) bool {
	return func(question Row) bool { return question["state"] == state }
}

func isUndelivered(question Row) bool {
	return question["state"] == "answered" && question["delivered_at"] == nil
}

func (adapter *Adapter) AnswerQuestion(ctx context.Context, id string, body Object) (QuestionChange, error) {
	answer, err := everyColumn([]field{{"answer", "answer", questionText}}, body)
	if err != nil {
		return QuestionChange{}, err
	}
	return adapter.changeQuestion(ctx, id, isInState("open"), func(now string) Row {
		return Row{"state": "answered", "answer": answer["answer"], "answered_at": now}
	})
}

func (adapter *Adapter) ConfirmAnswer(ctx context.Context, id string) (QuestionChange, error) {
	return adapter.changeQuestion(ctx, id, isUndelivered, func(now string) Row {
		return Row{"delivered_at": now}
	})
}

func (adapter *Adapter) WithdrawQuestion(ctx context.Context, id string) (QuestionChange, error) {
	return adapter.changeQuestion(ctx, id, isInState("open"), func(now string) Row {
		return Row{"state": "withdrawn", "ended_at": now}
	})
}

func (adapter *Adapter) ReopenQuestion(ctx context.Context, id string) (QuestionChange, error) {
	return adapter.changeQuestion(ctx, id, isInState("over"), func(string) Row {
		return Row{"state": "open", "over_reason": nil, "ended_at": nil}
	})
}
