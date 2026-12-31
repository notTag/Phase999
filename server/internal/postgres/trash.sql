CREATE TABLE trashed_tickets (
  id text COLLATE "C" PRIMARY KEY,
  project_path text COLLATE "C" NOT NULL REFERENCES projects (path) ON DELETE CASCADE,
  number bigint NOT NULL,
  title text COLLATE "C" NOT NULL,
  lane_id text COLLATE "C" NOT NULL,
  lane_name text COLLATE "C",
  deleted_at text COLLATE "C" NOT NULL,
  ticket_json text COLLATE "C" NOT NULL,
  lane_visits_json text COLLATE "C" NOT NULL
);

CREATE INDEX trashed_tickets_by_board ON trashed_tickets (project_path, deleted_at);

ALTER TABLE tickets ADD COLUMN restored_at text COLLATE "C";
