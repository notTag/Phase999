package adapter

import "context"

type Gateway interface {
	SchemaVersion(ctx context.Context) (int64, error)
}

type Adapter struct {
	gateway Gateway
}

type User struct {
	ID string
}

type Health struct {
	Status        string `json:"status"`
	SchemaVersion int64  `json:"schemaVersion"`
}

func New(gateway Gateway) *Adapter {
	return &Adapter{gateway: gateway}
}

func (adapter *Adapter) Health(ctx context.Context) (Health, error) {
	schemaVersion, err := adapter.gateway.SchemaVersion(ctx)
	if err != nil {
		return Health{}, err
	}
	return Health{Status: "ok", SchemaVersion: schemaVersion}, nil
}
