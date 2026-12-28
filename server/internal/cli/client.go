package cli

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"time"

	"github.com/notTag/Phase999/server/internal/token"
)

const requestTimeout = 60 * time.Second

type client struct {
	address   string
	token     string
	tokenPath string
}

func newClient(settings Settings) (client, error) {
	tokenPath := token.Path(settings.DataFolder)
	apiToken, err := token.Read(settings.DataFolder)
	if err != nil {
		return client{}, fmt.Errorf("Can't read the API token at %s. The server creates it, so the server must be running: %w", tokenPath, err)
	}
	return client{
		address:   fmt.Sprintf("http://127.0.0.1:%d", settings.Port),
		token:     apiToken,
		tokenPath: tokenPath,
	}, nil
}

func (client client) send(ctx context.Context, method, path string, body, result any) error {
	ctx, cancel := context.WithTimeout(ctx, requestTimeout)
	defer cancel()
	content, err := encoded(body)
	if err != nil {
		return err
	}
	request, err := http.NewRequestWithContext(ctx, method, client.address+path, bytes.NewReader(content))
	if err != nil {
		return err
	}
	request.Header.Set("Authorization", "Bearer "+client.token)
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		return fmt.Errorf("No answer from the API server at %s. It must be running: %w", client.address, err)
	}
	defer response.Body.Close()
	answer, err := io.ReadAll(response.Body)
	if err != nil {
		return fmt.Errorf("The API server at %s stopped answering: %w", client.address, err)
	}
	if response.StatusCode != http.StatusOK {
		return client.failureFrom(response.StatusCode, answer)
	}
	if err := json.Unmarshal(answer, result); err != nil {
		return fmt.Errorf("The server at %s did not answer like the API server. Check PHASE999_API_PORT.", client.address)
	}
	return nil
}

func (client client) failureFrom(status int, answer []byte) error {
	if status == http.StatusUnauthorized {
		return fmt.Errorf("The API server at %s refused the token in %s.", client.address, client.tokenPath)
	}
	var failure struct {
		Error struct {
			Message string `json:"message"`
		} `json:"error"`
	}
	if err := json.Unmarshal(answer, &failure); err != nil || failure.Error.Message == "" {
		return fmt.Errorf("The server at %s answered with status %d.", client.address, status)
	}
	return errors.New(failure.Error.Message)
}

func encoded(value any) ([]byte, error) {
	if value == nil {
		return nil, nil
	}
	var content bytes.Buffer
	encoder := json.NewEncoder(&content)
	encoder.SetEscapeHTML(false)
	err := encoder.Encode(value)
	return content.Bytes(), err
}
