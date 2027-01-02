package api

import (
	"net/http"

	"github.com/notTag/Phase999/server/internal/adapter"
)

func (handlers handlers) listLaneStore(request *http.Request, _ adapter.User) (any, error) {
	return handlers.adapter.ListLaneStore(request.Context())
}

func (handlers handlers) publishLane(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.PublishLane(request.Context(), body)
}

func (handlers handlers) laneUpdates(request *http.Request, _ adapter.User) (any, error) {
	return handlers.adapter.LaneUpdates(request.Context())
}

func (handlers handlers) deleteLaneStoreEntry(request *http.Request, _ adapter.User) (any, error) {
	return nil, handlers.adapter.DeleteLaneStoreEntry(request.Context(), request.PathValue("id"))
}

func (handlers handlers) addLaneFromStore(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.AddLaneFromStore(request.Context(), request.PathValue("id"), body)
}

func (handlers handlers) laneStoreHistory(request *http.Request, _ adapter.User) (any, error) {
	return handlers.adapter.LaneStoreHistory(request.Context(), request.PathValue("id"))
}

func (handlers handlers) restoreLaneStoreVersion(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.RestoreLaneStoreVersion(request.Context(), request.PathValue("id"), request.PathValue("versionId"), body)
}

func (handlers handlers) updateLaneFromStore(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.UpdateLaneFromStore(request.Context(), request.PathValue("laneId"), body)
}

func (handlers handlers) listWorkflowStore(request *http.Request, _ adapter.User) (any, error) {
	return handlers.adapter.ListWorkflowStore(request.Context())
}

func (handlers handlers) publishWorkflow(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.PublishWorkflow(request.Context(), body)
}

func (handlers handlers) workflowUpdates(request *http.Request, _ adapter.User) (any, error) {
	return handlers.adapter.WorkflowUpdates(request.Context())
}

func (handlers handlers) lockedWorkflowUpdates(request *http.Request, _ adapter.User) (any, error) {
	return handlers.adapter.LockedWorkflowUpdates(request.Context())
}

func (handlers handlers) deleteWorkflowStoreEntry(request *http.Request, _ adapter.User) (any, error) {
	return nil, handlers.adapter.DeleteWorkflowStoreEntry(request.Context(), request.PathValue("id"))
}

func (handlers handlers) addWorkflowFromStore(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.AddWorkflowFromStore(request.Context(), request.PathValue("id"), body)
}

func (handlers handlers) workflowStoreHistory(request *http.Request, _ adapter.User) (any, error) {
	return handlers.adapter.WorkflowStoreHistory(request.Context(), request.PathValue("id"))
}

func (handlers handlers) restoreWorkflowVersion(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.RestoreWorkflowVersion(request.Context(), request.PathValue("id"), body)
}

func (handlers handlers) updateWorkflowFromStore(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.UpdateWorkflowFromStore(request.Context(), request.PathValue("id"), body)
}

func (handlers handlers) cloneLockedWorkflow(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.CloneLockedWorkflow(request.Context(), request.PathValue("id"), body)
}
