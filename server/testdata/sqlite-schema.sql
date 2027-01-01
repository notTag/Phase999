CREATE TABLE schema_meta (
  version INTEGER NOT NULL
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE projects (
  path TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  status TEXT NOT NULL,
  priority TEXT NOT NULL,
  notes TEXT NOT NULL,
  source TEXT NOT NULL,
  package_manager TEXT,
  github_url TEXT,
  github_json TEXT,
  has_git INTEGER NOT NULL,
  has_package_json INTEGER NOT NULL,
  has_readme INTEGER NOT NULL,
  last_modified_at TEXT,
  last_scanned_at TEXT NOT NULL,
  archived INTEGER NOT NULL DEFAULT 0,
  status_before_hidden TEXT
, active_workflow_id TEXT, default_workflow_id TEXT, global_agent_rules_json TEXT, global_orchestrator_rules_json TEXT, standing_answers_json TEXT, variables_json TEXT, lead_orchestrator_prompt TEXT, lead_orchestrator_file_path TEXT NOT NULL DEFAULT '', lead_orchestrator_poll_minutes INTEGER NOT NULL DEFAULT 2, lead_orchestrator_poll_active INTEGER NOT NULL DEFAULT 1, lead_orchestrator_agent_id TEXT, lead_orchestrator_model TEXT NOT NULL DEFAULT '');

CREATE TABLE project_members (
  project_path TEXT NOT NULL REFERENCES projects(path) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (project_path, user_id)
);

CREATE TABLE swim_lanes (
  id TEXT NOT NULL,
  project_path TEXT NOT NULL REFERENCES projects(path) ON DELETE CASCADE,
  name TEXT NOT NULL,
  agent_prompt TEXT NOT NULL,
  agent_file_path TEXT NOT NULL,
  output_target TEXT NOT NULL DEFAULT '',
  orchestrator_prompt TEXT NOT NULL DEFAULT '',
  orchestrator_file_path TEXT NOT NULL DEFAULT '',
  -- Dormant since #168: copied into current_agent_orchestrator_prompt once, then
  -- no longer read or written; kept because migrations are additive only.
  orchestrator_prompt_override TEXT NOT NULL DEFAULT '',
  current_agent_orchestrator_prompt TEXT NOT NULL DEFAULT '',
  auto_run_agent_id TEXT,
  auto_run_terminal_id TEXT,
  auto_run_worktrees INTEGER NOT NULL DEFAULT 1,
  full_auto INTEGER NOT NULL DEFAULT 0,
  -- A ticket entering a lane with this set counts as closed for metrics.
  closes_ticket INTEGER NOT NULL DEFAULT 0,
  position INTEGER NOT NULL,
  -- The unassigned column owns an agent prompt but must never be deletable, so
  -- it is flagged here rather than living in the ordered lane list.
  is_unassigned INTEGER NOT NULL DEFAULT 0,
  agent_sets_version INTEGER NOT NULL DEFAULT 0,
  -- Dormant since #127: no longer read or written; kept because migrations are additive only.
  waits_for_pull_request_merge INTEGER NOT NULL DEFAULT 0,
  orchestrator_poll_minutes INTEGER NOT NULL DEFAULT 2,
  orchestrator_poll_active INTEGER NOT NULL DEFAULT 1,
  auto_run_model TEXT NOT NULL DEFAULT '',
  orchestrator_agent_id TEXT,
  orchestrator_model TEXT NOT NULL DEFAULT '',
  -- Not a foreign key: it may name the virtual unassigned lane.
  next_lane_id TEXT,
  -- Where the lane's node sits in the graph view, as {x, y}. NULL means the default row slot.
  graph_position_json TEXT,
  stacks_below_previous INTEGER NOT NULL DEFAULT 0,
  auto_run_host TEXT NOT NULL DEFAULT '',
  auto_run_remote_paths_json TEXT,
  orchestrator_host TEXT NOT NULL DEFAULT '',
  next_lane_rules_json TEXT,
  agent_runner TEXT NOT NULL DEFAULT '',
  orchestrator_runner TEXT NOT NULL DEFAULT '',
  agent_script_path TEXT NOT NULL DEFAULT '',
  orchestrator_script_path TEXT NOT NULL DEFAULT '', store_entry_id TEXT, synced_at TEXT, synced_fingerprint TEXT,
  PRIMARY KEY (project_path, id)
);

CREATE TABLE tickets (
  id TEXT PRIMARY KEY,
  project_path TEXT NOT NULL REFERENCES projects(path) ON DELETE CASCADE,
  -- Deliberately not a foreign key: a ticket may sit in the virtual unassigned
  -- column, which has no swim_lanes row until someone configures its prompt.
  lane_id TEXT NOT NULL,
  -- NULL means nobody has picked it up. ON DELETE SET NULL so removing a user
  -- releases their tickets back to the board instead of deleting the work.
  assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  number INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT,
  branch_name TEXT,
  worktree_path TEXT,
  pull_request_url TEXT,
  pull_request_state TEXT,
  pull_request_merged_at TEXT,
  labels_json TEXT,
  checklist_json TEXT,
  agent_run_json TEXT,
  external_id TEXT,
  external_url TEXT,
  full_auto INTEGER NOT NULL DEFAULT 0,
  external_links_json TEXT,
  images_json TEXT,
  move_to_lane_id TEXT,
  move_on_complete INTEGER NOT NULL DEFAULT 0,
  move_rules TEXT,
  move_rules_passed_lane_id TEXT,
  next_lane_rules_json TEXT,
  ready_lane_id TEXT,
  -- Owned by the triggers in CLOSED_AT_TRIGGERS_SQL, never written by the app.
  closed_at TEXT,
  version TEXT,
  agent_id TEXT,
  model TEXT NOT NULL DEFAULT '',
  lane_position INTEGER,
  lane_position_lane_id TEXT,
  machine TEXT NOT NULL DEFAULT '',
  waits_for_json TEXT,
  hold_lane_id TEXT,
  story_points INTEGER,
  start_request_json TEXT,
  start_refusal_json TEXT,
  restored_at TEXT,
  UNIQUE (project_path, number)
);

CREATE TABLE trashed_tickets (
  id TEXT PRIMARY KEY NOT NULL,
  project_path TEXT NOT NULL REFERENCES projects(path) ON DELETE CASCADE,
  number INTEGER NOT NULL,
  title TEXT NOT NULL,
  lane_id TEXT NOT NULL,
  lane_name TEXT,
  deleted_at TEXT NOT NULL,
  ticket_json TEXT NOT NULL,
  lane_visits_json TEXT NOT NULL
);

CREATE TABLE project_paths (
  kind TEXT NOT NULL,
  path TEXT NOT NULL,
  PRIMARY KEY (kind, path)
);

CREATE TABLE user_paths (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  path TEXT NOT NULL,
  PRIMARY KEY (user_id, kind, path)
);

CREATE TABLE user_settings (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);

CREATE TABLE workflows (
  id TEXT NOT NULL,
  project_path TEXT NOT NULL REFERENCES projects(path) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position INTEGER NOT NULL,
  lanes_json TEXT NOT NULL,
  store_entry_id TEXT,
  synced_at TEXT,
  synced_fingerprint TEXT,
  locked INTEGER NOT NULL DEFAULT 0,
  display_number TEXT,
  PRIMARY KEY (project_path, id)
);

CREATE TABLE lane_store (
  id TEXT PRIMARY KEY,
  lane_id TEXT NOT NULL,
  origin_project_path TEXT NOT NULL,
  name TEXT NOT NULL,
  lane_json TEXT NOT NULL,
  agent_markdown TEXT NOT NULL DEFAULT '',
  orchestrator_markdown TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE workflow_store (
  id TEXT PRIMARY KEY,
  workflow_id TEXT NOT NULL,
  origin_project_path TEXT NOT NULL,
  name TEXT NOT NULL,
  lanes_json TEXT NOT NULL,
  prompts_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE workflow_store_versions (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL REFERENCES workflow_store(id) ON DELETE CASCADE,
  lanes_json TEXT NOT NULL,
  prompts_json TEXT NOT NULL DEFAULT '{}',
  published_by_project_path TEXT NOT NULL,
  published_at TEXT NOT NULL
);

CREATE TABLE lane_store_versions (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL REFERENCES lane_store(id) ON DELETE CASCADE,
  lane_json TEXT NOT NULL,
  agent_markdown TEXT NOT NULL DEFAULT '',
  orchestrator_markdown TEXT NOT NULL DEFAULT '',
  published_by_project_path TEXT NOT NULL,
  published_at TEXT NOT NULL
);

CREATE TABLE ticket_lane_visits (
  id INTEGER PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  lane_id TEXT NOT NULL,
  entered_at TEXT NOT NULL,
  left_at TEXT,
  backfilled INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE questions (
  id TEXT PRIMARY KEY NOT NULL,
  project_path TEXT NOT NULL REFERENCES projects(path) ON DELETE CASCADE,
  ticket_id TEXT,
  ticket_number INTEGER,
  lane_id TEXT,
  asker TEXT NOT NULL CHECK (asker IN ('ticket-agent', 'lane-orchestrator', 'lead')),
  session_id TEXT,
  question TEXT NOT NULL CHECK (trim(question, ' ' || char(9) || char(10) || char(13)) <> ''),
  recommendation TEXT,
  outlives_lane INTEGER NOT NULL DEFAULT 0 CHECK (outlives_lane IN (0, 1)),
  state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'answered', 'over', 'withdrawn')),
  answer TEXT CHECK (trim(answer, ' ' || char(9) || char(10) || char(13)) <> ''),
  over_reason TEXT CHECK (over_reason IN ('moved', 'deleted')),
  asked_at TEXT NOT NULL,
  answered_at TEXT,
  delivered_at TEXT,
  ended_at TEXT,
  CHECK ((ticket_id IS NULL) = (ticket_number IS NULL)),
  CHECK ((answer IS NOT NULL) = (state = 'answered')),
  CHECK ((answered_at IS NOT NULL) = (state = 'answered')),
  CHECK (delivered_at IS NULL OR state = 'answered'),
  CHECK ((over_reason IS NOT NULL) = (state = 'over')),
  CHECK ((ended_at IS NOT NULL) = (state IN ('over', 'withdrawn')))
);

CREATE INDEX workflow_versions_by_entry ON workflow_store_versions (entry_id);

CREATE INDEX ticket_lane_visits_by_ticket ON ticket_lane_visits (ticket_id, entered_at);

CREATE INDEX questions_by_board ON questions (project_path, asked_at);

CREATE INDEX questions_by_ticket ON questions (ticket_id);

CREATE INDEX lane_store_versions_by_entry ON lane_store_versions (entry_id, published_at);

CREATE INDEX trashed_tickets_by_board ON trashed_tickets (project_path, deleted_at);

CREATE INDEX tickets_by_board ON tickets (project_path, lane_id);

CREATE INDEX tickets_by_assignee ON tickets (assignee_id);

CREATE INDEX tickets_by_external_id ON tickets (external_id);

CREATE INDEX lanes_by_board ON swim_lanes (project_path, position);

CREATE INDEX members_by_user ON project_members (user_id);

CREATE UNIQUE INDEX workflows_by_display_number ON workflows (display_number);

CREATE TRIGGER tickets_closed_at_on_move
AFTER UPDATE OF lane_id ON tickets
WHEN NEW.lane_id IS NOT OLD.lane_id
BEGIN
  UPDATE tickets SET closed_at = CASE
    WHEN NOT EXISTS (SELECT 1 FROM swim_lanes WHERE project_path = NEW.project_path AND id = NEW.lane_id AND closes_ticket = 1) THEN NULL
    WHEN EXISTS (SELECT 1 FROM swim_lanes WHERE project_path = NEW.project_path AND id = OLD.lane_id AND closes_ticket = 1) THEN COALESCE(closed_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    ELSE strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  END
  WHERE id = NEW.id;
END;

CREATE TRIGGER tickets_closed_at_on_insert
AFTER INSERT ON tickets
WHEN EXISTS (SELECT 1 FROM swim_lanes WHERE project_path = NEW.project_path AND id = NEW.lane_id AND closes_ticket = 1)
BEGIN
  UPDATE tickets SET closed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER tickets_lane_position_on_move
AFTER UPDATE OF lane_id ON tickets
WHEN NEW.lane_id IS NOT OLD.lane_id AND NEW.lane_position_lane_id IS NOT NEW.lane_id
BEGIN
  UPDATE tickets SET lane_position = NULL, lane_position_lane_id = NULL WHERE id = NEW.id;
END;

CREATE TRIGGER tickets_next_lane_on_move
AFTER UPDATE OF lane_id ON tickets
WHEN NEW.lane_id IS NOT OLD.lane_id
BEGIN
  UPDATE tickets SET move_to_lane_id = NULL
  WHERE id = NEW.id AND NEW.move_to_lane_id IS OLD.move_to_lane_id;
  UPDATE tickets SET next_lane_rules_json = NULL
  WHERE id = NEW.id AND CASE WHEN json_valid(NEW.next_lane_rules_json) THEN
    CASE WHEN json_array_length(NEW.next_lane_rules_json) = 1 THEN
      CASE WHEN trim(json_extract(NEW.next_lane_rules_json, '$[0].rule'), ' ' || char(9) || char(10) || char(13)) = '' THEN nullif(json_extract(NEW.next_lane_rules_json, '$[0].laneId'), '') END
    END
  END = CASE WHEN json_valid(OLD.next_lane_rules_json) THEN
    CASE WHEN json_array_length(OLD.next_lane_rules_json) = 1 THEN
      CASE WHEN trim(json_extract(OLD.next_lane_rules_json, '$[0].rule'), ' ' || char(9) || char(10) || char(13)) = '' THEN nullif(json_extract(OLD.next_lane_rules_json, '$[0].laneId'), '') END
    END
  END;
END;

CREATE TRIGGER tickets_lane_visit_on_insert
AFTER INSERT ON tickets
BEGIN
  INSERT INTO ticket_lane_visits (ticket_id, lane_id, entered_at) VALUES (NEW.id, NEW.lane_id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER tickets_lane_visit_on_move
AFTER UPDATE OF lane_id ON tickets
WHEN NEW.lane_id IS NOT OLD.lane_id
BEGIN
  UPDATE ticket_lane_visits SET left_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE ticket_id = NEW.id AND left_at IS NULL;
  INSERT INTO ticket_lane_visits (ticket_id, lane_id, entered_at) VALUES (NEW.id, NEW.lane_id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER tickets_questions_over_on_move
AFTER UPDATE OF lane_id ON tickets
WHEN NEW.lane_id IS NOT OLD.lane_id
BEGIN
  UPDATE questions SET state = 'over', over_reason = 'moved', ended_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE ticket_id = OLD.id AND lane_id = OLD.lane_id AND state = 'open' AND outlives_lane = 0;
END;

CREATE TRIGGER tickets_questions_over_on_delete
AFTER DELETE ON tickets
BEGIN
  UPDATE questions SET state = 'over', over_reason = 'deleted', ended_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE ticket_id = OLD.id AND state = 'open';
END;

CREATE TRIGGER swim_lanes_closed_at_on_flag
AFTER UPDATE OF closes_ticket ON swim_lanes
WHEN NEW.closes_ticket IS NOT OLD.closes_ticket
BEGIN
  UPDATE tickets SET closed_at = CASE WHEN NEW.closes_ticket = 1 THEN COALESCE(updated_at, created_at) END
  WHERE project_path = NEW.project_path AND lane_id = NEW.id;
END;

CREATE TRIGGER swim_lanes_closed_at_on_flagged_insert
AFTER INSERT ON swim_lanes
WHEN NEW.closes_ticket = 1
BEGIN
  UPDATE tickets SET closed_at = COALESCE(closed_at, updated_at, created_at)
  WHERE project_path = NEW.project_path AND lane_id = NEW.id;
END;

INSERT INTO schema_meta (version) VALUES (17);
