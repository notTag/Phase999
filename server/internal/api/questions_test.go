package api_test

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
)

type questionBody struct {
	ID, ProjectPath, TicketID, LaneID, Asker, SessionID, Question, State, Answer, OverReason string
	Recommendation                                                                           *string
	TicketNumber                                                                             int
	OutlivesLane                                                                             bool
	AskedAt, AnsweredAt, DeliveredAt, EndedAt                                                string
}

type questionChange struct {
	Changed  bool
	Question questionBody
}

func (server boardServer) ask(fields string) questionBody {
	server.t.Helper()
	var asked questionBody
	server.accepts("POST", "/v1/questions", `{"project":"/repo-a","asker":"ticket-agent","question":"Which?",`+fields+`}`, &asked)
	return asked
}

func (server boardServer) change(id, action, body string) questionChange {
	server.t.Helper()
	var change questionChange
	server.accepts("POST", "/v1/questions/"+id+"/"+action, body, &change)
	return change
}

func (server boardServer) questions() string {
	server.t.Helper()
	return server.text("SELECT json_agg(questions ORDER BY id)::text FROM questions")
}

func (server boardServer) refusesQuestion(method, path, body string, status int, message string) {
	server.t.Helper()
	before := server.questions()
	server.refuses(method, path, body, status, message)
	server.equal("#450 the questions after a refusal", server.questions(), before)
}

func TestQuestionRoutesNeedTheToken(t *testing.T) {
	server := newBoardServer(t)
	for _, route := range []string{
		"GET /v1/questions", "POST /v1/questions", "GET /v1/questions/x", "POST /v1/questions/x/answer",
		"POST /v1/questions/x/confirm", "POST /v1/questions/x/withdraw", "POST /v1/questions/x/reopen",
	} {
		method, path, _ := strings.Cut(route, " ")
		response := httptest.NewRecorder()
		server.handler.ServeHTTP(response, httptest.NewRequest(method, path, strings.NewReader("{}")))
		if response.Code != http.StatusUnauthorized {
			t.Errorf("#450: %s without a token gave %d", route, response.Code)
		}
	}
}

func TestQuestionsAreAskedAndListed(t *testing.T) {
	const text = " \"a\" 'b'\r\n\t$(id) `id` <b>&\u2028✓ \n"
	server := newBoardServer(t)
	encodedText, _ := json.Marshal(text)
	asked := server.ask(`"ticketId":"a1","question":` + string(encodedText) + `,"recommendation":` + string(encodedText) + `,"sessionId":"s"`)
	if asked.Question != text || *asked.Recommendation != text || asked.TicketNumber != 1 || asked.LaneID != "prd" || asked.State != "open" || asked.AskedAt == "" {
		t.Errorf("#450: asked %+v", asked)
	}
	server.equal("#450 the stored text", server.text("SELECT question FROM questions"), text)

	server.accepts("POST", "/v1/questions", `{"project":"/repo-b","asker":"lead","question":"Theirs"}`, &struct{}{})
	server.ask(`"asker":"lane-orchestrator","laneId":"dev"`)
	server.exec("UPDATE questions SET asked_at = '2020' WHERE asker = 'lane-orchestrator'")
	server.change(asked.ID, "withdraw", "")
	var listed []questionBody
	server.accepts("GET", "/v1/questions?project=/repo-a", "", &listed)
	if len(listed) != 2 || listed[0].Asker != "lane-orchestrator" || listed[1].ID != asked.ID || listed[1].State != "withdrawn" {
		t.Errorf("#450: listed %+v", listed)
	}
	var one questionBody
	server.accepts("GET", "/v1/questions/"+asked.ID, "", &one)
	if one.Question != text || one.EndedAt == "" {
		t.Errorf("#450: read %+v", one)
	}
	server.refusesQuestion("GET", "/v1/questions?project=/none", "", 404, "Project /none does not exist.")
	server.refusesQuestion("GET", "/v1/questions", "", 400, "project is required.")
	server.refusesQuestion("GET", "/v1/questions/none", "", 404, "Question none does not exist.")
}

