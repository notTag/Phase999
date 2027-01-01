INSERT OR IGNORE INTO users VALUES ('local', 'Nick', '2026-01-01T00:00:00.000Z'), ('ana', 'Ana', '2026-01-01T00:00:00.000Z');

INSERT INTO projects (
  path, name, status, priority, notes, source, package_manager, github_url, github_json, has_git, has_package_json, has_readme,
  last_modified_at, last_scanned_at, archived, active_workflow_id, default_workflow_id, global_agent_rules_json,
  global_orchestrator_rules_json, standing_answers_json, variables_json, lead_orchestrator_prompt, lead_orchestrator_file_path,
  lead_orchestrator_poll_minutes, lead_orchestrator_poll_active, lead_orchestrator_agent_id, lead_orchestrator_model, status_before_hidden
) VALUES
  ('/full', 'Zebra', 'active', 'high', 'Notes <b> & "quotes"', 'scan', 'bun', 'https://github.com/a/b', '{"stars":1.50,"topics":["x"]}', 1, 1, 0,
   '2026-01-02T00:00:00.000Z', '2026-01-03T00:00:00.000Z', 0, 'live', 'held', '["Be kind"]', NULL, '["Yes"]', '[{"key":"A","value":"Apple"}]', '', '/lead.md', 5, 0, 'claude', 'opus', NULL),
  ('/empty', 'apple', 'paused', 'none', '', 'manual', NULL, NULL, NULL, 0, 0, 1, NULL, '2026-01-03T00:00:00.000Z', 1, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '', 2, 1, NULL, '', NULL),
  ('/tickets-only', 'Mango', 'hidden', 'low', '', 'scan', NULL, NULL, '{broken', 1, 0, 0, NULL, '2026-01-03T00:00:00.000Z', 0, NULL, 'missing', NULL, NULL, NULL, NULL, NULL, '', 2, 1, NULL, '', 'completed'),
  ('/hidden-from-local', 'Secret', 'active', 'none', '', 'scan', NULL, NULL, NULL, 1, 1, 1, NULL, '2026-01-03T00:00:00.000Z', 0, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '', 2, 1, NULL, '', NULL);

INSERT INTO project_members VALUES
  ('/full', 'local', 'now'), ('/empty', 'local', 'now'), ('/tickets-only', 'local', 'now'), ('/hidden-from-local', 'ana', 'now');

INSERT INTO lane_store VALUES
  ('lane-entry', 'dev', '/full', 'Dev', '{}', '', '', '2026-01-01T00:00:00.000Z', '2026-02-01T00:00:00.000Z');

INSERT INTO workflow_store VALUES
  ('workflow-entry', 'held', '/full', 'Held', '[]', '{}', '2026-01-01T00:00:00.000Z', '2026-02-01T00:00:00.000Z');

INSERT INTO lane_store_versions VALUES ('lane-version', 'lane-entry', '{}', '', '', '/full', '2026-02-01T00:00:00.000Z');
INSERT INTO workflow_store_versions VALUES ('workflow-version', 'workflow-entry', '[]', '{}', '/full', '2026-02-01T00:00:00.000Z');

INSERT INTO swim_lanes (
  id, project_path, name, agent_prompt, agent_file_path, orchestrator_prompt, orchestrator_file_path, current_agent_orchestrator_prompt,
  auto_run_agent_id, auto_run_terminal_id, auto_run_worktrees, full_auto, closes_ticket, position, is_unassigned,
  orchestrator_poll_minutes, orchestrator_poll_active, auto_run_model, orchestrator_agent_id, orchestrator_model, next_lane_id,
  graph_position_json, stacks_below_previous, auto_run_host, auto_run_remote_paths_json, orchestrator_host, next_lane_rules_json,
  store_entry_id, synced_at
) VALUES
  ('unassigned', '/full', 'No status', '', '', '', '', '', NULL, NULL, 1, 0, 0, -1, 1, 2, 1, '', NULL, '', NULL, NULL, 0, '', NULL, '', NULL, NULL, NULL),
  ('dev', '/full', 'Dev', 'Build it', '/dev.md', 'Watch it', '/orc.md', 'Now', 'claude', 'ghostty', 0, 1, 0, 1, 0, 7, 0, 'opus', 'codex', 'gpt', 'done',
   '{"x":1.5,"y":-2}', 1, 'mini', '{"/full":"/srv/full"}', 'mini', '[{"rule":"","laneId":"done","extra":1},{"rule":5}]', 'lane-entry', '2026-01-15T00:00:00.000Z'),
  ('done', '/full', 'Done', '', '', '', '', '', NULL, NULL, 1, 0, 1, 0, 0, 2, 1, '', NULL, '', NULL, NULL, 0, '', NULL, '', '{broken', 'deleted-entry', NULL);

