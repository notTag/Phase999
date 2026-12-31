package main

import (
	"context"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/notTag/Phase999/server/internal/testsupport"
)

func environment(settings map[string]string) func(string) string {
	return func(name string) string { return settings[name] }
}

func freePort(t *testing.T) string {
	t.Helper()
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	return strconv.Itoa(listener.Addr().(*net.TCPAddr).Port)
}

func healthStatus(t *testing.T, port, token string) int {
	t.Helper()
	request, err := http.NewRequest("GET", "http://127.0.0.1:"+port+"/v1/health", nil)
	if err != nil {
		t.Fatal(err)
	}
	if token != "" {
		request.Header.Set("Authorization", "Bearer "+token)
	}
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		t.Fatalf("#338: %v", err)
	}
	defer response.Body.Close()
	return response.StatusCode
}

func TestServeAnswersHealthUntilItIsStopped(t *testing.T) {
	databaseURL := testsupport.NewPostgresURL(t)
	port := freePort(t)
	dataFolder := t.TempDir()
	settings := environment(map[string]string{
		"DATABASE_URL":       databaseURL,
		"PHASE999_API_PORT":  port,
		"PHASE999_USER_DATA": dataFolder,
	})
	ctx, stop := context.WithCancel(context.Background())
	defer stop()
	outputReader, outputWriter := io.Pipe()
	result := make(chan error, 1)
	go func() {
		err := run(ctx, []string{"serve"}, settings, outputWriter)
		outputWriter.Close()
		result <- err
	}()
	firstOutput := make([]byte, 256)
	length, err := outputReader.Read(firstOutput)
	if err != nil {
		t.Fatalf("#338: the server stopped: %v", <-result)
	}

	tokenPath := filepath.Join(dataFolder, "api-token")
	tokenFile, err := os.ReadFile(tokenPath)
	if err != nil {
		t.Fatal(err)
	}
	token := strings.TrimSpace(string(tokenFile))
	if strings.Contains(string(firstOutput[:length]), token) {
		t.Error("#338: the output contains the token")
	}
	if info, err := os.Stat(tokenPath); err != nil || info.Mode().Perm() != 0o600 {
		t.Errorf("#338: token file: %v %v", info, err)
	}
	if status := healthStatus(t, port, ""); status != 401 {
		t.Errorf("#338: without the token: %d", status)
	}
	if status := healthStatus(t, port, token); status != 200 {
		t.Errorf("#338: with the token: %d", status)
	}
	if err := run(ctx, []string{"serve"}, settings, io.Discard); err == nil || !strings.Contains(err.Error(), "PHASE999_API_PORT") {
		t.Errorf("#338: a second server on the port gave %v", err)
	}
	testsupport.DropPostgresURL(t, databaseURL)
	if status := healthStatus(t, port, token); status != 503 {
		t.Errorf("#338: with the database gone: %d", status)
	}

	unusedConnection, err := net.Dial("tcp", "127.0.0.1:"+port)
	if err != nil {
		t.Fatal(err)
	}
	defer unusedConnection.Close()

	stop()
	select {
	case err := <-result:
		if err != nil {
			t.Errorf("#338: the stopped server gave %v", err)
		}
	case <-time.After(30 * time.Second):
		t.Error("#338: the server did not stop")
	}
}

func TestRunRefusesBadSettings(t *testing.T) {
	cases := []struct {
		name      string
		arguments []string
		settings  map[string]string
		message   string
	}{
		{"no command", nil, nil, "usage"},
		{"no database for serve", []string{"serve"}, nil, "DATABASE_URL"},
		{"no database for migrate", []string{"migrate-sqlite", "file"}, nil, "DATABASE_URL"},
		{"bad port", []string{"serve"}, map[string]string{"DATABASE_URL": "postgres://127.0.0.1/none", "PHASE999_API_PORT": "0"}, "from 1 to 65535"},
		{"port out of range", []string{"serve"}, map[string]string{"DATABASE_URL": "postgres://127.0.0.1/none", "PHASE999_API_PORT": "65536"}, "from 1 to 65535"},
		{"port that is not a number", []string{"serve"}, map[string]string{"DATABASE_URL": "postgres://127.0.0.1/none", "PHASE999_API_PORT": "api"}, "from 1 to 65535"},
	}
	for _, testCase := range cases {
		t.Run("#338 "+testCase.name, func(t *testing.T) {
			err := run(context.Background(), testCase.arguments, environment(testCase.settings), io.Discard)
			if err == nil || !strings.Contains(err.Error(), testCase.message) {
				t.Fatalf("got %v", err)
			}
		})
	}
}

func TestDefaultSettings(t *testing.T) {
	config, err := serverConfigFrom(environment(map[string]string{"DATABASE_URL": "postgres://127.0.0.1/none"}))
	if err != nil {
		t.Fatal(err)
	}
	if config.port != 7338 || !strings.HasSuffix(config.dataFolder, "/Library/Application Support/Phase999") {
		t.Fatalf("#338: defaults are %d and %s", config.port, config.dataFolder)
	}
}