func TestQuestionsThatCannotBeAsked(t *testing.T) {
	server := newBoardServer(t)
	cases := []struct {
		fields  string
		status  int
		message string
	}{
		{`"asker":"ticket-agent","question":"q","ticketId":"a1","laneId":"dev"`, 409, `Ticket #1 is in lane "prd", not "dev"`},
		{`"asker":"ticket-agent","question":"q","ticketId":"none"`, 404, "Ticket none does not exist."},
		{`"asker":"ticket-agent","question":"q","ticketId":"b1"`, 404, "Ticket b1 does not exist."},
		{`"asker":"ticket-agent","question":"q"`, 400, "needs a ticket"},
		{`"asker":"lane-orchestrator","question":"q"`, 400, "needs a lane"},
		{`"asker":"lead","question":"q","laneId":"dev"`, 400, "can't have a lane"},
		{`"asker":"user","question":"q"`, 400, "asker must be one of ticket-agent, lane-orchestrator, lead"},
		{`"question":"q"`, 400, "asker must be one of"},
		{`"asker":"lead"`, 400, "question must be text that isn't blank"},
		{`"asker":"lead","question":" \t\r\n"`, 400, "question must be text that isn't blank"},
		{`"asker":"lead","question":"q","state":"answered"`, 400, "Unknown field state"},
	}
	for _, testCase := range cases {
		server.refusesQuestion("POST", "/v1/questions", `{"project":"/repo-a",`+testCase.fields+`}`, testCase.status, testCase.message)
	}
	server.refusesQuestion("POST", "/v1/questions", `{"project":"/none","asker":"lead","question":"q"}`, 404, "Project /none does not exist.")
	if asked := server.ask(`"ticketId":"a1","laneId":"dev","outlivesLane":true`); asked.LaneID != "dev" || !asked.OutlivesLane {
		t.Errorf("#450: asked %+v", asked)
	}
}

func TestQuestionChanges(t *testing.T) {
	server := newBoardServer(t)
	id := server.ask(`"ticketId":"a1"`).ID
	expect := func(action, body string, changed bool, state string) questionBody {
		t.Helper()
		change := server.change(id, action, body)
		if change.Changed != changed || change.Question.State != state {
			t.Errorf("#450: %s gave %+v, want changed %v and %s", action, change, changed, state)
		}
		return change.Question
	}
	expect("confirm", "", false, "open")
	expect("reopen", "", false, "open")
	server.refusesQuestion("POST", "/v1/questions/"+id+"/answer", `{"answer":" \n"}`, 400, "answer must be text that isn't blank")
	server.refusesQuestion("POST", "/v1/questions/"+id+"/answer", `{}`, 400, "answer must be text that isn't blank")

	server.accepts("POST", "/v1/tickets/a1/move", `{"to":"dev"}`, &struct{}{})
	if over := expect("answer", `{"answer":"Late"}`, false, "over"); over.OverReason != "moved" || over.EndedAt == "" || over.Answer != "" {
		t.Errorf("#450: over is %+v", over)
	}
	expect("withdraw", "", false, "over")
	if reopened := expect("reopen", "", true, "open"); reopened.OverReason != "" || reopened.EndedAt != "" {
		t.Errorf("#450: reopened is %+v", reopened)
	}
	server.accepts("POST", "/v1/tickets/a1/move", `{"to":"pr"}`, &struct{}{})
	if answered := expect("answer", `{"answer":" Yes\n"}`, true, "answered"); answered.Answer != " Yes\n" || answered.AnsweredAt == "" {
		t.Errorf("#450: answered is %+v", answered)
	}
	if answered := expect("answer", `{"answer":"No"}`, false, "answered"); answered.Answer != " Yes\n" {
		t.Errorf("#450: the second answer gave %+v", answered)
	}
	first := expect("confirm", "", true, "answered")
	second := expect("confirm", "", false, "answered")
	if first.DeliveredAt == "" || first.DeliveredAt != second.DeliveredAt {
		t.Errorf("#450: delivered at %q, then %q", first.DeliveredAt, second.DeliveredAt)
	}
	expect("withdraw", "", false, "answered")
	expect("reopen", "", false, "answered")
	for _, action := range []string{"answer", "confirm", "withdraw", "reopen"} {
		server.refusesQuestion("POST", "/v1/questions/none/"+action, `{"answer":"x"}`, 404, "Question none does not exist.")
	}
}

func TestDeletingATicketOrBoardWithQuestions(t *testing.T) {
	server := newBoardServer(t)
	server.ask(`"ticketId":"a1"`)
	server.ask(`"ticketId":"a1","outlivesLane":true`)
	answered := server.ask(`"ticketId":"a1"`)
	server.change(answered.ID, "answer", `{"answer":"Yes"}`)
	server.accepts("DELETE", "/v1/tickets/a1", "", &struct{}{})
	const states = "SELECT string_agg(concat_ws(' ', ticket_number, state, over_reason), ',' ORDER BY state, outlives_lane) FROM questions"
	server.equal("#450 after deleting the ticket", server.text(states), "1 answered,1 over deleted,1 over deleted")
	server.ask(`"ticketId":"a2"`)
	server.exec("DELETE FROM projects WHERE path = '/repo-a'")
	server.equal("#450 after deleting the board", server.questions(), "<null>")
}

