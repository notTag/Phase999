package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
)

const defaultPort = 7338

type config struct {
	databaseURL string
	port        int
	dataFolder  string
}

func databaseURLFrom(getenv func(string) string) (string, error) {
	databaseURL := getenv("DATABASE_URL")
	if databaseURL == "" {
		return "", errors.New("DATABASE_URL is not set: set it to a Postgres connection string")
	}
	return databaseURL, nil
}

func serverConfigFrom(getenv func(string) string) (config, error) {
	databaseURL, err := databaseURLFrom(getenv)
	if err != nil {
		return config{}, err
	}
	port, err := portFrom(getenv("PHASE999_API_PORT"))
	if err != nil {
		return config{}, err
	}
	dataFolder, err := dataFolderFrom(getenv("PHASE999_USER_DATA"))
	if err != nil {
		return config{}, err
	}
	return config{databaseURL: databaseURL, port: port, dataFolder: dataFolder}, nil
}

func portFrom(setting string) (int, error) {
	if setting == "" {
		return defaultPort, nil
	}
	port, err := strconv.Atoi(setting)
	if err != nil || port < 1 || port > 65535 {
		return 0, fmt.Errorf("PHASE999_API_PORT is %q: set it to a number from 1 to 65535", setting)
	}
	return port, nil
}

func dataFolderFrom(setting string) (string, error) {
	if setting != "" {
		return setting, nil
	}
	homeFolder, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(homeFolder, "Library", "Application Support", "Phase999"), nil
}
