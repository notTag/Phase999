package api

import (
	"net/http"

	"github.com/notTag/Phase999/server/internal/adapter"
)

func (handlers handlers) listWorkflows(request *http.Request, _ adapter.User) (any, error) {
	const fullLanes = "full"
	values, err := queryValues(request.URL, "project", "lanes")
	if err != nil {
		return nil, err
	}
	if values.Has("lanes") && values.Get("lanes") != fullLanes {
		return nil, adapter.Refuse(adapter.ErrInvalid, "lanes can only be %s.", fullLanes)
	}
	return handlers.adapter.ListWorkflows(request.Context(), values.Get("project"), values.Has("lanes"))
}

func (handlers handlers) createWorkflow(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.CreateWorkflow(request.Context(), body)
}

func (handlers handlers) activateWorkflow(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.ActivateWorkflow(request.Context(), request.PathValue("id"), body)
}

func (handlers handlers) editWorkflow(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.EditWorkflow(request.Context(), request.PathValue("id"), body)
}

func (handlers handlers) deleteWorkflow(request *http.Request, _ adapter.User) (any, error) {
	values, err := queryValues(request.URL, "project")
	if err != nil {
		return nil, err
	}
	return nil, handlers.adapter.DeleteWorkflow(request.Context(), values.Get("project"), request.PathValue("id"))
}

func (handlers handlers) editWorkflowLane(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	lane, err := handlers.adapter.EditWorkflowLane(request.Context(), request.PathValue("id"), request.PathValue("laneId"), body)
	if lane == nil {
		return nil, err
	}
	return lane, err
}
