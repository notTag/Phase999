package api

import (
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strings"

	"github.com/notTag/Phase999/server/internal/adapter"
)

const (
	maxBodyBytes      = 64 << 20
	clientIDHeader    = "X-Client-Id"
	maxClientIDLength = 200
)

func withClientID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		clientID := request.Header.Get(clientIDHeader)
		if len(clientID) > maxClientIDLength {
			writeFailure(writer, adapter.Refuse(adapter.ErrInvalid, "%s is over %d characters.", clientIDHeader, maxClientIDLength))
			return
		}
		next.ServeHTTP(writer, request.WithContext(adapter.WithClientID(request.Context(), clientID)))
	})
}

func objectIn(request *http.Request) (adapter.Object, error) {
	content, err := io.ReadAll(http.MaxBytesReader(nil, request.Body, maxBodyBytes))
	if err != nil {
		return nil, adapter.Refuse(adapter.ErrInvalid, "The request body can't be read, or is over %d MiB.", maxBodyBytes>>20)
	}
	var body adapter.Object
	if err := json.Unmarshal(content, &body); err != nil || body == nil {
		return nil, adapter.Refuse(adapter.ErrInvalid, "The request body must be a JSON object.")
	}
	return body, nil
}

func queryValues(location *url.URL, validNames ...string) (url.Values, error) {
	values, err := optionalQueryValues(location, validNames...)
	if err == nil && !values.Has("project") {
		return nil, adapter.Refuse(adapter.ErrInvalid, "project is required.")
	}
	return values, err
}

func optionalQueryValues(location *url.URL, validNames ...string) (url.Values, error) {
	values, err := knownQueryValues(location, validNames...)
	if err != nil {
		return nil, err
	}
	for name, sent := range values {
		if len(sent) != 1 || sent[0] == "" {
			return nil, adapter.Refuse(adapter.ErrInvalid, "%s needs one value.", name)
		}
	}
	return values, nil
}

func knownQueryValues(location *url.URL, validNames ...string) (url.Values, error) {
	values, err := url.ParseQuery(location.RawQuery)
	if err != nil {
		return nil, adapter.Refuse(adapter.ErrInvalid, "The query string can't be read.")
	}
	for name := range values {
		if !slices.Contains(validNames, name) {
			return nil, adapter.Refuse(adapter.ErrInvalid, "Unknown parameter %s. Valid parameters: %s", name, strings.Join(validNames, ", "))
		}
	}
	return values, nil
}
