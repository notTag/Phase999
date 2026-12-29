package postgres

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/notTag/Phase999/server/internal/adapter"
)

const connectionCheckInterval = 30 * time.Second

func (gateway *Gateway) ListenForChanges(ctx context.Context, onListening func(), onChange func(adapter.Change)) error {
	connection, err := pgx.ConnectConfig(ctx, gateway.pool.Config().ConnConfig)
	if err != nil {
		return classify(err)
	}
	defer closeQuickly(connection)
	if _, err := connection.Exec(ctx, "LISTEN "+changesChannel); err != nil {
		return classify(err)
	}
	onListening()
	for {
		notification, err := nextNotification(ctx, connection)
		if err != nil {
			return classify(err)
		}
		if notification == nil {
			continue
		}
		var change adapter.Change
		if err := json.Unmarshal([]byte(notification.Payload), &change); err != nil {
			return fmt.Errorf("read a change notification: %w", err)
		}
		onChange(change)
	}
}

func nextNotification(ctx context.Context, connection *pgx.Conn) (*pgconn.Notification, error) {
	waitCtx, stopWaiting := context.WithTimeout(ctx, connectionCheckInterval)
	defer stopWaiting()
	notification, err := connection.WaitForNotification(waitCtx)
	isQuiet := err != nil && waitCtx.Err() != nil && ctx.Err() == nil && !connection.IsClosed()
	if !isQuiet {
		return notification, err
	}
	pingCtx, stopPinging := context.WithTimeout(ctx, connectTimeout)
	defer stopPinging()
	return nil, connection.Ping(pingCtx)
}

func closeQuickly(connection *pgx.Conn) {
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	connection.Close(ctx)
}