func TestAMoveAndAnAskAtTheSameMoment(t *testing.T) {
	server := newBoardServer(t)
	for round := range 25 {
		from, to := "prd", "dev"
		if round%2 == 1 {
			from, to = to, from
		}
		var group sync.WaitGroup
		for range 4 {
			group.Go(func() {
				body := fmt.Sprintf(`{"project":"/repo-a","asker":"ticket-agent","question":"q","ticketId":"a1","laneId":%q}`, from)
				if response := server.send("POST", "/v1/questions", body); response.Code != 200 && response.Code != 409 {
					t.Errorf("#450: asking gave %d %s", response.Code, response.Body)
				}
			})
		}
		group.Go(func() {
			if response := server.send("POST", "/v1/tickets/a1/move", fmt.Sprintf(`{"to":%q}`, to)); response.Code != 200 {
				t.Errorf("#450: moving gave %d %s", response.Code, response.Body)
			}
		})
		group.Wait()
		server.equal("#450 questions still open after the move", server.text("SELECT count(*)::text FROM questions WHERE state = 'open'"), "0")
	}
}

func TestAnAskWaitsForAMoveThatHasNotCommitted(t *testing.T) {
	server := newBoardServer(t)
	move, err := server.database.Begin(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if _, err := move.Exec(context.Background(), "UPDATE tickets SET lane_id = 'dev' WHERE id = 'a1'"); err != nil {
		t.Fatal(err)
	}
	answer := make(chan int)
	go func() {
		answer <- server.send("POST", "/v1/questions", `{"project":"/repo-a","asker":"ticket-agent","question":"q","ticketId":"a1","laneId":"prd"}`).Code
	}()
	waitForLock := `SELECT pg_sleep(0.02), count(*) FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`
	for waiting := 0; waiting == 0; {
		select {
		case status := <-answer:
			t.Fatalf("#450: the ask did not wait for the move and gave %d", status)
		default:
		}
		if err := move.QueryRow(context.Background(), waitForLock).Scan(nil, &waiting); err != nil {
			t.Fatal(err)
		}
		if _, err := move.Exec(context.Background(), "SELECT pg_stat_clear_snapshot()"); err != nil {
			t.Fatal(err)
		}
	}
	if err := move.Commit(context.Background()); err != nil {
		t.Fatal(err)
	}
	if status := <-answer; status != http.StatusConflict {
		t.Errorf("#450: the ask gave %d after the move", status)
	}
}

func TestAnswersAndConfirmsAtTheSameMoment(t *testing.T) {
	server := newBoardServer(t)
	for range 10 {
		id := server.ask(`"ticketId":"a1"`).ID
		race := func(action string) []questionChange {
			changes := make([]questionChange, 5)
			var group sync.WaitGroup
			for index := range changes {
				group.Go(func() {
					response := server.send("POST", "/v1/questions/"+id+"/"+action, fmt.Sprintf(`{"answer":"%d"}`, index))
					if err := json.Unmarshal(response.Body.Bytes(), &changes[index]); err != nil || response.Code != 200 {
						t.Errorf("#450: %s gave %d %s", action, response.Code, response.Body)
					}
				})
			}
			group.Wait()
			return changes
		}
		for _, action := range []string{"answer", "confirm"} {
			changes := race(action)
			changedCount := 0
			for _, change := range changes {
				if change.Changed {
					changedCount++
				}
				if change.Question != changes[0].Question {
					t.Errorf("#450: %s returned %+v and %+v", action, change.Question, changes[0].Question)
				}
			}
			if changedCount != 1 {
				t.Errorf("#450: %d of 5 calls to %s changed the question", changedCount, action)
			}
		}
	}
}

func TestQuestionWritesReachOpenStreams(t *testing.T) {
	server, listener := newStreamServer(t)
	stream := openStream(t, listener)
	id := server.ask(`"ticketId":"a1"`).ID
	stream.expects(`{"project":"/repo-a"}`)
	server.sendAs("unchanged", "POST", "/v1/questions/"+id+"/confirm", "")
	server.sendAs("asking", "POST", "/v1/questions", `{"project":"/repo-b","asker":"lead","question":"q"}`)
	server.sendAs("answering", "POST", "/v1/questions/"+id+"/answer", `{"answer":"Yes"}`)
	stream.expects(`{"project":"/repo-b","clientId":"asking"}`)
	stream.expects(`{"project":"/repo-a","clientId":"answering"}`)
}
