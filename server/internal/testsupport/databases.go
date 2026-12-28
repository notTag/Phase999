package testsupport

import (
	"context"
	"database/sql"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"testing"

	"github.com/jackc/pgx/v5"
	_ "modernc.org/sqlite"
)

const missingPostgres = "#338: TEST_DATABASE_URL is not set. Start Postgres with `docker compose up -d --wait` in server/, then set TEST_DATABASE_URL=postgres://phase999:phase999@127.0.0.1:55432/phase999"

func NewPostgresURL(t testing.TB) string {
	t.Helper()
	return newPostgresURL(t, "")
}

func NewSQLASCIIPostgresURL(t testing.TB) string {
	t.Helper()
	return newPostgresURL(t, " ENCODING 'SQL_ASCII' LOCALE 'C' TEMPLATE template0")
}

func newPostgresURL(t testing.TB, options string) string {
	t.Helper()
	administratorURL := os.Getenv("TEST_DATABASE_URL")
	if administratorURL == "" {
		t.Fatal(missingPostgres)
	}
	databaseURL, err := url.Parse(administratorURL)
	if err != nil {
		t.Fatal("#338: TEST_DATABASE_URL is not a URL")
	}
	databaseName := "t338_" + randomSuffix()
	ExecPostgres(t, administratorURL, "CREATE DATABASE "+databaseName+options)
	t.Cleanup(func() { DropPostgres(t, administratorURL, databaseName) })
	databaseURL.Path = "/" + databaseName
	return databaseURL.String()
}

func DropPostgres(t testing.TB, administratorURL, databaseName string) {
	t.Helper()
	ExecPostgres(t, administratorURL, "DROP DATABASE IF EXISTS "+databaseName+" WITH (FORCE)")
}

func DropPostgresURL(t testing.TB, databaseURL string) {
	t.Helper()
	parsed, err := url.Parse(databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	DropPostgres(t, os.Getenv("TEST_DATABASE_URL"), parsed.Path[1:])
}

func ConnectPostgres(t testing.TB, databaseURL string) *pgx.Conn {
	t.Helper()
	connection, err := pgx.Connect(context.Background(), databaseURL)
	if err != nil {
		t.Fatalf("#338: connect to Postgres: %v", err)
	}
	t.Cleanup(func() { connection.Close(context.Background()) })
	return connection
}

func ExecPostgres(t testing.TB, databaseURL, statements string) {
	t.Helper()
	connection, err := pgx.Connect(context.Background(), databaseURL)
	if err != nil {
		t.Fatalf("#338: connect to Postgres: %v", err)
	}
	defer connection.Close(context.Background())
	if _, err := connection.Exec(context.Background(), statements); err != nil {
		t.Fatalf("#338: %v", err)
	}
}

func NewSQLite(t testing.TB) (*sql.DB, string) {
	t.Helper()
	_, thisFile, _, _ := runtime.Caller(0)
	schema, err := os.ReadFile(filepath.Join(filepath.Dir(thisFile), "..", "..", "testdata", "sqlite-schema.sql"))
	if err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(t.TempDir(), "t338 source #1?.sqlite")
	location := url.URL{Scheme: "file", Path: path, RawQuery: "_pragma=journal_mode(WAL)"}
	database, err := sql.Open("sqlite", location.String())
	if err != nil {
		t.Fatal(err)
	}
	database.SetMaxOpenConns(1)
	t.Cleanup(func() { database.Close() })
	ExecSQLite(t, database, string(schema))
	ExecSQLite(t, database, "INSERT INTO users VALUES ('local', 'Nick', '2026-01-01T00:00:00.000Z')")
	return database, path
}

func ExecSQLite(t testing.TB, database *sql.DB, statements string) {
	t.Helper()
	if _, err := database.Exec(statements); err != nil {
		t.Fatalf("#338: %s: %v", statements, err)
	}
}
