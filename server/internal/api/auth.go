package api

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"net/http"
	"strings"

	"github.com/notTag/Phase999/server/internal/adapter"
)

type userContextKey struct{}

var localUser = adapter.User{ID: "local"}

func requireToken(token string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		user, authenticated := userForToken(bearerToken(request), token)
		if !authenticated {
			writer.Header().Set("WWW-Authenticate", "Bearer")
			writeError(writer, http.StatusUnauthorized, "unauthorized", "a valid API token is required")
			return
		}
		ctx := context.WithValue(request.Context(), userContextKey{}, user)
		next.ServeHTTP(writer, request.WithContext(ctx))
	})
}

func bearerToken(request *http.Request) string {
	scheme, credentials, _ := strings.Cut(request.Header.Get("Authorization"), " ")
	if !strings.EqualFold(scheme, "Bearer") {
		return ""
	}
	return strings.TrimSpace(credentials)
}

func userForToken(presented, expected string) (adapter.User, bool) {
	presentedHash := sha256.Sum256([]byte(presented))
	expectedHash := sha256.Sum256([]byte(expected))
	matches := subtle.ConstantTimeCompare(presentedHash[:], expectedHash[:]) == 1
	if !matches {
		return adapter.User{}, false
	}
	return localUser, true
}

func authenticatedUser(request *http.Request) adapter.User {
	return request.Context().Value(userContextKey{}).(adapter.User)
}
