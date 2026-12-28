package api

import (
	"net/http"

	"github.com/notTag/Phase999/server/internal/adapter"
)

type route struct {
	method  string
	path    string
	respond responder
}

func routes(handlers handlers) []route {
	return []route{
		{http.MethodGet, "/v1/health", handlers.health},
		{http.MethodGet, "/v1/tickets", handlers.listTickets},
		{http.MethodPost, "/v1/tickets", handlers.createTicket},
		{http.MethodPost, "/v1/tickets/version", handlers.setVersion},
		{http.MethodGet, "/v1/tickets/{id}", handlers.readTicket},
		{http.MethodPatch, "/v1/tickets/{id}", handlers.editTicket},
		{http.MethodDelete, "/v1/tickets/{id}", handlers.deleteTicket},
		{http.MethodPost, "/v1/tickets/{id}/move", handlers.moveTicket},
		{http.MethodPut, "/v1/tickets/{id}/next-lane", handlers.setNextLane},
		{http.MethodGet, "/v1/lanes", handlers.listLanes},
	}
}

func NewHandler(adapter *adapter.Adapter, token string) http.Handler {
	mux := http.NewServeMux()
	for _, route := range routes(handlers{adapter: adapter}) {
		mux.Handle(route.method+" "+route.path, respondJSON(route.respond))
	}
	return requireToken(token, jsonRoutingErrors(mux))
}
