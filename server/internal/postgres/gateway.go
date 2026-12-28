package postgres

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/notTag/Phase999/server/internal/adapter"
)

const connectTimeout = 5 * time.Second

type Gateway struct {
	pool *pgxpool.Pool
}

func Open(ctx context.Context, databaseURL string) (*Gateway, error) {
	config, err := pgxpool.ParseConfig(databaseURL)
	if err != nil || databaseNameHoldsCredentials(config) {
		return nil, errors.New("DATABASE_URL is not a valid Postgres connection string, such as postgres://user:password@127.0.0.1:5432/phase999. Percent-encode special characters in the password, such as / as %2F")
	}
	if config.ConnConfig.ConnectTimeout == 0 {
		config.ConnConfig.ConnectTimeout = connectTimeout
	}
	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		return nil, err
	}
	return &Gateway{pool: pool}, nil
}

func databaseNameHoldsCredentials(config *pgxpool.Config) bool {
	return strings.Contains(config.ConnConfig.Database, "@")
}

func (gateway *Gateway) Close() {
	gateway.pool.Close()
}

func (gateway *Gateway) SchemaVersion(ctx context.Context) (int64, error) {
	var version int64
	err := gateway.pool.QueryRow(ctx, "SELECT version FROM schema_meta").Scan(&version)
	return version, classify(err)
}

func (gateway *Gateway) inTransaction(ctx context.Context, work func(tx pgx.Tx) error) error {
	options := pgx.TxOptions{IsoLevel: pgx.ReadCommitted}
	return classify(pgx.BeginTxFunc(ctx, gateway.pool, options, work))
}

func classify(err error) error {
	if err == nil {
		return nil
	}
	var refusal *adapter.Refusal
	if errors.As(err, &refusal) {
		return err
	}
	if isUnstorableText(err) {
		return adapter.Refuse(adapter.ErrInvalid, "Text can't contain NUL characters or invalid UTF-8.")
	}
	if isOutage(err) {
		return fmt.Errorf("%w: %w", adapter.ErrDatabaseUnavailable, err)
	}
	return err
}

func isUnstorableText(err error) bool {
	const characterNotInRepertoire = "22021"
	var postgresError *pgconn.PgError
	return errors.As(err, &postgresError) && postgresError.Code == characterNotInRepertoire
}

func isOutage(err error) bool {
	var connectError *pgconn.ConnectError
	if errors.As(err, &connectError) {
		return true
	}
	var postgresError *pgconn.PgError
	if errors.As(err, &postgresError) {
		return isOutageCode(postgresError.Code)
	}
	var networkError net.Error
	return errors.As(err, &networkError) ||
		errors.Is(err, io.EOF) ||
		errors.Is(err, io.ErrUnexpectedEOF) ||
		errors.Is(err, context.DeadlineExceeded) ||
		pgconn.SafeToRetry(err)
}

func isOutageCode(code string) bool {
	const connectionException, insufficientResources, operatorIntervention = "08", "53", "57P"
	return strings.HasPrefix(code, connectionException) ||
		strings.HasPrefix(code, insufficientResources) ||
		strings.HasPrefix(code, operatorIntervention)
}
