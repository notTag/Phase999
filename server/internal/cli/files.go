package cli

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

func mainCheckoutPath() (string, error) {
	output, err := exec.Command("git", "rev-parse", "--path-format=absolute", "--git-common-dir").Output()
	if err != nil {
		return "", errors.New("Not inside a git repo; pass --project <path>.")
	}
	return filepath.Dir(strings.TrimSuffix(string(output), "\n")), nil
}

func readTextFile(path string) (string, error) {
	absolutePath, err := filepath.Abs(path)
	if err != nil {
		return "", err
	}
	content, err := os.ReadFile(absolutePath)
	if errors.Is(err, fs.ErrNotExist) {
		return "", fmt.Errorf("No file at %s", absolutePath)
	}
	return string(content), err
}

func readJSONFile(path string) (json.RawMessage, error) {
	text, err := readTextFile(path)
	if err != nil {
		return nil, err
	}
	if !json.Valid([]byte(text)) {
		return nil, fmt.Errorf("%s is not valid JSON.", path)
	}
	return json.RawMessage(text), nil
}

func readImagePaths(path, attachmentsRoot string) ([]string, error) {
	content, err := readJSONFile(path)
	if err != nil {
		return nil, err
	}
	errNotPaths := fmt.Errorf("%s must hold a JSON array of absolute paths.", path)
	var imagePaths []string
	if err := json.Unmarshal(content, &imagePaths); err != nil || imagePaths == nil {
		return nil, errNotPaths
	}
	for _, imagePath := range imagePaths {
		if !filepath.IsAbs(imagePath) {
			return nil, errNotPaths
		}
		if _, err := os.Stat(imagePath); err != nil {
			return nil, fmt.Errorf("No image at %s", imagePath)
		}
		if !isInside(imagePath, attachmentsRoot) {
			return nil, fmt.Errorf("The app only shows images inside %s, not %s", attachmentsRoot, imagePath)
		}
	}
	return imagePaths, nil
}

func isInside(path, folder string) bool {
	relativePath, err := filepath.Rel(folder, path)
	return err == nil && relativePath != "." && !strings.HasPrefix(relativePath, "..")
}
