CREATE TABLE schema_meta (
  version bigint NOT NULL
);

CREATE TABLE users (
  id text COLLATE "C" PRIMARY KEY,
  name text COLLATE "C" NOT NULL,
  created_at text COLLATE "C" NOT NULL
);

CREATE TABLE projects (
  path text COLLATE "C" PRIMARY KEY,
  name text COLLATE "C" NOT NULL,
  status text COLLATE "C" NOT NULL,
  priority text COLLATE "C" NOT NULL,
  notes text COLLATE "C" NOT NULL,
  source text COLLATE "C" NOT NULL,
  package_manager text COLLATE "C",
  github_url text COLLATE "C",
  github_json text COLLATE "C",
  has_git integer NOT NULL CHECK (has_git IN (0, 1)),
  has_package_json integer NOT NULL CHECK (has_package_json IN (0, 1)),
  has_readme integer NOT NULL CHECK (has_readme IN (0, 1)),
  last_modified_at text COLLATE "C",
  last_scanned_at text COLLATE "C" NOT NULL,
  archived integer NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
  status_before_hidden text COLLATE "C",
  active_workflow_id text COLLATE "C",
  default_workflow_id text COLLATE "C",
  global_agent_rules_json text COLLATE "C",
  global_orchestrator_rules_json text COLLATE "C",
  standing_answers_json text COLLATE "C",
  variables_json text COLLATE "C",
  lead_orchestrator_prompt text COLLATE "C",
  lead_orchestrator_file_path text COLLATE "C" NOT NULL DEFAULT '',
  lead_orchestrator_poll_minutes bigint NOT NULL DEFAULT 2,
  lead_orchestrator_poll_active integer NOT NULL DEFAULT 1 CHECK (lead_orchestrator_poll_active IN (0, 1)),
  lead_orchestrator_agent_id text COLLATE "C",
  lead_orchestrator_model text COLLATE "C" NOT NULL DEFAULT ''
);

CREATE TABLE project_members (
  project_path text COLLATE "C" NOT NULL REFERENCES projects (path) ON DELETE CASCADE,
  user_id text COLLATE "C" NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  joined_at text COLLATE "C" NOT NULL,
  PRIMARY KEY (project_path, user_id)
);

CREATE TABLE swim_lanes (
  id text COLLATE "C" NOT NULL,
  project_path text COLLATE "C" NOT NULL REFERENCES projects (path) ON DELETE CASCADE,
  name text COLLATE "C" NOT NULL,
  agent_prompt text COLLATE "C" NOT NULL,
  agent_file_path text COLLATE "C" NOT NULL,
  output_target text COLLATE "C" NOT NULL DEFAULT '',
  orchestrator_prompt text COLLATE "C" NOT NULL DEFAULT '',
  orchestrator_file_path text COLLATE "C" NOT NULL DEFAULT '',
  orchestrator_prompt_override text COLLATE "C" NOT NULL DEFAULT '',
  current_agent_orchestrator_prompt text COLLATE "C" NOT NULL DEFAULT '',
  auto_run_agent_id text COLLATE "C",
  auto_run_terminal_id text COLLATE "C",
  auto_run_worktrees integer NOT NULL DEFAULT 1 CHECK (auto_run_worktrees IN (0, 1)),
  full_auto integer NOT NULL DEFAULT 0 CHECK (full_auto IN (0, 1)),
  closes_ticket integer NOT NULL DEFAULT 0 CHECK (closes_ticket IN (0, 1)),
  position bigint NOT NULL,
  is_unassigned integer NOT NULL DEFAULT 0 CHECK (is_unassigned IN (0, 1)),
  agent_sets_version integer NOT NULL DEFAULT 0 CHECK (agent_sets_version IN (0, 1)),
  waits_for_pull_request_merge integer NOT NULL DEFAULT 0 CHECK (waits_for_pull_request_merge IN (0, 1)),
  orchestrator_poll_minutes bigint NOT NULL DEFAULT 2,
  orchestrator_poll_active integer NOT NULL DEFAULT 1 CHECK (orchestrator_poll_active IN (0, 1)),
  auto_run_model text COLLATE "C" NOT NULL DEFAULT '',
  orchestrator_agent_id text COLLATE "C",
  orchestrator_model text COLLATE "C" NOT NULL DEFAULT '',
  next_lane_id text COLLATE "C",
  graph_position_json text COLLATE "C",
  stacks_below_previous integer NOT NULL DEFAULT 0 CHECK (stacks_below_previous IN (0, 1)),
  auto_run_host text COLLATE "C" NOT NULL DEFAULT '',
  auto_run_remote_paths_json text COLLATE "C",
  orchestrator_host text COLLATE "C" NOT NULL DEFAULT '',
  next_lane_rules_json text COLLATE "C",
  agent_runner text COLLATE "C" NOT NULL DEFAULT '',
  orchestrator_runner text COLLATE "C" NOT NULL DEFAULT '',
  agent_script_path text COLLATE "C" NOT NULL DEFAULT '',
  orchestrator_script_path text COLLATE "C" NOT NULL DEFAULT '',
  store_entry_id text COLLATE "C",
  synced_at text COLLATE "C",
  synced_fingerprint text COLLATE "C",
  PRIMARY KEY (project_path, id)
);

