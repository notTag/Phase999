package adapter

import "testing"

func TestAClientThatFallsBehindIsDisconnected(t *testing.T) {
	streams := newChangeStreams()
	streams.accept()
	slowClient, _, err := streams.subscribe()
	if err != nil {
		t.Fatal(err)
	}
	for range pendingChangesPerClient + 1 {
		streams.send(Change{Project: "/p"})
	}
	for range pendingChangesPerClient {
		<-slowClient
	}
	select {
	case _, isOpen := <-slowClient:
		if isOpen {
			t.Fatal("#456: the client got more changes than fit in its queue")
		}
	default:
		t.Fatal("#456: the client that missed a change is still connected")
	}
}
