package token

import (
	"os"
	"path/filepath"
	"sync"
	"testing"
)

func TestEnsureCreatesOneOwnerOnlyToken(t *testing.T) {
	folder := filepath.Join(t.TempDir(), "new", "folder")
	const servers = 20
	tokens := make([]string, servers)
	var group sync.WaitGroup
	for index := range servers {
		group.Go(func() {
			created, err := Ensure(folder)
			if err != nil {
				t.Errorf("#338: %v", err)
			}
			tokens[index] = created
		})
	}
	group.Wait()
	for _, created := range tokens {
		if created != tokens[0] || len(created) < 32 {
			t.Fatalf("#338: servers disagree on the token or it is short: %d characters", len(created))
		}
	}
	requireMode(t, filepath.Join(folder, fileName), ownerOnlyFile)
	entries, err := os.ReadDir(folder)
	if err != nil || len(entries) != 1 {
		t.Fatalf("#338: drafts left behind: %v %v", entries, err)
	}
}

func TestEnsureTightensAnExistingToken(t *testing.T) {
	folder := t.TempDir()
	tokenPath := filepath.Join(folder, fileName)
	if err := os.WriteFile(tokenPath, []byte("existing\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	existing, err := Ensure(folder)
	if err != nil || existing != "existing" {
		t.Fatalf("#338: got %q, %v", existing, err)
	}
	requireMode(t, tokenPath, ownerOnlyFile)
}

func TestEnsureRefusesAnEmptyToken(t *testing.T) {
	folder := t.TempDir()
	if err := os.WriteFile(filepath.Join(folder, fileName), []byte("\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := Ensure(folder); err == nil {
		t.Fatal("#338: an empty token was accepted")
	}
}

func requireMode(t *testing.T, path string, expected os.FileMode) {
	t.Helper()
	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	if info.Mode().Perm() != expected {
		t.Fatalf("#338: mode is %o, want %o", info.Mode().Perm(), expected)
	}
}