CREATE TABLE tickets (
  id text COLLATE "C" PRIMARY KEY,
  project_path text COLLATE "C" NOT NULL REFERENCES projects (path) ON DELETE CASCADE,
  lane_id text COLLATE "C" NOT NULL,
  assignee_id text COLLATE "C" REFERENCES users (id) ON DELETE SET NULL,
  number bigint NOT NULL,
  title text COLLATE "C" NOT NULL,
  description text COLLATE "C" NOT NULL,
  created_at text COLLATE "C" NOT NULL,
  updated_at text COLLATE "C",
  branch_name text COLLATE "C",
  worktree_path text COLLATE "C",
  pull_request_url text COLLATE "C",
  pull_request_state text COLLATE "C",
  pull_request_merged_at text COLLATE "C",
  labels_json text COLLATE "C",
  checklist_json text COLLATE "C",
  agent_run_json text COLLATE "C",
  external_id text COLLATE "C",
  external_url text COLLATE "C",
  full_auto integer NOT NULL DEFAULT 0 CHECK (full_auto IN (0, 1)),
  external_links_json text COLLATE "C",
  images_json text COLLATE "C",
  move_to_lane_id text COLLATE "C",
  move_on_complete integer NOT NULL DEFAULT 0 CHECK (move_on_complete IN (0, 1)),
  move_rules text COLLATE "C",
  move_rules_passed_lane_id text COLLATE "C",
  next_lane_rules_json text COLLATE "C",
  ready_lane_id text COLLATE "C",
  closed_at text COLLATE "C",
  version text COLLATE "C",
  agent_id text COLLATE "C",
  model text COLLATE "C" NOT NULL DEFAULT '',
  lane_position bigint,
  lane_position_lane_id text COLLATE "C",
  machine text COLLATE "C" NOT NULL DEFAULT '',
  waits_for_json text COLLATE "C",
  hold_lane_id text COLLATE "C",
  story_points bigint,
  start_request_json text COLLATE "C",
  start_refusal_json text COLLATE "C",
  UNIQUE (project_path, number)
);

CREATE TABLE project_paths (
  kind text COLLATE "C" NOT NULL,
  path text COLLATE "C" NOT NULL,
  PRIMARY KEY (kind, path)
);

CREATE TABLE user_paths (
  user_id text COLLATE "C" NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind text COLLATE "C" NOT NULL,
  path text COLLATE "C" NOT NULL,
  PRIMARY KEY (user_id, kind, path)
);

CREATE TABLE user_settings (
  user_id text COLLATE "C" NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  key text COLLATE "C" NOT NULL,
  value text COLLATE "C" NOT NULL,
  PRIMARY KEY (user_id, key)
);

