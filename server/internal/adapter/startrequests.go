package adapter

const (
	startRequestColumn = "start_request_json"
	startRefusalColumn = "start_refusal_json"
	startRequestGuard  = "fromStartRequest"
)

func waitingRequestID(ticket Row) string {
	request, _ := decode[map[string]string](startRequest.read(ticket[startRequestColumn]))
	return request["id"]
}

func takeStartRequestGuard(body Object) (expectedID string, isSent bool, err error) {
	_, isSent = body[startRequestGuard]
	expectedID, err = optionalString(body, startRequestGuard)
	delete(body, startRequestGuard)
	return expectedID, isSent, err
}

func requireWaitingRequest(ticket Row, expectedID string) error {
	if waitingRequestID(ticket) == expectedID {
		return nil
	}
	return Refuse(ErrGuardFailed, "The start request of ticket #%d has changed. Nothing was changed.", ticket["number"])
}

func clearRefusalOnNewRequest(changes Row) {
	if changes[startRequestColumn] != nil {
		changes[startRefusalColumn] = nil
	}
}
