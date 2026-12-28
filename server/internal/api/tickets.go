package api

import (
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"github.com/notTag/Phase999/server/internal/adapter"
)

func (handlers handlers) listTickets(request *http.Request, _ adapter.User) (any, error) {
	query, err := ticketQueryFrom(request.URL)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.ListTickets(request.Context(), query)
}

func (handlers handlers) readTicket(request *http.Request, _ adapter.User) (any, error) {
	return handlers.adapter.Ticket(request.Context(), request.PathValue("id"))
}

func (handlers handlers) deleteTicket(request *http.Request, _ adapter.User) (any, error) {
	return struct{}{}, handlers.adapter.DeleteTicket(request.Context(), request.PathValue("id"))
}

func (handlers handlers) createTicket(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.CreateTicket(request.Context(), body)
}

func (handlers handlers) editTicket(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.EditTicket(request.Context(), request.PathValue("id"), body)
}

func (handlers handlers) moveTicket(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.MoveTicket(request.Context(), request.PathValue("id"), body)
}

func (handlers handlers) setNextLane(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.SetNextLane(request.Context(), request.PathValue("id"), body)
}

func (handlers handlers) setVersion(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.SetVersion(request.Context(), body)
}

func (handlers handlers) listLanes(request *http.Request, _ adapter.User) (any, error) {
	values, err := queryValues(request.URL, "project", "id")
	if err != nil {
		return nil, err
	}
	return handlers.adapter.ListLanes(request.Context(), values.Get("project"), values.Get("id"))
}

func ticketQueryFrom(location *url.URL) (adapter.TicketQuery, error) {
	values, err := queryValues(location, "project", "number", "numbers", "lane", "watchLane", "search", "fields", "limit")
	if err != nil {
		return adapter.TicketQuery{}, err
	}
	query := adapter.TicketQuery{
		Project:   values.Get("project"),
		Lane:      values.Get("lane"),
		WatchLane: values.Get("watchLane"),
		Search:    values.Get("search"),
	}
	if values.Has("fields") {
		query.Fields = strings.Split(values.Get("fields"), ",")
	}
	if values.Has("number") {
		if query.Number, err = positiveNumber("number", values.Get("number")); err != nil {
			return query, err
		}
	}
	if values.Has("numbers") {
		for _, token := range strings.Split(values.Get("numbers"), ",") {
			number, err := positiveNumber("numbers", token)
			if err != nil {
				return query, err
			}
			query.Numbers = append(query.Numbers, number)
		}
	}
	if values.Has("limit") {
		limit, err := positiveNumber("limit", values.Get("limit"))
		if err != nil {
			return query, err
		}
		query.Limit = int(limit)
	}
	return query, nil
}

func positiveNumber(name, token string) (int64, error) {
	number, err := strconv.ParseInt(token, 10, 64)
	if err != nil || number < 1 {
		return 0, adapter.Refuse(adapter.ErrInvalid, "%s must be a whole number above 0, not %q.", name, token)
	}
	return number, nil
}
