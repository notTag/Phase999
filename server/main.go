package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/signal"
	"regexp"
	"strconv"
	"syscall"
	"time"

	"github.com/notTag/Phase999/server/internal/adapter"
	"github.com/notTag/Phase999/server/internal/api"
	"github.com/notTag/Phase999/server/internal/cli"
	"github.com/notTag/Phase999/server/internal/migration"
	"github.com/notTag/Phase999/server/internal/postgres"
	"github.com/notTag/Phase999/server/internal/token"
)

const (
	usage             = "usage: server serve | server migrate-sqlite <file> | server ticket … | server lanes … (see server --help)"
	readHeaderTimeout = 10 * time.Second
	shutdownTimeout   = 5 * time.Second
)

var lineBreaks = regexp.MustCompile(`\s*\n\s*`)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM, syscall.SIGHUP)
	err := run(ctx, os.Args[1:], os.Getenv, os.Stdout)
	stop()
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

func onOneLine(text string) string {
	return lineBreaks.ReplaceAllString(text, " ")
}

func run(ctx context.Context, arguments []string, getenv func(string) string, output io.Writer) error {
	switch {
	case cli.Handles(arguments):
		return runCLI(ctx, arguments, getenv, output)
	case len(arguments) == 1 && arguments[0] == "serve":
		return serve(ctx, getenv, output)
	case len(arguments) == 2 && arguments[0] == "migrate-sqlite":
		return migrateSQLite(ctx, arguments[1], getenv, output)
	default:
		return errors.New(usage)
	}
}

func runCLI(ctx context.Context, arguments []string, getenv func(string) string, output io.Writer) error {
	port, err := portFrom(getenv("PHASE999_API_PORT"))
	if err != nil {
		return err
	}
	dataFolder, err := dataFolderFrom(getenv("PHASE999_USER_DATA"))
	if err != nil {
		return err
	}
	err = cli.Run(ctx, arguments, cli.Settings{Port: port, DataFolder: dataFolder}, output)
	if err != nil {
		return errors.New(onOneLine(err.Error()))
	}
	return nil
}

func serve(ctx context.Context, getenv func(string) string, output io.Writer) error {
	config, err := serverConfigFrom(getenv)
	if err != nil {
		return err
	}
	address := net.JoinHostPort("127.0.0.1", strconv.Itoa(config.port))
	listener, err := net.Listen("tcp", address)
	if err != nil {
		return fmt.Errorf("can't listen on %s, set PHASE999_API_PORT to a free port: %w", address, err)
	}
	defer listener.Close()

	gateway, err := postgres.Open(ctx, config.databaseURL)
	if err != nil {
		return err
	}
	defer gateway.Close()
	if err := gateway.EnsureSchema(ctx); err != nil {
		return err
	}
	apiToken, err := token.Ensure(config.dataFolder)
	if err != nil {
		return err
	}

	boardAdapter := adapter.New(gateway)
	go boardAdapter.RelayChanges(ctx)
	fmt.Fprintf(output, "Listening on http://%s\n", address)
	return serveUntilDone(ctx, listener, api.NewHandler(boardAdapter, apiToken))
}

func serveUntilDone(ctx context.Context, listener net.Listener, handler http.Handler) error {
	server := &http.Server{Handler: handler, ReadHeaderTimeout: readHeaderTimeout}
	serveResult := make(chan error, 1)
	go func() { serveResult <- server.Serve(listener) }()

	select {
	case err := <-serveResult:
		return err
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
		defer cancel()
		err := server.Shutdown(shutdownCtx)
		if errors.Is(err, context.DeadlineExceeded) {
			return server.Close()
		}
		return err
	}
}

func migrateSQLite(ctx context.Context, sourcePath string, getenv func(string) string, output io.Writer) error {
	databaseURL, err := databaseURLFrom(getenv)
	if err != nil {
		return err
	}
	gateway, err := postgres.Open(ctx, databaseURL)
	if err != nil {
		return err
	}
	defer gateway.Close()
	return migration.Run(ctx, sourcePath, gateway, output)
}
