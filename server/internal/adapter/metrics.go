package adapter

import (
	"context"
	"time"
)

type MetricWindows struct {
	Today, Week, Month, Year string
}

type WindowCounts struct {
	Today int64 `json:"today"`
	Week  int64 `json:"week"`
	Month int64 `json:"month"`
	Year  int64 `json:"year"`
}

type ClosedTickets struct {
	ProjectPath     string       `json:"projectPath"`
	Name            string       `json:"name"`
	GithubURL       string       `json:"githubUrl,omitempty"`
	HasClosingLanes bool         `json:"hasClosingLanes"`
	Closed          WindowCounts `json:"closed"`
}

type CompletedWork struct {
	Name      string   `json:"name"`
	GithubURL string   `json:"githubUrl,omitempty"`
	Items     []Object `json:"items"`
}

var completedItemFields = []field{
	{"number", "number", number},
	{"title", "title", requiredText},
	{"closedAt", "closed_at", requiredText},
	{"pullRequestUrl", "pull_request_url", optionalText},
	{"pullRequestMergedAt", "pull_request_merged_at", optionalText},
}

func (adapter *Adapter) ClosedTickets(ctx context.Context, user User, projectPaths []string, windows MetricWindows) ([]ClosedTickets, error) {
	rows, err := adapter.gateway.CountClosedTickets(ctx, user.ID, projectPaths, windows)
	if err != nil {
		return nil, err
	}
	metrics := make([]ClosedTickets, 0, len(rows))
	for _, row := range rows {
		metrics = append(metrics, ClosedTickets{
			ProjectPath:     textOf(row["path"]),
			Name:            textOf(row["name"]),
			GithubURL:       textOf(row["github_url"]),
			HasClosingLanes: row["has_closing_lanes"].(bool),
			Closed: WindowCounts{
				Today: row["today"].(int64),
				Week:  row["week"].(int64),
				Month: row["month"].(int64),
				Year:  row["year"].(int64),
			},
		})
	}
	return metrics, nil
}

func (adapter *Adapter) CompletedWork(ctx context.Context, user User, projectPath string) (CompletedWork, error) {
	work := CompletedWork{Items: []Object{}}
	err := adapter.gateway.InSnapshot(ctx, func(reader Reader) error {
		projects, err := visibleProjects(ctx, reader, user, projectPath)
		if err != nil {
			return err
		}
		if len(projects) == 0 || isSet(projects[0]["archived"]) {
			return noProject(projectPath)
		}
		work.Name = textOf(projects[0]["name"])
		work.GithubURL = textOf(projects[0]["github_url"])
		tickets, err := reader.Rows(ctx, Selection{
			Table:   "tickets",
			Columns: columnsOf(completedItemFields),
			Match:   Row{"project_path": projectPath},
			OrderBy: []string{"number"},
		})
		for _, ticket := range tickets {
			if ticket["closed_at"] != nil {
				work.Items = append(work.Items, objectFrom(completedItemFields, ticket))
			}
		}
		return err
	})
	return work, err
}

func StartTimeFrom(name string, sent []string) (string, error) {
	if len(sent) == 1 {
		if start, err := time.Parse(time.RFC3339, sent[0]); err == nil {
			return start.UTC().Format(timestampLayout), nil
		}
	}
	return "", Refuse(ErrInvalid, "%s needs one start time like 2026-01-31T00:00:00.000Z.", name)
}
