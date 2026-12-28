package adapter

import (
	"context"
	"log"
	"sync"
	"time"
)

const (
	pendingChangesPerClient = 64
	reconnectDelay          = time.Second
)

type Change struct {
	Project  string `json:"project,omitempty"`
	ClientID string `json:"clientId,omitempty"`
}

type clientIDKey struct{}

func WithClientID(ctx context.Context, clientID string) context.Context {
	return context.WithValue(ctx, clientIDKey{}, clientID)
}

func ClientIDFrom(ctx context.Context) string {
	clientID, _ := ctx.Value(clientIDKey{}).(string)
	return clientID
}

type changeStreams struct {
	mutex       sync.Mutex
	isListening bool
	open        map[chan Change]bool
}

func newChangeStreams() *changeStreams {
	return &changeStreams{open: map[chan Change]bool{}}
}

func (adapter *Adapter) RelayChanges(ctx context.Context) {
	for ctx.Err() == nil {
		err := adapter.gateway.ListenForChanges(ctx, adapter.streams.accept, adapter.streams.send)
		adapter.streams.closeAll()
		if ctx.Err() != nil {
			return
		}
		log.Printf("the change listener stopped, reconnecting: %v", err)
		select {
		case <-ctx.Done():
		case <-time.After(reconnectDelay):
		}
	}
}

func (adapter *Adapter) SubscribeToChanges() (changes <-chan Change, unsubscribe func(), err error) {
	return adapter.streams.subscribe()
}

func (streams *changeStreams) accept() {
	streams.mutex.Lock()
	defer streams.mutex.Unlock()
	streams.isListening = true
}

func (streams *changeStreams) subscribe() (<-chan Change, func(), error) {
	streams.mutex.Lock()
	defer streams.mutex.Unlock()
	if !streams.isListening {
		return nil, nil, Refuse(ErrDatabaseUnavailable, "The server is not listening for changes yet. Try again shortly.")
	}
	stream := make(chan Change, pendingChangesPerClient)
	streams.open[stream] = true
	return stream, func() { streams.remove(stream) }, nil
}

func (streams *changeStreams) remove(stream chan Change) {
	streams.mutex.Lock()
	defer streams.mutex.Unlock()
	delete(streams.open, stream)
}

func (streams *changeStreams) send(change Change) {
	streams.mutex.Lock()
	defer streams.mutex.Unlock()
	for stream := range streams.open {
		select {
		case stream <- change:
		default:
			delete(streams.open, stream)
			close(stream)
		}
	}
}

func (streams *changeStreams) closeAll() {
	streams.mutex.Lock()
	defer streams.mutex.Unlock()
	streams.isListening = false
	for stream := range streams.open {
		close(stream)
	}
	clear(streams.open)
}
