package postgres

import (
	"context"

	"github.com/notTag/Phase999/server/internal/adapter"
)

func (gateway *Gateway) CountClosedTickets(ctx context.Context, userID string, projectPaths []string, windows adapter.MetricWindows) ([]adapter.Row, error) {
	rows, err := queryRows(ctx, gateway.pool, `
		SELECT projects.path, projects.name, projects.github_url,
			EXISTS (
				SELECT 1 FROM swim_lanes WHERE swim_lanes.project_path = projects.path AND closes_ticket = 1
			) AS has_closing_lanes,
			count(*) FILTER (WHERE tickets.closed_at >= $3) AS today,
			count(*) FILTER (WHERE tickets.closed_at >= $4) AS week,
			count(*) FILTER (WHERE tickets.closed_at >= $5) AS month,
			count(*) FILTER (WHERE tickets.closed_at >= $6) AS year
		FROM projects
		JOIN project_members ON project_members.project_path = projects.path AND project_members.user_id = $1
		LEFT JOIN tickets ON tickets.project_path = projects.path AND tickets.closed_at IS NOT NULL
		WHERE projects.archived = 0 AND projects.path = ANY($2)
		GROUP BY projects.path
		ORDER BY projects.name, projects.path`,
		userID, projectPaths, windows.Today, windows.Week, windows.Month, windows.Year)
	return rows, classify(err)
}
