package adapter

import (
	"errors"
	"fmt"
)

var (
	ErrInvalid             = errors.New("the request is invalid")
	ErrNotFound            = errors.New("not found")
	ErrGuardFailed         = errors.New("the current state does not match the expected state")
	ErrWorkflowLocked      = errors.New("the workflow is locked")
	ErrDatabaseUnavailable = errors.New("the database is unavailable")
)

type Refusal struct {
	cause   error
	message string
}

func Refuse(cause error, format string, arguments ...any) error {
	return &Refusal{cause: cause, message: fmt.Sprintf(format, arguments...)}
}

func (refusal *Refusal) Error() string { return refusal.message }

func (refusal *Refusal) Unwrap() error { return refusal.cause }
