package api

import (
	"net/http"

	"github.com/notTag/Phase999/server/internal/adapter"
)

type route struct {
	method  string
	path    string
	respond responder
}

func routes(handlers handlers) []route {
	return []route{
		{http.MethodGet, "/v1/health", handlers.health},
		{http.MethodGet, "/v1/tickets", handlers.listTickets},
		{http.MethodPost, "/v1/tickets", handlers.createTicket},
		{http.MethodPost, "/v1/tickets/version", handlers.setVersion},
		{http.MethodGet, "/v1/tickets/{id}", handlers.readTicket},
		{http.MethodPatch, "/v1/tickets/{id}", handlers.editTicket},
		{http.MethodDelete, "/v1/tickets/{id}", handlers.deleteTicket},
		{http.MethodPost, "/v1/tickets/{id}/move", handlers.moveTicket},
		{http.MethodPut, "/v1/tickets/{id}/next-lane", handlers.setNextLane},
		{http.MethodGet, "/v1/trash", handlers.listTrash},
		{http.MethodPost, "/v1/trash/delete", handlers.deleteTrashedTickets},
		{http.MethodPost, "/v1/trash/{id}/restore", handlers.restoreTicket},
		{http.MethodGet, "/v1/questions", handlers.listQuestions},
		{http.MethodPost, "/v1/questions", handlers.askQuestion},
		{http.MethodGet, "/v1/questions/{id}", handlers.readQuestion},
		{http.MethodPost, "/v1/questions/{id}/answer", handlers.answerQuestion},
		{http.MethodPost, "/v1/questions/{id}/confirm", handlers.confirmAnswer},
		{http.MethodPost, "/v1/questions/{id}/withdraw", handlers.withdrawQuestion},
		{http.MethodPost, "/v1/questions/{id}/reopen", handlers.reopenQuestion},
		{http.MethodGet, "/v1/lanes", handlers.listLanes},
		{http.MethodPost, "/v1/lanes", handlers.addLane},
		{http.MethodPut, "/v1/lanes/order", handlers.reorderLanes},
		{http.MethodPatch, "/v1/lanes/{laneId}", handlers.editLane},
		{http.MethodDelete, "/v1/lanes/{laneId}", handlers.deleteLane},
		{http.MethodPost, "/v1/releases", handlers.releaseTickets},
		{http.MethodGet, "/v1/state", handlers.state},
		{http.MethodPost, "/v1/state/changes", handlers.changeState},
		{http.MethodGet, "/v1/events", handlers.streamChanges},
		{http.MethodGet, "/v1/projects", handlers.listProjects},
		{http.MethodPatch, "/v1/projects", handlers.editProject},
		{http.MethodGet, "/v1/settings/{key}", handlers.setting},
		{http.MethodPut, "/v1/settings/{key}", handlers.saveSetting},
		{http.MethodGet, "/v1/workflows", handlers.listWorkflows},
		{http.MethodPost, "/v1/workflows", handlers.createWorkflow},
		{http.MethodPatch, "/v1/workflows/{id}", handlers.editWorkflow},
		{http.MethodDelete, "/v1/workflows/{id}", handlers.deleteWorkflow},
		{http.MethodPost, "/v1/workflows/{id}/activate", handlers.activateWorkflow},
		{http.MethodPatch, "/v1/workflows/{id}/lanes/{laneId}", handlers.editWorkflowLane},
		{http.MethodPost, "/v1/lanes/{laneId}/store-update", handlers.updateLaneFromStore},
		{http.MethodGet, "/v1/lane-store", handlers.listLaneStore},
		{http.MethodPost, "/v1/lane-store", handlers.publishLane},
		{http.MethodGet, "/v1/lane-store/updates", handlers.laneUpdates},
		{http.MethodDelete, "/v1/lane-store/{id}", handlers.deleteLaneStoreEntry},
		{http.MethodPost, "/v1/lane-store/{id}/add", handlers.addLaneFromStore},
		{http.MethodGet, "/v1/lane-store/{id}/versions", handlers.laneStoreHistory},
		{http.MethodPost, "/v1/lane-store/{id}/versions/{versionId}/restore", handlers.restoreLaneStoreVersion},
		{http.MethodPost, "/v1/workflows/{id}/store-restore", handlers.restoreWorkflowVersion},
		{http.MethodPost, "/v1/workflows/{id}/store-update", handlers.updateWorkflowFromStore},
		{http.MethodPost, "/v1/workflows/{id}/store-clone", handlers.cloneLockedWorkflow},
		{http.MethodGet, "/v1/workflow-store", handlers.listWorkflowStore},
		{http.MethodPost, "/v1/workflow-store", handlers.publishWorkflow},
		{http.MethodGet, "/v1/workflow-store/updates", handlers.workflowUpdates},
		{http.MethodGet, "/v1/workflow-store/locked-updates", handlers.lockedWorkflowUpdates},
		{http.MethodDelete, "/v1/workflow-store/{id}", handlers.deleteWorkflowStoreEntry},
		{http.MethodPost, "/v1/workflow-store/{id}/add", handlers.addWorkflowFromStore},
		{http.MethodGet, "/v1/workflow-store/{id}/versions", handlers.workflowStoreHistory},
		{http.MethodGet, "/v1/metrics/closed", handlers.closedTickets},
		{http.MethodGet, "/v1/metrics/completed", handlers.completedWork},
	}
}

func NewHandler(adapter *adapter.Adapter, token string) http.Handler {
	mux := http.NewServeMux()
	for _, route := range routes(handlers{adapter: adapter}) {
		mux.Handle(route.method+" "+route.path, respondJSON(route.respond))
	}
	return requireToken(token, withClientID(jsonRoutingErrors(mux)))
}
