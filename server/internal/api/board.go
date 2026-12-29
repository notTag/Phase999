package api

import (
	"net/http"
	"net/url"

	"github.com/notTag/Phase999/server/internal/adapter"
)

func (handlers handlers) addLane(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.AddLane(request.Context(), body)
}

func (handlers handlers) editLane(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.EditLane(request.Context(), request.PathValue("laneId"), body)
}

func (handlers handlers) reorderLanes(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.ReorderLanes(request.Context(), body)
}

func (handlers handlers) deleteLane(request *http.Request, _ adapter.User) (any, error) {
	values, err := queryValues(request.URL, "project")
	if err != nil {
		return nil, err
	}
	return nil, handlers.adapter.DeleteLane(request.Context(), values.Get("project"), request.PathValue("laneId"))
}

func (handlers handlers) releaseTickets(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.ReleaseTickets(request.Context(), body)
}

func (handlers handlers) state(request *http.Request, user adapter.User) (any, error) {
	const onlyField = "scanDirectories"
	values, err := optionalQueryValues(request.URL, "fields")
	if err != nil {
		return nil, err
	}
	if !values.Has("fields") {
		return handlers.adapter.State(request.Context(), user)
	}
	if values.Get("fields") != onlyField {
		return nil, adapter.Refuse(adapter.ErrInvalid, "fields can only be %s.", onlyField)
	}
	directories, err := handlers.adapter.ScanDirectories(request.Context(), user)
	return map[string][]string{onlyField: directories}, err
}

func (handlers handlers) changeState(request *http.Request, user adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return nil, handlers.adapter.ChangeState(request.Context(), user, body)
}

func (handlers handlers) listProjects(request *http.Request, user adapter.User) (any, error) {
	values, err := optionalQueryValues(request.URL, "path")
	if err != nil {
		return nil, err
	}
	return handlers.adapter.ListProjects(request.Context(), user, values.Get("path"))
}

func (handlers handlers) editProject(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.EditProject(request.Context(), body)
}

func (handlers handlers) setting(request *http.Request, user adapter.User) (any, error) {
	return handlers.adapter.Setting(request.Context(), user, request.PathValue("key"))
}

func (handlers handlers) saveSetting(request *http.Request, user adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.SaveSetting(request.Context(), user, request.PathValue("key"), body)
}

func (handlers handlers) closedTickets(request *http.Request, user adapter.User) (any, error) {
	projectPaths, windows, err := closedTicketsQueryFrom(request.URL)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.ClosedTickets(request.Context(), user, projectPaths, windows)
}

func closedTicketsQueryFrom(location *url.URL) ([]string, adapter.MetricWindows, error) {
	windows := adapter.MetricWindows{}
	values, err := knownQueryValues(location, "project", "today", "week", "month", "year")
	if err != nil {
		return nil, windows, err
	}
	starts := map[string]*string{"today": &windows.Today, "week": &windows.Week, "month": &windows.Month, "year": &windows.Year}
	for _, name := range []string{"today", "week", "month", "year"} {
		if *starts[name], err = adapter.StartTimeFrom(name, values[name]); err != nil {
			return nil, windows, err
		}
	}
	return values["project"], windows, nil
}

func (handlers handlers) completedWork(request *http.Request, user adapter.User) (any, error) {
	values, err := queryValues(request.URL, "project")
	if err != nil {
		return nil, err
	}
	return handlers.adapter.CompletedWork(request.Context(), user, values.Get("project"))
}
