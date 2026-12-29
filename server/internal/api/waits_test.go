package api_test

import (
	"strings"
	"testing"
)

func TestTicketWaits(t *testing.T) {
	server := newBoardServer(t)
	storedWait := func(id string) string {
		return server.text("SELECT concat_ws(' from ', coalesce(waits_for_json, 'nothing'), hold_lane_id) FROM tickets WHERE id = '" + id + "'")
	}
	var ticket ticketBody

	server.refuses("PATCH", "/v1/tickets/a1", `{"waitsFor":[2]}`, 400, "no default hold lane")
	server.refuses("PATCH", "/v1/tickets/a1", `{"waitsFor":["2"]}`, 400, "waitsFor must be a list of ticket numbers")
	server.refuses("PATCH", "/v1/tickets/a1", `{"waitsFor":[2],"holdLaneId":"qa"}`, 400, "Lane qa does not exist")
	server.refuses("PATCH", "/v1/tickets/a1", `{"waitsFor":[1],"holdLaneId":"dev"}`, 400, "can't wait for itself")
	server.refuses("PATCH", "/v1/tickets/a1", `{"waitsFor":[9],"holdLaneId":"dev"}`, 400, "No ticket #9 in project /repo-a")
	server.accepts("PATCH", "/v1/tickets/a1", `{"waitsFor":[2,3],"holdLaneId":"dev"}`, &ticket)
	server.equal("#392 the saved wait", storedWait("a1"), "[2,3] from dev")
	server.accepts("PATCH", "/v1/tickets/a2", `{"waitsFor":[3],"holdLaneId":"dev"}`, &ticket)
	server.refuses("PATCH", "/v1/tickets/a3", `{"waitsFor":[1],"holdLaneId":"dev"}`, 400, "#3 waits for #1, #1 waits for #2, #2 waits for #3")

	server.refuses("PATCH", "/v1/tickets/a1", `{"waitsFor":null,"holdLaneId":null,"fromWaitsFor":[2]}`, 409, "has changed")
	server.accepts("PATCH", "/v1/tickets/a1", `{"waitsFor":[3],"fromWaitsFor":[2,3]}`, &ticket)
	server.equal("#392 the shorter wait", storedWait("a1"), "[3] from dev")
	server.accepts("PATCH", "/v1/tickets/a1", `{"waitsFor":null,"holdLaneId":null,"fromWaitsFor":[3]}`, &ticket)
	server.equal("#392 the cleared wait", storedWait("a1"), "nothing")
	server.refuses("PATCH", "/v1/tickets/a1", `{"waitsFor":null,"holdLaneId":null,"fromWaitsFor":[3]}`, 409, "has changed")
}

func TestDeletingAnAwaitedTicketOrHoldLaneLeavesTheWaitReadable(t *testing.T) {
	server := newBoardServer(t)
	var ticket struct {
		WaitsFor   []int64
		HoldLaneID string
	}
	server.accepts("PATCH", "/v1/tickets/a1", `{"waitsFor":[2],"holdLaneId":"pr"}`, &ticket)
	server.accepts("PATCH", "/v1/tickets/a1", `{"holdLaneId":null}`, &ticket)
	server.accepts("PATCH", "/v1/tickets/a1", `{"holdLaneId":"pr"}`, &ticket)
	for _, path := range []string{"/v1/tickets/a2", "/v1/lanes/pr?project=/repo-a"} {
		if response := server.send("DELETE", path, ""); response.Code >= 300 {
			t.Fatalf("#392: DELETE %s gave %d %s", path, response.Code, strings.TrimSpace(response.Body.String()))
		}
	}
	server.accepts("PATCH", "/v1/tickets/a1", `{"waitsFor":null,"holdLaneId":null,"fromWaitsFor":[2]}`, &ticket)
}
