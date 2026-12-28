package token

import (
	"crypto/rand"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

const (
	fileName      = "api-token"
	ownerOnlyFile = 0o600
	ownerOnlyDir  = 0o700
)

func Path(dataFolder string) string {
	return filepath.Join(dataFolder, fileName)
}

func Read(dataFolder string) (string, error) {
	return read(Path(dataFolder))
}

func Ensure(dataFolder string) (string, error) {
	tokenPath := Path(dataFolder)
	existing, err := read(tokenPath)
	if !errors.Is(err, fs.ErrNotExist) {
		return existing, err
	}
	if err := createOnce(dataFolder, tokenPath); err != nil {
		return "", fmt.Errorf("create the API token: %w", err)
	}
	return read(tokenPath)
}

func read(tokenPath string) (string, error) {
	info, err := os.Stat(tokenPath)
	if err != nil {
		return "", err
	}
	if info.Mode().Perm()&^ownerOnlyFile != 0 {
		if err := os.Chmod(tokenPath, ownerOnlyFile); err != nil {
			return "", err
		}
	}
	content, err := os.ReadFile(tokenPath)
	if err != nil {
		return "", err
	}
	token := strings.TrimSpace(string(content))
	if token == "" {
		return "", fmt.Errorf("%s is empty: delete it and start the server again to create a new token", tokenPath)
	}
	return token, nil
}

func createOnce(dataFolder, tokenPath string) error {
	if err := os.MkdirAll(dataFolder, ownerOnlyDir); err != nil {
		return err
	}
	draft, err := os.CreateTemp(dataFolder, fileName+".draft-*")
	if err != nil {
		return err
	}
	defer os.Remove(draft.Name())

	_, writeErr := draft.WriteString(rand.Text() + rand.Text() + "\n")
	syncErr := draft.Sync()
	closeErr := draft.Close()
	if err := errors.Join(writeErr, syncErr, closeErr); err != nil {
		return err
	}

	err = os.Link(draft.Name(), tokenPath)
	if errors.Is(err, fs.ErrExist) {
		return nil
	}
	return err
}
