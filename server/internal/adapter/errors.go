package adapter

import "errors"

var (
	ErrInvalid             = errors.New("the request is invalid")
	ErrNotFound            = errors.New("not found")
	ErrGuardFailed         = errors.New("the current state does not match the expected state")
	ErrWorkflowLocked      = errors.New("the workflow is locked")
	ErrDatabaseUnavailable = errors.New("the database is unavailable")
)
