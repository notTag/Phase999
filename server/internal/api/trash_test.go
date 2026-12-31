package api_test

import (
	"fmt"
	"net/http"
	"strings"
	"sync"
	"testing"
)

const restoreInRepoA = `{"project":"/repo-a"}`

func TestTrashRoutesRefuseBadRequests(t *testing.T) {
	server := newMemberServer(t)
	server.accepts("DELETE", "/v1/tickets/a1", "", &struct{}{})
	refusals := []struct {
		method, path, body string
		status             int
		message            string
	}{
		{"GET", "/v1/trash?project=/none", "", 404, "/none does not exist"},
		{"GET", "/v1/trash?board=/repo-a", "", 400, "board"},
		{"POST", "/v1/trash/a1/restore", `{}`, 400, "project"},
		{"POST", "/v1/trash/a1/restore", `{"project":"/repo-a","lane":"x"}`, 400, "lane"},
		{"POST", "/v1/trash/a1/restore", `{"project":"/repo-b"}`, 404, "not in this project's trash"},
		{"POST", "/v1/trash/a2/restore", restoreInRepoA, 404, "not in this project's trash"},
		{"POST", "/v1/trash/delete", `{}`, 400, "ids"},
		{"POST", "/v1/trash/delete", `{"ids":"a1"}`, 400, "ids"},
		{"POST", "/v1/tickets", `{"project":"/repo-a","id":"a1","title":"Again"}`, 409, "in the trash"},
		{"PATCH", "/v1/tickets/a2", `{"restoredAt":"2026-01-01"}`, 400, "restoredAt can't be edited"},
	}
	for _, refusal := range refusals {
		server.rejects(refusal.method, refusal.path, refusal.body, refusal.status, refusal.message)
	}
	server.equal("#449 the trash", server.text("SELECT string_agg(id, ',') FROM trashed_tickets"), "a1")
}

func TestARestoreKeepsLargeNumbersExact(t *testing.T) {
	server := newMemberServer(t)
	server.exec("UPDATE tickets SET lane_position = 9007199254740993 WHERE id = 'a1'")
	server.accepts("DELETE", "/v1/tickets/a1", "", &struct{}{})
	server.accepts("POST", "/v1/trash/a1/restore", restoreInRepoA, &struct{}{})
	server.equal("#449 the lane position", server.text("SELECT lane_position::text FROM tickets WHERE id = 'a1'"), "9007199254740993")
}

func TestOnlyOneOfManyTakesATicketOutOfTheTrash(t *testing.T) {
	server := newMemberServer(t)
	for round := range 5 {
		server.accepts("DELETE", "/v1/tickets/a1", "", &struct{}{})
		var group sync.WaitGroup
		var mutex sync.Mutex
		restoreCount, deleteCount := 0, 0
		for range 4 {
			group.Go(func() {
				response := server.send("POST", "/v1/trash/a1/restore", restoreInRepoA)
				mutex.Lock()
				defer mutex.Unlock()
				switch response.Code {
				case http.StatusOK:
					restoreCount++
				case http.StatusNotFound:
				default:
					t.Errorf("#449: a restore gave %d %s", response.Code, response.Body)
				}
			})
			group.Go(func() {
				response := server.send("POST", "/v1/trash/delete", `{"ids":["a1"]}`)
				mutex.Lock()
				defer mutex.Unlock()
				if strings.Contains(response.Body.String(), `["a1"]`) {
					deleteCount++
				}
			})
		}
		group.Wait()
		if restoreCount+deleteCount != 1 {
			t.Fatalf("#449: round %d had %d restores and %d deletes", round, restoreCount, deleteCount)
		}
		onBoard := server.text("SELECT count(*)::text FROM tickets WHERE id = 'a1'")
		server.equal("#449 the board", onBoard, fmt.Sprint(restoreCount))
		if restoreCount == 0 {
			server.exec("INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at) VALUES ('a1', '/repo-a', 'prd', 1, 't', '', 'c')")
		}
	}
}

func TestDeletesAndCreatesAtOnceNeverShareANumber(t *testing.T) {
	server := newMemberServer(t)
	var group sync.WaitGroup
	for index := range 12 {
		id := fmt.Sprintf("n%d", index)
		group.Go(func() {
			server.send("POST", "/v1/tickets", `{"project":"/repo-a","title":"New","id":"`+id+`"}`)
			server.send("DELETE", "/v1/tickets/"+id, "")
		})
	}
	group.Wait()
	numbers := server.text("SELECT count(*) || '|' || count(DISTINCT number) || '|' || min(number) FROM trashed_tickets")
	server.equal("#449 the trashed numbers", numbers, "12|12|4")
}

func TestTrashWritesNameOnlyTheirProject(t *testing.T) {
	server, listener := newStreamServer(t)
	stream := openStream(t, listener)
	for _, write := range [][2]string{
		{"DELETE", "/v1/tickets/a1"},
		{"POST", "/v1/trash/a1/restore"},
	} {
		server.sendAs("one", write[0], write[1], restoreInRepoA)
		stream.expects(`{"project":"/repo-a","clientId":"one"}`)
	}
	server.sendAs("two", "DELETE", "/v1/tickets/a1", "")
	stream.expects(`{"project":"/repo-a","clientId":"two"}`)
	server.sendAs("two", "POST", "/v1/trash/delete", `{"ids":["missing"]}`)
	server.sendAs("two", "POST", "/v1/trash/delete", `{"ids":["a1"]}`)
	stream.expects(`{"project":"/repo-a","clientId":"two"}`)
}
