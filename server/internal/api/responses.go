package api

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"

	"github.com/notTag/Phase999/server/internal/adapter"
)

type responder func(request *http.Request, user adapter.User) (any, error)

type errorBody struct {
	Error errorDetail `json:"error"`
}

type errorDetail struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

var errorResponses = []struct {
	cause  error
	status int
	code   string
}{
	{adapter.ErrInvalid, http.StatusBadRequest, "invalid_request"},
	{adapter.ErrNotFound, http.StatusNotFound, "not_found"},
	{adapter.ErrGuardFailed, http.StatusConflict, "guard_failed"},
	{adapter.ErrWorkflowLocked, http.StatusConflict, "workflow_locked"},
	{adapter.ErrDatabaseUnavailable, http.StatusServiceUnavailable, "database_unavailable"},
}

func respondJSON(respond responder) http.Handler {
	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		body, err := respond(request, authenticatedUser(request))
		if err != nil {
			writeFailure(writer, err)
			return
		}
		switch body := body.(type) {
		case nil:
			writer.WriteHeader(http.StatusNoContent)
		case http.Handler:
			body.ServeHTTP(writer, request)
		default:
			writeJSON(writer, http.StatusOK, body)
		}
	})
}

func writeFailure(writer http.ResponseWriter, err error) {
	for _, response := range errorResponses {
		if errors.Is(err, response.cause) {
			writeError(writer, response.status, response.code, messageOf(err, response.cause))
			return
		}
	}
	log.Printf("request failed: %v", err)
	writeError(writer, http.StatusInternalServerError, "internal_error", "the server could not complete the request")
}

func messageOf(err, cause error) string {
	var refusal *adapter.Refusal
	if errors.As(err, &refusal) {
		return refusal.Error()
	}
	return cause.Error()
}

func writeError(writer http.ResponseWriter, status int, code, message string) {
	writeJSON(writer, status, errorBody{Error: errorDetail{Code: code, Message: message}})
}

func writeJSON(writer http.ResponseWriter, status int, body any) {
	writer.Header().Set("Content-Type", "application/json")
	writer.WriteHeader(status)
	encoder := json.NewEncoder(writer)
	encoder.SetEscapeHTML(false)
	if err := encoder.Encode(body); err != nil {
		log.Printf("write response: %v", err)
	}
}

func jsonRoutingErrors(mux *http.ServeMux) http.Handler {
	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		routingErrorHandler, matchedPattern := mux.Handler(request)
		if matchedPattern != "" {
			mux.ServeHTTP(writer, request)
			return
		}
		discarded := &bodyDiscarder{ResponseWriter: writer}
		routingErrorHandler.ServeHTTP(discarded, request)
		if discarded.status == http.StatusMethodNotAllowed {
			writeError(writer, discarded.status, "method_not_allowed", "this path does not support "+request.Method)
			return
		}
		writeError(writer, http.StatusNotFound, "not_found", "no such route")
	})
}

type bodyDiscarder struct {
	http.ResponseWriter
	status int
}

func (discarder *bodyDiscarder) WriteHeader(status int) {
	discarder.status = status
}

func (discarder *bodyDiscarder) Write(body []byte) (int, error) {
	return len(body), nil
}