CREATE TABLE workflows (
  id text COLLATE "C" NOT NULL,
  project_path text COLLATE "C" NOT NULL REFERENCES projects (path) ON DELETE CASCADE,
  name text COLLATE "C" NOT NULL,
  position bigint NOT NULL,
  lanes_json text COLLATE "C" NOT NULL,
  store_entry_id text COLLATE "C",
  synced_at text COLLATE "C",
  synced_fingerprint text COLLATE "C",
  locked integer NOT NULL DEFAULT 0 CHECK (locked IN (0, 1)),
  display_number text COLLATE "C",
  PRIMARY KEY (project_path, id)
);

CREATE TABLE lane_store (
  id text COLLATE "C" PRIMARY KEY,
  lane_id text COLLATE "C" NOT NULL,
  origin_project_path text COLLATE "C" NOT NULL,
  name text COLLATE "C" NOT NULL,
  lane_json text COLLATE "C" NOT NULL,
  agent_markdown text COLLATE "C" NOT NULL DEFAULT '',
  orchestrator_markdown text COLLATE "C" NOT NULL DEFAULT '',
  created_at text COLLATE "C" NOT NULL,
  updated_at text COLLATE "C" NOT NULL
);

CREATE TABLE workflow_store (
  id text COLLATE "C" PRIMARY KEY,
  workflow_id text COLLATE "C" NOT NULL,
  origin_project_path text COLLATE "C" NOT NULL,
  name text COLLATE "C" NOT NULL,
  lanes_json text COLLATE "C" NOT NULL,
  prompts_json text COLLATE "C" NOT NULL DEFAULT '{}',
  created_at text COLLATE "C" NOT NULL,
  updated_at text COLLATE "C" NOT NULL
);

CREATE TABLE workflow_store_versions (
  id text COLLATE "C" PRIMARY KEY,
  entry_id text COLLATE "C" NOT NULL REFERENCES workflow_store (id) ON DELETE CASCADE,
  lanes_json text COLLATE "C" NOT NULL,
  prompts_json text COLLATE "C" NOT NULL DEFAULT '{}',
  published_by_project_path text COLLATE "C" NOT NULL,
  published_at text COLLATE "C" NOT NULL,
  sequence bigint GENERATED BY DEFAULT AS IDENTITY UNIQUE
);

CREATE TABLE lane_store_versions (
  id text COLLATE "C" PRIMARY KEY,
  entry_id text COLLATE "C" NOT NULL REFERENCES lane_store (id) ON DELETE CASCADE,
  lane_json text COLLATE "C" NOT NULL,
  agent_markdown text COLLATE "C" NOT NULL DEFAULT '',
  orchestrator_markdown text COLLATE "C" NOT NULL DEFAULT '',
  published_by_project_path text COLLATE "C" NOT NULL,
  published_at text COLLATE "C" NOT NULL,
  sequence bigint GENERATED BY DEFAULT AS IDENTITY UNIQUE
);

CREATE TABLE ticket_lane_visits (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  ticket_id text COLLATE "C" NOT NULL REFERENCES tickets (id) ON DELETE CASCADE,
  lane_id text COLLATE "C" NOT NULL,
  entered_at text COLLATE "C" NOT NULL,
  left_at text COLLATE "C",
  backfilled integer NOT NULL DEFAULT 0 CHECK (backfilled IN (0, 1))
);

CREATE INDEX workflow_versions_by_entry ON workflow_store_versions (entry_id);
CREATE INDEX ticket_lane_visits_by_ticket ON ticket_lane_visits (ticket_id, entered_at);
CREATE INDEX lane_store_versions_by_entry ON lane_store_versions (entry_id, published_at);
CREATE INDEX tickets_by_board ON tickets (project_path, lane_id);
CREATE INDEX tickets_by_assignee ON tickets (assignee_id);
CREATE INDEX tickets_by_external_id ON tickets (external_id);
CREATE INDEX lanes_by_board ON swim_lanes (project_path, position);
CREATE INDEX members_by_user ON project_members (user_id);
CREATE UNIQUE INDEX workflows_by_display_number ON workflows (display_number);

CREATE FUNCTION statement_time_text() RETURNS text
LANGUAGE sql STABLE
AS $$
  SELECT to_char(statement_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;

CREATE FUNCTION is_closing_lane(board_path text, candidate_lane_id text) RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM swim_lanes
    WHERE project_path = board_path AND id = candidate_lane_id AND closes_ticket = 1
  )
