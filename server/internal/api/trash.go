package api

import (
	"net/http"

	"github.com/notTag/Phase999/server/internal/adapter"
)

func (handlers handlers) listTrash(request *http.Request, _ adapter.User) (any, error) {
	values, err := queryValues(request.URL, "project")
	if err != nil {
		return nil, err
	}
	return handlers.adapter.ListTrash(request.Context(), values.Get("project"))
}

func (handlers handlers) restoreTicket(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.RestoreTicket(request.Context(), request.PathValue("id"), body)
}

func (handlers handlers) deleteTrashedTickets(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.DeleteTrashedTickets(request.Context(), body)
}
