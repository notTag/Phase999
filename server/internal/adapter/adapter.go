package adapter

import "context"

type Gateway interface {
	SchemaVersion(ctx context.Context) (int64, error)
	HasProject(ctx context.Context, projectPath string) (bool, error)
	ListTickets(ctx context.Context, query TicketQuery, columns []string) ([]Row, error)
	ReadTicket(ctx context.Context, id string, columns []string) (Row, error)
	ListLanes(ctx context.Context, projectPath string, columns []string) ([]Row, error)
	CountClosedTickets(ctx context.Context, userID string, projectPaths []string, windows MetricWindows) ([]Row, error)
	InSnapshot(ctx context.Context, work func(Reader) error) error
	InTransaction(ctx context.Context, work func(Transaction) error) error
	InExclusiveTransaction(ctx context.Context, work func(Transaction) error) error
	ListenForChanges(ctx context.Context, onListening func(), onChange func(Change)) error
}

type Selection struct {
	Table   string
	Columns []string
	Match   Row
	OrderBy []string
}

type Reader interface {
	Rows(ctx context.Context, selection Selection) ([]Row, error)
}

type Transaction interface {
	Reader
	Insert(ctx context.Context, table string, values Row) error
	InsertSaved(ctx context.Context, table string, savedRow Row) error
	InsertIfMissing(ctx context.Context, table string, values Row) error
	Save(ctx context.Context, table string, keyColumns []string, values Row) error
	Update(ctx context.Context, table string, match, changes Row) error
	Delete(ctx context.Context, table string, match Row) error
	LockProject(ctx context.Context, projectPath string) (found bool, err error)
	LockTicket(ctx context.Context, id string) (Row, error)
	LockQuestion(ctx context.Context, id string) (Row, error)
	LockTrashedTickets(ctx context.Context, ids []string) ([]Row, error)
	LockTickets(ctx context.Context, projectPath string, numbers []int64) ([]Row, error)
	LockLane(ctx context.Context, projectPath, laneID string) (Row, error)
	NextTicketNumber(ctx context.Context, projectPath string) (int64, error)
	EnsureUser(ctx context.Context, id string) error
	ReadTicket(ctx context.Context, id string, columns []string) (Row, error)
}

type Adapter struct {
	gateway Gateway
	streams *changeStreams
}

type User struct {
	ID string
}

type Health struct {
	Status        string `json:"status"`
	SchemaVersion int64  `json:"schemaVersion"`
}

func New(gateway Gateway) *Adapter {
	return &Adapter{gateway: gateway, streams: newChangeStreams()}
}

func (adapter *Adapter) Health(ctx context.Context) (Health, error) {
	schemaVersion, err := adapter.gateway.SchemaVersion(ctx)
	if err != nil {
		return Health{}, err
	}
	return Health{Status: "ok", SchemaVersion: schemaVersion}, nil
}
