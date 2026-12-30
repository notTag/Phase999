package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/notTag/Phase999/server/internal/adapter"
)

type fakeGateway struct {
	adapter.Gateway
	err error
}

func (gateway fakeGateway) SchemaVersion(context.Context) (int64, error) {
	return 12, gateway.err
}

func TestResponses(t *testing.T) {
	const token = "t338-token"
	healthy := fakeGateway{}
	unavailable := fakeGateway{err: fmt.Errorf("%w: refused", adapter.ErrDatabaseUnavailable)}
	cases := []struct {
		name          string
		gateway       fakeGateway
		method        string
		path          string
		authorization string
		status        int
		code          string
	}{
		{"health", healthy, "GET", "/v1/health", "Bearer " + token, 200, ""},
		{"health without a token", healthy, "GET", "/v1/health", "", 401, "unauthorized"},
		{"health with a wrong token", healthy, "GET", "/v1/health", "Bearer wrong", 401, "unauthorized"},
		{"health with another scheme", healthy, "GET", "/v1/health", "Basic " + token, 401, "unauthorized"},
		{"health with the database down", unavailable, "GET", "/v1/health", "Bearer " + token, 503, "database_unavailable"},
		{"unexpected failure", fakeGateway{err: errors.New("secret detail")}, "GET", "/v1/health", "Bearer " + token, 500, "internal_error"},
		{"unknown path without a token", healthy, "GET", "/nope", "", 401, "unauthorized"},
		{"unknown path", healthy, "GET", "/nope", "Bearer " + token, 404, "not_found"},
		{"wrong method", healthy, "POST", "/v1/health", "Bearer " + token, 405, "method_not_allowed"},
	}
	for _, testCase := range cases {
		t.Run("#338 "+testCase.name, func(t *testing.T) {
			request := httptest.NewRequest(testCase.method, testCase.path, nil)
			request.Header.Set("Authorization", testCase.authorization)
			response := httptest.NewRecorder()
			NewHandler(adapter.New(testCase.gateway), token).ServeHTTP(response, request)

			if response.Code != testCase.status || response.Header().Get("Content-Type") != "application/json" {
				t.Fatalf("got %d %s", response.Code, response.Header().Get("Content-Type"))
			}
			if testCase.status == http.StatusOK {
				if body := response.Body.String(); body != `{"status":"ok","schemaVersion":12}`+"\n" {
					t.Fatalf("got body %s", body)
				}
				return
			}
			var body errorBody
			if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
				t.Fatalf("body is not JSON: %v", err)
			}
			if body.Error.Code != testCase.code {
				t.Fatalf("got code %q, want %q", body.Error.Code, testCase.code)
			}
			if testCase.status == http.StatusMethodNotAllowed && response.Header().Get("Allow") == "" {
				t.Fatal("the Allow header is missing")
			}
		})
	}
}

func TestErrorCodes(t *testing.T) {
	cases := []struct {
		cause  error
		status int
		code   string
	}{
		{adapter.ErrInvalid, 400, "invalid_request"},
		{adapter.ErrNotFound, 404, "not_found"},
		{adapter.ErrGuardFailed, 409, "guard_failed"},
		{adapter.ErrWorkflowLocked, 409, "workflow_locked"},
		{adapter.ErrDatabaseUnavailable, 503, "database_unavailable"},
	}
	for _, testCase := range cases {
		response := httptest.NewRecorder()
		writeFailure(response, fmt.Errorf("wrapped: %w", testCase.cause))
		var body errorBody
		if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
			t.Fatalf("#338: body is not JSON: %v", err)
		}
		if response.Code != testCase.status || body.Error.Code != testCase.code {
			t.Errorf("#338: %v gave %d %s, want %d %s", testCase.cause, response.Code, body.Error.Code, testCase.status, testCase.code)
		}
	}
}

func TestTokenResolvesToTheLocalUser(t *testing.T) {
	var receivedUser adapter.User
	respond := func(_ *http.Request, user adapter.User) (any, error) {
		receivedUser = user
		return nil, nil
	}
	request := httptest.NewRequest("GET", "/", nil)
	request.Header.Set("Authorization", "Bearer t338-token")
	requireToken("t338-token", respondJSON(respond)).ServeHTTP(httptest.NewRecorder(), request)
	if receivedUser.ID != "local" {
		t.Fatalf("#338: the handler got user %q", receivedUser.ID)
	}
}
