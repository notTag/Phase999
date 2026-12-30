package api

import (
	"context"
	"net/http"
	"time"

	"github.com/notTag/Phase999/server/internal/adapter"
)

const healthTimeout = 3 * time.Second

type handlers struct {
	adapter *adapter.Adapter
}

func (handlers handlers) health(request *http.Request, _ adapter.User) (any, error) {
	ctx, cancel := context.WithTimeout(request.Context(), healthTimeout)
	defer cancel()
	return handlers.adapter.Health(ctx)
}
