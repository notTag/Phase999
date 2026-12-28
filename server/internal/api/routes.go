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
	}
}

func NewHandler(adapter *adapter.Adapter, token string) http.Handler {
	mux := http.NewServeMux()
	for _, route := range routes(handlers{adapter: adapter}) {
		mux.Handle(route.method+" "+route.path, respondJSON(route.respond))
	}
	return requireToken(token, jsonRoutingErrors(mux))
}
