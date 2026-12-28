package adapter

import "context"

type Gateway interface {
	SchemaVersion(ctx context.Context) (int64, error)
	HasProject(ctx context.Context, projectPath string) (bool, error)
	ListTickets(ctx context.Context, query TicketQuery, columns []string) ([]Row, error)
	ReadTicket(ctx context.Context, id string, columns []string) (Row, error)
	ListLanes(ctx context.Context, projectPath string, columns []string) ([]Row, error)
	DeleteTicket(ctx context.Context, id string) error
	InTransaction(ctx context.Context, work func(Transaction) error) error
}

type Transaction interface {
	LockProject(ctx context.Context, projectPath string) (found bool, err error)
	LockTicket(ctx context.Context, id string) (Row, error)
	LockTickets(ctx context.Context, projectPath string, numbers []int64) ([]Row, error)
	LockLane(ctx context.Context, projectPath, laneID string) (Row, error)
	NextTicketNumber(ctx context.Context, projectPath string) (int64, error)
	EnsureUser(ctx context.Context, id string) error
	InsertTicket(ctx context.Context, values Row) error
	UpdateTicket(ctx context.Context, id string, changes Row) error
	ReadTicket(ctx context.Context, id string, columns []string) (Row, error)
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
