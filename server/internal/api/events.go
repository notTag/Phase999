package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"github.com/notTag/Phase999/server/internal/adapter"
)

const (
	keepAliveInterval = 15 * time.Second
	eventWriteTimeout = 10 * time.Second
)

func (handlers handlers) streamChanges(*http.Request, adapter.User) (any, error) {
	changes, unsubscribe, err := handlers.adapter.SubscribeToChanges()
	if err != nil {
		return nil, err
	}
	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		defer unsubscribe()
		sendChanges(writer, request, changes)
	}), nil
}

func sendChanges(writer http.ResponseWriter, request *http.Request, changes <-chan adapter.Change) {
	writer.Header().Set("Content-Type", "text/event-stream")
	writer.Header().Set("Cache-Control", "no-store")
	if err := sendText(writer, "event: ready\ndata: {}\n\n"); err != nil {
		return
	}
	keepAlive := time.NewTicker(keepAliveInterval)
	defer keepAlive.Stop()
	for {
		var message string
		select {
		case <-request.Context().Done():
			return
		case <-keepAlive.C:
			message = ": keep-alive\n\n"
		case change, isOpen := <-changes:
			if !isOpen {
				return
			}
			data, err := json.Marshal(change)
			if err != nil {
				return
			}
			message = fmt.Sprintf("event: change\ndata: %s\n\n", data)
		}
		if err := sendText(writer, message); err != nil {
			return
		}
	}
}

func sendText(writer http.ResponseWriter, message string) error {
	connection := http.NewResponseController(writer)
	if err := connection.SetWriteDeadline(time.Now().Add(eventWriteTimeout)); err != nil {
		return err
	}
	if _, err := fmt.Fprint(writer, message); err != nil {
		return err
	}
	return connection.Flush()
}