$$;

CREATE FUNCTION tickets_closed_at_on_move() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE tickets SET closed_at = CASE
    WHEN NOT is_closing_lane(NEW.project_path, NEW.lane_id) THEN NULL
    WHEN is_closing_lane(NEW.project_path, OLD.lane_id) THEN COALESCE(closed_at, statement_time_text())
    ELSE statement_time_text()
  END
  WHERE id = NEW.id;
  RETURN NULL;
END;
$$;

CREATE TRIGGER tickets_closed_at_on_move
AFTER UPDATE OF lane_id ON tickets
FOR EACH ROW WHEN (NEW.lane_id IS DISTINCT FROM OLD.lane_id)
EXECUTE FUNCTION tickets_closed_at_on_move();

CREATE FUNCTION tickets_closed_at_on_insert() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF is_closing_lane(NEW.project_path, NEW.lane_id) THEN
    UPDATE tickets SET closed_at = statement_time_text() WHERE id = NEW.id;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER tickets_closed_at_on_insert
AFTER INSERT ON tickets
FOR EACH ROW
EXECUTE FUNCTION tickets_closed_at_on_insert();

CREATE FUNCTION tickets_lane_position_on_move() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE tickets SET lane_position = NULL, lane_position_lane_id = NULL WHERE id = NEW.id;
  RETURN NULL;
END;
$$;

CREATE TRIGGER tickets_lane_position_on_move
AFTER UPDATE OF lane_id ON tickets
FOR EACH ROW WHEN (
  NEW.lane_id IS DISTINCT FROM OLD.lane_id
  AND NEW.lane_position_lane_id IS DISTINCT FROM NEW.lane_id
)
EXECUTE FUNCTION tickets_lane_position_on_move();

CREATE FUNCTION tickets_lane_visit_on_insert() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO ticket_lane_visits (ticket_id, lane_id, entered_at)
  VALUES (NEW.id, NEW.lane_id, statement_time_text());
  RETURN NULL;
END;
$$;

CREATE TRIGGER tickets_lane_visit_on_insert
AFTER INSERT ON tickets
FOR EACH ROW
EXECUTE FUNCTION tickets_lane_visit_on_insert();

CREATE FUNCTION tickets_lane_visit_on_move() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE ticket_lane_visits SET left_at = statement_time_text()
  WHERE ticket_id = NEW.id AND left_at IS NULL;
  INSERT INTO ticket_lane_visits (ticket_id, lane_id, entered_at)
  VALUES (NEW.id, NEW.lane_id, statement_time_text());
  RETURN NULL;
END;
$$;

CREATE TRIGGER tickets_lane_visit_on_move
AFTER UPDATE OF lane_id ON tickets
FOR EACH ROW WHEN (NEW.lane_id IS DISTINCT FROM OLD.lane_id)
EXECUTE FUNCTION tickets_lane_visit_on_move();

CREATE FUNCTION swim_lanes_closed_at_on_flag() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE tickets SET closed_at = CASE WHEN NEW.closes_ticket = 1 THEN COALESCE(updated_at, created_at) END
  WHERE project_path = NEW.project_path AND lane_id = NEW.id;
  RETURN NULL;
END;
$$;

CREATE TRIGGER swim_lanes_closed_at_on_flag
AFTER UPDATE OF closes_ticket ON swim_lanes
FOR EACH ROW WHEN (NEW.closes_ticket IS DISTINCT FROM OLD.closes_ticket)
EXECUTE FUNCTION swim_lanes_closed_at_on_flag();

CREATE FUNCTION swim_lanes_closed_at_on_flagged_insert() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE tickets SET closed_at = COALESCE(closed_at, updated_at, created_at)
  WHERE project_path = NEW.project_path AND lane_id = NEW.id;
  RETURN NULL;
END;
$$;

CREATE TRIGGER swim_lanes_closed_at_on_flagged_insert
AFTER INSERT ON swim_lanes
FOR EACH ROW WHEN (NEW.closes_ticket = 1)
EXECUTE FUNCTION swim_lanes_closed_at_on_flagged_insert();