UPDATE swim_lanes SET agent_runner = 'script', orchestrator_runner = 'none', agent_script_path = '~/ticket.sh', orchestrator_script_path = '/lane.sh'
WHERE id = 'dev';

INSERT INTO workflows (id, project_path, name, position, lanes_json, store_entry_id, synced_at, locked, display_number) VALUES
  ('live', '/full', 'Live', 1, '[]', NULL, NULL, 1, '00000001'),
  ('held', '/full', 'Held', 0, '[{"id":"b","name":"B","position":1,"is_unassigned":0,"orchestrator_host":"mini"},{"id":"a","name":"A","position":1,"is_unassigned":0},{"id":"unassigned","name":"No status","position":-1,"is_unassigned":1}]',
   'workflow-entry', '2026-02-01T00:00:00.000Z', 0, '00000002'),
  ('broken', '/full', 'Broken', 2, '{broken', NULL, NULL, 0, '00000003');

INSERT INTO tickets (
  id, project_path, lane_id, assignee_id, number, title, description, created_at, updated_at, branch_name, worktree_path,
  pull_request_url, pull_request_state, pull_request_merged_at, labels_json, checklist_json, agent_run_json, external_id, external_url,
  full_auto, external_links_json, images_json, move_to_lane_id, move_rules, move_rules_passed_lane_id, next_lane_rules_json,
  ready_lane_id, version, agent_id, model, lane_position, lane_position_lane_id, machine, waits_for_json, hold_lane_id, story_points,
  start_request_json, start_refusal_json
) VALUES
  ('t2', '/full', 'dev', 'ana', 2, 'Everything <&>', 'line one' || char(10) || 'line two 🚀', '2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z', 'branch', '/tree',
   'https://github.com/a/b/pull/1', 'merged', '2026-01-02T00:00:00.000Z', '["a","b"]', '[{"text":"one","done":true}]', '{"at":"2026-01-01","succeeded":true,"attempts":2}', 'EXT-1', 'https://example.com',
   1, '["https://example.com"]', '["/image.png"]', 'done', 'when green', 'dev', '[{"rule":"r","laneId":"done"}]', 'done', '1.2.3', 'claude', 'opus', 3, 'dev', 'mini', '[1]', 'dev', 5,
   '{"id":"request","laneId":"dev","extra":1}', '{"id":"earlier","laneId":"todo","reason":"No <branch>"}'),
  ('t1', '/full', 'gone', NULL, 1, 'Bare', '', '2026-01-01T00:00:00.000Z', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
   0, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '', NULL, NULL, '', NULL, NULL, NULL, NULL, NULL),
  ('t3', '/tickets-only', 'todo', NULL, 1, 'Only ticket', '', '2026-01-01T00:00:00.000Z', NULL, NULL, NULL, NULL, NULL, NULL, '{broken', NULL, NULL, NULL, NULL,
   0, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '', NULL, NULL, '', NULL, NULL, NULL, NULL, NULL),
  ('t4', '/hidden-from-local', 'todo', NULL, 1, 'Not visible', '', '2026-01-01T00:00:00.000Z', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
   0, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '', NULL, NULL, '', NULL, NULL, NULL, NULL, NULL);

DELETE FROM ticket_lane_visits;
INSERT INTO ticket_lane_visits (ticket_id, lane_id, entered_at, left_at, backfilled) VALUES
  ('t2', 'dev', '2026-01-02T00:00:00.000Z', NULL, 0),
  ('t2', 'gone', '2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z', 1);

INSERT INTO user_paths VALUES ('local', 'scan', '/z'), ('local', 'scan', '/A'), ('ana', 'scan', '/other');
INSERT INTO project_paths VALUES ('hidden', '/hidden'), ('third_party', '/vendor');
INSERT INTO user_settings VALUES
  ('local', 'version', '4'),
  ('local', 'updated_at', '2026-01-05T00:00:00.000Z'),
  ('local', 'snapshot_scanned_at', '2026-01-04T00:00:00.000Z'),
  ('local', 'snapshot_failures', '[{"path":"/bad","message":"no"}]'),
  ('local', 'board_preferences', '{"/full":{"view":"graph"}}'),
  ('local', 'theme', 'dark'),
  ('local', 'onboarding_skipped', 'true'),
  ('local', 'default_agent_orchestrator_prompt', 'Watch {{lane}} & report');

UPDATE tickets SET restored_at = '2026-01-06T00:00:00.000Z' WHERE id = 't2';

INSERT INTO trashed_tickets (id, project_path, number, title, lane_id, lane_name, deleted_at, ticket_json, lane_visits_json) VALUES
  ('trashed', '/full', 9, 'In the trash', 'dev', 'Dev', '2026-01-06T00:00:00.000Z', '{}', '[]');
