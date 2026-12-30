package api_test

import "testing"

func TestStartRequests(t *testing.T) {
	const (
		first   = `{"id":"r1","laneId":"prd"}`
		second  = `{"id":"r2","laneId":"prd"}`
		refusal = `{"id":"r1","laneId":"prd","reason":"No <branch>"}`
	)
	server := newBoardServer(t)
	stored := func() string {
		return server.text("SELECT coalesce(start_request_json, 'none') || ' ' || coalesce(start_refusal_json, 'none') FROM tickets WHERE id = 'a1'")
	}
	var ticket ticketBody
	change := func(body string) {
		t.Helper()
		server.accepts("PATCH", "/v1/tickets/a1", body, &ticket)
	}
	conflicts := func(body string) {
		t.Helper()
		server.refuses("PATCH", "/v1/tickets/a1", body, 409, "start request of ticket #1 has changed")
	}
	const claimFirst = `{"startRequest":null,"startRefusal":null,"fromStartRequest":"r1"}`
	const refuseFirst = `{"startRefusal":` + refusal + `,"fromStartRequest":null}`

	conflicts(claimFirst)
	change(refuseFirst)
	server.equal("#441 the refusal", stored(), "none "+refusal)
	change(`{"startRequest":{"laneId":"prd","extra":1,"id":"r1"}}`)
	server.equal("#441 a request clears the refusal", stored(), first+" none")
	change(`{"startRefusal":` + refusal + `}`)
	server.equal("#441 without a guard", stored(), first+" "+refusal)
	change(`{"title":"Renamed"}`)
	server.equal("#441 after another edit", stored(), first+" "+refusal)
	change(claimFirst)
	server.equal("#441 a claim clears both", stored(), "none none")
	conflicts(claimFirst)

	change(`{"startRequest":` + first + `}`)
	change(`{"startRequest":` + second + `}`)
	conflicts(claimFirst)
	conflicts(refuseFirst)
	server.equal("#441 the newer request", stored(), second+" none")

	change(`{"startRequest":null}`)
	change(refuseFirst)
	server.accepts("POST", "/v1/tickets/a1/move", `{"to":"dev","edit":{"startRequest":`+second+`}}`, &struct{}{})
	server.equal("#441 a request written with a move", stored(), second+" none")
	server.refuses("PATCH", "/v1/tickets/gone", claimFirst, 404, "does not exist")
}

func TestStartRequestsRefuseOtherShapes(t *testing.T) {
	server := newBoardServer(t)
	for _, body := range []string{
		`{"startRequest":{"id":"r1"}}`,
		`{"startRequest":{"laneId":"prd"}}`,
		`{"startRequest":{"id":" ","laneId":"prd"}}`,
		`{"startRequest":{"ID":"r1","laneId":"prd"}}`,
		`{"startRequest":{"id":1,"laneId":"prd"}}`,
		`{"startRequest":"prd"}`,
		`{"startRefusal":{"id":"r1","laneId":"prd"}}`,
		`{"startRefusal":{"id":"r1","laneId":"prd","reason":""}}`,
	} {
		server.refuses("PATCH", "/v1/tickets/a1", body, 400, "must be an object like")
	}
	for _, guard := range []string{`""`, `1`, `{}`} {
		server.refuses("PATCH", "/v1/tickets/a1", `{"startRequest":null,"fromStartRequest":`+guard+`}`, 400, "fromStartRequest must be text")
	}
}
