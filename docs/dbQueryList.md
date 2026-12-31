# DB Query Log

DB: ~/Library/Application Support/Phase999/phase999.sqlite (before 0.15.0: ~/Library/Application Support/Project999/project999.sqlite)

## 2026-12-13 — ticket #248 (session a5728a59)
```sql
SELECT id, lane_id, title, length(description) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=248;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
PRAGMA table_info(tickets);
SELECT description FROM tickets WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
SELECT branch_name, worktree_path, labels_json, checklist_json, full_auto, move_to_lane_id, move_on_complete, agent_id, model FROM tickets WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
SELECT labels_json, count(*) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND labels_json IS NOT NULL AND labels_json NOT IN ('','[]') GROUP BY labels_json ORDER BY 2 DESC LIMIT 8;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET labels_json='["feature","agents"]', updated_at='2026-12-13T07:21:07.000Z' WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
PRAGMA integrity_check;
```
# DB query log

## 2026-12-13T07:21:15.000Z — ticket #259 (Idea agent, session f4f92cd5)
```sql
SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=259;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at = '2026-12-13T07:21:15.000Z' WHERE id = '65480d5d-0841-43e1-9f02-478cd6f2e8bb';
UPDATE tickets SET lane_id = 'prd', updated_at = '2026-12-13T07:21:15.000Z' WHERE id = '65480d5d-0841-43e1-9f02-478cd6f2e8bb';
PRAGMA integrity_check;
SELECT lane_id, typeof(description), branch_name, worktree_path FROM tickets WHERE id='65480d5d-0841-43e1-9f02-478cd6f2e8bb';
```

## 2026-12-13 — Ticket #251 PRD lane (session 6539f600)
DB: `~/Library/Application Support/Project999/project999.sqlite`, P = `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`
- `.schema tickets`
- `SELECT id, lane_id, branch_name, worktree_path, substr(description,1,300), external_links_json FROM tickets WHERE project_path='P' AND number IN (251,242);`
- `SELECT id,name FROM swim_lanes WHERE project_path='P' ORDER BY position;`
- `SELECT number, external_links_json, images_json FROM tickets WHERE project_path='P' AND number IN (240,242,239);`
- `SELECT number, substr(description, instr(description,'docs/prd')-80, 200) FROM tickets WHERE project_path='P' AND description LIKE '%docs/prd/%' ORDER BY number DESC LIMIT 3;`
- `SELECT length(description) FROM tickets WHERE id='aaa3405f-dd97-4e67-b5af-248bda6a7e8a';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `BEGIN; UPDATE tickets SET description = description || CAST(readfile('<scratchpad>/t251-append.txt') AS TEXT), lane_id = 'in-development', updated_at = '2026-12-13T07:21:25.000Z' WHERE id = 'aaa3405f-dd97-4e67-b5af-248bda6a7e8a' AND lane_id = 'prd'; COMMIT;`  (prd → in-development, appended Open questions: None + PRD file line)
- `SELECT lane_id, branch_name, worktree_path, typeof(description), substr(description, -160) FROM tickets WHERE id='aaa3405f-dd97-4e67-b5af-248bda6a7e8a';`
- `PRAGMA integrity_check;` → ok
## 2026-12-13 — Ticket #255 PRD lane (session 1345545b)
- SELECT id, lane_id, title, branch_name FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=255;
- SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
- PRAGMA table_info(tickets);
- SELECT number, substr(external_links_json,1,300) FROM tickets WHERE project_path='…/electron-app' AND external_links_json LIKE '%PRD%' ORDER BY number DESC LIMIT 3;
- SELECT number, substr(description,-400) FROM tickets WHERE project_path='…/electron-app' AND description LIKE '%PRD%' ORDER BY number DESC LIMIT 2;
- .backup '<scratchpad>/db-backup.sqlite'
- SELECT length(description), worktree_path, lane_id FROM tickets WHERE id='2adb4101-a8a4-49d4-ad27-5a6ea5552965';
- SELECT description FROM tickets WHERE id='2adb4101-a8a4-49d4-ad27-5a6ea5552965';
- UPDATE tickets SET description = description || CAST(readfile('<scratchpad>/prd-append.md') AS TEXT), updated_at='<now>' WHERE id='2adb4101-a8a4-49d4-ad27-5a6ea5552965';
- SELECT length(description), typeof(description) FROM tickets WHERE id='2adb4101-a8a4-49d4-ad27-5a6ea5552965';
- UPDATE tickets SET lane_id='in-development', updated_at='2026-12-13T07:21:39.000Z' WHERE id='2adb4101-a8a4-49d4-ad27-5a6ea5552965';
- SELECT lane_id FROM tickets WHERE id='2adb4101-a8a4-49d4-ad27-5a6ea5552965'; PRAGMA integrity_check;

## 2026-12-13 — Ticket #244 Idea lane (session 07f4f784)
```sql
.schema tickets
SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=244;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = CAST(readfile('<scratchpad>/t244-desc.md') AS TEXT), labels_json = '["bug","ui"]', checklist_json = NULL, updated_at = '2026-12-13T07:21:14.000Z' WHERE id = 'a6efa8c8-acdc-4139-aaa5-3c70a69d95e8';
PRAGMA integrity_check;
SELECT length(description), typeof(description), labels_json, branch_name, worktree_path FROM tickets WHERE id='a6efa8c8-acdc-4139-aaa5-3c70a69d95e8';
SELECT labels_json FROM tickets WHERE labels_json IS NOT NULL LIMIT 3;
UPDATE tickets SET lane_id = 'prd', updated_at = '2026-12-13T07:21:21.000Z' WHERE id = 'a6efa8c8-acdc-4139-aaa5-3c70a69d95e8';
PRAGMA integrity_check;
SELECT lane_id FROM tickets WHERE id='a6efa8c8-acdc-4139-aaa5-3c70a69d95e8';
```


## 2026-12-13T07:21:52.000Z — ticket #246 (Idea agent, session 46f5e255)
```sql
SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=246;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, labels_json, checklist_json, substr(description,1,900) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' AND description<>'' ORDER BY updated_at DESC LIMIT 1;
.backup '<scratchpad>/db-backup.sqlite'
BEGIN;
UPDATE tickets SET description = CAST(readfile('<scratchpad>/desc.md') AS TEXT), labels_json='["feature","ui"]', updated_at='2026-12-13T07:21:52.000Z' WHERE id='d358bb7b-caca-4cd4-8a7b-fb8547532dc9';
UPDATE tickets SET lane_id='prd', updated_at='2026-12-13T07:21:52.000Z' WHERE id='d358bb7b-caca-4cd4-8a7b-fb8547532dc9';
COMMIT;
PRAGMA integrity_check;
SELECT lane_id, typeof(description), length(description), labels_json, branch_name, worktree_path FROM tickets WHERE id='d358bb7b-caca-4cd4-8a7b-fb8547532dc9';
```

## 2026-12-13T07:21:52.000Z — ticket #252 (Idea agent, session 9afbe009)
```sql
SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=252;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = CAST(readfile('<scratchpad>/desc.md') AS TEXT), labels_json = '["feature"]', updated_at = '2026-12-13T07:21:52.000Z' WHERE id = 'cc96192e-ea65-4d8c-9be5-8ba1351235d8';
UPDATE tickets SET lane_id = 'prd', updated_at = '2026-12-13T07:21:52.000Z' WHERE id = 'cc96192e-ea65-4d8c-9be5-8ba1351235d8';
PRAGMA integrity_check;
SELECT lane_id, typeof(description), length(description), labels_json, branch_name, worktree_path FROM tickets WHERE id='cc96192e-ea65-4d8c-9be5-8ba1351235d8';
```

## 2026-12-13 — ticket #250 PRD agent (session 4dad61b1)
```sql
.schema tickets
SELECT id, lane_id, branch_name, worktree_path, length(description), external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (245,250);
SELECT substr(description, -900) FROM tickets WHERE id='6d6df0a7-700a-432e-83ff-c95678f6bd62';
SELECT description FROM tickets WHERE id='d7f1844e-5ba7-499d-9b04-8bc761e4d7ba';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, instr(description,'docs/prd'), substr(description, instr(description,'docs/prd')-120, 220), external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (240,242,245);
SELECT substr(description,1,300) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=245;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = description || CAST(readfile('<scratchpad>/prd-append.md') AS TEXT), lane_id = 'in-development', updated_at = '2026-12-13T07:21:48.000Z' WHERE id = 'd7f1844e-5ba7-499d-9b04-8bc761e4d7ba' AND lane_id = 'prd';
SELECT lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='d7f1844e-5ba7-499d-9b04-8bc761e4d7ba';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #259 PRD agent (session daec2f60)
```sql
PRAGMA table_info(tickets);
.tables
SELECT id, lane_id, title, branch_name, worktree_path, length(description), images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=259;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT substr(description, instr(description,'docs/prd')-200, 400) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=250;
SELECT description FROM tickets WHERE id='65480d5d-0841-43e1-9f02-478cd6f2e8bb';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = description || CAST(readfile('<scratchpad>/prd-append.md') AS TEXT), lane_id = 'in-development', updated_at = '2026-12-13T07:24:55.000Z' WHERE id = '65480d5d-0841-43e1-9f02-478cd6f2e8bb' AND lane_id = 'prd';
SELECT lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='65480d5d-0841-43e1-9f02-478cd6f2e8bb';
PRAGMA integrity_check;
```

## 2026-12-13T07:25:07.000Z — ticket #244 PRD agent (session f20e27fc)
```sql
.schema tickets
.tables
SELECT number, substr(external_links_json,1,300) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%prd%' ORDER BY number DESC LIMIT 4;
SELECT id, lane_id, branch_name, worktree_path, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=244;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT substr(description, -700) FROM tickets WHERE id='d7f1844e-5ba7-499d-9b04-8bc761e4d7ba';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = description || CAST(readfile('<scratchpad>/prd-append.md') AS TEXT), lane_id = 'in-development', updated_at = '2026-12-13T07:25:07.000Z' WHERE id = 'a6efa8c8-acdc-4139-aaa5-3c70a69d95e8' AND lane_id = 'prd';
SELECT lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='a6efa8c8-acdc-4139-aaa5-3c70a69d95e8';
PRAGMA integrity_check;
```

## 2026-12-13T07:25:36.000Z — ticket #252 PRD agent (session bad4bfcc)
```sql
SELECT id, lane_id, branch_name, worktree_path, length(description) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=252;
SELECT substr(description, -700) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=250;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = description || CAST(readfile('<scratchpad>/prd-append.md') AS TEXT), lane_id = 'in-development', updated_at = '2026-12-13T07:25:36.000Z' WHERE id = 'cc96192e-ea65-4d8c-9be5-8ba1351235d8' AND lane_id = 'prd';
SELECT lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='cc96192e-ea65-4d8c-9be5-8ba1351235d8';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #246 (PRD lane)
```sql
SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=246;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.schema tickets
SELECT number, substr(external_links_json,1,300), worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%prd%' ORDER BY number DESC LIMIT 2;
SELECT length(description), substr(description,1,400), external_links_json, worktree_path, branch_name FROM tickets WHERE id='d358bb7b-caca-4cd4-8a7b-fb8547532dc9';
SELECT substr(description,-500) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=247;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = description || CAST(readfile('<scratchpad>/prd-append.md') AS TEXT), lane_id = 'in-development', updated_at = '2026-12-13T07:26:59.000Z' WHERE id = 'd358bb7b-caca-4cd4-8a7b-fb8547532dc9' AND lane_id = 'prd';
SELECT lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='d358bb7b-caca-4cd4-8a7b-fb8547532dc9';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #256 (Design lane, session b90e099a) — read-only, no writes
```sql
.schema tickets
SELECT id, lane_id, title, images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=256;
SELECT number, substr(images_json,1,400) FROM tickets WHERE images_json IS NOT NULL AND images_json NOT IN ('','[]') ORDER BY updated_at DESC LIMIT 3;
SELECT id,name,position FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
```

## 2026-12-13 — ticket #255 (In Development, session a2acd197)
```sql
-- real DB, read-only snapshot for isolated app run
.backup '<scratchpad>/userdata/project999.sqlite'
-- scratch copy only
SELECT kind, path FROM user_paths;
DELETE FROM user_paths WHERE kind='scan';
.schema user_paths
SELECT id FROM users LIMIT 3;
INSERT INTO user_paths(user_id,kind,path) VALUES('local','scan','<scratchpad>/projects');

## 2026-12-13 — ticket #251 (session 8b7150c7)
```sql
-- isolated copy (<scratchpad>/userdata/project999.sqlite)
.backup '<scratchpad>/userdata/project999.sqlite'
DELETE FROM user_paths WHERE kind='scan';
INSERT INTO user_paths(user_id,kind,path) VALUES('local','scan','<scratchpad>/projects');
SELECT kind,path FROM user_paths WHERE kind='scan';
```

## 2026-12-13 — ticket #244 (In Development, session 8fbdd703)
```sql
SELECT id, lane_id, title, length(description) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=244;
SELECT substr(description, -200) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=244;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = description || CAST(readfile('<scratchpad>/note.txt') AS TEXT), updated_at='2026-12-13T07:52:23.000Z' WHERE id='a6efa8c8-acdc-4139-aaa5-3c70a69d95e8';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #252 (session f554615c)
```sql
-- isolated copy (<scratchpad>/userdata/project999.sqlite)
.backup '<scratchpad>/userdata/project999.sqlite'
DELETE FROM user_paths WHERE kind='scan';
INSERT INTO user_paths(user_id,kind,path) VALUES('local','scan','<scratchpad>/projects');
SELECT kind,path FROM user_paths WHERE kind='scan';
```

## 2026-12-13 — ticket #259 (session e3b6356d)
```sql
SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=259;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='2026-12-13T08:06:36.000Z' WHERE id='65480d5d-0841-43e1-9f02-478cd6f2e8bb';
SELECT lane_id FROM tickets WHERE id='65480d5d-0841-43e1-9f02-478cd6f2e8bb';
PRAGMA integrity_check;
```
-- real DB
SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=255;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='2026-12-13T08:07:21.000Z' WHERE id='2adb4101-a8a4-49d4-ad27-5a6ea5552965' AND lane_id='in-development';
SELECT lane_id FROM tickets WHERE id='2adb4101-a8a4-49d4-ad27-5a6ea5552965';
PRAGMA integrity_check;
```
```sql
-- real DB
.backup '<scratchpad>/db-backup.sqlite'
SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 251;
SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
UPDATE tickets SET lane_id = 'in-pr', updated_at = '2026-12-13T08:14:03.000Z' WHERE id = 'aaa3405f-dd97-4e67-b5af-248bda6a7e8a';
SELECT lane_id FROM tickets WHERE id = 'aaa3405f-dd97-4e67-b5af-248bda6a7e8a';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #252 move to Merge Request (session f554615c)
```sql
-- real DB (ticket move)
.backup '<scratchpad>/db-backup.sqlite'
SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 252;
SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
UPDATE tickets SET lane_id = 'in-pr', updated_at = '2026-12-13T08:14:18.000Z' WHERE id = 'cc96192e-ea65-4d8c-9be5-8ba1351235d8';
SELECT lane_id FROM tickets WHERE id = 'cc96192e-ea65-4d8c-9be5-8ba1351235d8';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #250 (In Development, session 5a0e38ab)
```sql
-- isolated copy for the live app check (scratchpad userdata, not the real DB)
.backup '<scratchpad>/userdata/project999.sqlite'
SELECT kind, count(*) FROM user_paths GROUP BY kind;
.schema user_paths
BEGIN; INSERT INTO user_paths SELECT DISTINCT user_id,'scan','<scratchpad>/projects' FROM user_paths WHERE kind='scan'; DELETE FROM user_paths WHERE kind='scan' AND path<>'<scratchpad>/projects'; COMMIT;
SELECT * FROM user_paths WHERE kind='scan';
-- real DB
SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=250;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='2026-12-13T08:14:52.000Z' WHERE id='d7f1844e-5ba7-499d-9b04-8bc761e4d7ba' AND lane_id='in-development';
SELECT lane_id FROM tickets WHERE id='d7f1844e-5ba7-499d-9b04-8bc761e4d7ba';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #246 (In Development lane)
```sql
SELECT id, lane_id, title, pull_request_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=246;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id = 'in-pr', pull_request_url = 'https://github.com/notTag/ProjectTrackerElectronApp/pull/286', updated_at = '2026-12-13T08:16:02.000Z' WHERE id = 'd358bb7b-caca-4cd4-8a7b-fb8547532dc9' AND lane_id = 'in-development';
SELECT lane_id, pull_request_url FROM tickets WHERE id='d358bb7b-caca-4cd4-8a7b-fb8547532dc9';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #255 verification (session a2acd197)
```sql
-- real DB, read-only snapshot
.backup '<scratchpad>/userdata/project999.sqlite'
-- scratch copy only
DELETE FROM user_paths WHERE kind='scan';
INSERT INTO user_paths(user_id,kind,path) VALUES('local','scan','<scratchpad>/projects');
```

## 2026-12-13 — ticket #259 merge request (session 314754ca)
```sql
SELECT id, lane_id, agent_run_json, pull_request_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=259;
PRAGMA table_info(tickets);
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
```

## 2026-12-13 — ticket #259 merge request review (session 4023ffb1)
```sql
SELECT id, lane_id, pr_url, agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=259; -- failed: no pr_url column
PRAGMA table_info(tickets);
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=259;
SELECT pull_request_url FROM tickets WHERE id='65480d5d-0841-43e1-9f02-478cd6f2e8bb';

## 2026-12-13 — ticket #246 merge request (session 73d269a8)
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=246;
PRAGMA table_info(tickets);
SELECT pull_request_url FROM tickets WHERE id='d358bb7b-caca-4cd4-8a7b-fb8547532dc9';
```

## 2026-12-13 — ticket #250 merge request review (session 9bf55d64)
```sql
SELECT id, lane_id, agent_run_json, pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=250; -- failed: no pr_url column
SELECT name FROM pragma_table_info('tickets');
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=250;
SELECT pull_request_url, pull_request_state FROM tickets WHERE id='d7f1844e-5ba7-499d-9b04-8bc761e4d7ba';
```

## 2026-12-13 — ticket #248 idea, run 2 (session 2f5717a0)
```sql
.schema tickets
SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=248;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT description FROM tickets WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='2026-12-13T18:15:27.000Z' WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
PRAGMA integrity_check;
SELECT typeof(description), instr(description,'gemini-4-neon')>0, lane_id FROM tickets WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
```

## 2026-12-13 — ticket #261 idea (session 6a6c4af3)
```sql
SELECT name FROM pragma_table_info('tickets');
SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=261;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.tables
SELECT name FROM pragma_table_info('projects');
SELECT number, COUNT(*) FROM tickets GROUP BY number HAVING COUNT(*)>1 ORDER BY number DESC LIMIT 5;
SELECT sql FROM sqlite_master WHERE name IN ('projects','project_paths');
SELECT name FROM projects WHERE path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = CAST(readfile('<scratchpad>/t261-desc.md') AS TEXT), branch_name = 't261-cross-project-ticket', worktree_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t261', updated_at = '<ts>' WHERE id = 'b5027bf6-eef5-4085-a844-aea44cd68f1a';
SELECT lane_id, branch_name, worktree_path, length(description), typeof(description) FROM tickets WHERE id='b5027bf6-eef5-4085-a844-aea44cd68f1a';
PRAGMA integrity_check;
UPDATE tickets SET lane_id = 'prd', updated_at = '2026-12-13T18:15:34.000Z' WHERE id = 'b5027bf6-eef5-4085-a844-aea44cd68f1a';
SELECT lane_id FROM tickets WHERE id='b5027bf6-eef5-4085-a844-aea44cd68f1a';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #259 merge request review, cont. (session 4023ffb1)
```sql
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE id='65480d5d-0841-43e1-9f02-478cd6f2e8bb';
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
UPDATE tickets SET lane_id='in-dev', updated_at='2026-12-13T18:15:35.000Z' WHERE id='65480d5d-0841-43e1-9f02-478cd6f2e8bb';
PRAGMA integrity_check;
-- isolated app-run copy only: DELETE FROM user_paths WHERE kind='scan';
```

## 2026-12-13 — ticket #253 PRD (session ce289b9f)
```sql
SELECT name FROM pragma_table_info('tickets');
SELECT id, lane_id, substr(description,1,80), length(prd), worktree_path, branch FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=253; -- failed: no prd column
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, external_links_json, substr(description, -300) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=245;
SELECT id, lane_id, branch_name, worktree_path, external_links_json, full_auto, move_to_lane_id, length(description) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=253;
-- .backup to scratchpad
UPDATE tickets SET description = description || char(10) || char(10) || '---' || char(10) || char(10) || CAST(readfile('<worktree>/docs/prd/t253-new-project-button.md') AS TEXT), lane_id = 'in-development', updated_at = '2026-12-13T18:16:08.000Z' WHERE id = '58da4a07-8366-45d9-9663-107527b7613a' AND lane_id = 'prd';
SELECT lane_id, length(description), typeof(description), worktree_path FROM tickets WHERE id='58da4a07-8366-45d9-9663-107527b7613a';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #261 PRD (session f5f5d384)
```sql
SELECT id, lane_id, title, branch_name, worktree_path, length(description) FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 261;
SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT path, name FROM projects WHERE path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
SELECT number, count(*) FROM tickets GROUP BY number HAVING count(*) > 1 ORDER BY number LIMIT 40;
SELECT external_links_json, substr(description, -400) FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 245;
SELECT group_concat(name, ',') FROM pragma_table_info('tickets');
SELECT number, images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%.md%' LIMIT 3;
SELECT id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=260;
SELECT images_json FROM tickets WHERE id='b5027bf6-eef5-4085-a844-aea44cd68f1a';
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='b5027bf6-eef5-4085-a844-aea44cd68f1a';
UPDATE tickets SET description = CAST(readfile('<scratchpad>/desc.md') AS TEXT), images_json = json_array('<attachments>/b5027bf6-eef5-4085-a844-aea44cd68f1a/615362b0-38e1-4bab-8d5f-34e14e2858da/PRD-t261-cross-project-ticket.md'), updated_at = '2026-12-13T18:18:30.000Z' WHERE id = 'b5027bf6-eef5-4085-a844-aea44cd68f1a';
SELECT lane_id, typeof(description), length(description), images_json FROM tickets WHERE id='b5027bf6-eef5-4085-a844-aea44cd68f1a';
PRAGMA integrity_check;
UPDATE tickets SET lane_id = 'in-development', updated_at = '2026-12-13T18:18:42.000Z' WHERE id = 'b5027bf6-eef5-4085-a844-aea44cd68f1a';
SELECT lane_id FROM tickets WHERE id='b5027bf6-eef5-4085-a844-aea44cd68f1a';
PRAGMA integrity_check;
```

## 2026-12-13 — Ticket #256 Design lane (session f09088ab)
```sql
SELECT id, lane_id, title, branch_name, worktree_path, images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=256;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%Design %' ORDER BY number DESC LIMIT 3;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json = CAST(readfile('<scratchpad>/images.json') AS TEXT), updated_at = '2026-12-13T18:20:28.000Z' WHERE id = '8afca225-1fc9-4c89-9fc2-49b7a1b0023b' AND (images_json IS NULL OR images_json IN ('','[]'));  -- Design 1 (ticket modal), Design 2 (lane settings)
SELECT lane_id, typeof(images_json), images_json FROM tickets WHERE id='8afca225-1fc9-4c89-9fc2-49b7a1b0023b';
PRAGMA integrity_check;
UPDATE tickets SET lane_id = 'in-development', updated_at = '2026-12-13T18:22:50.000Z' WHERE id = '8afca225-1fc9-4c89-9fc2-49b7a1b0023b' AND lane_id = '85cbe823-60ff-4ab2-9268-6e025800da00';  -- Design → In Development
SELECT lane_id FROM tickets WHERE id='8afca225-1fc9-4c89-9fc2-49b7a1b0023b';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #246 merge request, cont. (session 73d269a8)
```sql
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=246;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
UPDATE tickets SET lane_id='in-dev', updated_at='2026-12-13T18:22:54.000Z' WHERE id='d358bb7b-caca-4cd4-8a7b-fb8547532dc9';
PRAGMA integrity_check;
-- scratch copy only (app run): DELETE FROM user_paths WHERE kind='scan';
```

## 2026-12-13 — ticket #244 in development (session 8125f305)
```sql
-- isolated app-run copy only: DELETE FROM user_paths WHERE kind='scan';
SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=244;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
UPDATE tickets SET lane_id='in-pr', updated_at='2026-12-13T18:23:36.000Z' WHERE id='a6efa8c8-acdc-4139-aaa5-3c70a69d95e8';
SELECT lane_id FROM tickets WHERE id='a6efa8c8-acdc-4139-aaa5-3c70a69d95e8';
PRAGMA integrity_check;
```

# DB queries — ticket #260 (session c0b572ae, 2026-12-13)

DB: ~/Library/Application Support/Project999/project999.sqlite

```sql
SELECT id, lane_id, title, branch, worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=260; -- failed: no column branch
PRAGMA table_info(tickets);
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT id, lane_id, title, description, branch_name, worktree_path, checklist_json, labels_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=260;
SELECT number, lane_id, description FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' ORDER BY updated_at DESC LIMIT 1;
.backup '<scratchpad>/db-backup.sqlite'
BEGIN;
UPDATE tickets SET description = CAST(readfile('<scratchpad>/desc.md') AS TEXT), branch_name = 't260-ticket-modal-ui', worktree_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t260', updated_at = '2026-12-13T07:21:06.000Z' WHERE id = 'c1d6a230-97b3-42d3-a4e1-4fad277f4414';
COMMIT;
PRAGMA integrity_check;
SELECT lane_id, branch_name, worktree_path, length(description) FROM tickets WHERE id='c1d6a230-97b3-42d3-a4e1-4fad277f4414';
UPDATE tickets SET lane_id = 'prd', updated_at = '2026-12-13T07:21:26.000Z' WHERE id = 'c1d6a230-97b3-42d3-a4e1-4fad277f4414';
PRAGMA integrity_check;
SELECT lane_id FROM tickets WHERE id='c1d6a230-97b3-42d3-a4e1-4fad277f4414';
```

# DB queries — ticket #260 PRD lane (session 6990c079, 2026-12-13)

```sql
SELECT id, lane_id, branch_name, worktree_path, length(description) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=260;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT group_concat(name, ',') FROM pragma_table_info('tickets');
SELECT attachments_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (245,260); -- failed: no column attachments_json
SELECT number, images_json, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (245,260);
SELECT number, substr(description, instr(description,'PRD')-60, 200) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=245;
SELECT number, images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%.md%' LIMIT 3;
SELECT description FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=260;
SELECT number, images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%prd%' LIMIT 3;
SELECT description FROM tickets WHERE id='c1d6a230-97b3-42d3-a4e1-4fad277f4414';
SELECT images_json FROM tickets WHERE id='c1d6a230-97b3-42d3-a4e1-4fad277f4414';
.backup '<scratchpad>/db-backup.sqlite'
BEGIN; UPDATE tickets SET description = CAST(readfile('<scratchpad>/desc.md') AS TEXT), images_json = CAST(readfile('<scratchpad>/images.json') AS TEXT), updated_at = '2026-12-13T07:27:28.000Z' WHERE id = 'c1d6a230-97b3-42d3-a4e1-4fad277f4414'; COMMIT;
PRAGMA integrity_check;
SELECT lane_id, length(description), typeof(images_json), images_json FROM tickets WHERE id='c1d6a230-97b3-42d3-a4e1-4fad277f4414';
UPDATE tickets SET lane_id = 'in-development', updated_at = '2026-12-13T07:27:46.000Z' WHERE id = 'c1d6a230-97b3-42d3-a4e1-4fad277f4414';
PRAGMA integrity_check;
SELECT lane_id FROM tickets WHERE id='c1d6a230-97b3-42d3-a4e1-4fad277f4414';
```

## Session 1dc4abe2 (In Development, 2026-12-13)

```sql
.backup '<scratchpad>/userdata/project999.sqlite'   -- isolated copy for local app run
SELECT number, lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=260;   -- on the copy
```
SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=260;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='2026-12-13T08:16:58.000Z' WHERE id='c1d6a230-97b3-42d3-a4e1-4fad277f4414';
SELECT lane_id FROM tickets WHERE id='c1d6a230-97b3-42d3-a4e1-4fad277f4414';
PRAGMA integrity_check;
```

## Merge Request lane (background session, 2026-12-13)

```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 260; -- not run: sqlite3 needs approval in this session
```

# DB queries — ticket #260 Merge Request lane (session 83eee487, 2026-12-13)

```sql
SELECT id, lane_id, agent_run_json, pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=260; -- failed: no column pr_url
SELECT group_concat(name, ',') FROM pragma_table_info('tickets');
SELECT id, lane_id, agent_run_json, github_pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=260; -- failed: no column github_pr_url
SELECT id, lane_id, agent_run_json, pull_request_url, pull_request_state FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=260;
-- isolated copy only (<scratchpad>/userdata/project999.sqlite):
.backup '<scratchpad>/userdata/project999.sqlite'
SELECT kind, path FROM user_paths;
UPDATE user_paths SET path='<scratchpad>/projects' WHERE kind='scan' AND rowid=(SELECT min(rowid) FROM user_paths WHERE kind='scan'); DELETE FROM user_paths WHERE kind='scan' AND path!='<scratchpad>/projects';
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=260; -- ownership re-check (x2)
.backup '<scratchpad>/db-backup.sqlite'
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
UPDATE tickets SET lane_id='in-dev', updated_at='2026-12-13T18:25:36.000Z' WHERE id='c1d6a230-97b3-42d3-a4e1-4fad277f4414';
PRAGMA integrity_check;
SELECT lane_id FROM tickets WHERE id='c1d6a230-97b3-42d3-a4e1-4fad277f4414';
```

## 2026-12-13 — ticket #251 merge request (session c0386d64)
```sql
SELECT id, lane_id, agent_run_json, pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=251; -- failed: no pr_url column
SELECT name FROM pragma_table_info('tickets');
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=251;
SELECT pull_request_url FROM tickets WHERE id='aaa3405f-dd97-4e67-b5af-248bda6a7e8a';
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=251; -- x2
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', updated_at='2026-12-13T18:26:xx.000Z' WHERE id='aaa3405f-dd97-4e67-b5af-248bda6a7e8a';
PRAGMA integrity_check;
SELECT lane_id FROM tickets WHERE id='aaa3405f-dd97-4e67-b5af-248bda6a7e8a';
-- isolated scratch copy only (run-app check)
.backup '<scratchpad>/t251/userdata/project999.sqlite'
DELETE FROM user_paths WHERE kind='scan';
INSERT INTO user_paths(user_id,kind,path) VALUES('local','scan','<scratchpad>/t251/projects');
```

## #255 Merge Request Review — 2026-12-13
```sql
SELECT id, lane_id, agent_run_json, pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=255; -- failed: no pr_url column
SELECT name FROM pragma_table_info('tickets');
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=255;
SELECT pull_request_url FROM tickets WHERE id='2adb4101-a8a4-49d4-ad27-5a6ea5552965';
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=255;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
UPDATE tickets SET lane_id='in-dev', updated_at='2026-12-13T18:26:51.000Z' WHERE id='2adb4101-a8a4-49d4-ad27-5a6ea5552965';
SELECT lane_id FROM tickets WHERE id='2adb4101-a8a4-49d4-ad27-5a6ea5552965';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #250 merge request review, continued (session 9bf55d64)
```sql
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=250; -- ownership re-checks (x3)
-- isolated app copy only (scratchpad DB): UPDATE user_paths SET path='<scratch>/projects' WHERE kind='scan'; -- failed: UNIQUE constraint
-- isolated app copy only: DELETE FROM user_paths WHERE kind='scan'; INSERT INTO user_paths(user_id,kind,path) ... -- insert failed: no user_id column
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', updated_at='2026-12-13T18:27:16.000Z' WHERE id='d7f1844e-5ba7-499d-9b04-8bc761e4d7ba';
PRAGMA integrity_check;
SELECT lane_id, pull_request_state FROM tickets WHERE id='d7f1844e-5ba7-499d-9b04-8bc761e4d7ba';
```

## 2026-12-13 — ticket #253 in development (session f52bbbb8)
```sql
SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 253;
SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
SELECT branch_name, pull_request_url, pull_request_state FROM tickets WHERE id='58da4a07-8366-45d9-9663-107527b7613a';
SELECT DISTINCT pull_request_state FROM tickets;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t253', pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/289', pull_request_state='open', updated_at='2026-12-13T18:28:22.000Z' WHERE id='58da4a07-8366-45d9-9663-107527b7613a';
PRAGMA integrity_check;
SELECT lane_id, pull_request_state FROM tickets WHERE id='58da4a07-8366-45d9-9663-107527b7613a';
```

## 2026-12-13 — ticket #261 In Development (session 34527a48)
```sql
-- real-data prompt check (bun:sqlite, readonly)
SELECT name FROM projects WHERE path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
SELECT id, number, title, lane_id FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 261;
SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=261;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='2026-12-13T18:28:52.000Z' WHERE id='b5027bf6-eef5-4085-a844-aea44cd68f1a';
SELECT lane_id FROM tickets WHERE id='b5027bf6-eef5-4085-a844-aea44cd68f1a';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #244 merge request review (session a0bf0f7c)
```sql
PRAGMA table_info(tickets);
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=244;
SELECT pull_request_url, pull_request_state FROM tickets WHERE id='a6efa8c8-acdc-4139-aaa5-3c70a69d95e8';
-- isolated app-run copy only: DELETE FROM user_paths WHERE kind='scan';
-- isolated app-run copy only: SELECT name FROM sqlite_master WHERE type='table' AND name LIKE '%workflow%'; PRAGMA table_info(workflows);
-- isolated app-run copy only: SELECT id,name,position FROM workflows WHERE project_path='<main>'; SELECT sql FROM sqlite_master WHERE sql LIKE '%active_workflow%';
-- isolated app-run copy only: UPDATE workflows SET name='Shipping Pipeline Query Debugging Joy Flow' WHERE id=COALESCE((SELECT active_workflow_id FROM projects WHERE path='<main>'),'default') AND project_path='<main>';
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=244;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
UPDATE tickets SET lane_id='in-dev', updated_at='2026-12-13T18:29:47.000Z' WHERE id='a6efa8c8-acdc-4139-aaa5-3c70a69d95e8' AND lane_id='in-pr';  -- Merge Request Review → In Dev Env
SELECT lane_id FROM tickets WHERE id='a6efa8c8-acdc-4139-aaa5-3c70a69d95e8';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #261 Merge Request Review (session 23276c2c)
```sql
SELECT name FROM pragma_table_info('tickets');
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 261;
SELECT pull_request_url, pull_request_state FROM tickets WHERE id='b5027bf6-eef5-4085-a844-aea44cd68f1a';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/290', updated_at='<now>' WHERE id='b5027bf6-eef5-4085-a844-aea44cd68f1a';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #247 (PRD lane)
```sql
PRAGMA table_info(tickets);
SELECT id, lane_id, title, length(description) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=247;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT substr(description, -600), worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=242;
SELECT branch_name, worktree_path, external_links_json FROM tickets WHERE id='a9f3fd59-9826-4cd8-8068-cf3d35d65ed8';
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='a9f3fd59-9826-4cd8-8068-cf3d35d65ed8';
UPDATE tickets SET description = CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at = '2026-12-13T07:21:40.000Z' WHERE id='a9f3fd59-9826-4cd8-8068-cf3d35d65ed8';
UPDATE tickets SET lane_id='in-development', updated_at='2026-12-13T07:21:40.000Z' WHERE id='a9f3fd59-9826-4cd8-8068-cf3d35d65ed8';
SELECT lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='a9f3fd59-9826-4cd8-8068-cf3d35d65ed8';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #247 (In Development lane)
```sql
.backup '<scratchpad>/db-backup.sqlite'
SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 247;
SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
UPDATE tickets SET lane_id = 'in-pr', updated_at = '2026-12-13T08:15:11.000Z' WHERE id = 'a9f3fd59-9826-4cd8-8068-cf3d35d65ed8';
SELECT lane_id FROM tickets WHERE id = 'a9f3fd59-9826-4cd8-8068-cf3d35d65ed8';
PRAGMA integrity_check;
SELECT name FROM pragma_table_info('tickets') WHERE name LIKE '%pull%';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url = 'https://github.com/notTag/ProjectTrackerElectronApp/pull/287', updated_at = '2026-12-13T08:16:02.000Z' WHERE id = 'a9f3fd59-9826-4cd8-8068-cf3d35d65ed8';
SELECT lane_id, pull_request_url FROM tickets WHERE id = 'a9f3fd59-9826-4cd8-8068-cf3d35d65ed8';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #247 (Merge Request Review lane)
```sql
-- ownership check (start + pre-merge)
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=247;
PRAGMA table_info(tickets);
SELECT pull_request_url FROM tickets WHERE id='a9f3fd59-9826-4cd8-8068-cf3d35d65ed8';
-- isolated app run, on a scratch copy only
.backup '<scratchpad>/userdata/project999.sqlite'
SELECT kind, path FROM user_paths;
DELETE FROM user_paths WHERE kind='scan';
PRAGMA table_info(user_paths);
SELECT DISTINCT user_id FROM user_paths;
SELECT id FROM users LIMIT 3;
INSERT INTO user_paths (user_id, kind, path) VALUES ('local','scan','<scratchpad>/projects');
-- post-merge lane move
SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id = 'in-dev', updated_at = '<now>' WHERE id = 'a9f3fd59-9826-4cd8-8068-cf3d35d65ed8';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #256 (In Development lane)
```sql
-- isolated app run, on a scratch copy only
.backup '<scratchpad>/userdata/project999.sqlite'
SELECT name FROM sqlite_master WHERE type='table' AND sql LIKE '%project_path%';
SELECT kind, path FROM user_paths;
SELECT sql FROM sqlite_master WHERE name IN ('project_paths','tickets');
SELECT * FROM project_paths WHERE path LIKE '%electron-app' OR path LIKE '%t256demo' LIMIT 5;
SELECT count(*) FROM tickets WHERE project_path='<scratchpad>/projects/t256demo';
SELECT path FROM projects WHERE path LIKE '%t256demo' OR path LIKE '%ProjectTracker/electron-app';
BEGIN;
UPDATE user_paths SET path='<scratchpad>/projects' WHERE kind='scan' AND path='/Users/nicktag/Code/Projects';
DELETE FROM user_paths WHERE kind='scan' AND path<>'<scratchpad>/projects';
UPDATE projects SET path='<scratchpad>/projects/t256demo' WHERE path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
UPDATE project_members SET project_path='<scratchpad>/projects/t256demo' WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
UPDATE swim_lanes SET project_path='<scratchpad>/projects/t256demo' WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
UPDATE tickets SET project_path='<scratchpad>/projects/t256demo' WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
UPDATE workflows SET project_path='<scratchpad>/projects/t256demo' WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
COMMIT;
PRAGMA foreign_key_check;
PRAGMA integrity_check;
SELECT number, title FROM tickets WHERE title LIKE '%[t256-step]%';
-- lane move (real DB)
SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 256;
SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id = 'in-pr', pull_request_url = 'https://github.com/notTag/ProjectTrackerElectronApp/pull/291', updated_at = '2026-12-13T18:32:37.000Z' WHERE id = '8afca225-1fc9-4c89-9fc2-49b7a1b0023b';
SELECT lane_id, pull_request_url FROM tickets WHERE id = '8afca225-1fc9-4c89-9fc2-49b7a1b0023b';
PRAGMA integrity_check;
```
-- ownership re-check + post-merge
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt'), lane_id FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 261;
SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='b5027bf6-eef5-4085-a844-aea44cd68f1a';
SELECT lane_id FROM tickets WHERE id='b5027bf6-eef5-4085-a844-aea44cd68f1a';
PRAGMA integrity_check;
-- app test used an isolated .backup copy (user_paths scan rows repointed to scratch): DELETE FROM user_paths WHERE kind='scan'; INSERT INTO user_paths SELECT 'local','scan','<scratchpad>/projects';

## #253 New project button — Merge Request Review (session 91145c66)
```sql
PRAGMA table_info(tickets);
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 253;
SELECT pull_request_url FROM tickets WHERE id='58da4a07-8366-45d9-9663-107527b7613a';
-- ownership re-check + post-merge
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 253;
SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id = 'in-dev', updated_at = '2026-12-13T18:36:47.000Z' WHERE id = '58da4a07-8366-45d9-9663-107527b7613a';
PRAGMA integrity_check;
SELECT lane_id FROM tickets WHERE id='58da4a07-8366-45d9-9663-107527b7613a';
-- app test used an isolated .backup copy: PRAGMA table_info(user_paths); SELECT kind, count(*) FROM user_paths GROUP BY kind; SELECT user_id FROM user_paths LIMIT 1; DELETE FROM user_paths WHERE kind='scan'; INSERT INTO user_paths(user_id,kind,path) VALUES('<user>','scan','<scratchpad>/projects'); SELECT kind,path FROM user_paths WHERE kind='scan';
```

## 2026-12-13 — ticket #256 (Merge Request Review, session 1d51371f)
```sql
-- ownership check (real DB)
SELECT name FROM pragma_table_info('tickets');
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 256;
-- isolated app run, scratch copy only
.backup '<scratchpad>/userdata/project999.sqlite'
BEGIN;
DELETE FROM user_paths WHERE kind='scan';
INSERT INTO user_paths(user_id,kind,path) VALUES('local','scan','<scratchpad>/projects');
UPDATE projects SET path='<scratchpad>/projects/t256demo' WHERE path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
UPDATE project_members SET project_path='<scratchpad>/projects/t256demo' WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
UPDATE swim_lanes SET project_path='<scratchpad>/projects/t256demo' WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
UPDATE tickets SET project_path='<scratchpad>/projects/t256demo' WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
UPDATE workflows SET project_path='<scratchpad>/projects/t256demo' WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
COMMIT;
PRAGMA integrity_check;
SELECT count(*) FROM tickets WHERE project_path='<scratchpad>/projects/t256demo';
-- (first attempt skipped projects/project_members: app showed an empty board, copy discarded)
SELECT count(*) FROM tickets; SELECT count(*) FROM swim_lanes; SELECT name FROM sqlite_master WHERE type='table';
-- ownership re-check + post-merge lane move (real DB)
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt'), lane_id FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 256;
SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id = 'in-dev', updated_at = '<now>' WHERE id = '8afca225-1fc9-4c89-9fc2-49b7a1b0023b';
SELECT lane_id FROM tickets WHERE id = '8afca225-1fc9-4c89-9fc2-49b7a1b0023b';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #248 idea, Q1 answered (session 2f5717a0)
```sql
SELECT description FROM tickets WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='2026-12-13T19:18:59.000Z' WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26'; -- Q1 answered: Hermes + opencode
PRAGMA integrity_check;
SELECT typeof(description), lane_id FROM tickets WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
```

## 2026-12-13 — ticket #264 idea → PRD (session 4b6f5518)
```sql
SELECT * FROM tickets WHERE id='57b2945e-537c-46a2-8317-d2bc9eea0446';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.schema tickets
SELECT number,description,labels_json,checklist_json,branch_name,worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' AND description<>'' ORDER BY updated_at DESC LIMIT 1;
SELECT description,labels_json,checklist_json FROM tickets WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), labels_json='["feature","board"]', branch_name='t264-hovering-over-a', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t264', lane_id='prd', updated_at='2026-12-13T19:20:35.000Z' WHERE id='57b2945e-537c-46a2-8317-d2bc9eea0446';
PRAGMA integrity_check;
SELECT lane_id, typeof(description), length(description), branch_name, worktree_path, labels_json FROM tickets WHERE id='57b2945e-537c-46a2-8317-d2bc9eea0446';
```

## 2026-12-13 — ticket #263 (Merge Request Review lane, session 8b324cd9)
```sql
SELECT agent_run_json, github_pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=263;  -- no such column
SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=263;
PRAGMA table_info(tickets);
SELECT id, lane_id, pull_request_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=263;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/293', updated_at='<now>' WHERE id='c409b662-9983-4266-8e3e-24fa75b4ce8a';
SELECT pull_request_url FROM tickets WHERE id='c409b662-9983-4266-8e3e-24fa75b4ce8a';
PRAGMA integrity_check;
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE id='c409b662-9983-4266-8e3e-24fa75b4ce8a';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', updated_at='2026-12-13T19:33:03.000Z' WHERE id='c409b662-9983-4266-8e3e-24fa75b4ce8a';
SELECT lane_id FROM tickets WHERE id='c409b662-9983-4266-8e3e-24fa75b4ce8a';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #248 idea → prd, Q2 answered (session 2f5717a0)
```sql
SELECT lane_id FROM tickets WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
SELECT description FROM tickets WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), lane_id='prd', updated_at='2026-12-13T20:07:56.000Z' WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
PRAGMA integrity_check;
SELECT typeof(description), lane_id, instr(description,'## Open questions') FROM tickets WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
```

## 2026-12-13 — ticket #248 prd → in-development, PRD attached (session 4850a670)
```sql
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT lane_id, branch_name, worktree_path, external_links_json, length(description) FROM tickets WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
SELECT number, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json IS NOT NULL AND external_links_json!='[]' ORDER BY number DESC LIMIT 4;
SELECT number, substr(description, instr(description,'PRD')-80, 200) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND description LIKE '%docs/prd/%' ORDER BY number DESC LIMIT 2;
SELECT lane_id, instr(description,'## PRD') FROM tickets WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
SELECT description FROM tickets WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), lane_id='in-development', updated_at='2026-12-13T20:09:35.000Z' WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
PRAGMA integrity_check;
SELECT typeof(description), lane_id, instr(description,'## PRD')>0 FROM tickets WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
```

## 2026-12-13 — ticket #248 in-development → in-pr, PR #294 attached (session 394038a3)
```sql
SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=248;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/294', updated_at='2026-12-13T20:21:06.000Z' WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
PRAGMA integrity_check;
SELECT lane_id, pull_request_url FROM tickets WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
## 2026-12-13 — ticket #262 (Idea lane, session f4f4dcbb)
```sql
SELECT * FROM tickets WHERE id='4b1ee598-e524-4680-919c-de2f97a5e6aa';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number,title,lane_id,substr(replace(description,char(10),' '),1,200) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND (title LIKE '%test%' OR title LIKE '%space%' OR title LIKE '%sandbox%' OR title LIKE '%isolat%') ORDER BY number;
SELECT number,title,lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number BETWEEN 255 AND 270 ORDER BY number;
SELECT labels_json, branch_name, worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND labels_json<>'' ORDER BY number DESC LIMIT 3;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), branch_name='t262-project-testing-should', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t262', labels_json='["testing","dx","agents"]', updated_at='2026-12-13T19:20:31.000Z' WHERE id='4b1ee598-e524-4680-919c-de2f97a5e6aa';
PRAGMA integrity_check;
SELECT lane_id, typeof(description), length(description), branch_name, worktree_path, labels_json FROM tickets WHERE id='4b1ee598-e524-4680-919c-de2f97a5e6aa';
```

## 2026-12-13 — ticket #262 idea, Q1 answered (session f4f4dcbb)
```sql
SELECT lane_id, json_extract(agent_run_json,'$.sessionId') FROM tickets WHERE id='4b1ee598-e524-4680-919c-de2f97a5e6aa';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='2026-12-13T20:06:04.000Z' WHERE id='4b1ee598-e524-4680-919c-de2f97a5e6aa'; -- Q1: dedicated space = Mission Control Space the run started on
UPDATE tickets SET lane_id='prd', updated_at='2026-12-13T20:06:04.000Z' WHERE id='4b1ee598-e524-4680-919c-de2f97a5e6aa';
PRAGMA integrity_check;
SELECT lane_id, typeof(description), length(description) FROM tickets WHERE id='4b1ee598-e524-4680-919c-de2f97a5e6aa';
```

## 2026-12-13 — ticket #262 (PRD lane, session 4e68509f)
```sql
SELECT id, lane_id, title, length(description), branch FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=262; -- failed: no column branch
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.schema tickets
SELECT lane_id, branch_name, worktree_path, external_links_json, agent_run_json, full_auto FROM tickets WHERE id='4b1ee598-e524-4680-919c-de2f97a5e6aa';
SELECT substr(description,-700) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=247;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='2026-12-13T20:07:36.000Z' WHERE id='4b1ee598-e524-4680-919c-de2f97a5e6aa';
UPDATE tickets SET lane_id='in-development', updated_at='2026-12-13T20:07:36.000Z' WHERE id='4b1ee598-e524-4680-919c-de2f97a5e6aa';
PRAGMA integrity_check;
SELECT lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='4b1ee598-e524-4680-919c-de2f97a5e6aa';
```

## 2026-12-13 — ticket #262 (In Development lane, session 1d48255d)
```sql
SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 262;
SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id = 'in-pr', pull_request_url = 'https://github.com/notTag/ProjectTrackerElectronApp/pull/295', updated_at = '2026-12-13T20:24:14.000Z' WHERE id = '4b1ee598-e524-4680-919c-de2f97a5e6aa';
PRAGMA integrity_check;
SELECT lane_id, pull_request_url FROM tickets WHERE id = '4b1ee598-e524-4680-919c-de2f97a5e6aa';
-- test-app/scale-test runs (scratch copies only, never the live DB): sqlite3 <live> ".backup <scratch copy>"; PRAGMA integrity_check; SELECT count(*) FROM tickets; scan-path rewrite of user_paths in the copy
```

## 2026-12-13 — ticket #264 (Product Requirements Document lane)
```sql
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.schema tickets
SELECT number, substr(external_links_json,1,300), worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%prd%' ORDER BY number DESC LIMIT 2;
SELECT lane_id, branch_name, worktree_path, external_links_json, length(description) FROM tickets WHERE id='57b2945e-537c-46a2-8317-d2bc9eea0446';
SELECT number, lane_id, external_links_json, substr(description, -400) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (255,261);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = description || CAST(readfile('<scratchpad>/prd-section.md') AS TEXT), updated_at = '<now>' WHERE id = '57b2945e-537c-46a2-8317-d2bc9eea0446' AND lane_id = 'prd';
SELECT lane_id, substr(description,-200) FROM tickets WHERE id='57b2945e-537c-46a2-8317-d2bc9eea0446';
PRAGMA integrity_check;
UPDATE tickets SET lane_id = 'in-development', updated_at = '<now>' WHERE id = '57b2945e-537c-46a2-8317-d2bc9eea0446' AND lane_id = 'prd';
SELECT lane_id FROM tickets WHERE id = '57b2945e-537c-46a2-8317-d2bc9eea0446';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #264 (In Development lane)
```sql
-- isolated app copy for local verification
.backup '<scratchpad>/userdata/project999.sqlite'
DELETE FROM user_paths WHERE kind='scan';  -- on the scratchpad copy only
-- lane move
SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=264;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='57b2945e-537c-46a2-8317-d2bc9eea0446' AND lane_id='in-development';
SELECT lane_id FROM tickets WHERE id='57b2945e-537c-46a2-8317-d2bc9eea0446';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #264 (Merge Request Review lane)
```sql
-- ownership check (start + pre-merge)
SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=264;
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=264;
PRAGMA table_info(tickets);
SELECT pull_request_url, pull_request_state FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=264;
-- PR link
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/292', updated_at='<now>' WHERE id='57b2945e-537c-46a2-8317-d2bc9eea0446';
SELECT pull_request_url FROM tickets WHERE id='57b2945e-537c-46a2-8317-d2bc9eea0446';
PRAGMA integrity_check;
-- isolated app copy for local verification
.backup '<scratchpad>/userdata/project999.sqlite'
DELETE FROM user_paths WHERE kind='scan';  -- on the scratchpad copy only
-- post-merge lane move
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='<in-dev-env lane id>', updated_at='<now>' WHERE id='57b2945e-537c-46a2-8317-d2bc9eea0446' AND lane_id='in-pr';
SELECT lane_id FROM tickets WHERE id='57b2945e-537c-46a2-8317-d2bc9eea0446';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #263 (Idea lane, session 2a158064)
```sql
SELECT id, lane_id, title, branch_name, worktree_path, labels_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=263;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT description FROM tickets WHERE id='c409b662-9983-4266-8e3e-24fa75b4ce8a';
SELECT labels_json, count(*) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND labels_json LIKE '%bug%' GROUP BY labels_json ORDER BY 2 DESC LIMIT 5;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), labels_json='["bug"]', branch_name='t263-bug-ticket-cloning', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t263', lane_id='prd', updated_at='2026-12-13T19:20:16.000Z' WHERE id='c409b662-9983-4266-8e3e-24fa75b4ce8a';
SELECT lane_id, typeof(description), length(description), labels_json, branch_name, worktree_path FROM tickets WHERE id='c409b662-9983-4266-8e3e-24fa75b4ce8a';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #263 (PRD lane, session f94df7cf)
```sql
SELECT substr(description,-500) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=247;
SELECT lane_id, branch_name, worktree_path FROM tickets WHERE id='c409b662-9983-4266-8e3e-24fa75b4ce8a';
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='c409b662-9983-4266-8e3e-24fa75b4ce8a';
BEGIN; UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), lane_id='in-development', updated_at='2026-12-13T19:21:23.000Z' WHERE id='c409b662-9983-4266-8e3e-24fa75b4ce8a'; COMMIT;
SELECT lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='c409b662-9983-4266-8e3e-24fa75b4ce8a';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #263 (In Development lane, session 8250a680)
```sql
-- real DB
.backup '<scratchpad>/userdata/project999.sqlite'
-- isolated copy (<scratchpad>/userdata) for app test
.tables
SELECT kind, path FROM user_paths;
.schema lane_visits
.schema ticket_lane_visits
DELETE FROM user_paths WHERE kind='scan'; INSERT INTO user_paths(kind,path) VALUES('scan','<scratchpad>/projects');  -- insert failed: user_id NOT NULL
.schema user_paths
SELECT id FROM users;
SELECT count(*) FROM user_paths WHERE kind='scan';
INSERT INTO user_paths(user_id,kind,path) VALUES('local','scan','<scratchpad>/projects');
SELECT kind,path FROM user_paths WHERE kind='scan';
SELECT project_path FROM projects WHERE project_path LIKE '%clonetest%';  -- no such column
.schema projects
SELECT path,status FROM projects WHERE path LIKE '%clonetest%';
SELECT id,name FROM swim_lanes WHERE project_path LIKE '%clonetest%' ORDER BY position;
.schema tickets
SELECT lane_id, count(*) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' GROUP BY lane_id LIMIT 4;
SELECT t.id,t.number,t.lane_id,(SELECT count(*) FROM ticket_lane_visits v WHERE v.ticket_id=t.id) FROM tickets t WHERE project_path LIKE '%clonetest%';
SELECT t.number,t.title,t.lane_id,(SELECT count(*) FROM ticket_lane_visits v WHERE v.ticket_id=t.id) FROM tickets t WHERE project_path LIKE '%clonetest%';
SELECT t.number,t.created_at,v.lane_id,v.entered_at,v.backfilled FROM tickets t JOIN ticket_lane_visits v ON v.ticket_id=t.id WHERE project_path LIKE '%clonetest%' ORDER BY t.number;
-- real DB: move to Merge Request
SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=263;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='2026-12-13T19:30:30.000Z' WHERE id='c409b662-9983-4266-8e3e-24fa75b4ce8a';
SELECT lane_id, updated_at FROM tickets WHERE id='c409b662-9983-4266-8e3e-24fa75b4ce8a';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #262 (Merge Request Review lane, session 56e82558)
```sql
SELECT agent_run_json, lane_id, pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=262; -- failed: no pr_url column
SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=262;
PRAGMA table_info(tickets);
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=262;
-- test-app runs (scratch copies only): sqlite3 <live> ".backup <scratch copy>"; PRAGMA integrity_check; SELECT count(*) FROM tickets; scan-path rewrite of user_paths in the copy
-- post-merge lane move:
.backup '<scratchpad>/db-backup.sqlite'
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
UPDATE tickets SET lane_id='<in-dev-env lane id>', updated_at='<now>' WHERE id='4b1ee598-e524-4680-919c-de2f97a5e6aa';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #248 (Merge Request Review lane, session 37796f3a)
```sql
SELECT agent_run_json, pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=248;  -- no such column pr_url
SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=248;
PRAGMA table_info(tickets);
SELECT pull_request_url, lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=248;
-- copy for the app run: isolated DB
.backup '<scratchpad>/app/userdata/project999.sqlite'
DELETE FROM user_paths WHERE kind='scan'; INSERT INTO user_paths(user_id,kind,path) VALUES('local','scan','<scratchpad>/app/projects');
-- ownership check before merge
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=248;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
-- post merge: move to In Dev Env
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
SELECT lane_id, updated_at FROM tickets WHERE id='f879e59e-6be0-44a1-b8bf-48b66b593f26';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #266 (Idea lane, session b1ccd038)
```sql
PRAGMA table_info(tickets);
SELECT * FROM tickets WHERE id='f79f3c7c-18ae-403f-a028-5749b2071ea5';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number,lane_id,branch_name,worktree_path,labels_json,substr(checklist_json,1,300),substr(description,1,1200) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (262,248);
SELECT count(*) FILTER (WHERE move_rules<>''), count(*) FILTER (WHERE move_to_lane_id<>''), count(*) FILTER (WHERE next_lane_rules_json<>'') FROM tickets;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t266-desc.md') AS TEXT), labels_json='["ui","feature"]', branch_name='t266-ticket-modal-updates', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t266', updated_at='<now>' WHERE id='f79f3c7c-18ae-403f-a028-5749b2071ea5';
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='f79f3c7c-18ae-403f-a028-5749b2071ea5';
SELECT lane_id,branch_name,worktree_path,labels_json,typeof(description),length(description) FROM tickets WHERE id='f79f3c7c-18ae-403f-a028-5749b2071ea5';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #266 (Product Requirements Document lane, session 0a364af4)
```sql
SELECT id,name,position FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
PRAGMA table_info(tickets);
SELECT lane_id, length(description), attachments_json FROM tickets WHERE id='f79f3c7c-18ae-403f-a028-5749b2071ea5';  -- no such column attachments_json
SELECT number, substr(images_json,1,300) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%PRD%' ORDER BY updated_at DESC LIMIT 2;
SELECT images_json, worktree_path, branch_name FROM tickets WHERE id='f79f3c7c-18ae-403f-a028-5749b2071ea5';
.backup '<scratchpad>/db-backup.sqlite'
SELECT lane_id, images_json, agent_run_json IS NOT NULL FROM tickets WHERE id='f79f3c7c-18ae-403f-a028-5749b2071ea5';
UPDATE tickets SET images_json=json_insert(images_json,'$[#]','<attachments>/f79f3c7c-18ae-403f-a028-5749b2071ea5/013a012f-a046-43f7-9aea-562cc2a715c0/PRD-t266-ticket-modal-updates.md'), updated_at='<now>' WHERE id='f79f3c7c-18ae-403f-a028-5749b2071ea5';
SELECT json_array_length(images_json), typeof(images_json) FROM tickets WHERE id='f79f3c7c-18ae-403f-a028-5749b2071ea5';
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='f79f3c7c-18ae-403f-a028-5749b2071ea5';
SELECT lane_id, json_array_length(images_json), branch_name, worktree_path FROM tickets WHERE id='f79f3c7c-18ae-403f-a028-5749b2071ea5';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #266 (In Development lane, session ff5cd300)
Isolated test-app copy (`<scratch>/userdata/project999.sqlite`):
```sql
SELECT (SELECT count(*) FROM tickets WHERE coalesce(move_to_lane_id,'')<>''), (SELECT count(*) FROM tickets WHERE next_lane_rules_json LIKE '[{"rule":"",%'), (SELECT version FROM schema_meta);
SELECT number, lane_id, next_lane_rules_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND next_lane_rules_json LIKE '[{"rule":"",%' AND id NOT IN (SELECT id FROM tickets WHERE agent_run_json LIKE '%"running"%') LIMIT 3;
SELECT number FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND checklist_json LIKE '[{%' LIMIT 1;
SELECT next_lane_rules_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=242;
```
Real DB:
```sql
SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=266;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='f79f3c7c-18ae-403f-a028-5749b2071ea5';
SELECT lane_id FROM tickets WHERE id='f79f3c7c-18ae-403f-a028-5749b2071ea5';
PRAGMA integrity_check;
```

## 2026-12-13 — ticket #266 (Merge Request Review lane, session 50027129)
```sql
SELECT agent_run_json, pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=266; -- failed: no pr_url column
PRAGMA table_info(tickets);
SELECT agent_run_json, pull_request_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=266;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/296', updated_at='<now>' WHERE id='f79f3c7c-18ae-403f-a028-5749b2071ea5';
PRAGMA integrity_check;
```
Isolated test-app copy (`<scratch>/userdata/project999.sqlite`):
```sql
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT max(number), (SELECT id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=1) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at, updated_at, labels_json, checklist_json, agent_id, model, next_lane_rules_json, move_on_complete, version) VALUES ('t266-review-test', '/Users/nicktag/Code/Projects/ProjectTracker/electron-app', 'idea', 9266, 'T266 review test ticket', 'Reply ok and stop. Do not run tools.', '<now>', '<now>', '[]', '[]', 'codex', 'gpt-5', '[{"rule":"","laneId":"prd"}]', 1, NULL);
SELECT number, lane_id, agent_id FROM tickets WHERE id='t266-review-test';
SELECT next_lane_rules_json FROM tickets WHERE id='t266-review-test';
```

## Folded in from SwimlaneAgentPrompt/dbQueryList.md (ticket #249)


### Ticket #249 — Idea lane — 2026-12-13T07:21:52.000Z
- `SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=249;`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description = CAST(readfile('<scratchpad>/t249-desc.md') AS TEXT), updated_at = '2026-12-13T07:21:52.000Z' WHERE id = '932e6576-6dbd-46f9-af78-8bf5fa854bd1';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, branch_name, worktree_path, length(description) FROM tickets WHERE id='932e6576-6dbd-46f9-af78-8bf5fa854bd1';`
- Not moved to PRD: open questions remain

### Ticket #249 — Idea lane (re-run) — 2026-12-13
- `SELECT id, lane_id, title, branch FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=249;` (failed: no column `branch`)
- `PRAGMA table_info(tickets);`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT id, lane_id, branch_name, worktree_path, agent_id, labels_json, updated_at FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=249;`
- `SELECT description FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=249;`
- No writes: details, branch + worktree already recorded; not moved to PRD (open questions remain)

### Ticket #249 — Idea lane (answers applied) — 2026-12-13T20:08:46.000Z
- `SELECT description FROM tickets WHERE id='932e6576-6dbd-46f9-af78-8bf5fa854bd1';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description = CAST(readfile('<scratchpad>/t249-desc.md') AS TEXT), lane_id = 'prd', updated_at = '2026-12-13T20:08:46.000Z' WHERE id = '932e6576-6dbd-46f9-af78-8bf5fa854bd1';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, typeof(description), branch_name, worktree_path FROM tickets WHERE id='932e6576-6dbd-46f9-af78-8bf5fa854bd1';`
- Moved idea → prd (open questions resolved by user)

### Ticket #249 — PRD lane — 2026-12-13T20:10:15.000Z
- `.schema tickets`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number, substr(external_links_json,1,300) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%prd%' ORDER BY number DESC LIMIT 3;`
- `SELECT lane_id, branch_name, worktree_path, external_links_json FROM tickets WHERE id='932e6576-6dbd-46f9-af78-8bf5fa854bd1';`
- `SELECT substr(description, instr(description,'PRD')-80, 300) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=242;`
- `SELECT number, substr(description, instr(description,'docs/prd')-60, 200) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND description LIKE '%docs/prd%' ORDER BY number DESC LIMIT 2;`
- `SELECT lane_id FROM tickets WHERE id='932e6576-6dbd-46f9-af78-8bf5fa854bd1';`
- `SELECT description FROM tickets WHERE id='932e6576-6dbd-46f9-af78-8bf5fa854bd1';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description = CAST(readfile('<scratchpad>/t249-desc.md') AS TEXT), lane_id = 'in-development', updated_at = '2026-12-13T20:10:15.000Z' WHERE id = '932e6576-6dbd-46f9-af78-8bf5fa854bd1';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, typeof(description), branch_name, worktree_path FROM tickets WHERE id='932e6576-6dbd-46f9-af78-8bf5fa854bd1';`
- Moved prd → in-development (no design, 0 open questions)

### #249 In Development (session 5650de6e) — dropped
- `SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 249;`
- `SELECT description FROM tickets WHERE id = '932e6576-6dbd-46f9-af78-8bf5fa854bd1';`
- `SELECT branch_name, worktree_path FROM tickets WHERE id = '932e6576-6dbd-46f9-af78-8bf5fa854bd1';`
- `SELECT quote(branch_name), quote(worktree_path), count(*) FROM tickets WHERE branch_name IS NULL OR branch_name = '' GROUP BY 1,2;`
- `.schema tickets`
- `.backup '<scratchpad>/db-backup.sqlite'` (x2)
- `UPDATE tickets SET description = CAST(readfile('<scratchpad>/t249-desc.md') AS TEXT), branch_name = NULL, worktree_path = NULL, updated_at = '2026-12-14T01:17:29.000Z' WHERE id = '932e6576-6dbd-46f9-af78-8bf5fa854bd1';`
- `UPDATE tickets SET description = CAST(readfile('<scratchpad>/t249-desc.md') AS TEXT), branch_name = 't249-claude-code-running', worktree_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t249', updated_at = '2026-12-14T01:17:55.000Z' WHERE id = '932e6576-6dbd-46f9-af78-8bf5fa854bd1';` (restored: branch/worktree deletion not yet approved)
- `PRAGMA integrity_check;` (x2)
- `SELECT lane_id, typeof(description), quote(branch_name), quote(worktree_path) FROM tickets WHERE id='932e6576-6dbd-46f9-af78-8bf5fa854bd1';`
- No lane move (stays in-development)
- User approved drop + deletion:
  - `SELECT description FROM tickets WHERE id = '932e6576-6dbd-46f9-af78-8bf5fa854bd1';`
  - `.backup '<scratchpad>/db-backup.sqlite'`
  - `UPDATE tickets SET description = CAST(readfile('<scratchpad>/t249-desc.md') AS TEXT), branch_name = NULL, worktree_path = NULL, updated_at = '2026-12-14T02:06:04.000Z' WHERE id = '932e6576-6dbd-46f9-af78-8bf5fa854bd1';`
  - `PRAGMA integrity_check;`
  - `SELECT lane_id, typeof(description), quote(branch_name), quote(worktree_path) FROM tickets WHERE id='932e6576-6dbd-46f9-af78-8bf5fa854bd1';`

### #268 Idea (session 720b09c2)
- `SELECT * FROM tickets WHERE id='1480bdc7-3f0b-414a-b731-f0925815753c';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number,title,substr(description,1,1500) d,labels_json,checklist_json,branch_name,worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' ORDER BY updated_at DESC LIMIT 1;`
- `SELECT number,lane_id,title,substr(description,1,1800) d,labels_json,checklist_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id NOT IN ('idea','backlog') AND length(description)>300 ORDER BY updated_at DESC LIMIT 1;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description = CAST(readfile('<scratchpad>/t268-desc.md') AS TEXT), branch_name = 't268-workflow-settings-should', worktree_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t268', lane_id = 'prd', updated_at = '2026-12-14T02:49:39.000Z' WHERE id = '1480bdc7-3f0b-414a-b731-f0925815753c';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='1480bdc7-3f0b-414a-b731-f0925815753c';`
- Moved idea → prd (0 open questions)

### #268 Product Requirements Document (session aa89aa62)
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `PRAGMA table_info(tickets);`
- `SELECT number, external_links_json, substr(description, instr(description,'PRD')-80, 250) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND description LIKE '%docs/prd/%' ORDER BY updated_at DESC LIMIT 2;`
- `SELECT lane_id, branch_name, worktree_path, external_links_json, full_auto FROM tickets WHERE id='1480bdc7-3f0b-414a-b731-f0925815753c';`
- `SELECT description FROM tickets WHERE id='1480bdc7-3f0b-414a-b731-f0925815753c';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description = CAST(readfile('<scratchpad>/t268-desc.md') AS TEXT), lane_id = 'in-development', updated_at = '2026-12-14T02:51:35.000Z' WHERE id = '1480bdc7-3f0b-414a-b731-f0925815753c';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='1480bdc7-3f0b-414a-b731-f0925815753c';`
- Moved prd → in-development (0 open questions)
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description = replace(description, ', uncommitted until dev picks it up', ', committed 047f84e'), updated_at = '2026-12-14T02:51:50.000Z' WHERE id = '1480bdc7-3f0b-414a-b731-f0925815753c';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, instr(description,'committed 047f84e')>0 FROM tickets WHERE id='1480bdc7-3f0b-414a-b731-f0925815753c';`

### #268 In Development (session 039a3bab)
- `bun run test-app --ticket 1480bdc7-3f0b-414a-b731-f0925815753c` — script's own `.backup` of live DB + `SELECT` of the ticket's `agent_run_json` spaceId
- Isolated copy only: `SELECT kind, path FROM user_paths WHERE kind='scan';`
- Isolated copy only: `SELECT path FROM projects WHERE path LIKE '%test-board%';`
- `SELECT id, lane_id, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=268;`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT group_concat(name, ',') FROM pragma_table_info('tickets');`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-pr', pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/299', pull_request_state='open', updated_at='2026-12-14T02:56:50.000Z' WHERE id='1480bdc7-3f0b-414a-b731-f0925815753c';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, pull_request_url, pull_request_state FROM tickets WHERE id='1480bdc7-3f0b-414a-b731-f0925815753c';`
- `SELECT DISTINCT pull_request_state FROM tickets WHERE pull_request_state IS NOT NULL;`
- Moved in-development → in-pr (0 open questions)

### #268 Merge Request Review (session 85357670)
- `SELECT agent_run_json, pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=268;` (failed: no `pr_url` column)
- `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=268;`
- `PRAGMA table_info(tickets);`
- `SELECT pull_request_url, lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=268;`
- Isolated test-app copy only: `SELECT DISTINCT project_path FROM swim_lanes LIMIT 5;`
- Isolated test-app copy only (x2): `UPDATE tickets SET agent_run_json = NULL WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND json_extract(agent_run_json,'$.status')='running';`

## #269 Settings panel updates — Idea lane (2026-12-14)
- `SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=269;`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.schema tickets`
- `SELECT number, substr(description,1,1500) d, labels_json, checklist_json, branch_name, worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' ORDER BY updated_at DESC LIMIT 1;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description = CAST(readfile('<scratchpad>/t269-desc.md') AS TEXT), branch_name = 't269-settings-panel-updates', worktree_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t269', lane_id = 'prd', updated_at = '2026-12-14T02:49:40.000Z' WHERE id = '2bd4ca1c-219f-4627-a2af-135b94708338';` (idea → prd)
- `PRAGMA integrity_check;`
- `SELECT lane_id, typeof(description), branch_name, worktree_path FROM tickets WHERE id='2bd4ca1c-219f-4627-a2af-135b94708338';`

## #269 Settings panel updates — PRD lane (2026-12-14, session d63fd838)
- `.schema tickets`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number, external_links_json, substr(description, -400) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (SELECT number FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND description LIKE '%docs/prd/%' ORDER BY updated_at DESC LIMIT 2);`
- `SELECT lane_id, branch_name, worktree_path, external_links_json, checklist_json FROM tickets WHERE id='2bd4ca1c-219f-4627-a2af-135b94708338';`
- `SELECT description FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=266;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description = CAST(readfile('<scratchpad>/t269-desc.md') AS TEXT), lane_id = 'in-development', updated_at = '2026-12-14T02:51:43.000Z' WHERE id = '2bd4ca1c-219f-4627-a2af-135b94708338';` (prd → in-development)
- `PRAGMA integrity_check;`
- `SELECT lane_id, typeof(description), branch_name, worktree_path FROM tickets WHERE id='2bd4ca1c-219f-4627-a2af-135b94708338';`

## #269 Settings panel updates — In Development lane (2026-12-14, session 6db5a4e1)
- `SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 269;`
- `SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id = 'in-pr', updated_at = '2026-12-14T02:57:42.000Z' WHERE id = '2bd4ca1c-219f-4627-a2af-135b94708338';` (in-development → in-pr)
- `PRAGMA integrity_check;`
- `SELECT lane_id, updated_at FROM tickets WHERE id = '2bd4ca1c-219f-4627-a2af-135b94708338';`
- Test app (`bun run test-app --ticket 2bd4ca1c-…`) made its own isolated DB copy via the script's backup + scan-path rewrite; no writes to the live DB

## #269 Settings panel updates — Merge Request Review lane (2026-12-14, session f03f3465)
- `SELECT agent_run_json, github_pr_url, lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=269;` (failed: no such column `github_pr_url`)
- `SELECT group_concat(name, ',') FROM pragma_table_info('tickets');`
- `SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=269;` (ownership check: sessionId f03f3465, startedAt 2026-12-14T02:57:44.718Z)
- `SELECT pull_request_url FROM tickets WHERE id='2bd4ca1c-219f-4627-a2af-135b94708338';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/300', updated_at='2026-12-14T02:58:26.000Z' WHERE id='2bd4ca1c-219f-4627-a2af-135b94708338';`
- `PRAGMA integrity_check;`
- `SELECT pull_request_url, lane_id FROM tickets WHERE id='2bd4ca1c-219f-4627-a2af-135b94708338';`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- Pre-merge ownership re-check: `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=269;`
- Post-merge move (in-pr → in-dev): `.backup '<scratchpad>/db-backup.sqlite'`, then `UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='2bd4ca1c-219f-4627-a2af-135b94708338';`, `PRAGMA integrity_check;`, `SELECT lane_id FROM tickets WHERE id='2bd4ca1c-219f-4627-a2af-135b94708338';`
- Test app (`bun run test-app --ticket 2bd4ca1c-…`) used its own isolated DB copy; no writes to the live DB

### #270 Idea (session 6ee1a657)
- `SELECT * FROM tickets WHERE id='0302167c-73b4-47b5-a0fe-371866d47ce9';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `PRAGMA table_info(tickets);`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description = CAST(readfile('<scratchpad>/t270-desc.md') AS TEXT), branch_name = 't270-add-the-ticket', worktree_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t270', lane_id = 'prd', updated_at = '2026-12-14T02:49:16.000Z' WHERE id = '0302167c-73b4-47b5-a0fe-371866d47ce9';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, typeof(description), branch_name, worktree_path FROM tickets WHERE id='0302167c-73b4-47b5-a0fe-371866d47ce9';`
- Moved idea → prd (0 open questions)

### #270 Product Requirements Document (session a58c6ace)
- `.schema tickets`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT id,lane_id,branch_name,worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=270;`
- `SELECT description FROM tickets WHERE id='0302167c-73b4-47b5-a0fe-371866d47ce9';` (x2)
- `SELECT number, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (264,266);`
- `SELECT number, instr(description,'docs/prd'), substr(description, instr(description,'docs/prd')-60, 140) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (264,266);`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description = CAST(readfile('<scratchpad>/t270-desc.md') AS TEXT), lane_id = 'in-development', updated_at = '2026-12-14T02:51:55.000Z' WHERE id = '0302167c-73b4-47b5-a0fe-371866d47ce9';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, typeof(description), branch_name, worktree_path, substr(description,-140) FROM tickets WHERE id='0302167c-73b4-47b5-a0fe-371866d47ce9';`
- Moved prd → in-development (no design, 0 open questions)

### #270 In Development (session 3c8e6cba)
- `SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 270;`
- `SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id = 'in-pr', updated_at = '2026-12-14T02:58:04.000Z' WHERE id = '0302167c-73b4-47b5-a0fe-371866d47ce9';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='0302167c-73b4-47b5-a0fe-371866d47ce9';`
- Isolated test-app DB copy: title edits via the app UI (Done/Cancel check), copy deleted after
- Moved in-development → in-pr (0 open questions)

### #270 Merge Request Review (session f5a84236)
- `SELECT agent_run_json, github_pr_url FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 270;` (failed: no such column)
- `PRAGMA table_info(tickets);`
- `SELECT agent_run_json FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 270;`
- `SELECT pull_request_url, lane_id FROM tickets WHERE id='0302167c-73b4-47b5-a0fe-371866d47ce9';`
- Isolated test-app DB copy: title edits via the app UI (Done keeps, Cancel reverts), `SELECT title FROM tickets WHERE id='0302167c-73b4-47b5-a0fe-371866d47ce9';` (x4, copy), copy deleted after
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET pull_request_url = 'https://github.com/notTag/ProjectTrackerElectronApp/pull/301', updated_at = '2026-12-14T03:01:51.000Z' WHERE id = '0302167c-73b4-47b5-a0fe-371866d47ce9';`
- `PRAGMA integrity_check;`
- `SELECT pull_request_url FROM tickets WHERE id='0302167c-73b4-47b5-a0fe-371866d47ce9';`

### #270 Merge Request Review, post-merge (session f5a84236)
- `SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 270;` (ownership re-check, unchanged)
- `SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT lane_id FROM tickets WHERE id='0302167c-73b4-47b5-a0fe-371866d47ce9';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id = 'in-dev', updated_at = '2026-12-14T03:03:33.000Z' WHERE id = '0302167c-73b4-47b5-a0fe-371866d47ce9';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='0302167c-73b4-47b5-a0fe-371866d47ce9';`
- Moved in-pr → in-dev after PR #301 merged
### #267 Idea (session 3aa56d1c)
- `SELECT * FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 267;`
- `SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `PRAGMA table_info(tickets);`
- `SELECT number, lane_id, substr(description,1,900), branch_name, worktree_path, labels_json, checklist_json FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 266;`
- `SELECT number, substr(description,1,600), branch_name, worktree_path, labels_json FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id = 'prd' ORDER BY updated_at DESC LIMIT 1;`
- `SELECT number, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND (title LIKE '%jev%' OR description LIKE '%jev%' OR description LIKE '%grok%' OR title LIKE '%model%');`
- `SELECT number, lane_id, substr(description,1,1200) FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (89,172);`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description = CAST(readfile('<scratchpad>/t267-desc.md') AS TEXT), branch_name = 't267-api-keys-settings', worktree_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t267', labels_json = '["ui","feature","settings"]', updated_at = '2026-12-14T02:49:41.000Z' WHERE id = 'a2b40657-b3ee-4ff5-b48c-9db8da466d87';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, typeof(description), length(description), branch_name, worktree_path, labels_json FROM tickets WHERE id = 'a2b40657-b3ee-4ff5-b48c-9db8da466d87';`
- No lane move: 1 open question (Jev), stays idea
- Jev answered (jevai.net):
  - `SELECT lane_id, updated_at FROM tickets WHERE id = 'a2b40657-b3ee-4ff5-b48c-9db8da466d87';`
  - `SELECT description FROM tickets WHERE id = 'a2b40657-b3ee-4ff5-b48c-9db8da466d87';`
  - `.backup '<scratchpad>/db-backup.sqlite'`
  - `UPDATE tickets SET description = CAST(readfile('<scratchpad>/t267-desc.md') AS TEXT), lane_id = 'prd', updated_at = '2026-12-14T23:39:54.000Z' WHERE id = 'a2b40657-b3ee-4ff5-b48c-9db8da466d87';`
  - `PRAGMA integrity_check;`
  - `SELECT lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id = 'a2b40657-b3ee-4ff5-b48c-9db8da466d87';`
  - Moved idea → prd (0 open questions)

### #267 PRD (session cbf665c2)
- `SELECT id, lane_id, title, length(description) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=267;`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.schema tickets`
- `SELECT description, '---', branch_name, worktree_path, external_links_json FROM tickets WHERE id='a2b40657-b3ee-4ff5-b48c-9db8da466d87';`
- `SELECT substr(description, -600), '|', external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=266;`
- `SELECT images_json FROM tickets WHERE id='f79f3c7c-18ae-403f-a028-5749b2071ea5';`
- `SELECT quote(images_json) FROM tickets WHERE id='a2b40657-b3ee-4ff5-b48c-9db8da466d87';`
- `SELECT lane_id, quote(images_json) FROM tickets WHERE id='a2b40657-b3ee-4ff5-b48c-9db8da466d87';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET images_json = json_insert(COALESCE(images_json,'[]'),'$[#]','<attachments>/a2b40657-b3ee-4ff5-b48c-9db8da466d87/4ef90eed-5ccb-468e-8f85-03d25ddcb74a/PRD-t267-api-keys-settings.md'), lane_id = 'in-development', updated_at = '2026-12-14T23:42:02.000Z' WHERE id = 'a2b40657-b3ee-4ff5-b48c-9db8da466d87';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, images_json, branch_name, worktree_path FROM tickets WHERE id='a2b40657-b3ee-4ff5-b48c-9db8da466d87';`
- Moved prd → in-development (0 open questions)

### #267 In Development (session dd961259)
- `bun run test-app --ticket a2b40657-b3ee-4ff5-b48c-9db8da466d87` — script's own `.backup` of live DB + `SELECT` of the ticket's `agent_run_json` spaceId; isolated copy only: scan-path `UPDATE` on `user_paths`
- `SELECT id, lane_id, move_to_lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=267;`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET move_to_lane_id = 'prd', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = 'a2b40657-b3ee-4ff5-b48c-9db8da466d87' AND lane_id = 'in-development';`
- `UPDATE tickets SET lane_id = 'prd', pull_request_url = '<pr-url>', pull_request_state = 'open', updated_at = '<now>' WHERE id = 'a2b40657-b3ee-4ff5-b48c-9db8da466d87';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, move_to_lane_id, pull_request_url, pull_request_state FROM tickets WHERE id = 'a2b40657-b3ee-4ff5-b48c-9db8da466d87';`
- Moved in-development → prd (Next Lane rule "always → prd"; 0 open questions)

### #267 PRD re-entry (session 3e53835c)
- `SELECT id, lane_id, title, length(description), updated_at FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=267;`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT * FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id IN ('in-development','prd');`
- `SELECT lane_id, move_to_lane_id, branch_name, worktree_path, pull_request_url, pull_request_state, images_json FROM tickets WHERE id='a2b40657-b3ee-4ff5-b48c-9db8da466d87';`
- `SELECT substr(description, -700) FROM tickets WHERE id='a2b40657-b3ee-4ff5-b48c-9db8da466d87';`
- No writes: PRD attachment file refreshed in place (images_json unchanged); ticket left in prd pending open question
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at='<now>' WHERE id='a2b40657-b3ee-4ff5-b48c-9db8da466d87' AND lane_id='prd';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, quote(move_to_lane_id), updated_at FROM tickets WHERE id='a2b40657-b3ee-4ff5-b48c-9db8da466d87';`
- Moved prd → in-pr, cleared move_to_lane_id (user answer via orchestrator)

### #271 Idea (session 6a725bd9)
- `SELECT * FROM tickets WHERE id='c5a5b49e-2f13-43cc-a219-b208d3cd4637';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number, labels_json, branch_name, worktree_path, substr(description,1,600) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id IN ('prd','in-development') AND description<>'' ORDER BY updated_at DESC LIMIT 1;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description = CAST(readfile('<scratchpad>/t271-description.md') AS TEXT), labels_json = '["ui","settings","cleanup"]', branch_name = 't271-settings-workflow-default', worktree_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t271', lane_id = 'prd', updated_at = '<now>' WHERE id = 'c5a5b49e-2f13-43cc-a219-b208d3cd4637' AND lane_id = 'idea';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, labels_json, branch_name, worktree_path, typeof(description), length(description) FROM tickets WHERE id='c5a5b49e-2f13-43cc-a219-b208d3cd4637';`
- Moved idea → prd (0 open questions)

### #271 PRD (session e1ea0eef)
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT images_json FROM tickets WHERE id='a2b40657-b3ee-4ff5-b48c-9db8da466d87';`
- `SELECT lane_id, move_to_lane_id, images_json FROM tickets WHERE id='c5a5b49e-2f13-43cc-a219-b208d3cd4637';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET images_json = json_insert(images_json, '$[#]', '<attachments>/c5a5b49e-2f13-43cc-a219-b208d3cd4637/e55fa7a1-7709-4a7f-9dfe-756941e7164c/PRD-t271-settings-workflow-default.md'), lane_id='in-development', updated_at='<now>' WHERE id='c5a5b49e-2f13-43cc-a219-b208d3cd4637' AND lane_id='prd';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, branch_name, worktree_path, images_json FROM tickets WHERE id='c5a5b49e-2f13-43cc-a219-b208d3cd4637';`
- PRD attached; moved prd → in-development (0 open questions)

### #271 In Development (session 77bfb5e6)
- `.backup '<scratchpad>/db-backup.sqlite'`
- `SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 271;`
- `SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='c5a5b49e-2f13-43cc-a219-b208d3cd4637' AND lane_id='in-development';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, updated_at FROM tickets WHERE id='c5a5b49e-2f13-43cc-a219-b208d3cd4637';`
- Moved in-development → in-pr; PR #304 (0 open questions)

## 2026-12-15 — ticket #273 (session 998b4423)
```sql
SELECT * FROM tickets WHERE id='869fe9f5-b5b5-432f-a4a9-6675d60e76a7';
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, lane_id, substr(description,1,1800) d, labels_json, checklist_json, branch_name, worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' AND description<>'' ORDER BY updated_at DESC LIMIT 1;
SELECT substr(description,1,400) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=270;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t273-desc.md') AS TEXT), labels_json='["ui","feature","agents"]', branch_name='t273-every-ticket-should', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t273', updated_at='2026-12-15T02:03:56.000Z' WHERE id='869fe9f5-b5b5-432f-a4a9-6675d60e76a7';
SELECT lane_id, typeof(description), length(description), labels_json, branch_name, worktree_path FROM tickets WHERE id='869fe9f5-b5b5-432f-a4a9-6675d60e76a7';
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='869fe9f5-b5b5-432f-a4a9-6675d60e76a7';
SELECT lane_id FROM tickets WHERE id='869fe9f5-b5b5-432f-a4a9-6675d60e76a7';
PRAGMA integrity_check;
```

## 2026-12-15 — ticket #273 PRD lane (session ba14a28e)
```sql
SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=273;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
PRAGMA table_info(tickets);
SELECT number, images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%prd%' ORDER BY updated_at DESC LIMIT 2;
SELECT images_json, agent_run_json, worktree_path, branch_name, move_to_lane_id, full_auto FROM tickets WHERE id='869fe9f5-b5b5-432f-a4a9-6675d60e76a7';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_array('<attachments>/869fe9f5-b5b5-432f-a4a9-6675d60e76a7/23995b0d-fde5-47d8-8d46-59910df03a55/PRD-t273-go-to-agent-tab.md'), lane_id='in-development', updated_at='2026-12-15T02:05:37.000Z' WHERE id='869fe9f5-b5b5-432f-a4a9-6675d60e76a7' AND lane_id='prd';
SELECT lane_id, images_json, branch_name, worktree_path FROM tickets WHERE id='869fe9f5-b5b5-432f-a4a9-6675d60e76a7';
PRAGMA integrity_check;
```
- Attached PRD, moved prd → in-development (0 open questions)

## 2026-12-15 — ticket #273 In Development lane (session 00f24c9e)
```sql
SELECT id, lane_id, pull_request_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=273;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', pull_request_url='<pr-url>', updated_at='<now>' WHERE id='869fe9f5-b5b5-432f-a4a9-6675d60e76a7' AND lane_id='in-development';
SELECT lane_id, pull_request_url FROM tickets WHERE id='869fe9f5-b5b5-432f-a4a9-6675d60e76a7';
PRAGMA integrity_check;
```
- Moved in-development → in-pr

## 2026-12-15 — ticket #273 Merge Request Review lane (session 36147193)
```sql
SELECT agent_run_json, pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=273;  -- failed: no such column
SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=273;
PRAGMA table_info(tickets);
SELECT pull_request_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=273;
-- isolated test-app DB copy only
UPDATE tickets SET agent_run_json=json_set(agent_run_json,'$.tabTitle','273-closed-tab · 00000000'), updated_at='<now>' WHERE id='869fe9f5-b5b5-432f-a4a9-6675d60e76a7';
```

### #272 Idea (session e18e4dd4)
- `SELECT * FROM tickets WHERE id='6c0db96b-8646-4942-9ab9-f72db5f9baef';`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number, description, labels_json, branch_name, worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' AND description<>'' ORDER BY updated_at DESC LIMIT 1;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t272-desc.md') AS TEXT), labels_json='["ui","feature","settings"]', branch_name='t272-add-swimlane-percentage', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t272', lane_id='prd', updated_at='<now>' WHERE id='6c0db96b-8646-4942-9ab9-f72db5f9baef' AND lane_id='idea';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='6c0db96b-8646-4942-9ab9-f72db5f9baef';`
- Moved idea → prd (0 open questions)

### #272 PRD (session 06f036f1)
- `PRAGMA table_info(tickets);`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number, lane_id, external_links_json, substr(description, -300) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (270,269);`
- `SELECT lane_id, external_links_json, move_to_lane_id, full_auto FROM tickets WHERE id='6c0db96b-8646-4942-9ab9-f72db5f9baef';`
- `SELECT description FROM tickets WHERE id='6c0db96b-8646-4942-9ab9-f72db5f9baef';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), lane_id='in-development', updated_at='<now>' WHERE id='6c0db96b-8646-4942-9ab9-f72db5f9baef' AND lane_id='prd';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='6c0db96b-8646-4942-9ab9-f72db5f9baef';`
- `SELECT substr(description,-330) FROM tickets WHERE id='6c0db96b-8646-4942-9ab9-f72db5f9baef';`
- Moved prd → in-development (0 open questions)

### #272 In Development (session 3e752934)
- `SELECT project_path, count(*) FROM tickets GROUP BY project_path ORDER BY 2 DESC LIMIT 4;` (isolated test-app DB copy)
- `SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=272;`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='6c0db96b-8646-4942-9ab9-f72db5f9baef' AND lane_id='in-development';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='6c0db96b-8646-4942-9ab9-f72db5f9baef';`
- Moved in-development → in-pr (0 open questions)

### #272 Merge Request Review (session 4c8554b2)
- `SELECT agent_run_json, lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=272;`
- `SELECT name FROM pragma_table_info('tickets') WHERE name LIKE '%pr%' OR name LIKE '%link%' OR name LIKE '%url%';`
- `SELECT pull_request_url FROM tickets WHERE id='6c0db96b-8646-4942-9ab9-f72db5f9baef';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/306', updated_at='<now>' WHERE id='6c0db96b-8646-4942-9ab9-f72db5f9baef';`
- `PRAGMA integrity_check;`

### #271 Merge Request Review (session 94d5c592)
- `SELECT agent_run_json, pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=271;` (failed: no `pr_url` column)
- `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=271;`
- `PRAGMA table_info(tickets);`
- `SELECT pull_request_url FROM tickets WHERE id='c5a5b49e-2f13-43cc-a219-b208d3cd4637';` (already PR #304, no update)
- Isolated test-app DB copy: `SELECT path, quote(default_workflow_id) FROM projects WHERE path LIKE '%test-board%' OR path LIKE '%electron-app';`
- Isolated test-app DB copy: `SELECT quote(default_workflow_id) FROM projects WHERE path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';` ('default' → NULL after clicking the Default badge)
- Pre-merge ownership re-read: `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=271;`
- Post-merge: `.backup '<scratchpad>/db-backup.sqlite'`
- Post-merge: `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- Post-merge: `UPDATE tickets SET lane_id='<in-dev-env lane id>', updated_at='<now>' WHERE id='c5a5b49e-2f13-43cc-a219-b208d3cd4637' AND lane_id='in-pr';`
- Post-merge: `PRAGMA integrity_check;`

### #276 Idea (session 6007401d)
- `.schema tickets`
- `SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=276;`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), branch_name='t276-multiple-instances', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t276', lane_id='prd', updated_at='<now>' WHERE id='237195e3-226c-4e14-93dc-9f69f6527518' AND lane_id='idea';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='237195e3-226c-4e14-93dc-9f69f6527518';`
- Moved idea → prd (0 open questions)

### #276 PRD lane (session ef0b65f0)
- `SELECT number, length(prd), substr(prd,1,80), prd_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=273;` (failed: no such column)
- `PRAGMA table_info(tickets);`
- `SELECT lane_id, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=273;`
- `SELECT lane_id, external_links_json, length(description), full_auto FROM tickets WHERE id='237195e3-226c-4e14-93dc-9f69f6527518';`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT images_json FROM tickets WHERE id='869fe9f5-b5b5-432f-a4a9-6675d60e76a7';`
- `SELECT images_json FROM tickets WHERE id='237195e3-226c-4e14-93dc-9f69f6527518';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET images_json=json_array('<attachments>/237195e3-226c-4e14-93dc-9f69f6527518/3c9113a1-7f4d-4d99-a753-b1cf6d40fd3c/PRD-t276-multiple-instances.md'), lane_id='in-development', updated_at='2026-12-15T07:48:28.000Z' WHERE id='237195e3-226c-4e14-93dc-9f69f6527518' AND lane_id='prd';`
- `SELECT lane_id, images_json, branch_name, worktree_path FROM tickets WHERE id='237195e3-226c-4e14-93dc-9f69f6527518';`
- `PRAGMA integrity_check;`
- Attached PRD, moved prd → in-development (0 open questions)

### #276 In Development (session e34230c1)
- Scratch test DB (`pt-test-app-*` copy): `SELECT kind, path FROM user_paths WHERE path LIKE '%t276%';`
- Scratch test DB: `SELECT kind, path FROM project_paths WHERE path LIKE '%t276%';`
- Scratch test DB: `SELECT 'pp', kind, path FROM project_paths WHERE path LIKE '%t276%'; SELECT 'up', kind, path FROM user_paths WHERE path LIKE '%t276%';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 276;`
- `SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `UPDATE tickets SET lane_id = 'in-pr', pull_request_url = 'https://github.com/notTag/ProjectTrackerElectronApp/pull/310', pull_request_state = 'open', branch_name = 't276-multiple-instances', updated_at = '2026-12-15T16:11:35.000Z' WHERE id = '237195e3-226c-4e14-93dc-9f69f6527518';`
- `SELECT lane_id, pull_request_url, pull_request_state FROM tickets WHERE id = '237195e3-226c-4e14-93dc-9f69f6527518';`
- `PRAGMA integrity_check;`
- Moved in-development → in-pr (0 open questions)

### #275 Idea (session 6d88b75a)
- `SELECT * FROM tickets WHERE id='3094b061-bd4b-4dc0-a6a6-676779b093c1';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number, substr(description,1,1500), branch_name, worktree_path, labels_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=273;` (format reference)
- `SELECT substr(description,1500) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=273;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t275-desc.md') AS TEXT), branch_name='t275-bug-go-to', worktree_path='<repo>/.worktrees/t275', labels_json='["bug","agents","ui"]', updated_at='<now>' WHERE id='3094b061-bd4b-4dc0-a6a6-676779b093c1' AND lane_id='idea';`
- `PRAGMA integrity_check;`
- `UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='3094b061-bd4b-4dc0-a6a6-676779b093c1' AND lane_id='idea';`
- `PRAGMA integrity_check;`

### #275 PRD (session a9657506)
- `SELECT id, lane_id, title, length(description) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=275;`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number, substr(description, instr(description,'PRD')-80, 300) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND description LIKE '%docs/prd/%' ORDER BY updated_at DESC LIMIT 2;` (format reference)
- `SELECT substr(description, instr(description,'docs/prd/')-60, 160) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=273;`
- `SELECT substr(description, instr(description,'prd/')-200, 320) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=273;`
- `SELECT substr(description,1,250) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=273;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description = description || CAST(readfile('<scratchpad>/prd-append.md') AS TEXT), updated_at='<now>' WHERE id='3094b061-bd4b-4dc0-a6a6-676779b093c1' AND lane_id='prd';`
- `PRAGMA integrity_check;`
- `UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='3094b061-bd4b-4dc0-a6a6-676779b093c1' AND lane_id='prd';`
- `PRAGMA integrity_check;`

### #275 In Development (session 4177cbad)
- `SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=275;`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='3094b061-bd4b-4dc0-a6a6-676779b093c1' AND lane_id='in-development';`
- `PRAGMA integrity_check;`

### #274 Idea lane (session fc3a1e72)
- `SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=274;`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number, description, labels_json, branch_name, worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (262,273);` (format reference)
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t274-desc.md') AS TEXT), labels_json='["agents","feature","terminal"]', branch_name='t274-ticket-agents-orchestrator', worktree_path='<repo>/.worktrees/t274', updated_at='2026-12-15T07:47:22.000Z' WHERE id='4003c788-8ccd-4ad8-8f77-2de2c2de865e' AND lane_id='idea';`
- `UPDATE tickets SET lane_id='prd', updated_at='2026-12-15T07:47:22.000Z' WHERE id='4003c788-8ccd-4ad8-8f77-2de2c2de865e' AND lane_id='idea';`
- `SELECT lane_id, labels_json, branch_name, length(description) FROM tickets WHERE id='4003c788-8ccd-4ad8-8f77-2de2c2de865e';`
- `PRAGMA integrity_check;`

### #274 PRD lane (session 99c72c3a)
```sql
PRAGMA table_info(tickets);
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%prd%' ORDER BY updated_at DESC LIMIT 2;
SELECT lane_id, external_links_json FROM tickets WHERE id='4003c788-8ccd-4ad8-8f77-2de2c2de865e';
SELECT external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=273;
SELECT images_json FROM tickets WHERE id='869fe9f5-b5b5-432f-a4a9-6675d60e76a7';
SELECT images_json, agent_run_json IS NOT NULL, worktree_path, branch_name FROM tickets WHERE id='4003c788-8ccd-4ad8-8f77-2de2c2de865e';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_array('<attachments>/4003c788-8ccd-4ad8-8f77-2de2c2de865e/197a0d8c-14e5-4448-849f-2a766e55b660/PRD-t274-ghostty-agent-windows.md'), lane_id='in-development', updated_at='2026-12-15T07:48:50.000Z' WHERE id='4003c788-8ccd-4ad8-8f77-2de2c2de865e' AND lane_id='prd';
SELECT lane_id, images_json, branch_name, worktree_path FROM tickets WHERE id='4003c788-8ccd-4ad8-8f77-2de2c2de865e';
PRAGMA integrity_check;
```
- Attached PRD, moved prd → in-development (0 open questions)

### #274 In Development lane (session b5a2ece1)
```sql
SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=274;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='2026-12-15T07:55:13.000Z' WHERE id='4003c788-8ccd-4ad8-8f77-2de2c2de865e' AND lane_id='in-development';
SELECT lane_id FROM tickets WHERE id='4003c788-8ccd-4ad8-8f77-2de2c2de865e';
PRAGMA integrity_check;
```
- Moved in-development → in-pr (Merge Request Review), PR #308

### #274 Merge Request Review lane (session cfe12367)
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=274;
PRAGMA table_info(tickets);
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT pull_request_url FROM tickets WHERE id='4003c788-8ccd-4ad8-8f77-2de2c2de865e';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/308', updated_at='2026-12-15T08:00:00.000Z' WHERE id='4003c788-8ccd-4ad8-8f77-2de2c2de865e';
PRAGMA integrity_check;
```

### #277 Idea (session 97454fbe)
- `SELECT * FROM tickets WHERE id='903d44a8-4d2b-4abb-84de-e26ee0316bfc';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number, labels_json, substr(description,1,300) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' AND labels_json<>'' LIMIT 2;`
- `SELECT labels_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND labels_json<>'' ORDER BY updated_at DESC LIMIT 3;`
- `SELECT number, worktree_path, branch_name FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (275,276);`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t277-description.md') AS TEXT), labels_json='["bug","agents","git"]', branch_name='t277-bug-an-error', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t277', lane_id='prd', updated_at='<now>' WHERE id='903d44a8-4d2b-4abb-84de-e26ee0316bfc' AND lane_id='idea';`
- `SELECT lane_id, branch_name, worktree_path, labels_json, typeof(description), length(description) FROM tickets WHERE id='903d44a8-4d2b-4abb-84de-e26ee0316bfc';`
- `PRAGMA integrity_check;`

### #277 Product Requirements Document (session e888d229)
- `PRAGMA table_info(tickets);`
- `SELECT id, lane_id, title, length(description) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=277;`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number, substr(external_links_json,1,200), instr(description,'docs/prd') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%prd%' ORDER BY updated_at DESC LIMIT 2;`
- `SELECT number, external_links_json, substr(description, instr(description,'PRD')-40, 200) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (272,273);`
- `SELECT number, instr(description,'docs/prd/'), substr(description, instr(description,'docs/prd/')-80, 160), substr(description,1,80) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (272,273);`
- `SELECT lane_id FROM tickets WHERE id='903d44a8-4d2b-4abb-84de-e26ee0316bfc';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t277-desc.md') AS TEXT), branch_name='t277-bug-an-error', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t277', updated_at='<now>' WHERE id='903d44a8-4d2b-4abb-84de-e26ee0316bfc' AND lane_id='prd';`
- `SELECT changes(); SELECT typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='903d44a8-4d2b-4abb-84de-e26ee0316bfc';`
- `PRAGMA integrity_check;`
- `UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='903d44a8-4d2b-4abb-84de-e26ee0316bfc' AND lane_id='prd';`
- `SELECT lane_id FROM tickets WHERE id='903d44a8-4d2b-4abb-84de-e26ee0316bfc';`
- `PRAGMA integrity_check;`
- Moved prd → in-development (0 open questions)

### #277 In Development (session 30a1a544)
- `SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 277;`
- `SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='903d44a8-4d2b-4abb-84de-e26ee0316bfc' AND lane_id='in-development'; SELECT changes();`
- `SELECT lane_id FROM tickets WHERE id='903d44a8-4d2b-4abb-84de-e26ee0316bfc';`
- `PRAGMA integrity_check;`
- Moved in-development → in-pr (0 open questions)

### #277 Merge Request Review (session ae93149e)
- `SELECT agent_run_json FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 277;`
- `PRAGMA table_info(tickets);`
- `SELECT pull_request_url, lane_id FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 277;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/309', updated_at='<now>' WHERE id='903d44a8-4d2b-4abb-84de-e26ee0316bfc'; SELECT changes();`
- `PRAGMA integrity_check;`
- `SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- Pre-merge: `SELECT agent_run_json FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 277;`
- Post-merge: `UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='903d44a8-4d2b-4abb-84de-e26ee0316bfc' AND lane_id='in-pr'; SELECT changes();`
- Post-merge: `PRAGMA integrity_check;`

### #274 Post-merge (session cfe12367)
```sql
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=274;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', updated_at='2026-12-15T08:04:07.000Z' WHERE id='4003c788-8ccd-4ad8-8f77-2de2c2de865e' AND lane_id='in-pr';
SELECT lane_id FROM tickets WHERE id='4003c788-8ccd-4ad8-8f77-2de2c2de865e';
PRAGMA integrity_check;
```
- Moved in-pr → in-dev (In Dev Env) after PR #308 merged

### #276 Merge Request Review (session 3dcd91e6)
- `SELECT agent_run_json, github_pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=276;` (failed: no such column)
- `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=276;`
- `PRAGMA table_info(tickets);`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT pull_request_url FROM tickets WHERE id='237195e3-226c-4e14-93dc-9f69f6527518';`
- Scratch test DB (`pt-test-app-*` copy): `SELECT title, description FROM tickets WHERE id='c5b7d45b-6c91-4921-97e0-8cdaf59aa764';`

### #275 Merge Request Review (session e6075e0c)
- `SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=275;` (ownership check, start)
- `PRAGMA table_info(tickets);`
- `SELECT pull_request_url, pull_request_state FROM tickets WHERE id='3094b061-bd4b-4dc0-a6a6-676779b093c1';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/311', updated_at='<now>' WHERE id='3094b061-bd4b-4dc0-a6a6-676779b093c1';`
- `PRAGMA integrity_check;`
- `SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt'), lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=275;` (ownership check, pre-merge)
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='3094b061-bd4b-4dc0-a6a6-676779b093c1' AND lane_id='in-pr';`
- `PRAGMA integrity_check;`
- Moved in-pr → in-dev (In Dev Env) after PR #311 merged

### #280 Idea (session 2572c914)
- `SELECT * FROM tickets WHERE id='f3cbf9d4-939a-47c7-af57-0872d26d3bb4';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `SELECT lane_id FROM tickets WHERE id='f3cbf9d4-939a-47c7-af57-0872d26d3bb4';`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), branch_name='t280-hovering-over-a', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t280', lane_id='prd', updated_at='<now>' WHERE id='f3cbf9d4-939a-47c7-af57-0872d26d3bb4' AND lane_id='idea';`
- `SELECT lane_id, branch_name, worktree_path, length(description) FROM tickets WHERE id='f3cbf9d4-939a-47c7-af57-0872d26d3bb4';`
- `PRAGMA integrity_check;`
- Moved idea → prd (Product Requirements Document)

### #280 Product Requirements Document (session 5c7b8074)
- `SELECT lane_id, length(description), substr(description,1,300) FROM tickets WHERE id='f3cbf9d4-939a-47c7-af57-0872d26d3bb4';`
- `PRAGMA table_info(tickets);`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT branch_name, worktree_path, move_to_lane_id, move_on_complete FROM tickets WHERE id='f3cbf9d4-939a-47c7-af57-0872d26d3bb4';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='f3cbf9d4-939a-47c7-af57-0872d26d3bb4' AND lane_id='prd';`
- `SELECT lane_id, branch_name, worktree_path FROM tickets WHERE id='f3cbf9d4-939a-47c7-af57-0872d26d3bb4';`
- `PRAGMA integrity_check;`
- Moved prd → in-development (In Development); PRD already in description + `docs/prd/t280-ticket-hover-grow-container.md`

### #280 In Development (session 5e0ab7e0)
- `SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 280;`
- `SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='f3cbf9d4-939a-47c7-af57-0872d26d3bb4' AND lane_id='in-development';`
- `SELECT lane_id FROM tickets WHERE id='f3cbf9d4-939a-47c7-af57-0872d26d3bb4';`
- `PRAGMA integrity_check;`
- Moved in-development → in-pr (Merge Request Review)

### #280 Merge Request Review (session 46eb4ef6)
- `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=280;`
- `PRAGMA table_info(tickets);`
- `SELECT id, pull_request_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=280;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/313', updated_at='<now>' WHERE id='f3cbf9d4-939a-47c7-af57-0872d26d3bb4';`
- `SELECT pull_request_url FROM tickets WHERE id='f3cbf9d4-939a-47c7-af57-0872d26d3bb4';`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=280;` (pre-merge ownership re-check)
- `UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='f3cbf9d4-939a-47c7-af57-0872d26d3bb4' AND lane_id='in-pr';`
- `SELECT lane_id FROM tickets WHERE id='f3cbf9d4-939a-47c7-af57-0872d26d3bb4';`
- `PRAGMA integrity_check;`
- Moved in-pr → in-dev (In Dev Env) after PR #313 merged

### #279 Idea (session db6045a5)
- `SELECT * FROM tickets WHERE id='59346a8e-21cb-45bb-9a59-41cbd23c3e7f';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number, labels_json, branch_name, worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND labels_json IS NOT NULL AND labels_json<>'' ORDER BY number DESC LIMIT 3;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t279-desc.md') AS TEXT), labels_json='["feature","ui","workflows"]', branch_name='t279-the-default-dashboard', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t279', lane_id='prd', updated_at='<now>' WHERE id='59346a8e-21cb-45bb-9a59-41cbd23c3e7f' AND lane_id='idea';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, labels_json, branch_name, worktree_path, length(description) FROM tickets WHERE id='59346a8e-21cb-45bb-9a59-41cbd23c3e7f';`
- Moved idea → prd (Product Requirements Document)

### #279 Product Requirements Document (session 7a5cf309)
- `SELECT id, lane_id, length(description), substr(description,1,300) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=279;`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT name FROM pragma_table_info('tickets');`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='59346a8e-21cb-45bb-9a59-41cbd23c3e7f' AND lane_id='prd';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, branch_name, worktree_path FROM tickets WHERE id='59346a8e-21cb-45bb-9a59-41cbd23c3e7f';`
- Moved prd → in-development (In Development)

### #279 In Development (session f1714cd9)
- `SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=279;`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='59346a8e-21cb-45bb-9a59-41cbd23c3e7f' AND lane_id='in-development';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='59346a8e-21cb-45bb-9a59-41cbd23c3e7f';`
- Moved in-development → in-pr (Merge Request Review)

### #279 Merge Request Review (session 42530bed)
- `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=279;`
- `PRAGMA table_info(tickets);`
- `SELECT pull_request_url FROM tickets WHERE id='59346a8e-21cb-45bb-9a59-41cbd23c3e7f';`
- Isolated test-app copy only: `UPDATE tickets SET agent_run_json=NULL WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND agent_run_json LIKE '%"status":"running"%';` (unlocks the workflow picker for the screenshot)
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/312', updated_at='<now>' WHERE id='59346a8e-21cb-45bb-9a59-41cbd23c3e7f';`
- `PRAGMA integrity_check;`
- `SELECT pull_request_url, lane_id FROM tickets WHERE id='59346a8e-21cb-45bb-9a59-41cbd23c3e7f';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='59346a8e-21cb-45bb-9a59-41cbd23c3e7f' AND lane_id='in-pr';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='59346a8e-21cb-45bb-9a59-41cbd23c3e7f';`
- Moved in-pr → in-dev (In Dev Env) after PR #312 merged

### #281 Idea (session 64883778)
- `PRAGMA table_info(tickets);`
- `SELECT * FROM tickets WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4';`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number, length(description), labels_json, checklist_json, branch_name, worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' ORDER BY updated_at DESC LIMIT 3;`
- `SELECT description FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' ORDER BY updated_at DESC LIMIT 1;`
- `SELECT number, lane_id, labels_json, branch_name, worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number BETWEEN 275 AND 280;`
- `SELECT description FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=280;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t281-desc.md') AS TEXT), labels_json='["feature","agents"]', branch_name='t281-allow-a-running', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t281', updated_at='<now>' WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4';`
- `UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4' AND lane_id='idea';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, labels_json, branch_name, worktree_path, length(description), typeof(description) FROM tickets WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4';`
- Moved idea → prd (Product Requirements Document)

### #281 Product Requirements Document (session 2b65d63b)
- `PRAGMA table_info(tickets);`
- `SELECT lane_id, move_to_lane_id, branch_name, worktree_path FROM tickets WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4';`
- `SELECT number, external_links_json, substr(description, -400) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=280;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `SELECT description FROM tickets WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4';`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t281-desc.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4' AND lane_id='prd';`
- `UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4' AND lane_id='prd';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, move_to_lane_id, typeof(description), substr(description,-160) FROM tickets WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4';`
- Moved prd (Product Requirements Document) → 85cbe823… (Design)

### #281 Design (session a119718b)
- `.tables`
- `SELECT sql FROM sqlite_master WHERE name LIKE '%attach%' OR name LIKE '%image%' OR name='tickets';`
- `SELECT number, substr(images_json,1,600) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json IS NOT NULL AND images_json!='[]' ORDER BY updated_at DESC LIMIT 3;`
- `SELECT lane_id, images_json FROM tickets WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4';`
- `SELECT lane_id, move_to_lane_id, images_json FROM tickets WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4';`
- `SELECT id, name, position FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET images_json=CAST(readfile('<scratchpad>/images.json') AS TEXT), updated_at='<now>' WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';` (attaches "Design 1.png", Stitch screen `5e53456b3fe64412af00dbb4e089cce6`)
- `PRAGMA integrity_check;`
- `SELECT typeof(images_json), images_json FROM tickets WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4';`
- `UPDATE tickets SET move_to_lane_id='in-development', lane_id='in-development', updated_at='<now>' WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, move_to_lane_id FROM tickets WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4';`
- Moved 85cbe823… (Design) → in-development (In Development)

### #287 Idea (session f3056134)
- `SELECT * FROM tickets WHERE id='afae218d-906b-4216-aef8-0a7932774e54' AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t287-desc.md') AS TEXT), branch_name='t287-full-auto-swimlane', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t287', updated_at='<now>' WHERE id='afae218d-906b-4216-aef8-0a7932774e54';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, branch_name, worktree_path, typeof(description), length(description) FROM tickets WHERE id='afae218d-906b-4216-aef8-0a7932774e54';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='afae218d-906b-4216-aef8-0a7932774e54' AND lane_id='idea';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='afae218d-906b-4216-aef8-0a7932774e54';`
- Moved idea → prd (Product Requirements Document)

### #287 Product Requirements Document (session 7268d8e9)
- `SELECT id, lane_id, title, move_to_lane_id FROM tickets WHERE id='afae218d-906b-4216-aef8-0a7932774e54';`
- `SELECT number, substr(external_links_json,1,300) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%prd%' ORDER BY updated_at DESC LIMIT 2;`
- `SELECT external_links_json FROM tickets WHERE id='afae218d-906b-4216-aef8-0a7932774e54';`
- `SELECT substr(description, length(description)-400) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=280;`
- `SELECT description FROM tickets WHERE id='afae218d-906b-4216-aef8-0a7932774e54';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t287-desc.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='afae218d-906b-4216-aef8-0a7932774e54' AND lane_id='prd';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, move_to_lane_id, typeof(description), length(description) FROM tickets WHERE id='afae218d-906b-4216-aef8-0a7932774e54';`
- `UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='afae218d-906b-4216-aef8-0a7932774e54' AND lane_id='prd';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='afae218d-906b-4216-aef8-0a7932774e54';`
- Moved prd → Design (85cbe823-60ff-4ab2-9268-6e025800da00)

### #287 Design (session 96db87b9)
- `SELECT lane_id, images_json FROM tickets WHERE id='afae218d-906b-4216-aef8-0a7932774e54';`
- `SELECT substr(images_json,1,400) FROM tickets WHERE id='8afca225-1fc9-4c89-9fc2-49b7a1b0023b';` (attachment path pattern for "Design N")
- Blocked: Stitch generation (project 11619235795664756494) produced no screen after 2 attempts, so no screenshot was attached and the ticket was not moved
- Stitch blocked → user said design it in-house: HTML mock on the app's real CSS (`src/styles/index.css`), rendered with headless Chrome
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT lane_id, move_to_lane_id, images_json FROM tickets WHERE id='afae218d-906b-4216-aef8-0a7932774e54';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET images_json=CAST(readfile('<scratchpad>/images.json') AS TEXT), updated_at='<now>' WHERE id='afae218d-906b-4216-aef8-0a7932774e54' AND (images_json IS NULL OR images_json IN ('','[]'));` -- Design 1
- `PRAGMA integrity_check;`
- `SELECT typeof(images_json), images_json FROM tickets WHERE id='afae218d-906b-4216-aef8-0a7932774e54';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='afae218d-906b-4216-aef8-0a7932774e54' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';` (move_to_lane_id pointed at Design itself; cleared so the lane default applies)
- `PRAGMA integrity_check;`
- `SELECT lane_id, move_to_lane_id FROM tickets WHERE id='afae218d-906b-4216-aef8-0a7932774e54';`
- Moved Design → in-development (In Development)

### #287 In Development lane
- `SELECT lane_id, move_to_lane_id FROM tickets WHERE id='afae218d-906b-4216-aef8-0a7932774e54';`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- Local test: `bun run test-app --ticket afae218d-906b-4216-aef8-0a7932774e54` (isolated DB copy; toggled Full auto on a lane + a ticket there only)
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='afae218d-906b-4216-aef8-0a7932774e54' AND lane_id='in-development';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='afae218d-906b-4216-aef8-0a7932774e54';`
- Moved in-development (In Development) → in-pr (Merge Request Review)

### #285 Idea (session a752b3fd)
- `SELECT * FROM tickets WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7';`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT name, origin_project_path, updated_at FROM workflow_store;`
- `SELECT project_path, name, store_entry_id FROM workflows WHERE store_entry_id IS NOT NULL AND store_entry_id <> '';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t285-desc.md') AS TEXT), branch_name='t285-workflow-modal-updates', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t285', labels_json='["workflows","ui"]', updated_at='<now>' WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7' AND lane_id='idea';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, branch_name, worktree_path, labels_json, typeof(description), length(description) FROM tickets WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7';`
- `SELECT labels_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND labels_json<>'' LIMIT 3;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7' AND lane_id='idea';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7';`
- Moved idea → prd (Product Requirements Document)

### #285 Product Requirements Document (session fb5645c9)
- `PRAGMA table_info(tickets);`
- `SELECT number, substr(attachments_json,1,300) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND attachments_json LIKE '%PRD%' ORDER BY updated_at DESC LIMIT 2;` (failed: no such column)
- `SELECT number, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%prd%' ORDER BY updated_at DESC LIMIT 2;`
- `SELECT lane_id, move_to_lane_id, external_links_json FROM tickets WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7';`
- `SELECT number, lane_id, substr(external_links_json,1,200), instr(description,'docs/prd') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (279,280);`
- `SELECT substr(description, 1000, 250) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=280;`
- `SELECT description FROM tickets WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7';` (x2)
- `SELECT id, name FROM swim_lanes WHERE id='85cbe823-60ff-4ab2-9268-6e025800da00';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `BEGIN; UPDATE tickets SET description=CAST(readfile('<scratchpad>/t285-desc.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7' AND lane_id='prd'; COMMIT;`
- `PRAGMA integrity_check;`
- `SELECT lane_id, move_to_lane_id, typeof(description), substr(description, -120) FROM tickets WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7' AND lane_id='prd';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7';`
- Moved prd (Product Requirements Document) → Design

### #285 Design (session de361d0c)
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT move_to_lane_id, next_lane_rules_json FROM tickets WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7';`
- `PRAGMA table_info(tickets);`
- `SELECT number, substr(images_json,1,400) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%Design%' ORDER BY updated_at DESC LIMIT 2;`
- `SELECT lane_id, substr(images_json,1,300) FROM tickets WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7';`
- `SELECT typeof(images_json), quote(images_json), lane_id FROM tickets WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET images_json=CAST(readfile('<scratchpad>/images.json') AS TEXT), updated_at='<now>' WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';` (Design 1, Design 2)
- `PRAGMA integrity_check;`
- `SELECT typeof(images_json), images_json FROM tickets WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7';`
- Moved Design → in-development (In Development)

### #285 In Development (session 522b00e8)
- `bun run test-app`: `.backup` of the live DB into a scratch copy (read-only on the live DB); its own scan-dir and ticket SELECT/UPDATEs ran on the scratch copy only
- Scratch copy (isolated app run): `SELECT path, active_workflow_id FROM projects WHERE path LIKE '%electron-app' OR path LIKE '%syzr%' OR path LIKE '%test-board%';`
- Scratch copy: `SELECT name, origin_project_path FROM workflow_store;`
- Scratch copy: `SELECT path FROM projects WHERE path LIKE '%pt-test-app%';`, then `SELECT path, active_workflow_id …` for the throwaway boards
- Scratch copy: `SELECT count(*) FROM swim_lanes WHERE project_path='<test-board>';`, `SELECT active_workflow_id FROM projects WHERE path='<test-board>';`, `SELECT name FROM workflows WHERE project_path='<test-board>';`, `SELECT lane_id FROM tickets WHERE project_path='<test-board>';`
- Scratch copy: `SELECT name, origin_project_path, updated_at FROM workflow_store;`
- `SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=285;`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7' AND lane_id='in-development';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7';`
- Moved in-development (In Development) → in-pr (Merge Request Review)


### #282 Idea (session 8048c279)
- `PRAGMA table_info(tickets);`
- `SELECT * FROM tickets WHERE id='a8041736-c06f-475e-bf93-cc585f497157';`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number, labels_json, substr(description,1,1800) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id IN ('prd','85cbe823-60ff-4ab2-9268-6e025800da00') ORDER BY updated_at DESC LIMIT 1;`
- `SELECT number, lane_id, labels_json, branch_name, worktree_path, description FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=280;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), labels_json='["feature","board","dashboard","accessibility"]', branch_name='t282-enable-arrow-keys', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t282', updated_at='<now>' WHERE id='a8041736-c06f-475e-bf93-cc585f497157' AND lane_id='idea';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, labels_json, branch_name, worktree_path, typeof(description) FROM tickets WHERE id='a8041736-c06f-475e-bf93-cc585f497157';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='a8041736-c06f-475e-bf93-cc585f497157' AND lane_id='idea';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='a8041736-c06f-475e-bf93-cc585f497157';`
- Moved idea → prd (Product Requirements Document)

### #282 PRD (session 4eed7944)
- `SELECT lane_id, move_to_lane_id, length(description), substr(description,1,200) FROM tickets WHERE id='a8041736-c06f-475e-bf93-cc585f497157';`
- `SELECT branch_name, worktree_path FROM tickets WHERE id='a8041736-c06f-475e-bf93-cc585f497157';`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `BEGIN; UPDATE tickets SET description=replace(description,'Next lane after PRD: In Development (no Design needed)','Next lane after PRD: Design (...)'), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='a8041736-c06f-475e-bf93-cc585f497157' AND lane_id='prd'; UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='a8041736-c06f-475e-bf93-cc585f497157' AND lane_id='prd'; COMMIT;`
- `PRAGMA integrity_check;`
- `SELECT lane_id, move_to_lane_id, instr(description,'Next lane after PRD: Design')>0 FROM tickets WHERE id='a8041736-c06f-475e-bf93-cc585f497157';`
- Moved prd → Design (Next Lane rule 1: UX component)

## 2026-12-17 — Ticket #282 Design lane (session 3541484b)
```sql
SELECT id, lane_id, title, images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=282;
SELECT number, images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%Design %' ORDER BY number DESC LIMIT 1;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json = CAST(readfile('<scratchpad>/images.json') AS TEXT), updated_at = '2026-12-18T01:44:27.000Z' WHERE id = 'a8041736-c06f-475e-bf93-cc585f497157' AND (images_json IS NULL OR images_json IN ('','[]'));  -- Design 1 (board focus), Design 2 (dashboard focus)
SELECT lane_id, typeof(images_json), images_json FROM tickets WHERE id='a8041736-c06f-475e-bf93-cc585f497157';
PRAGMA integrity_check;
UPDATE tickets SET lane_id = 'in-development', updated_at = '<now>' WHERE id = 'a8041736-c06f-475e-bf93-cc585f497157' AND lane_id = '85cbe823-60ff-4ab2-9268-6e025800da00';  -- Design → In Development
SELECT lane_id FROM tickets WHERE id='a8041736-c06f-475e-bf93-cc585f497157';
PRAGMA integrity_check;
```

## 2026-12-17 — Ticket #282 In Development lane (session 838fa9c7)
```sql
SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=282;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id = 'in-pr', pull_request_url = 'https://github.com/notTag/ProjectTrackerElectronApp/pull/318', updated_at = '<now>' WHERE id = 'a8041736-c06f-475e-bf93-cc585f497157' AND lane_id = 'in-development';  -- In Development → Merge Request Review
SELECT lane_id, pull_request_url FROM tickets WHERE id='a8041736-c06f-475e-bf93-cc585f497157';
PRAGMA integrity_check;
```
### #290 Idea (session a014780a)
- `SELECT * FROM tickets WHERE id='044b963a-0498-464c-a780-5bd247ca3adf';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number,description,labels_json,checklist_json,branch_name,worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' ORDER BY updated_at DESC LIMIT 1;` (format reference)
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t290-description.md') AS TEXT), labels_json='["bug","auto-run","ui"]', branch_name='t290-bug-the-app', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t290', lane_id='prd', updated_at='<now>' WHERE id='044b963a-0498-464c-a780-5bd247ca3adf' AND lane_id='idea';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, branch_name, worktree_path, labels_json, length(description), typeof(description) FROM tickets WHERE id='044b963a-0498-464c-a780-5bd247ca3adf';`
- Moved idea → prd (Product Requirements Document)

### #290 Product Requirements Document (session b5064383)
- `SELECT id, lane_id, move_to_lane_id, length(description), attachments_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=290;` (failed: no attachments_json column)
- `.schema tickets`
- `SELECT number, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%prd%' ORDER BY updated_at DESC LIMIT 2;`
- `SELECT lane_id, move_to_lane_id, external_links_json FROM tickets WHERE id='044b963a-0498-464c-a780-5bd247ca3adf';`
- `SELECT number, lane_id, substr(description, instr(description,'PRD')-80, 240) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (280,279);` (PRD-link convention)
- `SELECT description FROM tickets WHERE id='044b963a-0498-464c-a780-5bd247ca3adf';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc-new.md') AS TEXT), move_to_lane_id='in-development', updated_at=<now> WHERE id='044b963a-0498-464c-a780-5bd247ca3adf' AND lane_id='prd';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, move_to_lane_id, typeof(description), substr(description,1,40) FROM tickets WHERE id='044b963a-0498-464c-a780-5bd247ca3adf';`
- `SELECT id FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id='in-development';`
- `UPDATE tickets SET lane_id='in-development', updated_at=<now> WHERE id='044b963a-0498-464c-a780-5bd247ca3adf' AND lane_id='prd';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='044b963a-0498-464c-a780-5bd247ca3adf';`
- Moved prd → in-development (In Development)

### #290 In Development (session d2233923)
- Isolated test DB copy only: `UPDATE tickets SET agent_run_json = json_set(coalesce(agent_run_json,'{}'),'$.output','x') WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=290;` (simulated outside write for the refresh probe)
- `SELECT id, lane_id, move_to_lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=290;`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT status, pull_request_url, pull_request_state FROM tickets WHERE id='044b963a-0498-464c-a780-5bd247ca3adf';` (failed: no status column)
- `SELECT group_concat(name, ',') FROM pragma_table_info('tickets');`
- `SELECT DISTINCT pull_request_state FROM tickets WHERE pull_request_state IS NOT NULL LIMIT 5;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-pr', pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/317', pull_request_state='open', updated_at=<now> WHERE id='044b963a-0498-464c-a780-5bd247ca3adf' AND lane_id='in-development';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, move_to_lane_id, pull_request_url, pull_request_state FROM tickets WHERE id='044b963a-0498-464c-a780-5bd247ca3adf';`
- Moved in-development → in-pr (Merge Request Review)

### #290 Merge Request Review (session c74109ec)
- `SELECT id, lane_id, github_pr_url, agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=290;` (failed: no github_pr_url column)
- `PRAGMA table_info(tickets);`
- `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=290;` (ownership baseline, re-read before merge)
- `SELECT pull_request_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=290;` (already set to PR #317)
- Isolated test DB copy only: `SELECT path FROM projects LIMIT 5;`, `SELECT path FROM projects WHERE path LIKE '%pt-test-app%';`, `SELECT kind, path FROM user_paths;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-dev', pull_request_state='merged', pull_request_merged_at=<now>, updated_at=<now> WHERE id='044b963a-0498-464c-a780-5bd247ca3adf' AND lane_id='in-pr';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, pull_request_state FROM tickets WHERE id='044b963a-0498-464c-a780-5bd247ca3adf';`
- Moved in-pr → in-dev (In Dev Env) after PR #317 merged
### #289 Idea (session dedd9dc1)
- `SELECT * FROM tickets WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number,lane_id,labels_json,checklist_json,branch_name,worktree_path,substr(description,1,1500) d FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=280;` (format reference)
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t289-desc.md') AS TEXT), labels_json='["bug","board"]', branch_name='t289-right-clicking-a', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t289', updated_at='<now>' WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e' AND lane_id='idea';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, labels_json, branch_name, worktree_path, length(description), typeof(description) FROM tickets WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e';`
- `UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e' AND lane_id='idea';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e';`
- Moved idea → prd (Product Requirements Document)

### #289 Product Requirements Document (session 3da4db31)
- `SELECT lane_id, move_to_lane_id, length(description), substr(description,1,200) FROM tickets WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e';`
- `PRAGMA table_info(tickets);`
- `SELECT number, external_links_json, substr(description, instr(description,'docs/prd')-60, 160) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND description LIKE '%docs/prd/%' ORDER BY updated_at DESC LIMIT 2;` (PRD link format reference)
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT description FROM tickets WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t289-desc.md') AS TEXT), updated_at='<now>' WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e' AND lane_id='prd';` (appends `PRD: docs/prd/t289-context-menu-closes-on-resize.md`)
- `UPDATE tickets SET move_to_lane_id='in-development', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e' AND lane_id='prd';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, move_to_lane_id, typeof(description), length(description) FROM tickets WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e';`
- `UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e' AND lane_id='prd';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e';`
- Moved prd → in-development (In Development)

### #289 In Development (session 2b08da6f)
- `SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=289;`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e' AND lane_id='in-development';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e';`
- `bun run test-app --ticket 5e0aa576-1f90-4073-8ecd-4c9c037f771e` ×4 — script's own `.backup` of the real DB into an isolated userData copy (read-only on the real DB)
- Moved in-development → in-pr (Merge Request Review)

### #289 Merge Request Review (session db4211f5)
- `SELECT agent_run_json, pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=289;` (failed: no `pr_url` column)
- `SELECT name FROM pragma_table_info('tickets') WHERE name LIKE '%pr%' OR name LIKE '%link%' OR name LIKE '%github%';`
- `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=289;` (ownership check, start)
- `SELECT id, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=289;`
- `SELECT external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%pull%' LIMIT 1;`
- `SELECT pull_request_url FROM tickets WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/316', updated_at='<now>' WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e';`
- `PRAGMA integrity_check;`
- `bun run test-app --ticket 5e0aa576-1f90-4073-8ecd-4c9c037f771e` — script's own `.backup` of the real DB into an isolated userData copy (read-only on the real DB)
- `SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e';` (ownership check, pre-merge: unchanged)
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT lane_id FROM tickets WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e' AND lane_id='in-pr';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='5e0aa576-1f90-4073-8ecd-4c9c037f771e';`
- Moved in-pr → in-dev (In Dev Env) after PR #316 merged

## 2026-12-17 — Ticket #282 Merge Request Review lane (session 16cf5c0d)
```sql
SELECT agent_run_json, github_pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=282;  -- failed: no github_pr_url column
SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=282;
PRAGMA table_info(tickets);
SELECT pull_request_url FROM tickets WHERE id='a8041736-c06f-475e-bf93-cc585f497157';
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=282;  -- ownership re-check
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='a8041736-c06f-475e-bf93-cc585f497157' AND lane_id='in-pr';  -- Merge Request Review → In Dev Env after PR #318 merged
SELECT lane_id FROM tickets WHERE id='a8041736-c06f-475e-bf93-cc585f497157';
PRAGMA integrity_check;
```

### #285 Merge Request Review (session 1ccbe519)
- `SELECT agent_run_json, github_pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=285;` (failed: no such column)
- `SELECT name FROM pragma_table_info('tickets') WHERE name LIKE '%pr%' OR name LIKE '%link%';`
- `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=285;` (ownership check, start and pre-merge)
- `SELECT id, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=285;`
- `SELECT external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%pull%' LIMIT 1;`
- `SELECT pull_request_url, pull_request_state FROM tickets WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7';`
- `SELECT pull_request_state FROM tickets WHERE pull_request_state IS NOT NULL AND pull_request_state<>'' GROUP BY 1;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/319', pull_request_state='open', updated_at='<now>' WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7';`
- `PRAGMA integrity_check;`
- Isolated test-app DB copy: `SELECT path, active_workflow_id FROM projects WHERE path LIKE '%test-board%' OR path LIKE '%pt-test-app%';`, `SELECT count(*) FROM swim_lanes WHERE project_path LIKE '%pt-test-app%';`, `SELECT project_path,name FROM workflows WHERE project_path LIKE '%pt-test-app%';`, `SELECT path FROM projects WHERE path LIKE '%test-board%';`, `SELECT p.active_workflow_id, (SELECT group_concat(name) FROM workflows w WHERE w.project_path=p.path) FROM projects p WHERE path='<test-board>';`
- Post-merge: `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET lane_id='in-dev', pull_request_state='merged', updated_at='<now>' WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7' AND lane_id='in-pr';`, `SELECT lane_id FROM tickets WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7';`, `PRAGMA integrity_check;` — Merge Request Review → In Dev Env after PR #319 merged

### #286 Idea (session 97adece7)
- `PRAGMA table_info(tickets);`
- `SELECT * FROM tickets WHERE id='1d59ccec-f144-47d9-9a10-dc6ec87990bb';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t286-desc.md') AS TEXT), branch_name='t286-swimlane-agent-rules', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t286', labels_json='["feature","agents"]', lane_id='prd', updated_at='<now>' WHERE id='1d59ccec-f144-47d9-9a10-dc6ec87990bb' AND lane_id='idea';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, branch_name, worktree_path, labels_json, typeof(description), length(description) FROM tickets WHERE id='1d59ccec-f144-47d9-9a10-dc6ec87990bb';`
- Moved idea → prd (Product Requirements Document)

### #286 Product Requirements Document (session bdbb0735)
- `PRAGMA table_info(tickets);`
- `SELECT lane_id, move_to_lane_id, length(description), substr(description,1,300) FROM tickets WHERE id='1d59ccec-f144-47d9-9a10-dc6ec87990bb';`
- `SELECT description FROM tickets WHERE id='1d59ccec-f144-47d9-9a10-dc6ec87990bb';`
- `SELECT name FROM pragma_table_info('swim_lanes');`
- `SELECT name FROM pragma_table_info('projects');`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id='85cbe823-60ff-4ab2-9268-6e025800da00';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `BEGIN; UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='1d59ccec-f144-47d9-9a10-dc6ec87990bb' AND lane_id='prd'; UPDATE tickets SET description=CAST(readfile('docs/prd/t286-swimlane-agent-rules.md') AS TEXT), lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='1d59ccec-f144-47d9-9a10-dc6ec87990bb' AND lane_id='prd'; COMMIT;`
- `PRAGMA integrity_check;`
- `SELECT lane_id, move_to_lane_id, branch_name, worktree_path, typeof(description), length(description) FROM tickets WHERE id='1d59ccec-f144-47d9-9a10-dc6ec87990bb';`
- Moved prd → 85cbe823-60ff-4ab2-9268-6e025800da00 (Design); PRD in description + `docs/prd/t286-swimlane-agent-rules.md`

### #286 Design (session b3bd20ef)
- `.schema tickets`
- `.tables`
- `SELECT name FROM pragma_table_info('tickets');`
- `SELECT number, substr(images_json,1,400) FROM tickets WHERE images_json LIKE '%Design%' LIMIT 3;`
- `SELECT images_json IS NULL, lane_id FROM tickets WHERE id='1d59ccec-f144-47d9-9a10-dc6ec87990bb';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- No writes: Stitch generation failed (2 timeouts, no screen), nothing attached, ticket left in Design

### #286 Design, self-designed (session b3bd20ef)
- `SELECT lane_id, images_json FROM tickets WHERE id='1d59ccec-f144-47d9-9a10-dc6ec87990bb';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET images_json=CAST(readfile('<scratchpad>/images.json') AS TEXT), lane_id='in-development', updated_at='<now>' WHERE id='1d59ccec-f144-47d9-9a10-dc6ec87990bb' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, typeof(images_json), images_json FROM tickets WHERE id='1d59ccec-f144-47d9-9a10-dc6ec87990bb';`
- Attached Design 1; moved Design → in-development (In Development)

### #286 In Development (session 90f07484)
- Isolated test-app copy (`bun run test-app`), not the live DB:
  - `SELECT global_agent_rules_json, global_orchestrator_rules_json FROM projects WHERE path LIKE '%pt-test-app-<id>/projects/test-board';`
  - `SELECT name, agent_prompt FROM swim_lanes WHERE project_path LIKE '%pt-test-app-<id>/projects/test-board' AND name IN ('Idea','PRD');`
- App code (new): `UPDATE projects SET global_agent_rules_json|global_orchestrator_rules_json = ? WHERE path = ?;` and `SELECT path, global_agent_rules_json, global_orchestrator_rules_json FROM projects WHERE (... IS NOT NULL) AND path IN (<visible>);`
- `SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 286;`
- `SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id = 'in-pr', updated_at = '<now>' WHERE id = '1d59ccec-f144-47d9-9a10-dc6ec87990bb' AND lane_id = 'in-development';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id = '1d59ccec-f144-47d9-9a10-dc6ec87990bb';`
- Moved in-development → in-pr (Merge Request Review)

### #278 Idea (session 9dbc0090)
- `SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=278;`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
```sql
BEGIN;
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.txt') AS TEXT), branch_name='t278-the-settings-on', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t278', updated_at='2026-12-15T19:48:42.000Z' WHERE id='f7b37be0-c8dc-4608-ad01-da94191b4819' AND lane_id='idea';
UPDATE tickets SET lane_id='prd', updated_at='2026-12-15T19:48:42.000Z' WHERE id='f7b37be0-c8dc-4608-ad01-da94191b4819' AND lane_id='idea';
COMMIT;
```
- `SELECT lane_id, branch_name, worktree_path, typeof(description), length(description) FROM tickets WHERE id='f7b37be0-c8dc-4608-ad01-da94191b4819';`
- `PRAGMA integrity_check;`
- Moved idea → prd (Product Requirements Document)

### #278 Product Requirements Document (session 41214b75)
- `PRAGMA table_info(tickets);`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT lane_id, branch_name, worktree_path, external_links_json, substr(description,-400) FROM tickets WHERE id='f7b37be0-c8dc-4608-ad01-da94191b4819';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-development', updated_at='2026-12-15T19:49:23.000Z' WHERE id='f7b37be0-c8dc-4608-ad01-da94191b4819' AND lane_id='prd';`
- `SELECT lane_id FROM tickets WHERE id='f7b37be0-c8dc-4608-ad01-da94191b4819';`
- `PRAGMA integrity_check;`
- PRD already present from Idea lane; no design needed. Moved prd → in-development (In Development)

### #278 In Development — dashboard settings

Live database reads from the workflow evaluations and ticket handoff, followed by the guarded move to Merge Request Review.

```sql
SELECT id, name, agent_prompt, agent_file_path FROM swim_lanes WHERE project_path = ? AND trim(agent_prompt) != '';
SELECT count(*) AS stray FROM tickets WHERE number = ? OR project_path LIKE ?;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT lane_id, branch_name, worktree_path FROM tickets WHERE id='f7b37be0-c8dc-4608-ad01-da94191b4819';
UPDATE tickets SET lane_id='in-pr', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='f7b37be0-c8dc-4608-ad01-da94191b4819' AND lane_id='in-development' AND branch_name='t278-the-settings-on' RETURNING number, lane_id;
```

### #278 Merge Request Review (session e7fa9ddb)
- `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=278;` (start + pre-merge ownership check)
- `PRAGMA table_info(tickets);`
- `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/320', updated_at='<now>' WHERE id='f7b37be0-c8dc-4608-ad01-da94191b4819';`, `SELECT pull_request_url, lane_id FROM tickets WHERE id='f7b37be0-c8dc-4608-ad01-da94191b4819';`, `PRAGMA integrity_check;`
- Isolated test-app DB copy (`bun run test-app`): read-only via UI
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- Post-merge: `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET lane_id='in-dev', pull_request_state='merged', updated_at='<now>' WHERE id='f7b37be0-c8dc-4608-ad01-da94191b4819' AND lane_id='in-pr';`, `SELECT lane_id FROM tickets WHERE id='f7b37be0-c8dc-4608-ad01-da94191b4819';`, `PRAGMA integrity_check;` — Merge Request Review → In Dev Env after PR #320 merged

### #286 Merge Request Review (session 635d6ecc)
- `SELECT agent_run_json, pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=286;` — failed, no `pr_url` column
- `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=286;` — ownership check (start + pre-merge)
- `PRAGMA table_info(tickets);`
- `SELECT pull_request_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=286;`
- `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/321', pull_request_state='open', updated_at='<now>' WHERE id='1d59ccec-f144-47d9-9a10-dc6ec87990bb';`, `PRAGMA integrity_check;`
- Isolated test-app DB copy: `SELECT path, global_agent_rules_json FROM projects WHERE path LIKE '%test-board%';`, `SELECT count(*) FROM swim_lanes WHERE project_path LIKE '%test-board%';`, `SELECT global_agent_rules_json FROM projects WHERE path LIKE '%test-board%';`, `SELECT agent_prompt FROM swim_lanes WHERE project_path LIKE '%test-board%' AND name='Idea';`
- Pre-merge ownership: `SELECT json_extract(agent_run_json,'$.sessionId')||' '||json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=286;`, `SELECT json_extract(agent_run_json,'$.sessionId') FROM tickets WHERE id='1d59ccec-f144-47d9-9a10-dc6ec87990bb';`
- Post-merge: `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`, `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET lane_id='in-dev', pull_request_state='merged', updated_at='<now>' WHERE id='1d59ccec-f144-47d9-9a10-dc6ec87990bb' AND lane_id='in-pr';`, `SELECT lane_id FROM tickets WHERE id='1d59ccec-f144-47d9-9a10-dc6ec87990bb';`, `PRAGMA integrity_check;` — Merge Request Review → In Dev Env after PR #321 merged

### #287 Merge Request Review (session f755a951)
- Ownership baseline: `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=287;`
- `PRAGMA table_info(tickets);`
- `SELECT pull_request_url, lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=287;`
- Isolated test-app DB copy: `SELECT path FROM projects WHERE path LIKE '%test-board%';`, `SELECT project_path, id, name FROM swim_lanes WHERE project_path LIKE '%test-board%' LIMIT 4;` (throwaway board not registered until dashboard Scan)
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/322', pull_request_state='open', updated_at='<now>' WHERE id='afae218d-906b-4216-aef8-0a7932774e54';`
- `PRAGMA integrity_check;`, `SELECT pull_request_url, pull_request_state, lane_id FROM tickets WHERE id='afae218d-906b-4216-aef8-0a7932774e54';`
- Pre-merge ownership: `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=287;`
- Post-merge: `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`, `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET lane_id='in-dev', pull_request_state='merged', updated_at='<now>' WHERE id='afae218d-906b-4216-aef8-0a7932774e54' AND lane_id='in-pr';`, `PRAGMA integrity_check;`, `SELECT lane_id FROM tickets WHERE id='afae218d-906b-4216-aef8-0a7932774e54';` — Merge Request Review → In Dev Env after PR #322 merged

### #293 Idea (session d7cae994)
- `SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=293;`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t293-description.md') AS TEXT), branch_name='t293-workflow-modal-follow', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t293', lane_id='prd', updated_at='<now>' WHERE id='04bfef25-1cae-45cf-8412-883c1b8ffeef' AND lane_id='idea';` — filled details, Idea → Product Requirements Document
- `PRAGMA integrity_check;`, `SELECT lane_id, branch_name, worktree_path, typeof(description), length(description) FROM tickets WHERE id='04bfef25-1cae-45cf-8412-883c1b8ffeef';`

### #293 Product Requirements Document (session 4753cd5a)
- `SELECT id, lane_id, move_to_lane_id, length(description) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=293;`, `PRAGMA table_info(tickets);`
- `SELECT number, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%prd%' ORDER BY number DESC LIMIT 2;`, `SELECT external_links_json FROM tickets WHERE id='04bfef25-1cae-45cf-8412-883c1b8ffeef';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number, substr(description, instr(description,'docs/prd')-80, 200) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (287,290);`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description = description || CAST(readfile('<scratchpad>/prd-line.txt') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='04bfef25-1cae-45cf-8412-883c1b8ffeef' AND lane_id='prd';` — PRD + branch note attached, Next Lane = Design, Product Requirements Document → Design
- `PRAGMA integrity_check;`, `SELECT lane_id, move_to_lane_id, typeof(description), substr(description,-150) FROM tickets WHERE id='04bfef25-1cae-45cf-8412-883c1b8ffeef';`

### #293 Design (session cfaaee1a)
- `SELECT number, substr(images_json,1,300) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%Design%' ORDER BY updated_at DESC LIMIT 1;`, `SELECT lane_id, quote(substr(images_json,1,200)) FROM tickets WHERE id='04bfef25-1cae-45cf-8412-883c1b8ffeef';`
- `SELECT number, images_json FROM tickets WHERE id='9e17b7f8-75c4-4368-ac13-b4d3ef4ee5d7';` (attachment path format)
- `SELECT lane_id, move_to_lane_id, quote(images_json) FROM tickets WHERE id='04bfef25-1cae-45cf-8412-883c1b8ffeef';`, `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET images_json=CAST(readfile('<scratchpad>/images.json') AS TEXT), updated_at='<now>' WHERE id='04bfef25-1cae-45cf-8412-883c1b8ffeef' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';` (Design 1, Design 2)
- `PRAGMA integrity_check;`, `SELECT typeof(images_json), images_json FROM tickets WHERE id='04bfef25-1cae-45cf-8412-883c1b8ffeef';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='04bfef25-1cae-45cf-8412-883c1b8ffeef' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';`
- `PRAGMA integrity_check;`, `SELECT lane_id FROM tickets WHERE id='04bfef25-1cae-45cf-8412-883c1b8ffeef';`
- Stitch generate_screen_from_text timed out, then a retry reported success but saved no screen. Mockups were built as HTML from DESIGN.md tokens and rendered with headless Chrome. Moved Design → in-development (In Development)

### #293 In Development (session 93a1b187)
- Isolated test-app DB copy (`bun run test-app`, scratch userData — not the live DB): `UPDATE tickets SET lane_id = 'prd', agent_run_json = '{"at":"<now>","laneId":"idea","output":"done","status":"succeeded","succeeded":true}', pull_request_url = 'https://github.com/o/r/pull/9', pull_request_state = 'open', updated_at = '<now>' WHERE id = '<test ticket id>';`, `SELECT lane_id, pull_request_state FROM tickets WHERE id = '<test ticket id>';` — simulated an agent writing to a ticket hidden by a workflow switch
- `SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 293;`, `SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id = 'in-pr', pull_request_url = 'https://github.com/notTag/ProjectTrackerElectronApp/pull/329', pull_request_state = 'open', updated_at = '<now>' WHERE id = '04bfef25-1cae-45cf-8412-883c1b8ffeef' AND lane_id = 'in-development';` — In Development → Merge Request Review (in-pr)
- `PRAGMA integrity_check;`, `SELECT lane_id, pull_request_state FROM tickets WHERE id = '04bfef25-1cae-45cf-8412-883c1b8ffeef';`

### #293 Merge Request Review (session 9e4bb5be)
- `SELECT agent_run_json, pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=293;` — failed, no `pr_url` column
- Ownership: `SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=293;`, `PRAGMA table_info(tickets);`
- `SELECT pull_request_url FROM tickets WHERE id='04bfef25-1cae-45cf-8412-883c1b8ffeef';` — PR link already set
- Isolated test-app DB copy (not the live DB): `UPDATE tickets SET lane_id='prd', pull_request_url='https://github.com/o/r/pull/9', pull_request_state='open', updated_at='<now>' WHERE id='<test ticket id>'; SELECT changes();` — agent write to a ticket hidden by a workflow switch
- Pre-merge ownership: same `json_extract` SELECT as above
- Post-merge: `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`, `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET lane_id='in-dev', pull_request_state='merged', updated_at='<now>' WHERE id='04bfef25-1cae-45cf-8412-883c1b8ffeef' AND lane_id='in-pr';`, `PRAGMA integrity_check;`, `SELECT lane_id FROM tickets WHERE id='04bfef25-1cae-45cf-8412-883c1b8ffeef';` — Merge Request Review → In Dev Env

### #291 Idea (session 7ec7bf6d)
- `PRAGMA table_info(tickets);`
- `SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=291;`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), branch_name='t291-right-clicking-a', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t291', labels_json=CASE WHEN labels_json IS NULL OR labels_json='' THEN '["feature","ui"]' ELSE labels_json END, updated_at='<now>' WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593';`
- `UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593' AND lane_id='idea';` — Idea → Product Requirements Document
- `SELECT lane_id, branch_name, worktree_path, labels_json, length(description), typeof(description) FROM tickets WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593';`, `PRAGMA integrity_check;`
- `SELECT DISTINCT labels_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND labels_json<>'' LIMIT 5;`

### #291 Product Requirements Document (session caa5efb4)
- `.schema tickets`
- `SELECT id, lane_id, move_to_lane_id, title, branch FROM tickets WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593';` — failed, no `branch` column
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT lane_id, move_to_lane_id, external_links_json, length(description) FROM tickets WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593';`
- `SELECT description FROM tickets WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `BEGIN; UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593' AND lane_id='prd'; UPDATE tickets SET description=CAST(readfile('docs/prd/t291-lane-context-menu.md') AS TEXT), lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593' AND lane_id='prd'; COMMIT;`
- `PRAGMA integrity_check;`
- `SELECT lane_id, move_to_lane_id, branch_name, worktree_path, typeof(description), length(description) FROM tickets WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593';`
- Moved prd → 85cbe823-60ff-4ab2-9268-6e025800da00 (Design); PRD in description + `docs/prd/t291-lane-context-menu.md`

### #291 Design (session eb85f0a8)
- `SELECT number, substr(images_json,1,300) FROM tickets WHERE images_json LIKE '%Design 1%' LIMIT 2;`
- `SELECT lane_id, move_to_lane_id, images_json FROM tickets WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT lane_id, images_json FROM tickets WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET images_json=CAST(readfile('<scratchpad>/images.json') AS TEXT), lane_id='in-development', updated_at='<now>' WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00'; SELECT changes();`
- `PRAGMA integrity_check;`, `SELECT lane_id, typeof(images_json), images_json FROM tickets WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593';`
- Attached Design 1 (Stitch screen `3.0-board-lane-context-menu`); moved Design → in-development (In Development)

### #291 In Development (session 6e06830f)
- `SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 291;`
- `SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593' AND lane_id='in-development'; SELECT changes();`
- `PRAGMA integrity_check;`, `SELECT lane_id FROM tickets WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593';`
- Test app (`bun run test-app`) ran on an isolated DB copy; no writes to the real DB from the app run
- Moved in-development (In Development) → in-pr (Merge Request Review)

### #291 Merge Request Review (session f30f6fc8)
- Ownership: `SELECT agent_run_json, github_pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=291;` — failed, no `github_pr_url` column
- `SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=291;`, `PRAGMA table_info(tickets);`
- `SELECT pull_request_url, pull_request_state FROM tickets WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593';`
- `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/325', updated_at='<now>' WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593';`, `PRAGMA integrity_check;`
- Test app (isolated copy only): `SELECT DISTINCT project_path FROM swim_lanes WHERE id IN ('prd') OR project_path LIKE '%test-board%';`, `SELECT DISTINCT project_path FROM tickets WHERE project_path LIKE '%test-board%' LIMIT 3;`, `SELECT l.id, l.name, (SELECT count(*) FROM tickets t WHERE t.project_path=l.project_path AND t.lane_id=l.id) FROM swim_lanes l WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`, `DELETE FROM swim_lanes WHERE project_path='<test-board>' AND id='prd';` (0 rows), `DELETE FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id='85cbe823-60ff-4ab2-9268-6e025800da00';` — lane vanishing while its menu is open
## 2026-12-18 — ticket #294 Idea lane (session 8aa2f033)
```sql
SELECT * FROM tickets WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT count(*), sum(next_lane_id IS NOT NULL AND next_lane_id<>''), sum(next_lane_rules_json IS NOT NULL AND next_lane_rules_json<>'' AND next_lane_rules_json<>'[]') FROM swim_lanes;
SELECT number, labels_json, substr(description,1,1500) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id IN ('prd','85cbe823-60ff-4ab2-9268-6e025800da00') ORDER BY updated_at DESC LIMIT 1;
SELECT project_path,name,next_lane_id,next_lane_rules_json FROM swim_lanes WHERE next_lane_rules_json IS NOT NULL AND next_lane_rules_json NOT IN ('','[]');
SELECT labels_json, count(*) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND labels_json IS NOT NULL AND labels_json NOT IN ('','[]') GROUP BY labels_json ORDER BY 2 DESC LIMIT 8;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), labels_json='["feature","ui"]', branch_name='t294-swimlanes-settings-next', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t294', updated_at='<now>' WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1';
PRAGMA integrity_check;
SELECT lane_id, typeof(description), length(description), labels_json, branch_name, worktree_path FROM tickets WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1';
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1' AND lane_id='idea';
PRAGMA integrity_check;
SELECT lane_id FROM tickets WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1';
```

### #294 PRD (session 5016951b)
- `PRAGMA table_info(tickets);`
- `SELECT lane_id, move_to_lane_id, length(description), attachments_json FROM tickets WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1';` (failed: no such column)
- `SELECT substr(description,-600) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=290;`, `SELECT lane_id, move_to_lane_id, typeof(description) FROM tickets WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1';`
- `SELECT number, external_links_json, images_json, instr(description,'docs/prd') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (287,289,290);`
- `SELECT substr(description,1,300) ... number=290;`, `SELECT substr(description,instr(description,'docs/prd')-200,400) ... number=289;`
- `SELECT lane_id, move_to_lane_id, substr(description,1,80) FROM tickets WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id IN ('prd','85cbe823-60ff-4ab2-9268-6e025800da00','in-development');`
- `SELECT description FROM tickets WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `BEGIN; UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1' AND lane_id='prd'; UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1' AND lane_id='prd'; COMMIT;`
- `PRAGMA integrity_check;`
- `SELECT lane_id, move_to_lane_id, typeof(description), instr(description,'PRD: docs/prd/t294') FROM tickets WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1';`
- Moved prd → Design (Next Lane rule 1: UI/UX component)

### #294 Design (session 2c95847c)
- `SELECT number, substr(images_json,1,500) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%Design %' ORDER BY updated_at DESC LIMIT 2;`
- `SELECT lane_id, move_to_lane_id, images_json FROM tickets WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1';`
- `SELECT id,name,next_lane_id FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT next_lane_rules_json FROM swim_lanes WHERE id='85cbe823-60ff-4ab2-9268-6e025800da00' AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET images_json=CAST(readfile('<scratchpad>/images.json') AS TEXT), updated_at='<now>' WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' AND (images_json IS NULL OR images_json IN ('','[]'));` -- Design 1
- `PRAGMA integrity_check;`, `SELECT lane_id, typeof(images_json), images_json FROM tickets WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1';`
- `UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';`
- `PRAGMA integrity_check;`, `SELECT lane_id FROM tickets WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1';`
- Stitch generation (project 11619235795664756494) timed out with no screen; Design 1 = in-house HTML mock (`Design/t294-otherwise-row.html`) on DESIGN.md tokens, per the #286 fallback
- Moved Design → In Development

### #294 In Development (session ae50522f)
- Isolated test-app DB copy (`bun run test-app`): `SELECT name, next_lane_id FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND name='Product Requirements Document';`, `SELECT name, quote(next_lane_id), next_lane_rules_json FROM swim_lanes WHERE ... AND name='Product Requirements Document';`
- Isolated copy only: `UPDATE swim_lanes SET next_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND name='Product Requirements Document';` -- outside-write sync check for the Otherwise row
- `SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=294;`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1' AND lane_id='in-development';`
- `PRAGMA integrity_check;`, `SELECT lane_id FROM tickets WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1';`
- Moved In Development → Merge Request Review

### #294 Merge Request Review (session e473a0f9)
- `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=294;` -- ownership check
- `SELECT name FROM pragma_table_info('tickets') WHERE name LIKE '%pull%';`, `SELECT id, pull_request_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=294;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/324', updated_at='<now>' WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1';`
- `PRAGMA integrity_check;`
- Pre-merge ownership: `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=291;`
- Post-merge: `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id='in-dev';`, `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET lane_id='in-dev', pull_request_state='merged', updated_at='<now>' WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593' AND lane_id='in-pr';`, `PRAGMA integrity_check;`, `SELECT lane_id FROM tickets WHERE id='7489c796-7f98-49b0-b831-99db8f3fd593';` — Merge Request Review → In Dev Env after PR #325 merged

### #284 Merge Request Review (session 4443a277)
- `SELECT agent_run_json, github_pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=284;` (failed: no such column)
- `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=284;` (ownership check)
- `PRAGMA table_info(tickets);`
- `SELECT pull_request_url FROM tickets WHERE id='e77b8255-e008-41e9-b842-aacb19603054';` (already set to PR #315)
- Isolated test-app DB copy: `SELECT path FROM projects WHERE path LIKE '%pt-test-app%';`, `SELECT id,name FROM swim_lanes WHERE project_path LIKE '%pt-test-app%' ORDER BY position;`, `SELECT path FROM projects WHERE path LIKE '%test-board%';`, `SELECT kind, path FROM user_paths WHERE kind='scan';`, `SELECT id,name FROM swim_lanes WHERE project_path LIKE '%test-board%';`, `SELECT id, number, lane_id FROM tickets WHERE project_path LIKE '%test-board%';`, `SELECT agent_run_json FROM tickets WHERE project_path LIKE '%test-board%';`, `SELECT json_extract(agent_run_json,'$.status'), json_extract(agent_run_json,'$.at') FROM tickets WHERE project_path LIKE '%test-board%';`

### #295 Idea (session 621ed881)
- `SELECT * FROM tickets WHERE id='cdf02aa8-f59a-4327-b14d-5aba39653434';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.schema tickets`
- `SELECT number,title,branch_name,worktree_path,labels_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id IN ('prd','85cbe823-60ff-4ab2-9268-6e025800da00') ORDER BY updated_at DESC LIMIT 3;`, `SELECT description FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' ORDER BY updated_at DESC LIMIT 1;` -- format reference
- `SELECT name, agent_file_path, orchestrator_file_path FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' LIMIT 4;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t295-description.md') AS TEXT), branch_name='t295-cloning-a-workflow', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t295', labels_json='["workflow","prompts"]', updated_at='<now>' WHERE id='cdf02aa8-f59a-4327-b14d-5aba39653434' AND lane_id='idea';`
- `PRAGMA integrity_check;`, `SELECT lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='cdf02aa8-f59a-4327-b14d-5aba39653434';`
- `UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='cdf02aa8-f59a-4327-b14d-5aba39653434' AND lane_id='idea';`
- `PRAGMA integrity_check;`, `SELECT lane_id FROM tickets WHERE id='cdf02aa8-f59a-4327-b14d-5aba39653434';`
- Moved Idea → Product Requirements Document

### #295 PRD (session 37b54ae0)
- `SELECT name FROM pragma_table_info('tickets');`
- `SELECT lane_id, move_to_lane_id, worktree_path, branch FROM tickets WHERE id='cdf02aa8-f59a-4327-b14d-5aba39653434';` (failed: no such column), `SELECT lane_id, move_to_lane_id, worktree_path, branch_name, external_links_json FROM tickets WHERE id='cdf02aa8-f59a-4327-b14d-5aba39653434';`
- `SELECT number, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%prd%' ORDER BY updated_at DESC LIMIT 2;`
- `SELECT number, substr(external_links_json,1,300), substr(images_json,1,100) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (291,294);`, `SELECT images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=294;`
- `SELECT substr(description,instr(description,'docs/prd')-150,300) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=294;` -- attach convention
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id IN ('prd','in-development');`
- `SELECT description FROM tickets WHERE id='cdf02aa8-f59a-4327-b14d-5aba39653434';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `BEGIN; UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), move_to_lane_id='in-development', updated_at='<now>' WHERE id='cdf02aa8-f59a-4327-b14d-5aba39653434' AND lane_id='prd'; UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='cdf02aa8-f59a-4327-b14d-5aba39653434' AND lane_id='prd'; COMMIT;`
- `PRAGMA integrity_check;`, `SELECT lane_id, move_to_lane_id, typeof(description), instr(description,'PRD: docs/prd/t295') FROM tickets WHERE id='cdf02aa8-f59a-4327-b14d-5aba39653434';`
- Moved Product Requirements Document → In Development (Next Lane rule 2: no UI/UX component)

### #295 In Development (session 4a8e076e)
- `.backup '<scratchpad>/db-backup.sqlite'`
- `SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 295;`
- `SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `UPDATE tickets SET lane_id = 'in-pr', updated_at = '<now>' WHERE id = 'cdf02aa8-f59a-4327-b14d-5aba39653434' AND lane_id = 'in-development';`
- `PRAGMA integrity_check;`, `SELECT lane_id FROM tickets WHERE id = 'cdf02aa8-f59a-4327-b14d-5aba39653434';`
- Moved In Development → Merge Request Review
- Isolated test app (`bun run test-app`): only its scratch DB copy, via the app's own handlers (scan, lane:create, workflow:clone, workflow:activate)

### #295 Merge Request Review (session b3fdbb79)
- `SELECT agent_run_json, github_pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=295;` (failed: no such column github_pr_url)
- `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=295;`, `PRAGMA table_info(tickets);`
- `SELECT id, pull_request_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=295;`
- `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/326', updated_at='<now>' WHERE id='cdf02aa8-f59a-4327-b14d-5aba39653434';`, `PRAGMA integrity_check;`
- Pre-merge ownership: `SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt'), lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=295;`, `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id='in-dev';`
- Post-merge: `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET lane_id='in-dev', pull_request_state='merged', updated_at='<now>' WHERE id='cdf02aa8-f59a-4327-b14d-5aba39653434' AND lane_id='in-pr';`, `PRAGMA integrity_check;`, `SELECT lane_id FROM tickets WHERE id='cdf02aa8-f59a-4327-b14d-5aba39653434';` — Merge Request Review → In Dev Env after PR #326 merged
- Isolated test app (`bun run test-app`): only its scratch DB copy, via the app's own handlers (scan, lane:create, lane:read-markdown-context, workflow:clone, workflow:activate)

### #296 Idea (session 8c461ce0)
- `PRAGMA table_info(tickets);`, `SELECT * FROM tickets WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), branch_name='t296-remove-move-to', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t296', external_links_json='["https://github.com/notTag/ProjectTrackerElectronApp/pull/258"]', labels_json=COALESCE(NULLIF(labels_json,''),'["ui","cleanup"]'), updated_at='<now>' WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41' AND lane_id='idea';`
- `UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41' AND lane_id='idea';`
- `PRAGMA integrity_check;`, `SELECT lane_id, branch_name, worktree_path, typeof(description), length(description), external_links_json, labels_json FROM tickets WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41';`
- `SELECT labels_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND labels_json NOT IN ('','[]') AND id<>'56c24dc1-5187-46d7-a4d3-548c7a939b41' LIMIT 3;` -- label format check
- Moved Idea → Product Requirements Document

### #296 Product Requirements Document (session 41eca52d)
- `SELECT id,lane_id,move_to_lane_id,length(description) FROM tickets WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT name FROM pragma_table_info('tickets');`
- `SELECT substr(description,-300) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=294;` -- PRD attach convention
- `SELECT description FROM tickets WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41' AND lane_id='prd';` -- PRD link + Next Lane rule 1 (Design)
- `PRAGMA integrity_check;`, `SELECT lane_id, move_to_lane_id, typeof(description), substr(description,-120), branch_name, worktree_path FROM tickets WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41';`
- `UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41' AND lane_id='prd';`
- `PRAGMA integrity_check;`, `SELECT lane_id FROM tickets WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41';`
- Moved Product Requirements Document → Design

### #296 Design (session 47003207)
- `SELECT lane_id, move_to_lane_id, images_json FROM tickets WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41';`
- `SELECT images_json FROM tickets WHERE id='aab52992-7a1e-462d-8566-3bf05f6c73e1';` -- Design attachment convention (#294)
- `SELECT id,name,next_lane_id FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT next_lane_rules_json, full_auto FROM swim_lanes WHERE id='85cbe823-60ff-4ab2-9268-6e025800da00' AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';`
- `SELECT next_lane_rules_json, full_auto FROM tickets WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET images_json=CAST(readfile('<scratchpad>/images.json') AS TEXT), updated_at='<now>' WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';` -- Design 1
- `PRAGMA integrity_check;`, `SELECT lane_id, typeof(images_json), images_json FROM tickets WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41';`
- `UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';` -- clears the PRD-lane override (pointed at Design)
- `PRAGMA integrity_check;`, `SELECT lane_id, move_to_lane_id FROM tickets WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41';`
- Stitch generation (project 11619235795664756494) timed out with no screen; Design 1 = HTML mock (`Design/t296-when-its-done.html`)
- Moved Design → In Development

### #296 In Development (session dfb711f9)
- Isolated test-app copy (`bun run test-app --ticket 56c24dc1-…`), deleted after the run:
  - `PRAGMA table_info(swim_lanes);`
  - `SELECT id, name, full_auto, next_lane_id, length(agent_prompt) FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
  - `SELECT id, auto_run_json, auto_run_terminal_id, closes_ticket, waits_for_pull_request_merge FROM swim_lanes WHERE project_path='<path>' AND id IN ('in-dev','in-production');`
  - `BEGIN; INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at, updated_at, checklist_json, full_auto) VALUES ('t296-on', '<path>', 'in-dev', 9901, 'T296 FA on', '', '<now>', '<now>', '[{"text":"a","done":false}]', 1), ('t296-off', '<path>', 'in-dev', 9902, 'T296 FA off', '', '<now>', '<now>', '[{"text":"a","done":false}]', 0); COMMIT;`
  - `UPDATE swim_lanes SET agent_prompt = '', agent_file_path = '' WHERE project_path = '<path>' AND id = 'in-production';` -- no agent handoff from the test move
  - `SELECT id, lane_id, full_auto, move_on_complete FROM tickets WHERE id LIKE 't296-%';`
  - `SELECT id, lane_id, full_auto, ready_lane_id, checklist_json FROM tickets WHERE id LIKE 't296-%';` -- on: in-production, full_auto 1; off: in-dev, ready_lane_id in-dev
  - `SELECT full_auto FROM swim_lanes WHERE project_path='<path>' AND id='in-dev';`
- Live DB:
  - `SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 296;`
  - `SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
  - `.backup '<scratchpad>/db-backup.sqlite'`
  - `UPDATE tickets SET lane_id = 'in-pr', updated_at = '<now>' WHERE id = '56c24dc1-5187-46d7-a4d3-548c7a939b41' AND lane_id = 'in-development';`
  - `PRAGMA integrity_check;`, `SELECT lane_id FROM tickets WHERE id = '56c24dc1-5187-46d7-a4d3-548c7a939b41';`
- Moved In Development → Merge Request Review

### #296 Merge Request Review (session 9fc77298)
- `SELECT agent_run_json, links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=296;` (failed: no such column)
- `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=296;` (ownership check)
- `PRAGMA table_info(tickets);`
- `SELECT id, pull_request_url, pull_request_state, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=296;`
- Isolated test-app copy (`bun run test-app --ticket 56c24dc1-…`), deleted after the run:
  - `BEGIN; UPDATE swim_lanes SET agent_prompt='', agent_file_path='' WHERE project_path='<path>'; INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at, updated_at, checklist_json, full_auto) VALUES ('t296-on', '<path>', 'in-dev', 9901, 'T296 FA on', '', '<now>', '<now>', '[{"text":"a","done":false}]', 1), ('t296-off', '<path>', 'in-dev', 9902, 'T296 FA off', '', '<now>', '<now>', '[{"text":"a","done":false}]', 0); COMMIT;`
  - `SELECT id,name,next_lane_id,full_auto FROM swim_lanes WHERE project_path='<path>' AND id='in-dev';`
  - `SELECT id,lane_id,full_auto,ready_lane_id,checklist_json FROM tickets WHERE id LIKE 't296-%';` -- on: in-production, full_auto 1; off: in-dev, ready_lane_id in-dev
- Live DB:
  - `.backup '<scratchpad>/db-backup.sqlite'`
  - `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/327', pull_request_state='open', updated_at='<now>' WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41';`
  - `PRAGMA integrity_check;`, `SELECT pull_request_url, lane_id FROM tickets WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41';`
- Pre-merge ownership: `SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=296;`
- Post-merge: `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id='in-dev';`, `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET lane_id='in-dev', pull_request_state='merged', updated_at='<now>' WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41' AND lane_id='in-pr';`, `PRAGMA integrity_check;`, `SELECT lane_id FROM tickets WHERE id='56c24dc1-5187-46d7-a4d3-548c7a939b41';` — Merge Request Review → In Dev Env after PR #327 merged

### #281 In Development (session 7a52899b)
- Isolated test-app copy (`bun run test-app --ticket 8274c946-…`), deleted after the run:
  - test-app launch: `SELECT 'run=' || coalesce(json_extract(agent_run_json, '$.spaceId'), '') FROM tickets WHERE id = '8274c946-46c2-4e4f-a3b8-83c487203cd4';` (live DB, read-only) + its `.backup` into scratch
  - App writes via the UI store (copy only): `addTicket` ×2, `updateTicket` agentRun running ×4, kill → agentRun interrupted ×2
  - `SELECT number, json_extract(agent_run_json, '$.status') FROM tickets WHERE project_path LIKE '%pt-test-app-yhuNpI%';`
- Live DB:
  - `SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=281;`
  - `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
  - `.backup '<scratchpad>/db-backup.sqlite'`
  - `UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4' AND lane_id='in-development';`
  - `PRAGMA integrity_check;`, `SELECT lane_id FROM tickets WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4';`
- Moved In Development → Merge Request Review

### #292 Idea (session 1efa7b92)
- `SELECT * FROM tickets WHERE id='c0730857-bb28-4eaf-8d48-fcb53db5b638';`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number, lane_id, substr(description,1,1500), labels_json, branch_name, worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' AND description<>'' ORDER BY updated_at DESC LIMIT 1;` — format reference
- `SELECT project_path, name, CASE ... END FROM swim_lanes WHERE coalesce(auto_run,0)<>0 OR ...;` — failed, no `auto_run` column
- `SELECT project_path, name, CASE WHEN current_agent_orchestrator_prompt LIKE '%{{project_name}}%' OR current_agent_orchestrator_prompt LIKE '%{{project_path}}%' THEN 'custom+project' ELSE 'custom-NO-project' END FROM swim_lanes WHERE coalesce(current_agent_orchestrator_prompt,'')<>'' ORDER BY 3;`
- `SELECT substr(current_agent_orchestrator_prompt,1,400), length(current_agent_orchestrator_prompt) FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id='idea';`
- `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), labels_json='["agents","orchestrator"]', branch_name='t292-when-launching-any', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t292', lane_id='prd', updated_at='<now>' WHERE id='c0730857-bb28-4eaf-8d48-fcb53db5b638' AND lane_id='idea';`, `SELECT changes();` — Idea → Product Requirements Document
- `SELECT lane_id, branch_name, labels_json, typeof(description) FROM tickets WHERE id='c0730857-bb28-4eaf-8d48-fcb53db5b638';`, `PRAGMA integrity_check;`

### #292 Product Requirements Document (session 78c32c95)
- `SELECT lane_id, move_to_lane_id, length(description), substr(description,1,200) FROM tickets WHERE id='c0730857-bb28-4eaf-8d48-fcb53db5b638';`, `PRAGMA table_info(tickets);`
- `SELECT branch_name, worktree_path FROM tickets WHERE id='c0730857-bb28-4eaf-8d48-fcb53db5b638';`
- `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET move_to_lane_id='in-development', lane_id='in-development', updated_at='<now>' WHERE id='c0730857-bb28-4eaf-8d48-fcb53db5b638' AND lane_id='prd';`, `SELECT changes();` — Product Requirements Document → In Development (no UI, Design skipped)
- `PRAGMA integrity_check;`, `SELECT lane_id, move_to_lane_id FROM tickets WHERE id='c0730857-bb28-4eaf-8d48-fcb53db5b638';`

### #292 In Development (session afa214d0)
- `SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=292;`, `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET move_to_lane_id='in-pr', lane_id='in-pr', updated_at='<now>' WHERE id='c0730857-bb28-4eaf-8d48-fcb53db5b638' AND lane_id='in-development';`, `SELECT changes();` — In Development → Merge Request Review
- `PRAGMA integrity_check;`, `SELECT lane_id, move_to_lane_id FROM tickets WHERE id='c0730857-bb28-4eaf-8d48-fcb53db5b638';`

### #292 Merge Request Review (session cfc536dc)
- Ownership: `SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=292;`
- `SELECT name FROM pragma_table_info('tickets') WHERE name LIKE '%pr%' OR name LIKE '%url%';`
- `SELECT pull_request_url, pull_request_state FROM tickets WHERE id='c0730857-bb28-4eaf-8d48-fcb53db5b638';`
- `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/328', updated_at='<now>' WHERE id='c0730857-bb28-4eaf-8d48-fcb53db5b638';`, `SELECT changes();`, `PRAGMA integrity_check;`
- Isolated test-app copy only: `SELECT project_path, number, lane_id, title FROM tickets WHERE project_path LIKE '%pt-test-app%' OR title LIKE '%test%' ORDER BY updated_at DESC LIMIT 5;`, `SELECT id, name, coalesce(length(current_agent_orchestrator_prompt),0) FROM swim_lanes WHERE project_path LIKE '%pt-test-app%';`, `UPDATE swim_lanes SET current_agent_orchestrator_prompt='Watch {{tickets}} ({{ticket_numbers}}).' WHERE id='af61e99e-30c1-407c-a215-d9b479ab84f9';` — token-less saved prompt for the launch test
- Pre-merge ownership: `SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=292;`
- Post-merge: `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id='in-dev';`, `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET lane_id='in-dev', pull_request_state='merged', updated_at='<now>' WHERE id='c0730857-bb28-4eaf-8d48-fcb53db5b638' AND lane_id='in-pr';`, `PRAGMA integrity_check;`, `SELECT lane_id FROM tickets WHERE id='c0730857-bb28-4eaf-8d48-fcb53db5b638';` — Merge Request Review → In Dev Env after PR #328 merged

### #288 Idea (session 75332a28)
- `SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=288;`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.schema tickets`
- `SELECT number, lane_id, branch_name, worktree_path, labels_json, substr(description,1,1500) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=280;` (format reference)
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), branch_name='t288-hovering-swimlane-titles', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t288', labels_json='["bug","board"]', updated_at='<now>' WHERE id='e8d7d9d4-9778-47c2-a286-f0af36153527' AND lane_id='idea';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, branch_name, worktree_path, labels_json, length(description) FROM tickets WHERE id='e8d7d9d4-9778-47c2-a286-f0af36153527';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='e8d7d9d4-9778-47c2-a286-f0af36153527' AND lane_id='idea';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='e8d7d9d4-9778-47c2-a286-f0af36153527';`
- Moved idea → prd (Product Requirements Document)
- `SELECT lane_id, move_to_lane_id, length(description), substr(description,1,300) FROM tickets WHERE id='e8d7d9d4-9778-47c2-a286-f0af36153527';`
- `PRAGMA table_info(tickets);` · `.tables`
- `SELECT branch_name, worktree_path, external_links_json, move_to_lane_id FROM tickets WHERE id='e8d7d9d4-9778-47c2-a286-f0af36153527';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id IN ('in-development','prd');`
- `SELECT number, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%prd%' ORDER BY updated_at DESC LIMIT 2;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `BEGIN; UPDATE tickets SET move_to_lane_id='in-development', updated_at=<now> WHERE id='e8d7d9d4-9778-47c2-a286-f0af36153527' AND lane_id='prd'; UPDATE tickets SET lane_id='in-development', updated_at=<now> WHERE id='e8d7d9d4-9778-47c2-a286-f0af36153527' AND lane_id='prd'; COMMIT;`
- `PRAGMA integrity_check;` · `SELECT lane_id, move_to_lane_id FROM tickets WHERE id='e8d7d9d4-9778-47c2-a286-f0af36153527';`
- Moved prd (Product Requirements Document) → in-development (In Development)

### #288 — In Development
- `SELECT id, lane_id, move_to_lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=288;`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `bun run test-app --ticket e8d7d9d4-9778-47c2-a286-f0af36153527` — `.backup` of live DB into an isolated scratch copy (read-only on the live DB); scan `user_paths` rewritten in the copy only
- `.backup '<scratchpad>/db-backup.sqlite'`
- `BEGIN; UPDATE tickets SET move_to_lane_id='in-pr', updated_at='<now>' WHERE id='e8d7d9d4-9778-47c2-a286-f0af36153527' AND lane_id='in-development'; UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='e8d7d9d4-9778-47c2-a286-f0af36153527' AND lane_id='in-development'; COMMIT;`
- `PRAGMA integrity_check;` · `SELECT lane_id, move_to_lane_id FROM tickets WHERE id='e8d7d9d4-9778-47c2-a286-f0af36153527';`
- Moved in-development (In Development) → in-pr (Merge Request Review)

### #288 — Merge Request Review (session 4d27d262)
- `SELECT name FROM pragma_table_info('tickets');`
- Ownership: `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=288;` · pre-merge `SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=288;`
- `SELECT pull_request_url FROM tickets WHERE id='e8d7d9d4-9778-47c2-a286-f0af36153527';` (already set — no write)
- `bun run test-app --ticket e8d7d9d4-9778-47c2-a286-f0af36153527` — isolated `.backup` copy, read-only on the live DB
- Post-merge: `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET lane_id='in-dev', pull_request_state='merged', updated_at='<now>' WHERE id='e8d7d9d4-9778-47c2-a286-f0af36153527' AND lane_id='in-pr';`, `PRAGMA integrity_check;`, `SELECT lane_id FROM tickets WHERE id='e8d7d9d4-9778-47c2-a286-f0af36153527';` — Merge Request Review → In Dev Env after PR #323 merged

### #297 — Idea (session 13bdf6e0)
- `SELECT * FROM tickets WHERE id='7b302c9a-a4df-41e6-bd49-2270db43f5f9';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number, labels_json, substr(description,1,900) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' AND description<>'' ORDER BY updated_at DESC LIMIT 1;`
- `SELECT DISTINCT labels_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND labels_json<>'' LIMIT 8;`
- `SELECT number, labels_json, branch_name, worktree_path, substr(description,1,1200) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=288;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `BEGIN; UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), labels_json='["ui","board"]', branch_name='t297-remove-the-tooltip', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t297', updated_at='<now>' WHERE id='7b302c9a-a4df-41e6-bd49-2270db43f5f9' AND lane_id='idea'; UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='7b302c9a-a4df-41e6-bd49-2270db43f5f9' AND lane_id='idea'; COMMIT;`
- `PRAGMA integrity_check;` · `SELECT lane_id, branch_name, worktree_path, labels_json, length(description) FROM tickets WHERE id='7b302c9a-a4df-41e6-bd49-2270db43f5f9';`
- Moved idea (Idea) → prd (Product Requirements Document)

### #297 — Product Requirements Document (session 16bc6442)
- `SELECT lane_id, move_to_lane_id, length(description) FROM tickets WHERE id='7b302c9a-a4df-41e6-bd49-2270db43f5f9';` (failed: typo'd column, no effect)
- `PRAGMA table_info(tickets);`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `SELECT description FROM tickets WHERE id='7b302c9a-a4df-41e6-bd49-2270db43f5f9';`
- `BEGIN; UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='7b302c9a-a4df-41e6-bd49-2270db43f5f9' AND lane_id='prd'; UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='7b302c9a-a4df-41e6-bd49-2270db43f5f9' AND lane_id='prd'; COMMIT;`
- `PRAGMA integrity_check;` · `SELECT lane_id, move_to_lane_id, branch_name, worktree_path FROM tickets WHERE id='7b302c9a-a4df-41e6-bd49-2270db43f5f9';`
- Moved prd (Product Requirements Document) → Design (Next Lane rule 1: UI element)

## 2026-12-18 — Ticket #297 Design lane (session ec7476db)
- Stitch generation (project 11619235795664756494) timed out, no screen after ~4 min → in-house HTML mock `Design/t297-no-resize-tooltip.html`, rendered with headless Chrome
```sql
SELECT id, lane_id, title, images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=297;
SELECT substr(images_json,1,400) FROM tickets WHERE id='a8041736-c06f-475e-bf93-cc585f497157';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json = CAST(readfile('<scratchpad>/images.json') AS TEXT), updated_at = '<now>' WHERE id = '7b302c9a-a4df-41e6-bd49-2270db43f5f9' AND (images_json IS NULL OR images_json IN ('','[]'));  -- Design 1
SELECT lane_id, typeof(images_json), images_json FROM tickets WHERE id='7b302c9a-a4df-41e6-bd49-2270db43f5f9';
PRAGMA integrity_check;
UPDATE tickets SET lane_id = 'in-development', updated_at = '<now>' WHERE id = '7b302c9a-a4df-41e6-bd49-2270db43f5f9' AND lane_id = '85cbe823-60ff-4ab2-9268-6e025800da00';  -- Design → In Development
SELECT lane_id FROM tickets WHERE id='7b302c9a-a4df-41e6-bd49-2270db43f5f9';
PRAGMA integrity_check;
```

## 2026-12-18 — Ticket #297 In Development lane (session 233a8a5c)
```sql
.backup '<scratchpad>/db-backup.sqlite'
SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 297;
SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
UPDATE tickets SET lane_id = 'in-pr', updated_at = '<now>' WHERE id = '7b302c9a-a4df-41e6-bd49-2270db43f5f9' AND lane_id = 'in-development';  -- In Development → Merge Request Review
SELECT lane_id FROM tickets WHERE id = '7b302c9a-a4df-41e6-bd49-2270db43f5f9';
PRAGMA integrity_check;
```

### #281 Merge Request Review (session 9e1458ae)
- Ownership: `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=281;`
- `SELECT name FROM pragma_table_info('tickets') WHERE name LIKE '%pr%' OR name LIKE '%link%';`
- `SELECT external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%pull%' LIMIT 1;`
- `SELECT pull_request_url, pull_request_state FROM tickets WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4';`
- `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/330', updated_at='<now>' WHERE id='8274c946-46c2-4e4f-a3b8-83c487203cd4';`, `PRAGMA integrity_check;`
- `bun run test-app --ticket 8274c946-46c2-4e4f-a3b8-83c487203cd4` — isolated `.backup` copy; app writes via the UI store on the copy only: `addTicket` ×5, `updateTicket` agentRun running ×5, kill → agentRun interrupted ×1

### #297 Merge Request Review (session a66e7d92)
- Ownership: `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=297;`
- `SELECT agent_run_json, github_pr_url FROM tickets WHERE ... number=297;` (failed: no such column, no effect) · `PRAGMA table_info(tickets);`
- `SELECT id, pull_request_url, pull_request_state FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=297;`
- `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/331', updated_at='<now>' WHERE id='7b302c9a-a4df-41e6-bd49-2270db43f5f9';`, `PRAGMA integrity_check;`
- `bun run test-app --ticket 7b302c9a-a4df-41e6-bd49-2270db43f5f9` — isolated `.backup` copy; lane width pref saved on the copy only by the drag test

### #254 Idea (session 63ba0165)
- `SELECT * FROM tickets WHERE id='b6473b93-bf4b-4ee4-9e2b-2f34f3e81ef2';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `PRAGMA table_info(swim_lanes);`
- `SELECT count(*), group_concat(number) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='cffece34-be63-4b6f-8a1b-911363e78c72';`
- `SELECT labels_json, checklist_json, branch_name, worktree_path, substr(description,1,900) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=297;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t254-desc.md') AS TEXT), labels_json='["feature","agents","ui"]', branch_name='t254-add-a-lead', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t254', updated_at='<now>' WHERE id='b6473b93-bf4b-4ee4-9e2b-2f34f3e81ef2';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, branch_name, labels_json, typeof(description), length(description) FROM tickets WHERE id='b6473b93-bf4b-4ee4-9e2b-2f34f3e81ef2';`
- `UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='b6473b93-bf4b-4ee4-9e2b-2f34f3e81ef2';`
- `PRAGMA integrity_check;`

### #254 Product Requirements Document (session d823ed4d)
- `PRAGMA table_info(tickets);`
- `SELECT number, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%prd%' ORDER BY updated_at DESC LIMIT 2;`
- `SELECT lane_id, move_to_lane_id, worktree_path, external_links_json FROM tickets WHERE id='b6473b93-bf4b-4ee4-9e2b-2f34f3e81ef2';`
- `SELECT external_links_json, substr(description, -400) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=297;`
- `SELECT description FROM tickets WHERE id='b6473b93-bf4b-4ee4-9e2b-2f34f3e81ef2';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id IN ('85cbe823-60ff-4ab2-9268-6e025800da00','prd');`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc2.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='b6473b93-bf4b-4ee4-9e2b-2f34f3e81ef2' AND lane_id='prd';`
- `PRAGMA integrity_check;`
- `SELECT lane_id, move_to_lane_id, worktree_path, branch_name, typeof(description) FROM tickets WHERE id='b6473b93-bf4b-4ee4-9e2b-2f34f3e81ef2';`
- `UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='b6473b93-bf4b-4ee4-9e2b-2f34f3e81ef2' AND lane_id='prd';`
- `PRAGMA integrity_check;`
- `SELECT lane_id FROM tickets WHERE id='b6473b93-bf4b-4ee4-9e2b-2f34f3e81ef2';`

## 2026-12-19 — Ticket #254 Design lane (session 2bacfda1)
- Stitch generation (project 11619235795664756494) timed out, no screen created → in-house HTML mock `Design/t254-lead-orchestrator.html`, rendered with headless Chrome
```sql
SELECT lane_id, move_to_lane_id, images_json FROM tickets WHERE id='b6473b93-bf4b-4ee4-9e2b-2f34f3e81ef2';
SELECT substr(images_json,1,400) FROM tickets WHERE id='7b302c9a-a4df-41e6-bd49-2270db43f5f9';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json = CAST(readfile('<scratchpad>/images.json') AS TEXT), updated_at = '<now>' WHERE id = 'b6473b93-bf4b-4ee4-9e2b-2f34f3e81ef2' AND (images_json IS NULL OR images_json IN ('','[]'));  -- Design 1
SELECT lane_id, typeof(images_json), images_json FROM tickets WHERE id='b6473b93-bf4b-4ee4-9e2b-2f34f3e81ef2';
PRAGMA integrity_check;
UPDATE tickets SET lane_id = 'in-development', updated_at = '<now>' WHERE id = 'b6473b93-bf4b-4ee4-9e2b-2f34f3e81ef2' AND lane_id = '85cbe823-60ff-4ab2-9268-6e025800da00';  -- Design → In Development
SELECT lane_id FROM tickets WHERE id='b6473b93-bf4b-4ee4-9e2b-2f34f3e81ef2';
PRAGMA integrity_check;
```

## 2026-12-19 — Ticket #254 In Development (session 02044eb0)
- App code (new): `UPDATE projects SET lead_orchestrator_prompt = ? WHERE path = ?;` (setLeadOrchestratorPrompt) and `SELECT path, lead_orchestrator_prompt FROM projects WHERE lead_orchestrator_prompt IS NOT NULL AND path IN (<visible projects>);` (board load); column added via the schema migration list: `ALTER TABLE projects ADD COLUMN lead_orchestrator_prompt TEXT;`
- Generated in the Lead orchestrator prompt (agent runs it read-only): `SELECT number, id, title, lane_id, json_extract(agent_run_json, '$.status') FROM tickets WHERE project_path = '<project>';`
- Isolated test-app DB copy only (`bun run test-app`, scratch deleted after):
```sql
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT kind, path FROM user_paths;
SELECT lead_orchestrator_prompt FROM projects WHERE path LIKE '%pt-test-app%test-board';
SELECT id, name, length(agent_prompt), auto_run_terminal_id FROM swim_lanes WHERE project_path='<test-board>' ORDER BY position;
SELECT number, lane_id, title FROM tickets WHERE project_path='<test-board>';
SELECT selected_open_in_id FROM app_settings;  -- failed: no such table
```
- Real DB, lane move (backup to scratchpad first, deleted after integrity ok):
```sql
SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 254;
SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id = 'in-pr', pull_request_url = 'https://github.com/notTag/ProjectTrackerElectronApp/pull/335', updated_at = '<now>' WHERE id = 'b6473b93-bf4b-4ee4-9e2b-2f34f3e81ef2' AND lane_id = 'in-development';  -- In Development → Merge Request Review
SELECT lane_id, pull_request_url FROM tickets WHERE id = 'b6473b93-bf4b-4ee4-9e2b-2f34f3e81ef2';
PRAGMA integrity_check;
```

## 2026-12-19 — Ticket #254 Merge Request Review (session 6479811f)
```sql
SELECT agent_run_json, pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=254;  -- failed: no such column pr_url
SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=254;  -- ownership check
PRAGMA table_info(tickets);
SELECT pull_request_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=254;
```
- Isolated test-app DB copy only (`bun run test-app`, scratch deleted after):
```sql
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT id, name, length(agent_prompt) FROM swim_lanes WHERE project_path LIKE '%test-board%' ORDER BY position;
SELECT lead_orchestrator_prompt FROM projects WHERE path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
SELECT quote(lead_orchestrator_prompt) FROM projects WHERE path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
```
## 2026-12-19 — Ticket #300 Idea lane (session 58147d92)
```sql
SELECT * FROM tickets WHERE id='38fee721-8040-432e-80f3-3b9e5fa44937';
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT labels_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND labels_json NOT IN ('','[]') AND labels_json IS NOT NULL LIMIT 3;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = CAST(readfile('<scratchpad>/t300-desc.md') AS TEXT), branch_name='t300-workflows-auto-save', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t300', labels_json='["workflows","settings","ux"]', updated_at='<now>' WHERE id='38fee721-8040-432e-80f3-3b9e5fa44937' AND lane_id='idea';
SELECT lane_id, branch_name, worktree_path, labels_json, typeof(description) FROM tickets WHERE id='38fee721-8040-432e-80f3-3b9e5fa44937';
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='38fee721-8040-432e-80f3-3b9e5fa44937' AND lane_id='idea';  -- Idea → Product Requirements Document
SELECT lane_id FROM tickets WHERE id='38fee721-8040-432e-80f3-3b9e5fa44937';
PRAGMA integrity_check;
```

## 2026-12-19 — Ticket #300 PRD lane (session 0eae365b)
```sql
.schema tickets
SELECT name FROM sqlite_master WHERE type='table';
SELECT number, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%prd%' ORDER BY number DESC LIMIT 2;
SELECT external_links_json, move_to_lane_id, lane_id FROM tickets WHERE id='38fee721-8040-432e-80f3-3b9e5fa44937';
SELECT number, substr(external_links_json,1,300), instr(description,'docs/prd') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (296,297);
SELECT substr(description,600,300) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=297;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id='85cbe823-60ff-4ab2-9268-6e025800da00';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = description || CAST(readfile('<scratchpad>/t300-prd-suffix.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='38fee721-8040-432e-80f3-3b9e5fa44937' AND lane_id='prd';
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='38fee721-8040-432e-80f3-3b9e5fa44937' AND lane_id='prd';  -- Product Requirements Document → Design
SELECT lane_id, move_to_lane_id, typeof(description), substr(description,-120) FROM tickets WHERE id='38fee721-8040-432e-80f3-3b9e5fa44937';
PRAGMA integrity_check;
```

## 2026-12-19 — Ticket #300 Design lane (session ede32037)
```sql
SELECT number, images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%Design %' ORDER BY number DESC LIMIT 2;
SELECT lane_id, images_json FROM tickets WHERE id='38fee721-8040-432e-80f3-3b9e5fa44937';
SELECT id, lane_id, title, images_json, move_to_lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=300;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
PRAGMA table_info(swim_lanes);
SELECT * FROM swim_lanes WHERE id='85cbe823-60ff-4ab2-9268-6e025800da00';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json = json_array('<attachments>/38fee721-8040-432e-80f3-3b9e5fa44937/5ebb2642-cfec-4b2b-a2dc-33b9328ef70a/Design 1.png'), updated_at='2026-12-20T03:24:38.000Z' WHERE id='38fee721-8040-432e-80f3-3b9e5fa44937' AND (images_json IS NULL OR images_json IN ('','[]'));  -- Design 1
SELECT lane_id, typeof(images_json), images_json FROM tickets WHERE id='38fee721-8040-432e-80f3-3b9e5fa44937';
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='38fee721-8040-432e-80f3-3b9e5fa44937' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';  -- Design → In Development
SELECT lane_id FROM tickets WHERE id='38fee721-8040-432e-80f3-3b9e5fa44937';
PRAGMA integrity_check;
```

## 2026-12-19 — Ticket #300 In Development lane (session 5c1c8cd8)
```sql
-- isolated test-app copy (scratch userdata), not the live DB
SELECT version FROM schema_meta;
SELECT path, active_workflow_id FROM projects WHERE path LIKE '%test-board%';
SELECT id, name FROM swim_lanes WHERE project_path = '<scratch>/projects/test-board' ORDER BY position;
SELECT id, name, length(lanes_json) FROM workflows WHERE project_path = '<scratch>/projects/test-board';
SELECT project_path, count(*) FROM swim_lanes WHERE project_path LIKE '%test-board%' GROUP BY 1;
SELECT project_path, id, name FROM workflows WHERE project_path LIKE '%test-board%';
SELECT id, name, instr(lanes_json, 'Edited') > 0 AS has_edit FROM workflows WHERE project_path LIKE '%test-board%';
SELECT name, instr(lanes_json, 'Idea Edited') > 0 FROM workflow_store WHERE origin_project_path LIKE '%test-board%';
-- live DB
SELECT id, lane_id, title FROM tickets WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number = 300;
SELECT id, name FROM swim_lanes WHERE project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT name FROM pragma_table_info('tickets') WHERE name IN ('pull_request_url','pull_request_state','worktree_path','branch_name');
SELECT pull_request_url, pull_request_state, worktree_path FROM tickets WHERE id='38fee721-8040-432e-80f3-3b9e5fa44937';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id = 'in-pr', pull_request_url = 'https://github.com/notTag/ProjectTrackerElectronApp/pull/334', pull_request_state = 'open', updated_at = '2026-12-20T03:36:56.000Z' WHERE id = '38fee721-8040-432e-80f3-3b9e5fa44937' AND lane_id = 'in-development';  -- In Development → Merge Request Review
SELECT lane_id, pull_request_url, pull_request_state FROM tickets WHERE id='38fee721-8040-432e-80f3-3b9e5fa44937';
PRAGMA integrity_check;
```
### #298 Idea (session 93fa097f)
- `PRAGMA table_info(tickets);`
- `SELECT * FROM tickets WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e';`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t298-desc.md') AS TEXT), branch_name='t298-ticket-dashboard-filter', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t298', updated_at='<now>' WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e';`
- `SELECT lane_id, branch_name, worktree_path, typeof(description), length(description) FROM tickets WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e';`
- `UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e' AND lane_id='idea';`  -- Idea → Product Requirements Document
- `SELECT lane_id FROM tickets WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e';`
- `PRAGMA integrity_check;` (after each write)

### #298 PRD (session dd676c98)
- `SELECT id, lane_id, move_to_lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=298;` · `PRAGMA table_info(tickets);`
- `SELECT external_links_json, substr(description,-400) FROM tickets WHERE id='7b302c9a-a4df-41e6-bd49-2270db43f5f9';` (#297 PRD-link pattern)
- `SELECT external_links_json, description FROM tickets WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id IN ('85cbe823-60ff-4ab2-9268-6e025800da00','prd');`
- `SELECT description FROM tickets WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e';` (to append PRD link)
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t298-desc.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e' AND lane_id='prd';`  -- Next Lane rule 1 → Design
- `SELECT lane_id, move_to_lane_id, typeof(description), substr(description,-120) FROM tickets WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e';`
- `UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e' AND lane_id='prd';`  -- Product Requirements Document → Design
- `SELECT lane_id FROM tickets WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e';`
- `PRAGMA integrity_check;` (after each write)

### #298 Design (session b6167e89)
- Stitch generation (project 11619235795664756494) timed out, no screen created → in-house HTML mock `Design/t298-hide-assigned-to-me.html`, rendered with headless Chrome
```sql
SELECT id, lane_id, move_to_lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=298;
PRAGMA table_info(tickets);
SELECT images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=297;  -- attachment path pattern
SELECT images_json, next_lane_rules_json, move_on_complete, full_auto FROM tickets WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json = CAST(readfile('<scratchpad>/images.json') AS TEXT), updated_at = '<now>' WHERE id = '47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e' AND (images_json IS NULL OR images_json IN ('','[]'));  -- Design 1
SELECT lane_id, typeof(images_json), images_json FROM tickets WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e';
PRAGMA integrity_check;
UPDATE tickets SET lane_id = 'in-development', updated_at = '<now>' WHERE id = '47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e' AND lane_id = '85cbe823-60ff-4ab2-9268-6e025800da00';  -- Design → In Development
SELECT lane_id FROM tickets WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e';
PRAGMA integrity_check;
```

### #298 In Development (session 53078391)
```sql
-- isolated test-app DB copy (bun run test-app), never the live DB
.tables
SELECT name FROM pragma_table_info('board_preferences');
SELECT name FROM pragma_table_info('user_settings');
SELECT key, substr(value,1,80) FROM user_settings;
SELECT json_extract(value,'$."<board>".hiddenFilterControls'), json_extract(value,'$."<board>".knownFilterControls') FROM user_settings WHERE key='board_preferences';  -- before ([], null) and after re-show (["mine"]→ after hide, known = all ids)
SELECT json_type(value,'$."<test-board>"') FROM user_settings WHERE key='board_preferences';  -- no saved prefs
-- live DB
SELECT id, lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=298;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e' AND lane_id='in-development';  -- In Development → Merge Request Review
SELECT lane_id FROM tickets WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e';
PRAGMA integrity_check;
```

### #298 Merge Request Review (session 041802fd)
```sql
-- live DB
SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=298;  -- ownership check, at start and before merge
PRAGMA table_info(tickets);
SELECT pull_request_url FROM tickets WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/333', updated_at='<now>' WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e';
PRAGMA integrity_check;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='47aec0aa-1ff4-4f1d-a0b8-eac10e1c497e';  -- post-merge: Merge Request Review → In Dev Env
```
### #299 Idea (session 4ed15623)
```sql
SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=299;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t299-desc.md') AS TEXT), branch_name='t299-escape-quotes-in', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t299', lane_id='prd', updated_at='<now>' WHERE id='80fbe4d7-d11a-407f-9bdc-3cd4b70e1547' AND lane_id='idea';  -- Idea → Product Requirements Document
SELECT lane_id, branch_name, worktree_path, typeof(description) FROM tickets WHERE id='80fbe4d7-d11a-407f-9bdc-3cd4b70e1547';
PRAGMA integrity_check;
```

### #299 — Product Requirements Document (session e52719b1)
- `SELECT lane_id, move_to_lane_id, branch, worktree_path, substr(description,1,100) FROM tickets WHERE id='80fbe4d7-d11a-407f-9bdc-3cd4b70e1547';` (failed: no such column `branch`, no effect) · `.schema tickets` · `.tables`
- `SELECT number, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND external_links_json LIKE '%prd%' ORDER BY number DESC LIMIT 2;`
- `SELECT lane_id, move_to_lane_id, external_links_json FROM tickets WHERE id='80fbe4d7-d11a-407f-9bdc-3cd4b70e1547';`
- `SELECT number, external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (297,296);`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id='in-development';`
- `SELECT description FROM tickets WHERE id='80fbe4d7-d11a-407f-9bdc-3cd4b70e1547';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `BEGIN; UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), move_to_lane_id='in-development', updated_at='<now>' WHERE id='80fbe4d7-d11a-407f-9bdc-3cd4b70e1547' AND lane_id='prd'; UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='80fbe4d7-d11a-407f-9bdc-3cd4b70e1547' AND lane_id='prd'; COMMIT;`
- `PRAGMA integrity_check;` · `SELECT lane_id, move_to_lane_id, typeof(description), length(description) FROM tickets WHERE id='80fbe4d7-d11a-407f-9bdc-3cd4b70e1547';`
- Moved prd (Product Requirements Document) → in-development (In Development)

### #299 — In Development (session 141668e2)
- `SELECT id, lane_id, title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=299;`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-pr', pull_request_url='<pr-url>', updated_at='<now>' WHERE id='80fbe4d7-d11a-407f-9bdc-3cd4b70e1547' AND lane_id='in-development';`
- `PRAGMA integrity_check;` · `SELECT lane_id, pull_request_url FROM tickets WHERE id='80fbe4d7-d11a-407f-9bdc-3cd4b70e1547';`
- Moved in-development (In Development) → in-pr (Merge Request Review)

### #299 — Merge Request Review (session 94d29cbd)
- `SELECT agent_run_json, github_pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=299;` (failed: no such column `github_pr_url`, no effect)
- `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=299;` · `PRAGMA table_info(tickets);`
- `SELECT pull_request_url, lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=299;`
- `SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=299;` (pre-merge ownership recheck)
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `bun run test-app --ticket 80fbe4d7-d11a-407f-9bdc-3cd4b70e1547` — isolated `.backup` copy, read-only checks
- `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='80fbe4d7-d11a-407f-9bdc-3cd4b70e1547' AND lane_id='in-pr';`, `PRAGMA integrity_check;`
- Moved in-pr (Merge Request Review) → in-dev (In Dev Env)

### #300 — Merge Request Review (session 914053c9)
- `SELECT agent_run_json, pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=300;` (failed: no such column `pr_url`, no effect)
- `SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=300;` · `PRAGMA table_info(tickets);`
- `SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT id, pull_request_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=300;` (PR link already set)
- `bun run test-app --ticket 38fee721-8040-432e-80f3-3b9e5fa44937` — isolated `.backup` copy only:
	- `SELECT id FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND name='Design';`
	- `SELECT instr(lanes_json,'Design-t300') FROM workflows WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND name='Development Workflow';` (before/after lane rename)
	- `SELECT id, store_entry_id FROM workflows WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND name='Development Workflow';`
	- `UPDATE tickets SET agent_run_json=NULL WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';` (copy only, to unblock workflow switching)
- `SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=300;` (pre-merge ownership recheck)
- `.backup '<scratchpad>/db-backup.sqlite'`, `UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='38fee721-8040-432e-80f3-3b9e5fa44937' AND lane_id='in-pr';`, `PRAGMA integrity_check;`
- Moved in-pr (Merge Request Review) → in-dev (In Dev Env)

### #301 — Idea (session 3b88d044)
- `SELECT * FROM tickets WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;` · `.schema tickets`
- `SELECT number, lane_id, substr(description,1,2500) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND length(description)>300 ORDER BY created_at DESC LIMIT 1;` (format sample)
- `SELECT number, substr(description,1,1500) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' ORDER BY updated_at DESC LIMIT 1;` (no rows)
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/t301-desc.md') AS TEXT), branch_name='t301-running-a-lane', worktree_path='<repo>/.worktrees/t301', updated_at='<now>' WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27' AND lane_id='idea';`
- `PRAGMA integrity_check;` · `SELECT lane_id, length(description), typeof(description) FROM tickets WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27';`
- `UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27' AND lane_id='idea';` · `PRAGMA integrity_check;`
- Moved idea (Idea) → prd (Product Requirements Document)

### #301 — Product Requirements Document (session d98c66ae)
- `.schema tickets` · `.tables` · `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT number, checklist_json, images_json, external_links_json, substr(description,-900) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND description LIKE '%docs/prd/%' ORDER BY number DESC LIMIT 2;` (format sample)
- `SELECT lane_id, move_to_lane_id, move_on_complete, full_auto, branch_name, worktree_path, checklist_json, next_lane_rules_json FROM tickets WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27';`
- `SELECT description FROM tickets WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27';`
- `SELECT count(*) FROM (SELECT 1 AS n) WHERE n IN ();` (`:memory:` only, empty `IN ()` check)
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27' AND lane_id='prd';`
- `PRAGMA integrity_check;` · `SELECT lane_id, move_to_lane_id, length(description), typeof(description) FROM tickets WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27';`
- `UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27' AND lane_id='prd';` · `PRAGMA integrity_check;`
- Moved prd (Product Requirements Document) → 85cbe823-60ff-4ab2-9268-6e025800da00 (Design)

### #301 — Design (session 8e8f808d)
- `SELECT lane_id, move_to_lane_id, images_json, checklist_json, next_lane_rules_json FROM tickets WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;` · `.schema swim_lanes`
- `SELECT number, images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%Design 1%' ORDER BY number DESC LIMIT 2;` (attachment path pattern)
- `SELECT next_lane_rules_json FROM swim_lanes WHERE id='85cbe823-60ff-4ab2-9268-6e025800da00' AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';` (none)
- `SELECT next_lane_id, closes_ticket, full_auto FROM swim_lanes WHERE id='85cbe823-60ff-4ab2-9268-6e025800da00' AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';` · `SELECT lane_id, move_to_lane_id, images_json FROM tickets WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET images_json=CAST(readfile('<scratchpad>/images.json') AS TEXT), move_to_lane_id=NULL, updated_at='<now>' WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' AND (images_json IS NULL OR images_json IN ('','[]'));` -- Design 1; move_to_lane_id pointed at Design itself, cleared so the lane default applies
- `SELECT changes();` · `PRAGMA integrity_check;` · `SELECT lane_id, move_to_lane_id, typeof(images_json), images_json FROM tickets WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27';`
- `UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';` · `SELECT changes();` · `PRAGMA integrity_check;` · `SELECT lane_id FROM tickets WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27';`
- Moved 85cbe823… (Design) → in-development (In Development)

### #301 — In Development (session 17732f42)
- Isolated test-app DB copy only: `.tables` · `.schema agents|swim_lanes|user_settings` · `SELECT path,kind FROM user_paths;` · `SELECT path FROM projects;` · `SELECT key, substr(value,1,150) FROM user_settings;` · `SELECT path FROM projects WHERE path LIKE '%test-board%';`
- `SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;`
- `SELECT lane_id, move_to_lane_id, move_on_complete, full_auto, next_lane_rules_json, checklist_json, pull_request_url FROM tickets WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27';`
- `SELECT next_lane_id, next_lane_rules_json FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id='in-development';`
- `.backup '<scratchpad>/db-backup.sqlite'`
- `UPDATE tickets SET lane_id='in-pr', pull_request_url='<pr url>', updated_at='<now>' WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27' AND lane_id='in-development';` · `SELECT changes();` · `PRAGMA integrity_check;` · `SELECT lane_id, pull_request_url FROM tickets WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27';`
- Moved in-development (In Development) → in-pr (Merge Request Review)

## 2026-12-26 — ticket #301 Merge Request Review (session ec6f74f4)
```sql
SELECT id,lane_id,agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=301;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT name FROM pragma_table_info('tickets') WHERE name LIKE '%pr%' OR name LIKE '%pull%' OR name LIKE '%url%';
SELECT pull_request_url,pull_request_state,branch_name,worktree_path,full_auto,move_on_complete FROM tickets WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27';
-- isolated test-app copy only
SELECT project_path,id,name,position FROM swim_lanes WHERE project_path LIKE '%test-board%';
SELECT count(*) FROM tickets WHERE project_path LIKE '%test-board%';
SELECT number,lane_id,agent_run_json FROM tickets WHERE project_path LIKE '%test-board';
UPDATE tickets SET lane_id='prd' WHERE project_path LIKE '%test-board';
UPDATE tickets SET lane_id='idea' WHERE project_path LIKE '%test-board';
-- live DB, before and after merge
SELECT lane_id,json_extract(agent_run_json,'$.sessionId') FROM tickets WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', updated_at='<merge time>' WHERE id='e609d1d0-4595-4a41-9e28-197244bccf27' AND lane_id='in-pr';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #303 (Idea agent, session eef6c846)
```sql
SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=303;
SELECT id,name,position FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.schema tickets
.schema swim_lanes
SELECT agent_prompt, agent_file_path, output_target, orchestrator_prompt, orchestrator_file_path, next_lane_id, auto_run_json, waits_for_pull_request_merge FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id='in-dev';
SELECT agent_prompt, agent_file_path, next_lane_id FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id='idea';
SELECT number, substr(description,1,1500), labels_json, checklist_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id IN ('prd','b7f35555-ec12-4ded-8094-3a24b30a8510') AND description<>'' ORDER BY updated_at DESC LIMIT 1;
SELECT number, description FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' AND description<>'' ORDER BY updated_at DESC LIMIT 1;
SELECT number, lane_id, description FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND description LIKE '%## Open questions%' ORDER BY updated_at DESC LIMIT 1;
SELECT labels_json, count(*) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND labels_json NOT IN ('','[]') GROUP BY 1 ORDER BY 2 DESC LIMIT 8;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t303-description.md') AS TEXT), labels_json='["feature","auto-run"]', updated_at='<now>' WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584' AND lane_id='idea';
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584' AND lane_id='idea';
SELECT lane_id, typeof(description), length(description), labels_json, branch_name, worktree_path FROM tickets WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #303 (PRD agent, session 83e366fc)
```sql
.schema tickets
SELECT id,name,position FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number,version,lane_id,pull_request_url,branch_name FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id IN ('in-dev','in-production') ORDER BY number DESC LIMIT 6;
SELECT number,branch_name,pull_request_url,pull_request_state,version FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='in-dev';
SELECT description FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=301;
SELECT description FROM tickets WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/after.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584' AND lane_id='prd';
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584' AND lane_id='prd';
SELECT lane_id,move_to_lane_id,typeof(description),length(description),branch_name,worktree_path FROM tickets WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #303 (Design agent, session 44bb110f)
```sql
.schema tickets
.tables
SELECT id,name,position FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT lane_id,move_to_lane_id,images_json,checklist_json,next_lane_rules_json,length(description) FROM tickets WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584';
SELECT next_lane_id,closes_ticket,full_auto,next_lane_rules_json FROM swim_lanes WHERE id='85cbe823-60ff-4ab2-9268-6e025800da00' AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
SELECT number,images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%Design 1%' ORDER BY number DESC LIMIT 2;
SELECT number,title,pull_request_url,branch_name FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='in-dev';
.backup '<scratchpad>/db-backup.sqlite'
-- Attach Design 1; move_to_lane_id pointed at Design itself, cleared so the lane default applies
UPDATE tickets SET images_json=CAST(readfile('<scratchpad>/images.json') AS TEXT), move_to_lane_id=NULL, description=replace(description,'- Next lane after PRD: Design (Next Lane rule 1: lane Release action and dialog are UI).','- Design done: "Design 1" attached; spec in the PRD''s Design section. Next lane: In Development.'), updated_at='<now>' WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' AND (images_json IS NULL OR images_json IN ('','[]'));
SELECT changes();
SELECT lane_id,move_to_lane_id,typeof(images_json),images_json,instr(description,'Design done') FROM tickets WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584';
PRAGMA integrity_check;
-- Move Design → In Development
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';
SELECT changes();
SELECT lane_id FROM tickets WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #303 (In Development agent, session b2c775f0)
App queries added (`electron/storage/stateRepository.ts`, `moveReleasedTickets`, one transaction, rolls back unless every UPDATE changes 1 row):
```sql
UPDATE tickets SET version = ?, lane_id = ?, updated_at = ? WHERE id = ? AND project_path = ? AND lane_id = ?;
SELECT * FROM tickets WHERE id = ?;
```
Live DB, read-only, to test the Check against the real lane:
```sql
SELECT id, number, title, description, lane_id AS laneId, branch_name AS branchName, pull_request_url AS pullRequestUrl FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='in-dev';
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
SELECT '#'||number||' '||replace(substr(description, instr(lower(description),'## open questions')+17, 90),char(10),' / ') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='in-dev' AND number IN (300,295,293,292,269,263,262,251,247,246,244,242);
```
Isolated test DB (fresh, not a copy of the live one):
```sql
DELETE FROM user_paths WHERE kind='scan';
INSERT INTO user_paths (user_id,kind,path) SELECT id,'scan','<scratch>/projects' FROM users;
INSERT INTO projects (path,name,status,priority,notes,source,has_git,has_package_json,has_readme,last_scanned_at) VALUES (…);
INSERT INTO project_members SELECT '<project>', id, '<now>' FROM users;
INSERT INTO swim_lanes (id,project_path,name,agent_prompt,agent_file_path,position,closes_ticket) VALUES (…); -- 3 lanes
INSERT INTO tickets (id,project_path,lane_id,number,title,description,created_at,pull_request_url) VALUES (…); -- 10 tickets
SELECT lane_id,version,count(*),count(closed_at) FROM tickets GROUP BY 1,2; PRAGMA integrity_check;
```
Move In Development → Merge Request on the live DB:
```sql
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT lane_id,pull_request_url,branch_name,checklist_json FROM tickets WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', pull_request_url='<pr-url>', updated_at='<now>' WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584' AND lane_id='in-development';
SELECT changes();
SELECT lane_id,pull_request_url FROM tickets WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #302 Idea lane (session 68f05e04)
```sql
.schema tickets
SELECT * FROM tickets WHERE id='e82d21e9-7c0c-4fb6-a282-c4b21cdfcf2c';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, substr(description,1,1500) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id IN ('prd','b7f35555-ec12-4ded-8094-3a24b30a8510') ORDER BY updated_at DESC LIMIT 1;
SELECT path FROM projects WHERE path LIKE '%ProjectTracker%';
SELECT number, lane_id, labels_json, substr(description,1,1800) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=301;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t302-description.md') AS TEXT), labels_json='["chore","branding"]', lane_id='prd', updated_at='2026-12-26T17:56:39.000Z' WHERE id='e82d21e9-7c0c-4fb6-a282-c4b21cdfcf2c' AND lane_id='idea';
PRAGMA integrity_check;
SELECT lane_id, branch_name, worktree_path, labels_json, length(description) FROM tickets WHERE id='e82d21e9-7c0c-4fb6-a282-c4b21cdfcf2c';
```

## 2026-12-26 — ticket #302 Product Requirements Document (session 2e216c96)
```sql
.schema tickets
SELECT id,lane_id,title,move_to_lane_id,updated_at FROM tickets WHERE id='e82d21e9-7c0c-4fb6-a282-c4b21cdfcf2c';
SELECT id,name,position FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.tables
SELECT count(*) FROM tickets WHERE images_json LIKE '%Application Support%';
SELECT count(*) FROM tickets WHERE images_json IS NOT NULL;
SELECT count(*) FROM tickets WHERE description LIKE '%Application Support/Project Tracker%';
-- every table and column, counting old folder / DB file / app name / env var references
SELECT name FROM sqlite_master WHERE type='table';
PRAGMA table_info(<table>);
SELECT sum(cast(<column> AS text) LIKE '<pattern>') FROM <table>;
SELECT images_json,worktree_path,branch_name,full_auto,length(description) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=301;
SELECT substr(description,-1500) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=301;
SELECT images_json,worktree_path,branch_name,full_auto,move_on_complete,checklist_json,length(description) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=302;
SELECT images_json FROM tickets WHERE images_json IS NOT NULL LIMIT 2;
SELECT count(*) FROM user_settings WHERE cast(value AS text) LIKE '%Project Tracker%';
SELECT <prompt column> FROM <swim_lanes|workflows|lane_store|workflow_store> WHERE <prompt column> IS NOT NULL;
SELECT key,length(value) FROM user_settings;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/t302-prd-section.md') AS TEXT), images_json=json_array('<userData>/attachments/<ticket id>/<uuid>/t302-rename-to-project999.md'), move_to_lane_id='in-development', updated_at='<now>' WHERE id='e82d21e9-7c0c-4fb6-a282-c4b21cdfcf2c' AND lane_id='prd' AND images_json IS NULL;
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='e82d21e9-7c0c-4fb6-a282-c4b21cdfcf2c' AND lane_id='prd';
PRAGMA integrity_check;
SELECT lane_id,move_to_lane_id,branch_name,worktree_path,images_json,length(description) FROM tickets WHERE id='e82d21e9-7c0c-4fb6-a282-c4b21cdfcf2c';
```

## 2026-12-26 — ticket #302 In Development (session 3c9bff64)
```sql
SELECT number,id FROM tickets WHERE images_json IS NOT NULL AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY number DESC LIMIT 3;
SELECT count(*) FROM tickets;
SELECT count(*) FROM tickets WHERE images_json LIKE '%Project Tracker/attachments/%';
SELECT DISTINCT kind FROM user_paths;
.backup '<scratchpad>/home/Library/Application Support/Project Tracker/project-tracker.sqlite'
-- on the throwaway copy only
UPDATE tickets SET images_json=replace(images_json,'<real userData>/attachments/','<throwaway userData>/attachments/') WHERE images_json IS NOT NULL;
DELETE FROM user_paths WHERE kind='scan';
INSERT INTO user_paths (user_id,kind,path) SELECT id,'scan','<throwaway projects>' FROM users;
UPDATE tickets SET title='WAL ONLY ROW' WHERE id='e82d21e9-7c0c-4fb6-a282-c4b21cdfcf2c';
UPDATE tickets SET title='x' WHERE number=302; -- refused: read-only database
SELECT count(*), sum(images_json LIKE '%Project999/attachments/%'), sum(images_json LIKE '%Project Tracker/attachments/%') FROM tickets;
SELECT count(*) FROM projects;
SELECT group_concat(path) FROM user_paths WHERE kind='scan';
-- app: one-time migration (electron/userDataMigration.ts), old database opened read-only
PRAGMA busy_timeout = 5000;
VACUUM INTO '<userData>/project999.sqlite.partial';
PRAGMA integrity_check;
SELECT count(*) AS total FROM tickets;
-- live board: hand the ticket on
SELECT lane_id,move_to_lane_id,pull_request_url,checklist_json,move_on_complete,full_auto FROM tickets WHERE id='e82d21e9-7c0c-4fb6-a282-c4b21cdfcf2c';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/dev-notes.md') AS TEXT), lane_id='in-pr', updated_at='<now>' WHERE id='e82d21e9-7c0c-4fb6-a282-c4b21cdfcf2c' AND lane_id='in-development';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #302 Merge Request Review (session 62ea479d)
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE id='e82d21e9-7c0c-4fb6-a282-c4b21cdfcf2c';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/338', updated_at='<now>' WHERE id='e82d21e9-7c0c-4fb6-a282-c4b21cdfcf2c';
SELECT pull_request_url,lane_id FROM tickets WHERE id='e82d21e9-7c0c-4fb6-a282-c4b21cdfcf2c';
PRAGMA integrity_check;
PRAGMA table_info(swim_lanes);
SELECT count(*) FROM <swim_lanes|projects> WHERE <prompt column> LIKE '%project-tracker.sqlite%';
-- app: on every open (electron/storage/stateRepository.ts)
UPDATE tickets SET images_json = replace(images_json, <old attachments prefix>, <new attachments prefix>) WHERE instr(images_json, <old attachments prefix>) > 0;
-- throwaway copy only
.backup '<scratchpad>/home/Library/Application Support/Project Tracker/project-tracker.sqlite'
UPDATE tickets SET images_json=replace(images_json,'<real userData>/attachments/','<throwaway userData>/attachments/') WHERE images_json IS NOT NULL;
DELETE FROM user_paths WHERE kind='scan';
INSERT INTO user_paths(user_id,kind,path) SELECT id,'scan','<scratchpad>/projects' FROM users;
SELECT count(*), sum(images_json LIKE '%Project999/attachments/%') FROM tickets;
SELECT j.value FROM tickets, json_each(images_json) j WHERE j.value LIKE '%.png' LIMIT 1;
UPDATE tickets SET title='x' WHERE number=302; -- refused: read-only database
-- live board: after merge
SELECT agent_run_json FROM tickets WHERE id='e82d21e9-7c0c-4fb6-a282-c4b21cdfcf2c';
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='e82d21e9-7c0c-4fb6-a282-c4b21cdfcf2c' AND lane_id='in-pr';
```

## 2026-12-26 — ticket #303 Merge Request Review (session 5e4546b8)
```sql
SELECT lane_id, agent_run_json, updated_at FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=303;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT id, closes_ticket FROM swim_lanes WHERE project_path LIKE '%ProjectTracker/electron-app' AND id LIKE 'in-%';
SELECT * FROM project_paths WHERE path LIKE '%ProjectTracker/electron-app';
SELECT * FROM project_members WHERE project_path LIKE '%ProjectTracker/electron-app';
SELECT number,pull_request_url,branch_name FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='in-dev';
SELECT pull_request_url,lane_id FROM tickets WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584';
-- throwaway copy only: a release board with 4 tickets, every other project removed
.backup '<scratch>/userdata/project999.sqlite'
INSERT INTO projects(path,name,...) SELECT '<scratch>/projects/release-board','release-board',... FROM projects WHERE path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
INSERT INTO swim_lanes(project_path,...) SELECT '<scratch>/projects/release-board',... FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
UPDATE swim_lanes SET agent_prompt='',orchestrator_prompt='',full_auto=0 WHERE project_path='<scratch>/projects/release-board';
DELETE FROM projects WHERE path<>'<scratch>/projects/release-board';
INSERT INTO project_members SELECT '<scratch>/projects/release-board',id,'2026-01-01' FROM users;
INSERT INTO tickets(id,project_path,lane_id,number,title,description,created_at,updated_at,pull_request_url) VALUES('t<N>','<scratch>/projects/release-board','in-dev',<N>,...);
SELECT id,lane_id,version,closed_at IS NOT NULL FROM tickets;
-- live board: after merge
SELECT agent_run_json FROM tickets WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='0783a5ff-c8f0-40dc-9b0a-3c13151a5584' AND lane_id='in-pr';
PRAGMA integrity_check;
```

## Ticket #304 — Idea agent (2026-12-26)

```sql
PRAGMA table_info(tickets);
SELECT * FROM tickets WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = CAST(readfile('<scratchpad>/t304-desc.md') AS TEXT), lane_id = 'prd', updated_at = '2026-12-26T18:56:51.000Z' WHERE id = '1ceade28-ba81-4cb4-bc20-04e87e03b908';
PRAGMA integrity_check;
SELECT lane_id, branch_name, worktree_path, typeof(description), length(description) FROM tickets WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908';
```

## 2026-12-26 — ticket #304 Product Requirements Document (session 0a24270e)
```sql
SELECT lane_id, move_to_lane_id, branch_name, worktree_path, full_auto, images_json FROM tickets WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT description FROM tickets WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908';
SELECT number, substr(description,-500) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND description LIKE '%docs/prd/%' ORDER BY number DESC LIMIT 2;
SELECT number, images_json FROM tickets WHERE project_path LIKE '%ProjectTracker/electron-app' AND number IN (303,302,254);
SELECT length(lead_orchestrator_prompt) FROM projects WHERE path LIKE '%ProjectTracker/electron-app';
SELECT lead_orchestrator_prompt FROM projects WHERE path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
.backup '<scratchpad>/db-backup.sqlite'
BEGIN IMMEDIATE;
UPDATE tickets SET description = description || CAST(readfile('<scratchpad>/t304-prd-section.md') AS TEXT), images_json = json_insert(images_json, '$[#]', '<attachments>/1ceade28-ba81-4cb4-bc20-04e87e03b908/<uuid>/t304-lead-orchestrator-panel-settings.md'), move_to_lane_id = '85cbe823-60ff-4ab2-9268-6e025800da00', updated_at = '<now>' WHERE id = '1ceade28-ba81-4cb4-bc20-04e87e03b908' AND lane_id = 'prd';
COMMIT;
PRAGMA integrity_check;
SELECT lane_id, move_to_lane_id, typeof(description), substr(description,-420), images_json FROM tickets WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908';
UPDATE tickets SET lane_id = '85cbe823-60ff-4ab2-9268-6e025800da00', updated_at = '<now>' WHERE id = '1ceade28-ba81-4cb4-bc20-04e87e03b908' AND lane_id = 'prd';
SELECT lane_id FROM tickets WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908';
```

## 2026-12-26 — ticket #304 Design (session 407c7aad)
```sql
SELECT lane_id, move_to_lane_id, full_auto, images_json FROM tickets WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908';
SELECT id,name,position FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (301,303,305);
SELECT next_lane_id,full_auto,next_lane_rules_json FROM swim_lanes WHERE id='85cbe823-60ff-4ab2-9268-6e025800da00' AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
SELECT substr(description,-420), checklist_json, updated_at FROM tickets WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908';
.backup '<scratchpad>/db-backup.sqlite'
-- Attach Design 1; move_to_lane_id pointed at Design itself, cleared so the lane default applies
UPDATE tickets SET images_json=json_insert(images_json,'$[#]','<attachments>/1ceade28-ba81-4cb4-bc20-04e87e03b908/<uuid>/Design 1.png'), move_to_lane_id=NULL, description=replace(description,'- Next lane: Design (UI), then In Development on the same branch and worktree.','- Design done: "Design 1" attached; spec in the PRD''s Design section. Next lane: In Development, same branch and worktree.'), updated_at='<now>' WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';
SELECT changes();
SELECT lane_id,move_to_lane_id,typeof(images_json),images_json,instr(description,'Design done') FROM tickets WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908';
PRAGMA integrity_check;
-- Move Design → In Development
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';
SELECT changes();
SELECT lane_id FROM tickets WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #304 In Development (session c11ddc68)
App code (new):
```sql
ALTER TABLE projects ADD COLUMN lead_orchestrator_file_path TEXT NOT NULL DEFAULT '';
ALTER TABLE projects ADD COLUMN lead_orchestrator_poll_minutes INTEGER NOT NULL DEFAULT 2;
ALTER TABLE projects ADD COLUMN lead_orchestrator_poll_active INTEGER NOT NULL DEFAULT 1;
ALTER TABLE projects ADD COLUMN lead_orchestrator_agent_id TEXT;
ALTER TABLE projects ADD COLUMN lead_orchestrator_model TEXT NOT NULL DEFAULT '';
-- updateLeadOrchestratorSettings: only the patched columns are listed
UPDATE projects SET lead_orchestrator_file_path = ?, lead_orchestrator_poll_minutes = ?, lead_orchestrator_poll_active = ?, lead_orchestrator_agent_id = ?, lead_orchestrator_model = ? WHERE path = ?;
-- readBoards
SELECT path, lead_orchestrator_file_path, lead_orchestrator_poll_minutes, lead_orchestrator_poll_active, lead_orchestrator_agent_id, lead_orchestrator_model FROM projects WHERE path IN (SELECT project_path FROM project_members WHERE user_id = ?);
```
Test (older database): `ALTER TABLE projects DROP COLUMN lead_orchestrator_<file_path|poll_minutes|poll_active|agent_id|model>;`

Ticket move:
```sql
SELECT id, lane_id, move_to_lane_id, move_on_complete, pull_request_url FROM tickets WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908';
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908' AND lane_id='in-development';
SELECT changes();
PRAGMA integrity_check;
SELECT lane_id FROM tickets WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908';
```

## 2026-12-26 — ticket #304 Merge Request Review (session 07146cc6)
```sql
SELECT agent_run_json, lane_id FROM tickets WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908';
PRAGMA table_info(tickets);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/341', updated_at='<now>' WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908';
SELECT changes();
PRAGMA integrity_check;
SELECT lane_id, pull_request_url, json_extract(agent_run_json,'$.sessionId') FROM tickets WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908';
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
-- Ownership check before the merge
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt'), lane_id FROM tickets WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908';
-- After the merge
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908' AND lane_id='in-pr';
SELECT changes();
PRAGMA integrity_check;
SELECT lane_id FROM tickets WHERE id='1ceade28-ba81-4cb4-bc20-04e87e03b908';
```
Isolated app copy (test run, read-only):
```sql
SELECT path, lead_orchestrator_file_path, lead_orchestrator_poll_minutes, lead_orchestrator_poll_active, lead_orchestrator_agent_id, lead_orchestrator_model FROM projects WHERE lead_orchestrator_agent_id IS NOT NULL;
SELECT count(*) FROM projects WHERE lead_orchestrator_poll_minutes=2;
SELECT path, lead_orchestrator_file_path FROM projects WHERE path LIKE '%test-board%';
SELECT * FROM user_paths WHERE kind='scan';
SELECT count(*) FROM swim_lanes WHERE project_path LIKE '%test-board';
```

## 2026-12-26 — ticket #305 Idea (session d4c1a33b)
```sql
SELECT * FROM tickets WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411';
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, labels_json, substr(description,1,600) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id IN ('prd','in-production') AND title LIKE 'BUG%' ORDER BY updated_at DESC LIMIT 2;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t305-description.md') AS TEXT), labels_json='["bug","orchestrator","settings"]', updated_at='<now>' WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411';
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411' AND lane_id='idea';
SELECT lane_id, labels_json, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #305 PRD (session b3bbcf4f)
```sql
PRAGMA table_info(tickets);
SELECT * FROM tickets WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number,lane_id,substr(description,max(1,instr(description,'PRD')-150),400) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number BETWEEN 298 AND 304 AND description LIKE '%PRD%';
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/new.md') AS TEXT), updated_at='<now>' WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411';
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411' AND lane_id='prd';
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411' AND lane_id='prd';
SELECT lane_id,move_to_lane_id,typeof(description),length(description),branch_name,worktree_path FROM tickets WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #305 Design (session 8977bbab)
```sql
PRAGMA table_info(swim_lanes);
PRAGMA table_info(tickets);
SELECT * FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT id,lane_id,title,labels_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=305;
SELECT position,id,name,next_lane_id,full_auto,substr(next_lane_rules_json,1,700) FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT id,lane_id,move_to_lane_id,move_on_complete,move_rules,move_rules_passed_lane_id,ready_lane_id,next_lane_rules_json,full_auto,labels_json,checklist_json,images_json,updated_at FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=305;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';
PRAGMA integrity_check;
SELECT lane_id,updated_at FROM tickets WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411';
```

## 2026-12-26 — ticket #305 In Development (session 85408d74)
```sql
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT lane_id,move_on_complete,move_to_lane_id,branch_name,worktree_path,length(checklist_json) FROM tickets WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411' AND lane_id='in-development';
PRAGMA integrity_check;
SELECT lane_id,updated_at FROM tickets WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411';
-- isolated test-app copy only
SELECT name FROM sqlite_master WHERE sql LIKE '%lead_orch%';
```

## 2026-12-26 — ticket #305 Merge Request Review (session 2c46a99c)
```sql
SELECT id,lane_id,agent_run_json FROM tickets WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
PRAGMA table_info(tickets);
SELECT pull_request_url,pull_request_state,move_on_complete,checklist_json FROM tickets WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/340', updated_at='<now>' WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411';
SELECT lane_id,pull_request_url FROM tickets WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411';
SELECT agent_run_json FROM tickets WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411';
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='15e44d1e-968d-45bd-92ee-249325e3a411' AND lane_id='in-pr';
PRAGMA integrity_check;
-- isolated test-app copy only
SELECT name,sql FROM sqlite_master WHERE sql LIKE '%lead_orch%';
```

## 2026-12-26 — ticket #307 Idea (session f548ab90)
```sql
-- old DB (~/Library/Application Support/Project Tracker/project-tracker.sqlite), returned no row
SELECT * FROM tickets WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
PRAGMA table_info(tickets);
-- Project999 DB
SELECT project_path,number,lane_id,title,description,branch_name,worktree_path,labels_json,checklist_json FROM tickets WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb';
SELECT number,lane_id,labels_json,checklist_json,substr(description,1,900) d FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id IN ('prd','b7f35555-ec12-4ded-8094-3a24b30a8510') AND description<>'' ORDER BY updated_at DESC LIMIT 2;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t307-desc.md') AS TEXT), labels_json='["bug","release"]', updated_at='<now>' WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb' AND lane_id='idea';
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb' AND lane_id='idea';
SELECT lane_id,labels_json,length(description),typeof(description),branch_name,worktree_path FROM tickets WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #307 PRD (session 5bd975a0)
```sql
-- Project999 DB
.schema tickets
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT lane_id,move_to_lane_id,length(description) FROM tickets WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb';
SELECT images_json,branch_name,worktree_path,move_to_lane_id,move_on_complete,checklist_json,next_lane_rules_json FROM tickets WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb';
SELECT images_json,worktree_path,lane_id,substr(description,1,2500) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=305;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description||CAST(readfile('<scratchpad>/t307-prd-append.md') AS TEXT), move_to_lane_id='in-development', updated_at='<now>' WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb' AND lane_id='prd';
SELECT lane_id,move_to_lane_id,length(description),typeof(description) FROM tickets WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb';
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb' AND lane_id='prd';
SELECT lane_id,branch_name,worktree_path FROM tickets WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb';
```

## 2026-12-26 — ticket #307 In Development (session 19d0f91f)
```sql
-- Project999 DB
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT lane_id,move_to_lane_id,move_on_complete,branch_name,worktree_path,checklist_json FROM tickets WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at='<now>' WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb' AND lane_id='in-development';
SELECT lane_id,move_to_lane_id FROM tickets WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #307 Merge Request Review (session fd2f48cb)
```sql
-- both DBs, read-only
SELECT id,lane_id,updated_at,agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=307;
SELECT max(updated_at) FROM tickets;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
-- Project999 DB
SELECT group_concat(name) FROM pragma_table_info('tickets');
SELECT id,name,next_lane_id,full_auto,next_lane_rules_json,substr(agent_prompt,1,1500) FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id IN ('in-pr','in-dev','383018b4-53a8-4cf2-9de1-d4fe7e094017','34cd791f-316b-41d6-973d-a59f26f7cb99');
SELECT pull_request_url,pull_request_state,move_to_lane_id,move_on_complete,full_auto,checklist_json,move_rules FROM tickets WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb';
SELECT number,lane_id,title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (311,312,313);
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA busy_timeout=5000;
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/346', updated_at='<now>' WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb';
SELECT pull_request_url,lane_id FROM tickets WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb';
SELECT agent_run_json FROM tickets WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb';
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb' AND lane_id='in-pr';
SELECT lane_id,move_to_lane_id FROM tickets WHERE id='7831d02c-ce58-439b-8fbe-b9e21c5722eb';
## 2026-12-26T20:29:55.000Z — ticket #306 (Idea agent, session b14014ca)
```sql
-- ~/Library/Application Support/Project Tracker/project-tracker.sqlite (ticket not there)
SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=306;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.schema tickets
SELECT id,project_path,lane_id,number,title,description,branch_name,worktree_path,labels_json,checklist_json,full_auto,next_lane_rules_json FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
-- each ~/Library/Application Support/Project*/*.sqlite
SELECT lane_id,number,title FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
-- ~/Library/Application Support/Project999/project999.sqlite
SELECT id,project_path,lane_id,title,description,branch_name,worktree_path,labels_json,checklist_json,full_auto FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, substr(description,1,600) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' ORDER BY updated_at DESC LIMIT 1;
SELECT number, labels_json, substr(description,1,900) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id NOT IN ('idea','backlog') AND length(description)>200 ORDER BY updated_at DESC LIMIT 1;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('docs/tickets/t306-release-button-progress-bar.md') AS TEXT), labels_json='["ui","release"]', updated_at='2026-12-26T20:29:55.000Z' WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
UPDATE tickets SET lane_id='prd', updated_at='2026-12-26T20:29:55.000Z' WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
PRAGMA integrity_check;
SELECT lane_id, labels_json, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
```

## 2026-12-26T20:31:35.000Z — ticket #306 (PRD agent, session 7a3d93fb)
```sql
-- ~/Library/Application Support/Project999/project999.sqlite
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT lane_id,number,title,branch_name,worktree_path,move_to_lane_id,move_on_complete,checklist_json,full_auto,length(description) FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
SELECT name FROM pragma_table_info('tickets');
SELECT number,lane_id,external_links_json,substr(images_json,1,200) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND (description LIKE '%PRD%' OR external_links_json LIKE '%.md%') ORDER BY number DESC LIMIT 8;
SELECT name FROM sqlite_master WHERE type='table';
SELECT move_to_lane_id,external_links_json,images_json,agent_run_json,next_lane_rules_json FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
SELECT id FROM tickets WHERE number=302 AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), images_json=json_array('<attachments>/efe0c80c-8205-4625-8918-e1d52852376e/600f7d73-14bc-4f23-bd6c-e3eddcf70b39/t306-release-button-progress-bar.md'), updated_at='2026-12-26T20:31:35.000Z' WHERE id='efe0c80c-8205-4625-8918-e1d52852376e' AND lane_id='prd' AND coalesce(images_json,'') IN ('','[]');
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='efe0c80c-8205-4625-8918-e1d52852376e' AND lane_id='prd';
SELECT lane_id,move_to_lane_id,images_json,typeof(description),length(description) FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at='<now>' WHERE id='efe0c80c-8205-4625-8918-e1d52852376e' AND lane_id='prd';
SELECT lane_id,move_to_lane_id FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
PRAGMA integrity_check;
```

## 2026-12-26T20:38:36.000Z — ticket #306 (Design agent, session f9c1e40f)
```sql
-- ~/Library/Application Support/Project999/project999.sqlite
SELECT id,name,position,next_lane_id,full_auto,next_lane_rules_json FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT lane_id,move_to_lane_id,images_json,checklist_json,next_lane_rules_json,typeof(description),length(description) FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
SELECT number,images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%Design 1%' ORDER BY number DESC LIMIT 2;
SELECT description FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(images_json,'$[#]','<attachments>/efe0c80c-8205-4625-8918-e1d52852376e/4d8aba79-14de-4fdd-98f8-e42a88619f35/Design 1.png'), description=description||'<Design section>', updated_at='2026-12-26T20:38:36.000Z' WHERE id='efe0c80c-8205-4625-8918-e1d52852376e' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';
SELECT changes();
SELECT lane_id,move_to_lane_id,images_json,typeof(images_json),typeof(description),length(description) FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
PRAGMA integrity_check;
-- Move Design → In Development
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='efe0c80c-8205-4625-8918-e1d52852376e' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';
SELECT changes();
SELECT lane_id FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
PRAGMA integrity_check;
```

## 2026-12-26T21:53:14.000Z — ticket #306 (In Development agent, session 88c51d68)
```sql
-- ~/Library/Application Support/Project999/project999.sqlite
SELECT lane_id,move_to_lane_id,move_on_complete,json_array_length(checklist_json) FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
SELECT id,name,next_lane_id,full_auto FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
-- Move In Development → Merge Request Review
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at='2026-12-26T21:53:14.000Z' WHERE id='efe0c80c-8205-4625-8918-e1d52852376e' AND lane_id='in-development';
SELECT changes();
SELECT lane_id,move_to_lane_id FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
PRAGMA integrity_check;
```

## 2026-12-26T21:58:26.000Z — ticket #306 (Merge Request Review agent, session df3e87ca)
```sql
-- ~/Library/Application Support/Project999/project999.sqlite
SELECT id,lane_id,move_to_lane_id,agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=306;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
SELECT pull_request_url,pull_request_state,worktree_path,branch_name FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=306;
SELECT number,lane_id,title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (311,312,313);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/345', updated_at='2026-12-26T21:58:26.000Z' WHERE id='efe0c80c-8205-4625-8918-e1d52852376e' AND coalesce(pull_request_url,'')='';
SELECT changes();
SELECT lane_id,pull_request_url FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
PRAGMA integrity_check;
-- Ownership check before merge
SELECT lane_id, json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
-- After merge: Merge Request Review → Release (in-dev)
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='efe0c80c-8205-4625-8918-e1d52852376e' AND lane_id='in-pr';
SELECT changes();
SELECT lane_id,move_to_lane_id FROM tickets WHERE id='efe0c80c-8205-4625-8918-e1d52852376e';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #309 Idea (session aa03c37e)
```sql
-- legacy DB (Project Tracker/project-tracker.sqlite) — ticket not there; app migrated to Project999/project999.sqlite
SELECT * FROM tickets WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
PRAGMA table_info(tickets);
SELECT id,number,lane_id,title,description,branch_name FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=309;
SELECT id,project_path,number,lane_id,title,description,branch_name,worktree_path,labels_json,checklist_json FROM tickets WHERE id LIKE '6bca0877%' OR (number=309);
SELECT max(number), max(updated_at) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
-- Project999/project999.sqlite
SELECT id,number,lane_id,title,description,branch_name,worktree_path,labels_json,checklist_json FROM tickets WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333';
SELECT DISTINCT labels_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND labels_json LIKE '%bug%' LIMIT 3;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t309-desc.md') AS TEXT), labels_json='["bug","lane-store","workflows"]', lane_id='prd', updated_at='<now>' WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333' AND lane_id='idea';
SELECT lane_id,labels_json,typeof(description),length(description) FROM tickets WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #309 Product Requirements Document (session f8c35bca)
```sql
-- Project999/project999.sqlite
PRAGMA table_info(tickets);
SELECT lane_id,move_to_lane_id,attachments_json,checklist_json,move_on_complete,worktree_path,branch_name,updated_at FROM tickets WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333'; -- failed: no attachments_json column
SELECT number,lane_id,attachments_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number BETWEEN 303 AND 308; -- failed: same
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.tables
SELECT lane_id,move_to_lane_id,move_rules,move_on_complete,worktree_path,branch_name,checklist_json,images_json,updated_at FROM tickets WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333';
SELECT number,lane_id,move_to_lane_id,title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number>=285 ORDER BY number;
SELECT description FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=307;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || <heading> || CAST(readfile('docs/prd/t309-add-published-lane-while-agents-run.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333' AND lane_id='prd';
SELECT typeof(description),length(description),move_to_lane_id FROM tickets WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333';
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333' AND lane_id='prd';
SELECT lane_id,move_to_lane_id FROM tickets WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #309 Design (session d280dfb5)
```sql
-- legacy DB (Project Tracker/project-tracker.sqlite), read-only; ticket not there
SELECT id,name,position FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT sql FROM sqlite_master WHERE name IN ('swim_lanes','tickets');
SELECT * FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND (id LIKE '%design%' OR name LIKE '%Design%');
SELECT lane_id,labels_json,substr(images_json,1,300),checklist_json,move_to_lane_id,move_on_complete,full_auto,next_lane_rules_json,move_rules FROM tickets WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333';
SELECT number,substr(images_json,1,500) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%Design%' ORDER BY number DESC LIMIT 4;
SELECT id,name,updated_at FROM lane_store_entries; -- failed: no such table
.tables
SELECT id,number,project_path,lane_id,title,images_json,next_lane_rules_json,move_to_lane_id,full_auto FROM tickets WHERE number=309 OR id LIKE '6bca0877%';
SELECT id,name,lane_id FROM lane_store;
SELECT count(*),store_entry_id FROM lane_store_versions GROUP BY 2; -- failed: no store_entry_id column
-- both DBs
SELECT max(number),max(updated_at),count(*) FROM tickets WHERE project_path LIKE '%electron-app';
SELECT project_path,number,lane_id,title FROM tickets WHERE number IN (308,309,310);
-- Project999/project999.sqlite
SELECT lane_id,move_to_lane_id,move_on_complete,full_auto,images_json,next_lane_rules_json,checklist_json,agent_run_json FROM tickets WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333';
SELECT id,name,next_lane_id,full_auto,next_lane_rules_json FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number,images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%Design %' ORDER BY number DESC LIMIT 2;
-- bun run test-app --ticket <ticket-id>: isolated .backup copy, deleted afterwards
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA busy_timeout=5000;
UPDATE tickets SET images_json=json_insert(coalesce(images_json,'[]'),'$[#]','<attachments>/6bca0877-1512-4ce8-8d18-b70be1f62333/45b90a48-cced-449f-a464-901ae4116c11/Design 1.png'), updated_at='<now>' WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333';
SELECT images_json,typeof(images_json),lane_id FROM tickets WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333';
SELECT number,lane_id,move_to_lane_id FROM tickets WHERE project_path LIKE '%electron-app' AND number>=296;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';
SELECT lane_id,move_to_lane_id FROM tickets WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #309 In Development (session 35cbb565)
```sql
-- bun run test-app --ticket <ticket-id>: isolated .backup copy, deleted afterwards
SELECT id,name,lane_id FROM lane_store;
SELECT entry_id,count(*) FROM lane_store_versions GROUP BY 1;
SELECT id,position FROM swim_lanes WHERE project_path='<scratch>/projects/test-board' ORDER BY position;
SELECT number,lane_id FROM tickets WHERE project_path='<scratch>/projects/test-board';
-- Project999/project999.sqlite
SELECT lane_id,move_to_lane_id,move_on_complete,full_auto,next_lane_rules_json,checklist_json,agent_run_json FROM tickets WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333';
SELECT id,name,next_lane_id FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT sql FROM sqlite_master WHERE name='tickets';
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA busy_timeout=5000;
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at='<now>' WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333' AND lane_id='in-development';
SELECT lane_id,move_to_lane_id FROM tickets WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #309 Merge Request Review (session 40095504)
```sql
-- bun run test-app --ticket <ticket-id>: isolated .backup copy, deleted afterwards
SELECT id,name,lane_id FROM lane_store;
SELECT entry_id,count(*) FROM lane_store_versions GROUP BY 1;
SELECT id,name,position,length(agent_prompt),agent_file_path FROM swim_lanes WHERE project_path LIKE '%test-board' ORDER BY position;
SELECT number,title,lane_id,move_to_lane_id,full_auto FROM tickets WHERE project_path LIKE '%test-board';
UPDATE tickets SET full_auto=1, move_to_lane_id='in-qa', checklist_json='<one done item>' WHERE project_path LIKE '%test-board' AND number=1;
PRAGMA integrity_check;
-- Project999/project999.sqlite
SELECT lane_id,move_to_lane_id,move_on_complete,agent_run_json,checklist_json FROM tickets WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333';
SELECT id,name,next_lane_id FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT group_concat(name) FROM pragma_table_info('tickets');
SELECT number,lane_id,title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND (description LIKE '%agents are running%' OR description LIKE '%Error invoking remote%' OR description LIKE '%assertNoAgentsRunning%') ORDER BY number;
SELECT max(number) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
SELECT sql FROM sqlite_master WHERE name='tickets';
SELECT number,substr(description,1,700) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (239,263,277);
SELECT number,lane_id,title FROM tickets WHERE project_path LIKE '%ProjectTracker/electron-app' AND (description LIKE '%ipcErrorMessage%' OR description LIKE '%boardRunningItems%' OR title LIKE '%IPC%');
SELECT * FROM tickets WHERE number=310 AND project_path LIKE '%ProjectTracker/electron-app';
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA busy_timeout=5000;
INSERT INTO tickets (id,project_path,lane_id,number,title,description,created_at,updated_at,labels_json) SELECT '<uuid>','/Users/nicktag/Code/Projects/ProjectTracker/electron-app','af61e99e-30c1-407c-a215-d9b479ab84f9',max(number)+1,'<title>',CAST(readfile('<scratchpad>/<file>.md') AS TEXT),'<now>','<now>','<labels>' FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app'; -- run twice: #311, #312
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/342', updated_at='<now>' WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333';
SELECT number,lane_id,title,typeof(description) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number>=309;
SELECT pull_request_url,lane_id FROM tickets WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333';
SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=309; -- ownership re-check before merge
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333' AND lane_id='in-pr'; -- after merge
SELECT lane_id,move_to_lane_id FROM tickets WHERE id='6bca0877-1512-4ce8-8d18-b70be1f62333';
PRAGMA integrity_check;

## 2026-12-26 — ticket #308 Idea (session 738a15a6)
```sql
-- old path ~/Library/Application Support/Project Tracker/project-tracker.sqlite: stale since app rename, ticket missing there
SELECT * FROM tickets WHERE id='f53e830e-a8bc-43d4-8f9d-ed1c5a3022e8';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
PRAGMA table_info(tickets);
SELECT id,lane_id,title,description,branch_name,worktree_path,labels_json,checklist_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=308;
SELECT count(*) FROM tickets; SELECT project_path,number,lane_id FROM tickets WHERE number=308 OR title LIKE '%switching from one workflow%';
SELECT max(number), max(updated_at) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
SELECT number,lane_id,substr(title,1,50) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY number DESC LIMIT 5;
-- live DB ~/Library/Application Support/Project999/project999.sqlite
SELECT id,lane_id,title,description,branch_name,worktree_path,labels_json,checklist_json,full_auto FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=308;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT p.active_workflow_id, w.id, w.name, w.store_entry_id IS NOT NULL FROM workflows w JOIN projects p ON p.path=w.project_path WHERE w.project_path='<path>';
SELECT w.name, json_extract(j.value,'$.id'), length(json_extract(j.value,'$.agent_prompt')), json_extract(j.value,'$.agent_file_path') FROM workflows w, json_each(w.lanes_json) j WHERE w.project_path='<path>' ORDER BY w.name, json_extract(j.value,'$.position');
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = CAST(readfile('<scratchpad>/t308-desc.md') AS TEXT), labels_json = '["bug"]', lane_id = 'prd', updated_at = '<now>' WHERE id = 'f53e830e-a8bc-43d4-8f9d-ed1c5a3022e8' AND lane_id = 'idea';
PRAGMA integrity_check;
SELECT lane_id, typeof(description), length(description), labels_json, branch_name, worktree_path FROM tickets WHERE id='f53e830e-a8bc-43d4-8f9d-ed1c5a3022e8';
SELECT DISTINCT labels_json FROM tickets WHERE labels_json LIKE '%bug%' LIMIT 3;
```

## 2026-12-26 — ticket #308 Product Requirements Document (session 8daf8e33)
```sql
-- live DB ~/Library/Application Support/Project999/project999.sqlite
.schema tickets / swim_lanes / workflows
SELECT id,number,lane_id,title,move_to_lane_id,updated_at FROM tickets WHERE id='f53e830e-a8bc-43d4-8f9d-ed1c5a3022e8';
SELECT id,name,position FROM swim_lanes WHERE project_path='<path>' ORDER BY position;
SELECT w.id,w.name,w.store_entry_id,w.synced_at,w.synced_fingerprint IS NOT NULL,p.active_workflow_id FROM workflows w JOIN projects p ON p.path=w.project_path;
SELECT w.name,json_extract(j.value,'$.id'),json_extract(j.value,'$.name'),length(json_extract(j.value,'$.agent_prompt')),length(json_extract(j.value,'$.current_agent_orchestrator_prompt')),json_extract(j.value,'$.agent_file_path'),json_extract(j.value,'$.store_entry_id') FROM workflows w,json_each(w.lanes_json) j WHERE w.project_path='<path>';
SELECT id,length(agent_prompt),length(current_agent_orchestrator_prompt),store_entry_id,synced_at FROM swim_lanes WHERE project_path='<path>';
SELECT id,name,origin_project_path,updated_at,length(lanes_json) FROM workflow_store;
SELECT id,name,updated_at FROM lane_store;
SELECT description FROM tickets WHERE id='f53e830e-a8bc-43d4-8f9d-ed1c5a3022e8';
SELECT number,substr(description,-900) FROM tickets WHERE project_path='<path>' AND number IN (305,304);
SELECT branch_name,worktree_path,checklist_json,external_links_json,full_auto,move_on_complete,next_lane_rules_json FROM tickets WHERE id='f53e830e-a8bc-43d4-8f9d-ed1c5a3022e8';
SELECT number,images_json,external_links_json FROM tickets WHERE project_path='<path>' AND number IN (299,300,304,305);
SELECT count(*) FROM tickets WHERE external_links_json LIKE '%docs/prd%';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = description || char(10,10) || CAST(readfile('<scratchpad>/t308-prd-note.md') AS TEXT), images_json = json_array('<attachments>/<ticket id>/<uuid>/t308-prompts-lost-on-workflow-switch.md'), move_to_lane_id = 'in-development', updated_at = '<now>' WHERE id = 'f53e830e-a8bc-43d4-8f9d-ed1c5a3022e8' AND lane_id = 'prd' AND images_json IS NULL;
UPDATE tickets SET lane_id = 'in-development', updated_at = '<now>' WHERE id = 'f53e830e-a8bc-43d4-8f9d-ed1c5a3022e8' AND lane_id = 'prd';
PRAGMA integrity_check;
SELECT lane_id,move_to_lane_id,typeof(description),length(description),images_json,branch_name,worktree_path FROM tickets WHERE id='f53e830e-a8bc-43d4-8f9d-ed1c5a3022e8';
-- throwaway repro test ran the repository's own queries on a temp DB only
```

## 2026-12-26 — ticket #308 In Development (session e409920d)
```sql
-- app queries added: StateRepository.updateWorkflowLane (lane text saved to a named workflow)
SELECT active_workflow_id FROM projects WHERE path = ?;
SELECT * FROM workflows WHERE project_path = ? AND id = ?;
UPDATE workflows SET lanes_json = ? WHERE project_path = ? AND id = ?;
-- when the named workflow is active: the existing updateSwimLane queries
-- isolated test-app copy only
SELECT lanes_json FROM workflows WHERE project_path=? AND id=?;
UPDATE workflows SET lanes_json=? WHERE project_path=? AND id=?;
-- live DB ~/Library/Application Support/Project999/project999.sqlite
SELECT lane_id,move_to_lane_id,checklist_json,pull_request_url,pull_request_state,external_links_json FROM tickets WHERE id='f53e830e-a8bc-43d4-8f9d-ed1c5a3022e8';
SELECT id,name,next_lane_id FROM swim_lanes WHERE project_path='<path>' ORDER BY position;
SELECT number,pull_request_url,pull_request_state,external_links_json FROM tickets WHERE project_path='<path>' AND number IN (304,305,307);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr url>', pull_request_state='open', updated_at='<now>' WHERE id='f53e830e-a8bc-43d4-8f9d-ed1c5a3022e8' AND lane_id='in-development';
PRAGMA integrity_check;
SELECT lane_id,move_to_lane_id,pull_request_url,pull_request_state FROM tickets WHERE id='f53e830e-a8bc-43d4-8f9d-ed1c5a3022e8';
```

## 2026-12-26 — ticket #308 Merge Request Review (session b2560ac4)
```sql
-- live DB ~/Library/Application Support/Project999/project999.sqlite
SELECT lane_id, agent_run_json FROM tickets WHERE id='f53e830e-a8bc-43d4-8f9d-ed1c5a3022e8';
SELECT id,name FROM swim_lanes WHERE project_path='<path>' ORDER BY position;
SELECT group_concat(name) FROM pragma_table_info('tickets');
SELECT number,lane_id,title FROM tickets WHERE project_path='<path>' AND (title LIKE '%workflow%' OR title LIKE '%clone%') ORDER BY number DESC LIMIT 20;
SELECT max(number) FROM tickets WHERE project_path='<path>';
SELECT sql FROM sqlite_master WHERE name='tickets';
SELECT pull_request_url,move_to_lane_id,move_on_complete,full_auto,checklist_json FROM tickets WHERE id='f53e830e-a8bc-43d4-8f9d-ed1c5a3022e8';
.backup '<scratchpad>/db-backup.sqlite'
INSERT INTO tickets (id,project_path,lane_id,number,title,description,created_at,updated_at,labels_json) SELECT '<uuid>','<path>','<backlog lane>',max(number)+1,'<title>',CAST(readfile('<scratchpad>/pattern.md') AS TEXT),'<now>','<now>','["bug"]' FROM tickets WHERE project_path='<path>'; -- #313
PRAGMA integrity_check;
SELECT number,lane_id,typeof(description),title FROM tickets WHERE id='<uuid>';
-- after the merge
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, pull_request_state='merged', pull_request_merged_at='<mergedAt>', updated_at='<now>' WHERE id='f53e830e-a8bc-43d4-8f9d-ed1c5a3022e8' AND lane_id='in-pr';
PRAGMA integrity_check;
SELECT lane_id,pull_request_state,agent_run_json FROM tickets WHERE id='f53e830e-a8bc-43d4-8f9d-ed1c5a3022e8';
-- isolated test-app copy only
SELECT project_path,id,name,length(lanes_json) FROM workflows;
SELECT path,active_workflow_id FROM projects;
SELECT id,name,lanes_json FROM workflows WHERE project_path=? ORDER BY position;
SELECT id FROM swim_lanes WHERE project_path=? AND name=?;
```

## 2026-12-26 — ticket #314 Idea to PRD
```sql
SELECT group_concat(name) FROM pragma_table_info('tickets');
SELECT number,title,lane_id,description,branch_name,updated_at FROM tickets WHERE id='5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0';
SELECT id,name,next_lane_id FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT worktree_path,full_auto,move_to_lane_id,checklist_json,labels_json FROM tickets WHERE id='5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0';
UPDATE tickets SET description='## Context
In the existing ticket modal, users have to scroll past the ticket details to run an agent, return to its tab, or delete the ticket. Group these actions at the top and move the timestamps to the bottom so users can reach the controls as soon as they open a ticket.

## Acceptance criteria
- Group fullscreen/restore, Clone ticket, and Ticket fields (show/hide) on the left of the header. Keep the ticket number and Full Auto toggle in the header.
- Group Run, Go to tab, and Delete ticket on the right of the header. Remove their footer copies.
- Give the trash icon the same visible button shape, height, and focus treatment as its neighbors. Retain the danger styling, Delete ticket accessible name, and confirmation flow.
- Show Created and Updated once at the bottom of the modal, outside collapsible sections. Preserve the current date and time formatting and omit Updated when unavailable.
- Preserve visibility rules, disabled and running states, tooltips, keyboard operation, and action handlers. The fields menu must open within view. Check normal, narrow, and expanded layouts for clipping or overlap and keep fullscreen hidden in graph view.

## Out of scope
- Changes to agent execution, tab navigation, cloning, deletion semantics, field preferences, or timestamp storage.
- Moving Cancel, Done, Resume, Kill agent, or the agent status. Changes to the new-ticket dialog or board cards.',
updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'), lane_id='prd'
WHERE id='5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0' AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=314 AND lane_id='idea' AND updated_at='2026-12-26T21:32:07.771Z' AND branch_name='t314-ticket-modal-updates' AND worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t314'
RETURNING number,title,lane_id,branch_name,worktree_path,length(description),updated_at;
```

## 2026-12-26 — ticket #314 PRD to Design
```sql
SELECT * FROM tickets WHERE id='5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, substr(description,-500) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (308,309);
SELECT description FROM tickets WHERE number=309 AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
UPDATE tickets SET description = description || char(10,10) || '---' || char(10) || 'PRD file: docs/prd/t314-ticket-modal-updates.md (committed on the branch)' || char(10,10) || CAST(readfile('docs/prd/t314-ticket-modal-updates.md') AS TEXT), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0' AND lane_id='prd';
UPDATE tickets SET move_to_lane_id = '85cbe823-60ff-4ab2-9268-6e025800da00', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = '5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0' AND lane_id = 'prd';
UPDATE tickets SET lane_id = '85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = '5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0' AND lane_id = 'prd';
SELECT lane_id,move_to_lane_id,typeof(description),length(description),branch_name,worktree_path FROM tickets WHERE id='5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #314 Design to In Development
```sql
SELECT lane_id,move_to_lane_id,move_on_complete,images_json,checklist_json,updated_at FROM tickets WHERE id='5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0';
SELECT id,name,position,substr(next_lane_id,1,60) FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number,images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%Design 1.png%' ORDER BY number DESC LIMIT 2;
SELECT next_lane_rules_json, waits_for_pull_request_merge FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id='85cbe823-60ff-4ab2-9268-6e025800da00';
UPDATE tickets SET images_json=json_insert(COALESCE(NULLIF(images_json,''),'[]'),'$[#]','<attachments>/5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0/<uuid>/Design 1.png'), description=description||char(10,10)||'---'||char(10)||'Design pass (replaces the Design section above)'||char(10,10)||CAST(readfile('<scratchpad>/design.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' RETURNING images_json,typeof(description),length(description);
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' RETURNING lane_id;
```

## 2026-12-26 — Ticket #315 · Idea to PRD
Live database `~/Library/Application Support/Project999/project999.sqlite`

```sql
SELECT number, title, lane_id, description, branch_name, worktree_path, full_auto, updated_at FROM tickets WHERE id='59b4a1c8-763c-463b-b5d7-608dfcebeb2b';
SELECT id, name, position, full_auto FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
UPDATE tickets
SET description='## Context
The ticket button shows the saved Full auto setting, but automation currently runs when either the lane or the ticket is on. Turning a ticket off in an enabled lane therefore has no effect. Use the creation lane as a one-time default so the button reliably predicts how the next run will behave.

## Acceptance criteria
- Create a ticket without an explicit Full auto value in an enabled lane and verify its button starts on. Repeat in a disabled lane and verify it starts off. Default to off when the lane has no setting.
- Save an explicit ticket value even when it differs from the creation lane. Changing the ticket button affects only that ticket.
- With the lane on and the ticket off, omit Full auto instructions and skip Full auto handoffs. With the lane off and the ticket on, include those instructions and allow otherwise eligible handoffs. When both agree, use their shared value.
- Use the same saved value for the button, agent prompts, orchestrator decisions and automatic handoffs. Verify both override directions after reopening the app.
- Moving a ticket or changing lane settings leaves its saved value intact. New tickets use the latest lane default. Honor existing saved values, including off.

## Out of scope
- Rewriting existing ticket settings or adding a third button state.
- Changing agent selection, move rules or other prerequisites for automatic runs.',
    updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
    lane_id='prd'
WHERE id='59b4a1c8-763c-463b-b5d7-608dfcebeb2b' AND number=315
  AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app'
  AND lane_id='idea' AND updated_at='2026-12-26T21:32:07.771Z'
RETURNING number, lane_id, branch_name, worktree_path, length(description);
```

## 2026-12-26 — Ticket #315 · PRD to Design
Live database `~/Library/Application Support/Project999/project999.sqlite`. `append.md` held the PRD summary, branch/worktree and open questions sections now at the end of the ticket description.

```sql
SELECT * FROM tickets WHERE id='59b4a1c8-763c-463b-b5d7-608dfcebeb2b';
SELECT id,name,full_auto,next_lane_id FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT t.lane_id, l.full_auto, t.full_auto, count(*) FROM tickets t LEFT JOIN swim_lanes l ON l.project_path=t.project_path AND l.id=t.lane_id WHERE t.project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' GROUP BY 1,2,3;
SELECT number,lane_id,description LIKE '%docs/prd%' , substr(description,-700) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (308,309);
UPDATE tickets SET move_to_lane_id = '85cbe823-60ff-4ab2-9268-6e025800da00', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = '59b4a1c8-763c-463b-b5d7-608dfcebeb2b' AND lane_id = 'prd';
UPDATE tickets SET description = description || CAST(readfile('append.md') AS TEXT), lane_id = '85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = '59b4a1c8-763c-463b-b5d7-608dfcebeb2b' AND lane_id = 'prd' RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
SELECT number, lane_id, move_to_lane_id, branch_name, worktree_path FROM tickets WHERE id='59b4a1c8-763c-463b-b5d7-608dfcebeb2b';
```

## 2026-12-26 — Ticket #315 · Design to In Development
Live database `~/Library/Application Support/Project999/project999.sqlite`. `append.md` held the Design section now at the end of the ticket description.

```sql
SELECT number,lane_id,images_json FROM tickets WHERE images_json LIKE '%Design 1%' AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY number DESC LIMIT 2;
SELECT lane_id,full_auto,move_to_lane_id,next_lane_rules_json,images_json,updated_at FROM tickets WHERE id='59b4a1c8-763c-463b-b5d7-608dfcebeb2b';
SELECT id,name,full_auto,next_lane_id,next_lane_rules_json FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
UPDATE tickets SET images_json = json_array('/Users/nicktag/Library/Application Support/Project999/attachments/59b4a1c8-763c-463b-b5d7-608dfcebeb2b/ea49cbc9-e83d-4c97-ac36-ffddca818948/Design 1.png'), description = description || CAST(readfile('append.md') AS TEXT), lane_id = 'in-development', move_to_lane_id = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = '59b4a1c8-763c-463b-b5d7-608dfcebeb2b' AND project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id = '85cbe823-60ff-4ab2-9268-6e025800da00' AND images_json IS NULL RETURNING number, lane_id, images_json, typeof(description);
```

## 2026-12-26 — ticket #310 Idea (session c8578033)
```sql
-- Project999/project999.sqlite
SELECT * FROM tickets WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t310-description.md') AS TEXT), lane_id='prd', move_to_lane_id=NULL, updated_at='<now>' WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8' AND lane_id='idea';
SELECT lane_id,move_to_lane_id,typeof(description),length(description),branch_name,worktree_path FROM tickets WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #310 Product Requirements Document (session 770ae9bf)
```sql
-- Project999/project999.sqlite
.schema tickets
SELECT * FROM tickets WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8';
SELECT id,name,position FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, substr(description, instr(description,'PRD')-60, 200) FROM tickets WHERE project_path LIKE '%ProjectTracker/electron-app' AND description LIKE '%docs/prd/%' ORDER BY number DESC LIMIT 2;
SELECT name FROM sqlite_master WHERE type='table';
.schema swim_lanes
.schema workflows
SELECT * FROM workflows WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' LIMIT 5;
SELECT next_lane_id,length(next_lane_id) FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id='prd';
SELECT agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=309;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t310-description.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8' AND lane_id='prd';
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at='<now>' WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8' AND lane_id='prd';
SELECT lane_id,move_to_lane_id,typeof(description),length(description),branch_name,worktree_path FROM tickets WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #310 Design (session 12ebbee7)
```sql
-- Project999/project999.sqlite
.schema tickets
.schema swim_lanes
SELECT number,lane_id,images_json,external_links_json FROM tickets WHERE images_json LIKE '%Design 1%' ORDER BY number DESC LIMIT 3;
SELECT lane_id,move_to_lane_id,images_json,external_links_json,move_rules,next_lane_rules_json,full_auto,typeof(description),agent_run_json FROM tickets WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8';
SELECT id,name,position,next_lane_id,next_lane_rules_json,substr(agent_prompt,1,600) FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8';
UPDATE tickets SET images_json=json_insert(COALESCE(images_json,'[]'),'$[#]','<attachments>/b7cb8819-13bc-4910-8db7-7315165e36e8/cab35f9b-5ffa-424e-8e9d-72faa060a09e/Design 1.png'), description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';
SELECT changes();
SELECT lane_id,images_json,typeof(images_json),typeof(description),length(description) FROM tickets WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8';
PRAGMA integrity_check;
-- Move Design → In Development
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00';
SELECT changes();
SELECT lane_id,move_to_lane_id FROM tickets WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #310 In Development (session 694b1dd1)
```sql
-- Project999/project999.sqlite
SELECT lane_id,move_to_lane_id,pull_request_url,checklist_json,full_auto,typeof(description) FROM tickets WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8';
SELECT id,name,next_lane_id FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
-- Move In Development → Merge Request Review
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr-url>', updated_at='<now>' WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8' AND lane_id='in-development';
SELECT changes();
SELECT lane_id,move_to_lane_id,pull_request_url FROM tickets WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #310 Merge Request Review (session 2a0c6715)
```sql
-- Project999/project999.sqlite
SELECT number,lane_id,move_to_lane_id,pull_request_url,full_auto,agent_run_json,checklist_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=310;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
-- Isolated test-app copy
SELECT path FROM projects;
SELECT project_path,id,name FROM workflows;
SELECT id,name,length(lanes_json) FROM workflows WHERE project_path LIKE '%test-board';
-- Before merge
SELECT lane_id,agent_run_json FROM tickets WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8';
-- Move Merge Request Review → Release (in-dev) after merge
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8' AND lane_id='in-pr';
SELECT changes();
SELECT lane_id,move_to_lane_id FROM tickets WHERE id='b7cb8819-13bc-4910-8db7-7315165e36e8';
PRAGMA integrity_check;
```

## 2026-12-26 — ticket #314 In Development to Merge Request Review
```sql
-- isolated test-app copy only (pt-test-app-*/userdata/project999.sqlite)
SELECT group_concat(name) FROM pragma_table_info('tickets') WHERE name LIKE '%agent%';
UPDATE tickets SET agent_run_json=json_set(agent_run_json,'$.tabTitle','t314-no-such-tab-probe') WHERE id='5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0' RETURNING json_extract(agent_run_json,'$.terminalId'), json_extract(agent_run_json,'$.tabTitle');
-- Project999/project999.sqlite
SELECT lane_id, move_to_lane_id, pull_request_url FROM tickets WHERE id='5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0';
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
UPDATE tickets SET description = description || char(10,10) || '---' || char(10) || '<trash top-left correction + PR link>', pull_request_url = 'https://github.com/notTag/ProjectTrackerElectronApp/pull/348', lane_id = 'in-pr', move_to_lane_id = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = '5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0' AND project_path = '/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id = 'in-development' RETURNING lane_id, pull_request_url;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #315 · New app query
`StateRepository.laneFullAuto`, run by `insertTicketRow` when a new ticket has no Full auto value.

```sql
SELECT full_auto FROM swim_lanes WHERE project_path = ? AND id = ?;
```

## 2026-12-26 — Ticket #315 · App check on an isolated copy
Throwaway `test-board` project in a scratch database copy, deleted afterwards.

```sql
UPDATE swim_lanes SET next_lane_id='prd' WHERE project_path='<scratch>/projects/test-board' AND id='idea';
UPDATE swim_lanes SET next_lane_id='in-production' WHERE project_path='<scratch>/projects/test-board' AND id='in-qa';
UPDATE tickets SET checklist_json='[{"text":"a","done":false}]' WHERE project_path='<scratch>/projects/test-board';
UPDATE tickets SET checklist_json='[{"text":"a","done":true}]' WHERE project_path='<scratch>/projects/test-board';
```

## 2026-12-26 — Ticket #315 · In Development to Merge Request Review
Live database `~/Library/Application Support/Project999/project999.sqlite`

```sql
SELECT id,name,full_auto FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT lane_id,full_auto,move_to_lane_id,checklist_json,next_lane_rules_json,branch_name,pull_request_url FROM tickets WHERE id='59b4a1c8-763c-463b-b5d7-608dfcebeb2b';
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/347', pull_request_state='open', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='59b4a1c8-763c-463b-b5d7-608dfcebeb2b' AND lane_id='in-development';
SELECT number,lane_id,move_to_lane_id,full_auto,pull_request_url FROM tickets WHERE id='59b4a1c8-763c-463b-b5d7-608dfcebeb2b';
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #315 · Merge Request Review
Live database `~/Library/Application Support/Project999/project999.sqlite`. `lane_id` `in-dev` is the lane now named "Release".

```sql
SELECT lane_id, agent_run_json FROM tickets WHERE id='59b4a1c8-763c-463b-b5d7-608dfcebeb2b';
PRAGMA table_info(tickets);
SELECT id,name,closes_ticket FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, pull_request_state='merged', pull_request_merged_at='<mergedAt>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='59b4a1c8-763c-463b-b5d7-608dfcebeb2b' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

App check on an isolated copy, deleted afterwards:

```sql
SELECT project_path,id,name,full_auto,next_lane_id FROM swim_lanes WHERE project_path LIKE '%/test-board' ORDER BY position;
SELECT title,lane_id,full_auto,ready_lane_id,checklist_json,agent_run_json FROM tickets WHERE project_path LIKE '%/test-board' ORDER BY number;
UPDATE swim_lanes SET next_lane_id='in-production' WHERE project_path LIKE '%/test-board' AND id IN ('prd','in-qa');
UPDATE tickets SET checklist_json='[{"text":"a","done":false}]' WHERE project_path LIKE '%/test-board';
UPDATE tickets SET checklist_json='[{"text":"a","done":true}]' WHERE project_path LIKE '%/test-board' AND (title LIKE 'A %' OR title LIKE 'Q %');
```

## 2026-12-26 — Ticket #316 · Idea
Live database `~/Library/Application Support/Project999/project999.sqlite`.

```sql
SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=316;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, labels_json, substr(description,1,1500) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (314,315);
SELECT number,lane_id,branch_name FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=314;
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t316-description.md') AS TEXT), labels_json='["ui","ticket-modal"]', lane_id='prd', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='25dca4bf-f4fa-43f5-b6f7-853cb20823d3' AND lane_id='idea' RETURNING number, lane_id, typeof(description), labels_json;
PRAGMA integrity_check;
SELECT labels_json FROM tickets WHERE labels_json<>'' AND labels_json IS NOT NULL AND id<>'25dca4bf-f4fa-43f5-b6f7-853cb20823d3' LIMIT 3;

## 2026-12-26 — Ticket #317 · Idea
Live database `~/Library/Application Support/Project999/project999.sqlite`.

```sql
SELECT * FROM tickets WHERE id='fe8b6133-6102-42bf-9d7e-579fde63dca3';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, lane_id, description, checklist_json, labels_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (306,315);
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t317-desc.md') AS TEXT), labels_json='["ui","lane-modal"]', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='fe8b6133-6102-42bf-9d7e-579fde63dca3' AND lane_id='idea' RETURNING number, length(description), labels_json;
UPDATE tickets SET lane_id='prd', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='fe8b6133-6102-42bf-9d7e-579fde63dca3' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #317 · Product Requirements Document
Live database `~/Library/Application Support/Project999/project999.sqlite`. `85cbe823-…` is the Design lane.

```sql
.schema tickets
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number,lane_id,move_to_lane_id,title,updated_at FROM tickets WHERE id='fe8b6133-6102-42bf-9d7e-579fde63dca3';
SELECT move_on_complete, checklist_json, external_links_json, worktree_path, branch_name FROM tickets WHERE id='fe8b6133-6102-42bf-9d7e-579fde63dca3';
SELECT number, substr(description, instr(description,'docs/prd/')-80, 200) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND description LIKE '%docs/prd/%' ORDER BY number DESC LIMIT 3;
UPDATE tickets SET description=description || <heading> || CAST(readfile('docs/prd/t317-swimlane-modal-updates.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='fe8b6133-6102-42bf-9d7e-579fde63dca3' AND lane_id='prd' RETURNING number, length(description), typeof(description), move_to_lane_id;
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='fe8b6133-6102-42bf-9d7e-579fde63dca3' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #317 · Design
Live database `~/Library/Application Support/Project999/project999.sqlite`. `append.md` held the Design section now at the end of the ticket description.

```sql
SELECT number, images_json, substr(description, instr(description,'## Design')) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (310,315,306);
SELECT lane_id,full_auto,move_on_complete,move_to_lane_id,next_lane_rules_json,images_json,external_links_json,checklist_json,updated_at FROM tickets WHERE id='fe8b6133-6102-42bf-9d7e-579fde63dca3';
SELECT id,name,full_auto,next_lane_id,next_lane_rules_json FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
UPDATE tickets SET images_json=json_array('/Users/nicktag/Library/Application Support/Project999/attachments/fe8b6133-6102-42bf-9d7e-579fde63dca3/04608c1e-0cb3-4c7b-ac8b-1ba1b15720b4/Design 1.png'), description=description || CAST(readfile('append.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='fe8b6133-6102-42bf-9d7e-579fde63dca3' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' AND images_json IS NULL RETURNING number, lane_id, images_json, typeof(description);
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='fe8b6133-6102-42bf-9d7e-579fde63dca3' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #314 · Merge Request Review
Live database `~/Library/Application Support/Project999/project999.sqlite`. `lane_id` `in-dev` is the lane now named "Release".

```sql
SELECT lane_id, agent_run_json FROM tickets WHERE id='5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0';
SELECT * FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
SELECT number,lane_id,pull_request_state,updated_at,full_auto,move_on_complete,move_to_lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND (number=314 OR updated_at>'2026-12-25') ORDER BY updated_at DESC LIMIT 20;
SELECT pull_request_url,move_rules,move_rules_passed_lane_id,next_lane_rules_json,checklist_json FROM tickets WHERE id='5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0';
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, pull_request_state='merged', pull_request_merged_at='<mergedAt>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

App check on an isolated copy, deleted afterwards:

```sql
UPDATE tickets SET agent_run_json=json_set(agent_run_json,'$.tabTitle','t314-review-no-such-tab') WHERE id='5dc9e8b8-a8ce-434d-8bd2-267acf5b1db0' RETURNING number;
```

## 2026-12-26 — Ticket #316 · Product Requirements Document
Live database `~/Library/Application Support/Project999/project999.sqlite`.

```sql
PRAGMA table_info(tickets);
SELECT * FROM tickets WHERE id='25dca4bf-f4fa-43f5-b6f7-853cb20823d3';
SELECT id,number,lane_id,title FROM tickets WHERE number IN (314,316) AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT branch_name,pull_request_url,description FROM tickets WHERE number=314 AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
SELECT substr(description,1,2500) FROM tickets WHERE number=315 AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
SELECT number, substr(images_json,1,500) FROM tickets WHERE number IN (314,315,310) AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
SELECT name FROM sqlite_master WHERE type='table';
SELECT description FROM tickets WHERE id='25dca4bf-f4fa-43f5-b6f7-853cb20823d3';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t316-description.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='25dca4bf-f4fa-43f5-b6f7-853cb20823d3' AND lane_id='prd' RETURNING number, typeof(description), length(description);
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='25dca4bf-f4fa-43f5-b6f7-853cb20823d3' AND lane_id='prd';
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='25dca4bf-f4fa-43f5-b6f7-853cb20823d3' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #316 · Design to In Development
Live database `~/Library/Application Support/Project999/project999.sqlite`. Stitch generation (project 11619235795664756494) timed out with no screen, so Design 1 is the HTML mock `Design/t316-sticky-ticket-header.html`.

```sql
SELECT lane_id,move_to_lane_id,full_auto,move_on_complete,images_json,checklist_json,next_lane_rules_json,move_rules FROM tickets WHERE id='25dca4bf-f4fa-43f5-b6f7-853cb20823d3';
SELECT * FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, substr(images_json,1,500) FROM tickets WHERE images_json LIKE '%Design %' ORDER BY updated_at DESC LIMIT 3;
SELECT number, substr(images_json,1,700) FROM tickets WHERE images_json LIKE '%Design%' ORDER BY updated_at DESC LIMIT 3;
SELECT position,id,name,next_lane_id,full_auto,substr(next_lane_rules_json,1,600) FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT substr(description,-2600) FROM tickets WHERE number=314 AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
SELECT description FROM tickets WHERE id='25dca4bf-f4fa-43f5-b6f7-853cb20823d3';
UPDATE tickets SET images_json=json_insert(COALESCE(images_json,'[]'),'$[#]','<attachments>/25dca4bf-f4fa-43f5-b6f7-853cb20823d3/9631382a-fbd5-4d26-b7f7-5173b1b0f146/Design 1.png'), description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='25dca4bf-f4fa-43f5-b6f7-853cb20823d3' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' AND rtrim(description,char(10))=(SELECT rtrim(CAST(readfile('<scratchpad>/desc-old.md') AS TEXT),char(10))) RETURNING number, lane_id, images_json, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='25dca4bf-f4fa-43f5-b6f7-853cb20823d3' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #316 · In Development
Isolated test copy only (`bun run test-app`), so Go to tab fails instead of focusing the real tab:

```sql
UPDATE tickets SET agent_run_json=json_set(agent_run_json,'$.tabTitle','t316-no-such-tab') WHERE id='25dca4bf-f4fa-43f5-b6f7-853cb20823d3' RETURNING number, json_extract(agent_run_json,'$.terminalId');
```

Live database `~/Library/Application Support/Project999/project999.sqlite`.

```sql
SELECT number,length(description) l,lane_id,json_extract(agent_run_json,'$.tabTitle') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND (number IN (314,316,317) OR l<150) ORDER BY l LIMIT 12;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT lane_id,move_to_lane_id,full_auto,pull_request_url,branch_name,checklist_json,next_lane_rules_json FROM tickets WHERE id='25dca4bf-f4fa-43f5-b6f7-853cb20823d3';
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/350', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='25dca4bf-f4fa-43f5-b6f7-853cb20823d3' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #317 · In Development
Live database `~/Library/Application Support/Project999/project999.sqlite`.

```sql
SELECT id,name,next_lane_id,next_lane_rules_json FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number,lane_id,move_to_lane_id,move_on_complete,pull_request_url,pull_request_state,checklist_json FROM tickets WHERE id='fe8b6133-6102-42bf-9d7e-579fde63dca3';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='fe8b6133-6102-42bf-9d7e-579fde63dca3' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

App check on an isolated copy, deleted afterwards:

```sql
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT sql FROM sqlite_master WHERE type='table' AND name LIKE '%store%';
UPDATE lane_store SET updated_at='2027-01-01T00:00:00.000Z' WHERE id=(SELECT store_entry_id FROM swim_lanes WHERE project_path='<test-board>' AND name='Idea');
UPDATE swim_lanes SET agent_prompt='local edit' WHERE project_path='<test-board>' AND name='Idea';
SELECT changes();
```

## 2026-12-26 — Ticket #317 · Merge Request Review
Live database `~/Library/Application Support/Project999/project999.sqlite`. `lane_id` `in-dev` is the lane now named "Release".

```sql
SELECT lane_id, move_to_lane_id, agent_run_json FROM tickets WHERE id='fe8b6133-6102-42bf-9d7e-579fde63dca3';
SELECT name FROM pragma_table_info('tickets') WHERE name LIKE '%pr%' OR name LIKE '%url%' OR name LIKE '%link%';
SELECT id,name,closes_ticket FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT pull_request_url, external_links_json, move_on_complete, full_auto FROM tickets WHERE id='fe8b6133-6102-42bf-9d7e-579fde63dca3';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/349', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='fe8b6133-6102-42bf-9d7e-579fde63dca3' RETURNING number, pull_request_url;
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='fe8b6133-6102-42bf-9d7e-579fde63dca3' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

App check on an isolated copy, deleted afterwards:

```sql
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT id,name,project_path FROM swim_lanes WHERE project_path LIKE '%test-board%';
SELECT kind,path FROM user_paths;
SELECT sql FROM sqlite_master WHERE name LIKE 'lane_store%';
UPDATE lane_store SET updated_at='2027-01-01T00:00:00.000Z' WHERE id=(SELECT store_entry_id FROM swim_lanes WHERE project_path LIKE '%/test-board' AND name='Idea');
UPDATE swim_lanes SET agent_prompt='local edit' WHERE project_path LIKE '%/test-board' AND name='Idea';
SELECT agent_prompt FROM swim_lanes WHERE project_path LIKE '%/test-board' AND name='Idea';
```

## 2026-12-26 — Ticket #316 · Merge Request Review
Live database `~/Library/Application Support/Project999/project999.sqlite`. `lane_id` `in-dev` is the lane now named "Release".

```sql
SELECT id,lane_id,agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=316;
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT group_concat(name) FROM pragma_table_info('tickets');
SELECT lane_id,pull_request_url,json_extract(agent_run_json,'$.sessionId') FROM tickets WHERE id='25dca4bf-f4fa-43f5-b6f7-853cb20823d3';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='25dca4bf-f4fa-43f5-b6f7-853cb20823d3' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

App check on an isolated copy, deleted afterwards:

```sql
UPDATE tickets SET agent_run_json=json_set(agent_run_json,'$.tabTitle','t316-review-no-such-tab') WHERE id='25dca4bf-f4fa-43f5-b6f7-853cb20823d3' RETURNING number;
SELECT path FROM projects WHERE path LIKE '%test-board%';
```

## 2026-12-26 — Ticket #319 · Idea
Live database `~/Library/Application Support/Project999/project999.sqlite`.

```sql
.schema tickets
SELECT * FROM tickets WHERE id='b26c45bd-5ce7-4c98-890e-c1e6ac23a892';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, substr(description,1,1500) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' AND description<>'' ORDER BY updated_at DESC LIMIT 1;
SELECT number, lane_id, substr(description,1,1200) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND description<>'' ORDER BY updated_at DESC LIMIT 1;
SELECT DISTINCT labels_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND labels_json<>'' LIMIT 8;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t319-description.md') AS TEXT), labels_json='["bug","ui","settings","navigation"]', lane_id='prd', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='b26c45bd-5ce7-4c98-890e-c1e6ac23a892' AND lane_id='idea' RETURNING number, lane_id, labels_json, branch_name, worktree_path;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #319 · Product Requirements Document
Live database `~/Library/Application Support/Project999/project999.sqlite`. `85cbe823-60ff-4ab2-9268-6e025800da00` is Design.

```sql
.schema tickets
SELECT * FROM tickets WHERE id='b26c45bd-5ce7-4c98-890e-c1e6ac23a892';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, substr(description,1,2500), external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND description LIKE '%docs/prd/%' ORDER BY number DESC LIMIT 2;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/t319-prd.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='b26c45bd-5ce7-4c98-890e-c1e6ac23a892' AND lane_id='prd' RETURNING number, typeof(description), length(description);
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='b26c45bd-5ce7-4c98-890e-c1e6ac23a892' AND lane_id='prd';
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='b26c45bd-5ce7-4c98-890e-c1e6ac23a892' AND lane_id='prd' RETURNING number, lane_id, branch_name, worktree_path;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #319 · Design
Live database `~/Library/Application Support/Project999/project999.sqlite`. `85cbe823-60ff-4ab2-9268-6e025800da00` is Design.

```sql
.schema tickets
SELECT id,name,position FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT lane_id,move_to_lane_id,images_json,agent_run_json,checklist_json FROM tickets WHERE id='b26c45bd-5ce7-4c98-890e-c1e6ac23a892';
SELECT number,substr(images_json,1,600) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%Design 1%' ORDER BY number DESC LIMIT 2;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_array('<attachments>/b26c45bd-5ce7-4c98-890e-c1e6ac23a892/1f8e1cb8-1d7a-4ad9-8eec-57cef1fb403f/Design 1.png'), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='b26c45bd-5ce7-4c98-890e-c1e6ac23a892' AND (images_json IS NULL OR images_json IN ('','[]')) RETURNING number, lane_id, images_json;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='b26c45bd-5ce7-4c98-890e-c1e6ac23a892' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #319 · In Development
Live database `~/Library/Application Support/Project999/project999.sqlite`. `in-pr` is Merge Request Review.

```sql
SELECT id,name,position FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT lane_id,move_to_lane_id,checklist_json FROM tickets WHERE id='b26c45bd-5ce7-4c98-890e-c1e6ac23a892';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='b26c45bd-5ce7-4c98-890e-c1e6ac23a892' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #318 · Idea
Live database `~/Library/Application Support/Project999/project999.sqlite`. Ticket left in `idea`: open questions on removing live settings.

```sql
PRAGMA table_info(tickets);
SELECT * FROM tickets WHERE id='80136881-cd31-4b73-991c-1609bee62dec';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT group_concat(name) FROM pragma_table_info('swim_lanes');
SELECT project_path,name,agent_sets_version,length(output_target),closes_ticket FROM swim_lanes WHERE agent_sets_version=1 OR coalesce(output_target,'')<>'';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t318-desc.md') AS TEXT), branch_name='t318-swimlane-modal-updates', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t318', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='80136881-cd31-4b73-991c-1609bee62dec' RETURNING number, lane_id, length(description);
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #318 · Idea → PRD
The user answered both open questions (remove both features entirely). Description updated and ticket moved.

```sql
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t318-desc.md') AS TEXT), lane_id='prd', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='80136881-cd31-4b73-991c-1609bee62dec' AND lane_id='idea' RETURNING number, lane_id, length(description);
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #318 · PRD → Design
Live database `~/Library/Application Support/Project999/project999.sqlite`. PRD text appended to the ticket; moved to Design because the ticket changes UI.

```sql
.schema tickets
.tables
SELECT id,name,position FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT * FROM tickets WHERE id='80136881-cd31-4b73-991c-1609bee62dec';
SELECT id, project_path, name, output_target, agent_sets_version FROM swim_lanes WHERE agent_sets_version=1 OR coalesce(output_target,'')<>'';
SELECT number,title,lane_id,images_json,external_links_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (317,316,322);
SELECT sum(coalesce(output_target,'')<>''), sum(agent_sets_version=1), count(DISTINCT CASE WHEN coalesce(output_target,'')<>'' OR agent_sets_version=1 THEN project_path END) FROM swim_lanes;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = description || char(10,10) || '---' || char(10) || 'PRD file: docs/prd/t318-swimlane-modal-updates.md (committed on the branch)' || char(10,10) || CAST(readfile('docs/prd/t318-swimlane-modal-updates.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='80136881-cd31-4b73-991c-1609bee62dec' AND lane_id='prd' RETURNING number, move_to_lane_id;
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='80136881-cd31-4b73-991c-1609bee62dec' AND lane_id='prd' RETURNING number, lane_id;
SELECT lane_id,move_to_lane_id,typeof(description),length(description),branch_name,worktree_path FROM tickets WHERE id='80136881-cd31-4b73-991c-1609bee62dec';
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #318 · Design → In Development
Live database `~/Library/Application Support/Project999/project999.sqlite`. Stitch generation (project 11619235795664756494) timed out with no screen; Design 1 is an HTML mock, `Design/t318-lane-modal-cleanup.html`.

```sql
SELECT id,name,position,next_lane_id,next_lane_rules_json FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT lane_id,move_to_lane_id,move_on_complete,images_json,checklist_json FROM tickets WHERE id='80136881-cd31-4b73-991c-1609bee62dec';
SELECT number,images_json FROM tickets WHERE images_json LIKE '%Design 1%' LIMIT 3;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/80136881-cd31-4b73-991c-1609bee62dec/<uuid>/Design 1.png'), description=description || char(10,10) || CAST(readfile('<scratchpad>/design-section.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='80136881-cd31-4b73-991c-1609bee62dec' RETURNING number, lane_id, images_json, typeof(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='80136881-cd31-4b73-991c-1609bee62dec' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #320 · Idea
Live database `~/Library/Application Support/Project999/project999.sqlite`.

```sql
SELECT * FROM tickets WHERE id='6e0c3c13-0f69-4df9-ab63-3a5e66fa7d04';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT id,name FROM workflows WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t320-description.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='6e0c3c13-0f69-4df9-ab63-3a5e66fa7d04' RETURNING number, length(description);
UPDATE tickets SET lane_id='prd', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='6e0c3c13-0f69-4df9-ab63-3a5e66fa7d04' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #320 · Product Requirements Document
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `6e0c3c13-0f69-4df9-ab63-3a5e66fa7d04`.

```sql
SELECT sql FROM sqlite_master WHERE name IN ('tickets','workflows');
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,description FROM tickets WHERE id='<ticket>';
SELECT count(*), count(DISTINCT project_path), sum(id='default') FROM workflows;
SELECT count(*) FROM projects;
SELECT version FROM schema_meta;
SELECT name,count(*) FROM workflows GROUP BY 1;
SELECT count(*) FROM projects WHERE active_workflow_id IS NULL;
SELECT count(DISTINCT project_path) FROM swim_lanes;
SELECT count(*) FROM projects p WHERE NOT EXISTS (SELECT 1 FROM workflows w WHERE w.project_path=p.path) AND EXISTS (SELECT 1 FROM swim_lanes s WHERE s.project_path=p.path);
SELECT count(*) FROM projects p WHERE NOT EXISTS (SELECT 1 FROM swim_lanes s WHERE s.project_path=p.path);
SELECT count(*) FROM workflows w WHERE NOT EXISTS (SELECT 1 FROM swim_lanes s WHERE s.project_path=w.project_path);
SELECT number,external_links_json,worktree_path,branch_name,substr(description,1,700) FROM tickets WHERE project_path='<repo>' AND number IN (316,317,320);
SELECT external_links_json, checklist_json, full_auto FROM tickets WHERE id='<ticket>';
SELECT number,lane_id,title,substr(images_json,1,600) FROM tickets WHERE project_path='<repo>' AND number IN (316,317,319,322);
SELECT substr(description,-900) FROM tickets WHERE project_path='<repo>' AND number=317;
SELECT number,images_json FROM tickets WHERE images_json LIKE '%.md%' ORDER BY updated_at DESC LIMIT 3;
SELECT instr(description,'PRD'), substr(description,1,300) FROM tickets WHERE project_path='<repo>' AND number=322;
SELECT updated_at, lane_id FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t320-description.md') AS TEXT), images_json=json_insert(coalesce(images_json,'[]'),'$[#]','<attachments>/<ticket>/<uuid>/t320-workflow-unique-id.md'), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd';
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #320 · Design to In Development
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `6e0c3c13-0f69-4df9-ab63-3a5e66fa7d04`; `<design>` is `85cbe823-60ff-4ab2-9268-6e025800da00`.

```sql
SELECT lane_id, move_to_lane_id, full_auto, images_json, checklist_json FROM tickets WHERE id='<ticket>';
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT next_lane_id, full_auto, next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' AND id='<design>';
SELECT next_lane_rules_json, move_rules, updated_at FROM tickets WHERE id='<ticket>';
SELECT substr(description, instr(description,'## Design')) FROM tickets WHERE project_path='<repo>' AND number=317;
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(COALESCE(images_json,'[]'),'$[#]','<attachments>/<ticket>/7c425e60-16f6-4fc3-99c9-78a3b93aa403/Design 1.png'), description=rtrim(description,char(10)) || char(10) || CAST(readfile('<scratchpad>/append.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id, images_json, typeof(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #320 · In Development to Merge Request Review
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `6e0c3c13-0f69-4df9-ab63-3a5e66fa7d04`. `<copy>` is the throwaway database `bun run test-app` makes.

```sql
SELECT lane_id,move_to_lane_id,full_auto,pull_request_url,pull_request_state,external_links_json,checklist_json,next_lane_rules_json FROM tickets WHERE id='<ticket>';
SELECT id,name,full_auto,next_lane_id,next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,pull_request_url,pull_request_state,external_links_json FROM tickets WHERE project_path='<repo>' AND number IN (316,317);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr-url>', pull_request_state='open', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
-- <copy>
SELECT count(*),count(display_number),count(DISTINCT display_number),min(length(display_number)) FROM workflows;
SELECT count(*) FROM projects p WHERE NOT EXISTS(SELECT 1 FROM workflows w WHERE w.project_path=p.path);
SELECT p.path,p.archived FROM projects p WHERE NOT EXISTS(SELECT 1 FROM swim_lanes s WHERE s.project_path=p.path) AND NOT EXISTS(SELECT 1 FROM workflows w WHERE w.project_path=p.path) AND p.archived=0 LIMIT 3;
SELECT project_path,name,display_number FROM workflows;
SELECT p.path,(SELECT count(*) FROM tickets t WHERE t.project_path=p.path) c FROM projects p WHERE EXISTS(SELECT 1 FROM swim_lanes s WHERE s.project_path=p.path) AND NOT EXISTS(SELECT 1 FROM workflows w WHERE w.project_path=p.path) LIMIT 3;
SELECT path,archived,(SELECT count(*) FROM swim_lanes s WHERE s.project_path=path),(SELECT count(*) FROM workflows w WHERE w.project_path=path) FROM projects WHERE path LIKE '%test-board';
SELECT id,name,display_number,json_array_length(lanes_json) FROM workflows WHERE project_path LIKE '%test-board';
SELECT count(*),group_concat(name) FROM swim_lanes WHERE project_path LIKE '%test-board';
SELECT count(*),count(DISTINCT display_number) FROM workflows;
SELECT display_number FROM workflows WHERE name IN ('Code Review','Renamed Flow');
SELECT (SELECT count(*) FROM projects),(SELECT count(*) FROM workflows),(SELECT count(*) FROM swim_lanes),(SELECT count(*) FROM tickets);
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #322 · Idea
Live database `~/Library/Application Support/Project999/project999.sqlite`.

```sql
PRAGMA table_info(tickets);
SELECT * FROM tickets WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t322-desc.md') AS TEXT), lane_id='prd', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7' AND lane_id='idea' RETURNING number, lane_id, branch_name, worktree_path;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #322 · Product Requirements Document
Live database `~/Library/Application Support/Project999/project999.sqlite`. The first ticket SELECT failed (no `branch` column).

```sql
.schema tickets
SELECT lane_id,move_to_lane_id,branch FROM tickets WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number,lane_id,move_to_lane_id,branch_name,worktree_path,images_json,external_links_json,checklist_json,machine FROM tickets WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7';
SELECT name FROM sqlite_master WHERE type='table';
SELECT number,substr(external_links_json,1,300),instr(description,'PRD') FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (316,310,305,318);
SELECT description FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=316;
SELECT description FROM tickets WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t322-description.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7' AND lane_id='prd' RETURNING number, typeof(description), length(description);
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7' AND lane_id='prd';
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7' AND lane_id='prd' RETURNING number, lane_id, branch_name, worktree_path;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #322 · Design to In Development
Live database `~/Library/Application Support/Project999/project999.sqlite`. Design 1 is the Stitch screen (project 11619235795664756494), Design 2 is the HTML mock `Design/t322-workflow-settings-updates.html`.

```sql
SELECT lane_id,move_to_lane_id,full_auto,move_on_complete,images_json,checklist_json,next_lane_rules_json,move_rules FROM tickets WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7';
SELECT position,id,name,next_lane_id,full_auto,substr(next_lane_rules_json,1,600) FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT description FROM tickets WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7';
SELECT number, images_json FROM tickets WHERE images_json LIKE '%Design 1%' ORDER BY updated_at DESC LIMIT 2;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(COALESCE(NULLIF(images_json,''),'[]'),'$[#]','<attachments>/6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7/60dcf909-7ce4-4a87-9117-21f3914e2de8/Design 1.png','$[#]','<attachments>/6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7/d4e714f3-367c-43f3-9906-20e567a5d538/Design 2.png'), description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' AND rtrim(description,char(10))=rtrim(CAST(readfile('<scratchpad>/desc-old.md') AS TEXT),char(10)) RETURNING number, lane_id, images_json, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #322 · In Development to Merge Request Review
Live database `~/Library/Application Support/Project999/project999.sqlite`.

```sql
SELECT position,id,name,next_lane_id FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number,lane_id,move_to_lane_id,branch_name,checklist_json,external_links_json FROM tickets WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #322 · Merge Request Review
Live database `~/Library/Application Support/Project999/project999.sqlite`. `lane_id` `in-dev` is the lane now named "Release". The first SELECT failed (no `github_pr_url` column); it also ran against `project999.pre-wal-backup.sqlite`, read-only.

```sql
SELECT id,lane_id,agent_run_json,github_pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=322;
PRAGMA table_info(tickets);
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT lane_id,move_to_lane_id,full_auto,move_on_complete,pull_request_url,agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=322;
SELECT id,name,next_lane_id,full_auto,substr(next_lane_rules_json,1,500) FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id IN ('in-pr','34cd791f-316b-41d6-973d-a59f26f7cb99','383018b4-53a8-4cf2-9de1-d4fe7e094017','in-dev');
SELECT number,lane_id,pull_request_state,updated_at FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number>=305 ORDER BY updated_at DESC LIMIT 15;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/351', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7' RETURNING number, pull_request_url;
PRAGMA integrity_check;
SELECT lane_id,agent_run_json FROM tickets WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

App check on an isolated copy, deleted afterwards:

```sql
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT id,name,project_path FROM workflows WHERE project_path LIKE '%test-board%';
```

## 2026-12-26 — Ticket #321 · Idea
Live database `~/Library/Application Support/Project999/project999.sqlite`.

```sql
SELECT * FROM tickets WHERE id='63da84f1-fd07-419f-9515-817a4d4e3da7';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, lane_id, labels_json, checklist_json, substr(description,1,1500) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id IN ('prd','b7f35555-ec12-4ded-8094-3a24b30a8510') ORDER BY updated_at DESC LIMIT 2;
SELECT number, lane_id, labels_json, substr(description,1,1200) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (316,320,319);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t321-desc.md') AS TEXT), labels_json='["ui","workflows","settings"]', lane_id='prd', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='63da84f1-fd07-419f-9515-817a4d4e3da7' AND lane_id='idea' RETURNING number, lane_id, typeof(description), branch_name, worktree_path;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #321 · Product Requirements Document
Live database `~/Library/Application Support/Project999/project999.sqlite`.

```sql
PRAGMA table_info(tickets);
SELECT * FROM tickets WHERE id='63da84f1-fd07-419f-9515-817a4d4e3da7';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number, lane_id, images_json, substr(description,-500) FROM tickets WHERE number IN (316,317) AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
SELECT description FROM tickets WHERE id='63da84f1-fd07-419f-9515-817a4d4e3da7';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/new.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='63da84f1-fd07-419f-9515-817a4d4e3da7' AND lane_id='prd' RETURNING number, typeof(description), length(description), branch_name, worktree_path;
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='63da84f1-fd07-419f-9515-817a4d4e3da7' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #321 · Design
Live database `~/Library/Application Support/Project999/project999.sqlite`. `append.md` held the Design section now at the end of the ticket description.

```sql
SELECT id,name,position FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT lane_id,move_to_lane_id,images_json,checklist_json,length(description) FROM tickets WHERE id='63da84f1-fd07-419f-9515-817a4d4e3da7';
SELECT number,lane_id,images_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND images_json LIKE '%Design %' ORDER BY number DESC LIMIT 4;
PRAGMA table_info(swim_lanes);
SELECT number, substr(description, instr(description,'## Design'||char(10))) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (316,317);
SELECT full_auto,next_lane_id,next_lane_rules_json FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id='85cbe823-60ff-4ab2-9268-6e025800da00';
SELECT full_auto,move_on_complete,move_to_lane_id,next_lane_rules_json,external_links_json FROM tickets WHERE id='63da84f1-fd07-419f-9515-817a4d4e3da7';
SELECT id,name,position FROM workflows WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_array('/Users/nicktag/Library/Application Support/Project999/attachments/63da84f1-fd07-419f-9515-817a4d4e3da7/efb14053-5c2d-4b36-b552-11b77f6aeb93/Design 1.png'), description=description || CAST(readfile('<scratchpad>/append.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='63da84f1-fd07-419f-9515-817a4d4e3da7' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' AND coalesce(images_json,'') IN ('','[]') RETURNING number, images_json, typeof(description), length(description);
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='63da84f1-fd07-419f-9515-817a4d4e3da7' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-26 — Ticket #321 · In Development
Live database `~/Library/Application Support/Project999/project999.sqlite`.

```sql
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number,lane_id,move_to_lane_id,pull_request_url,checklist_json FROM tickets WHERE id='63da84f1-fd07-419f-9515-817a4d4e3da7';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='63da84f1-fd07-419f-9515-817a4d4e3da7' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #320 · Merge Request Review
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `6e0c3c13-0f69-4df9-ab63-3a5e66fa7d04`. `lane_id` `in-dev` is the lane now named "Release".

```sql
SELECT id,lane_id,move_to_lane_id,move_on_complete,agent_run_json FROM tickets WHERE project_path='<repo>' AND number=320;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets') WHERE name LIKE '%pr%' OR name LIKE '%pull%' OR name LIKE '%url%';
SELECT pull_request_url,pull_request_state,lane_id FROM tickets WHERE id='<ticket>';
SELECT lane_id,agent_run_json FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

App checks on isolated copies, deleted afterwards:

```sql
SELECT count(*),count(DISTINCT display_number),min(length(display_number)),max(length(display_number)) FROM workflows;
SELECT name,display_number FROM workflows WHERE project_path='<repo>';
SELECT p.path,(SELECT count(*) FROM swim_lanes s WHERE s.project_path=p.path),(SELECT count(*) FROM tickets t WHERE t.project_path=p.path) FROM projects p WHERE p.archived=0 AND NOT EXISTS(SELECT 1 FROM workflows w WHERE w.project_path=p.path) LIMIT 4;
SELECT kind,path FROM user_paths WHERE kind='scan';
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT count(*),group_concat(name) FROM swim_lanes WHERE project_path='<test-board>';
SELECT id,name,display_number,json_array_length(lanes_json) FROM workflows WHERE project_path='<test-board>';
SELECT name,display_number FROM workflows ORDER BY display_number;
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #321 · Merge Request Review
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `63da84f1-fd07-419f-9515-817a4d4e3da7`; `<backlog>` is `af61e99e-30c1-407c-a215-d9b479ab84f9`. `lane_id` `in-dev` is the lane now named "Release".

```sql
SELECT lane_id,move_to_lane_id,agent_run_json FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
SELECT pull_request_url,pull_request_state FROM tickets WHERE id='<ticket>';
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (number IN (311,312,313) OR title LIKE '%prompt file%' OR title LIKE '%shared%');
SELECT max(number) FROM tickets WHERE project_path='<repo>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/353', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>';
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at, updated_at, labels_json, checklist_json, full_auto) SELECT <uuid>, '<repo>', '<backlog>', max(number)+1, 'Workflows share prompt files and machine choices, so the lock does not cover them', CAST(readfile('<scratchpad>/backlog.md') AS TEXT), <now>, <now>, '["bug","workflows"]', '[]', 0 FROM tickets WHERE project_path='<repo>'; -- #323
SELECT number,lane_id,title,typeof(description),pull_request_url FROM tickets WHERE project_path='<repo>' AND (number=321 OR title LIKE 'Workflows share prompt files%');
SELECT agent_run_json FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

App check on an isolated copy, deleted afterwards:

```sql
UPDATE workflows SET locked=1 WHERE id='default' AND project_path LIKE '%/projects/test-board';
UPDATE workflows SET locked=1 WHERE name='Hotfix Flow' AND project_path LIKE '%/projects/test-board';
```

## 2026-12-27 — ticket #318 (In Development, session 3bee9068)

```sql
SELECT number,lane_id,move_to_lane_id,pull_request_url FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

App check on an isolated copy, deleted afterwards:

```sql
SELECT path FROM projects WHERE path LIKE '%/test-board';
SELECT key, value FROM user_settings WHERE key LIKE '%referenc%';
SELECT project_path,id,name,output_target,agent_sets_version,closes_ticket FROM swim_lanes WHERE output_target<>'' OR agent_sets_version=1;
SELECT id,name FROM swim_lanes WHERE project_path='<test-board>';
UPDATE swim_lanes SET output_target='docs/legacy/', agent_sets_version=1, closes_ticket=1 WHERE project_path='<test-board>' AND id='idea';
SELECT id,agent_prompt,output_target,agent_sets_version,closes_ticket FROM swim_lanes WHERE project_path='<test-board>' AND id='idea';
```

## 2026-12-27 — Ticket #318 · Merge Request Review
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `80136881-cd31-4b73-991c-1609bee62dec`. `lane_id` `in-dev` is the lane now named "Release".

```sql
SELECT id, lane_id, agent_run_json, pull_request_url FROM tickets WHERE project_path='<repo>' AND number=318;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND number IN (311,312,313,323);
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,agent_run_json FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

App check on an isolated copy, deleted afterwards:

```sql
SELECT path FROM projects WHERE path LIKE '%/test-board';
SELECT name FROM sqlite_master WHERE type='table';
SELECT id,name,output_target,agent_sets_version,closes_ticket FROM swim_lanes WHERE project_path LIKE '%/test-board';
SELECT id,name FROM swim_lanes WHERE project_path LIKE '%/test-board' ORDER BY position;
SELECT key, substr(value,1,1500) FROM user_settings WHERE value LIKE '%hiddenLaneModalFields%';
PRAGMA table_info(user_settings);
UPDATE swim_lanes SET output_target='docs/legacy/', agent_sets_version=1, closes_ticket=1 WHERE project_path='<test-board>' AND id='idea';
SELECT id,name,length(agent_prompt),substr(agent_prompt,-12),output_target,agent_sets_version,closes_ticket FROM swim_lanes WHERE project_path='<test-board>' AND id='idea';
SELECT id,substr(agent_prompt,-24),output_target,agent_sets_version,closes_ticket FROM swim_lanes WHERE project_path='<test-board>' AND id='idea';
```

## 2026-12-27 — Ticket #319 · Merge Request Review
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `b26c45bd-5ce7-4c98-890e-c1e6ac23a892`. `lane_id` `in-dev` is the lane now named "Release".

```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=319;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(tickets);
SELECT number,lane_id,move_to_lane_id,pull_request_state,pull_request_url,full_auto FROM tickets WHERE project_path='<repo>' AND number IN (316,317,318,319,320,321,322);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='<pr>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' RETURNING number, lane_id, pull_request_url;
PRAGMA integrity_check;
SELECT lane_id,agent_run_json FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

App check on an isolated copy, deleted afterwards:

```sql
SELECT path FROM projects;
SELECT * FROM user_paths;
```

## 2026-12-27 — ticket #328 (session 250cdc6e)
```sql
SELECT id, lane_id, title, description, branch_name FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=328;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
PRAGMA table_info(tickets);
SELECT worktree_path, checklist_json, labels_json, full_auto, move_to_lane_id FROM tickets WHERE id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3';
SELECT description FROM tickets WHERE id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3';
SELECT labels_json, count(*) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND labels_json IS NOT NULL AND labels_json NOT IN ('','[]') GROUP BY labels_json ORDER BY 2 DESC LIMIT 10;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.txt') AS TEXT), labels_json='["ui"]', lane_id='prd', move_to_lane_id=NULL, updated_at='2026-12-27T08:15:24.000Z' WHERE id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3';
PRAGMA integrity_check;
SELECT lane_id, labels_json, typeof(description) FROM tickets WHERE id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3';
```

## 2026-12-27 — ticket #328 PRD (session d38b491d)
```sql
SELECT id, lane_id, move_to_lane_id, length(description), substr(description,1,80) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=328;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id IN ('prd','85cbe823-60ff-4ab2-9268-6e025800da00','in-development');
SELECT worktree_path, branch_name, full_auto, move_on_complete FROM tickets WHERE id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3';
SELECT description FROM tickets WHERE id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3' AND lane_id='prd';
BEGIN; UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.txt') AS TEXT), lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3' AND lane_id='prd'; COMMIT;
PRAGMA integrity_check;
SELECT lane_id, move_to_lane_id, typeof(description), length(description) FROM tickets WHERE id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3';
```

## 2026-12-27 — ticket #328 Design (session a9ee63aa)
```sql
SELECT id, lane_id, move_to_lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=328;
```

## 2026-12-27 — ticket #328 In Development (session 9318e783)
```sql
SELECT id, lane_id, move_to_lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=328;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3' AND lane_id='in-development';
PRAGMA integrity_check;
SELECT lane_id, move_to_lane_id FROM tickets WHERE id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3';
```

## 2026-12-27 — Ticket #327 · Idea
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `eb1c604b-eebb-4911-ac25-a6755083488a`.

```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, substr(description, -600) d, checklist_json FROM tickets WHERE project_path='<repo>' AND lane_id='prd' LIMIT 2;
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.txt') AS TEXT), lane_id='prd', move_to_lane_id=NULL, updated_at='<ts>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, typeof(description);
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #327 · Product Requirements Document
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `eb1c604b-eebb-4911-ac25-a6755083488a`; `<design>` is `85cbe823-60ff-4ab2-9268-6e025800da00`.

```sql
PRAGMA table_info(tickets);
SELECT id, lane_id, move_to_lane_id, length(description), substr(description,1,80) FROM tickets WHERE project_path='<repo>' AND number=327;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, substr(description, instr(description,'PRD'), 700) FROM tickets WHERE project_path='<repo>' AND description LIKE '%PRD%' ORDER BY updated_at DESC LIMIT 1;
SELECT description FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, substr(description, instr(description,'Product Requirements'), 400) FROM tickets WHERE project_path='<repo>' AND description LIKE '%Product Requirements%' ORDER BY updated_at DESC LIMIT 2;
.backup '<scratchpad>/db-backup.sqlite'
BEGIN;
UPDATE tickets SET move_to_lane_id='<design>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd';
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/prd.txt') AS TEXT), lane_id='<design>', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, typeof(description), length(description);
```

## 2026-12-27 — ticket #335 (session 211232a5)
```sql
.schema tickets
SELECT * FROM tickets WHERE id='8dca1dc8-83b8-49e2-92d7-173c069e1a42';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT number,lane_id,title FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND (title LIKE '%query%' OR title LIKE '%audit%' OR description LIKE '%dbQueryList%');
SELECT number,lane_id,substr(description,1,1)||'' FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND lane_id='prd' LIMIT 5;
SELECT substr(prompt,1,1500) FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND id='idea'; -- failed: no such column
SELECT id,lane_id,description,branch_name,worktree_path FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=329;
SELECT t.number FROM tickets t JOIN ticket_lane_visits v ON v.ticket_id=t.id WHERE t.project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND v.lane_id='idea' AND v.left_at IS NOT NULL ORDER BY v.left_at DESC LIMIT 3;
SELECT number, labels_json, version, description FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=324;
SELECT labels_json, count(*) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND labels_json NOT IN ('','[]') GROUP BY 1 ORDER BY 2 DESC LIMIT 8;
SELECT name FROM sqlite_master WHERE type IN ('table','trigger') ORDER BY type,name;
.schema swim_lanes_closed_at_on_flag
.schema project_paths
.schema user_paths
SELECT description FROM tickets WHERE id='8dca1dc8-83b8-49e2-92d7-173c069e1a42';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), labels_json='["feature","backend","agents"]', updated_at='2026-12-27T08:16:06.000Z' WHERE id='8dca1dc8-83b8-49e2-92d7-173c069e1a42';
UPDATE tickets SET lane_id='prd', move_to_lane_id=NULL, updated_at='2026-12-27T08:16:06.000Z' WHERE id='8dca1dc8-83b8-49e2-92d7-173c069e1a42';
SELECT lane_id, labels_json, typeof(description), length(description) FROM tickets WHERE id='8dca1dc8-83b8-49e2-92d7-173c069e1a42';
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #335, PRD lane (session de8d7c64)
```sql
.schema tickets
SELECT id,number,title,lane_id,move_to_lane_id,updated_at FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number IN (329,335);
SELECT id,name,position FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT lane_id,branch_name,worktree_path,agent_run_json,pull_request_url,description FROM tickets WHERE id='522808f6-6544-4e4e-8671-01809c945b0a';
SELECT 'lanes with sqlite3 in prompts', count(*), count(distinct project_path) FROM swim_lanes WHERE agent_prompt LIKE '%sqlite3%' OR agent_orchestrator_prompt LIKE '%sqlite3%'; -- failed: no such column
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/prd-section.md') AS TEXT), move_to_lane_id='in-development', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='8dca1dc8-83b8-49e2-92d7-173c069e1a42' AND lane_id='prd' AND instr(description,'# PRD')=0 RETURNING number,lane_id,move_to_lane_id,typeof(description),length(description);
PRAGMA integrity_check;
```

Run right after this entry was committed, because the move starts the next agent in this worktree:

```sql
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='8dca1dc8-83b8-49e2-92d7-173c069e1a42' AND lane_id='prd' RETURNING number,lane_id,move_to_lane_id,branch_name,worktree_path;
```

## 2026-12-27 — ticket #325 Idea (session 5c49448c)
```sql
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM tickets WHERE id='<ticket>';
PRAGMA table_info(tickets);
.tables
PRAGMA table_info(workflows);
PRAGMA table_info(swim_lanes);
PRAGMA table_info(workflow_store);
SELECT id,name,substr(project_path,1,60) FROM workflows LIMIT 20;
SELECT number,title,description FROM tickets WHERE project_path='<repo>' AND lane_id IN ('prd','b7f35555-ec12-4ded-8094-3a24b30a8510') ORDER BY updated_at DESC LIMIT 1;
SELECT name, json_array_length(lanes_json), json_array_length(prompts_json), length(prompts_json) FROM workflow_store;
SELECT substr(prompts_json,1,600) FROM workflow_store LIMIT 1;
SELECT number,lane_id,substr(description,1,900) FROM tickets WHERE project_path='<repo>' AND number IN (321,322);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t325-desc.md') AS TEXT), labels_json='["feature","workflows","agents"]', lane_id='prd', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #325 Product Requirements Document (session f40ee84b)
```sql
PRAGMA table_info(tickets);
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, move_to_lane_id, branch_name, worktree_path, next_lane_rules_json IS NOT NULL FROM tickets WHERE id='<ticket>';
SELECT number, instr(description,'## PRD'), instr(description,'# PRD'), instr(description,'Product Requirements') FROM tickets WHERE project_path='<repo>' AND (description LIKE '%## PRD%' OR description LIKE '%Product Requirements%') ORDER BY updated_at DESC LIMIT 3;
SELECT substr(description,3230,700) FROM tickets WHERE project_path='<repo>' AND number=336;
PRAGMA table_info(workflow_store);
SELECT name, json_array_length(lanes_json) FROM workflow_store;
SELECT substr(lanes_json,1,500), substr(prompts_json,1,400), workflow_id, origin_project_path FROM workflow_store WHERE name='Development Workflow';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET move_to_lane_id='in-development', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, move_to_lane_id;
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/t325-prd-section.md') AS TEXT), lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #325 In Development (session 4ce0852f)
```sql
-- live DB, read-only
SELECT name, length(agent_prompt), agent_file_path, next_lane_id, closes_ticket FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id, name, origin_project_path FROM workflow_store;
-- isolated test-app DB copy, read-only (writes there went through the app's IPC via docs/persona-workflows/publish.mjs)
SELECT s.name, json_array_length(s.lanes_json), (SELECT count(*) FROM workflow_store_versions v WHERE v.entry_id=s.id), length(s.prompts_json) FROM workflow_store s WHERE s.name IN ('Development Company','Influencer Content Team');
```

## 2026-12-27 — ticket #325 In Development, live store publish (session 4ce0852f)
```sql
-- live DB; store writes went through the running app's IPC via docs/persona-workflows/publish.mjs
SELECT path FROM user_paths WHERE kind='scan';
SELECT count(*) FROM projects;
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
SELECT sql FROM sqlite_master WHERE name IN ('workflow_store','workflow_store_versions','workflows');
SELECT s.name, json_array_length(s.lanes_json), (SELECT count(*) FROM workflow_store_versions v WHERE v.entry_id=s.id), s.origin_project_path FROM workflow_store s;
SELECT name, json_array_length(lanes_json) FROM workflow_store;
SELECT count(*) FROM projects WHERE path LIKE '%zz-persona%';
SELECT count(*) FROM workflows WHERE project_path LIKE '%zz-persona%';
PRAGMA integrity_check;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' AND name LIKE 'Merge%';
SELECT id, lane_id, move_to_lane_id, title FROM tickets WHERE project_path='<repo>' AND number=325;
.backup '<scratchpad>/db-backup2.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr-url>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #332 (session 3251f8ca)
```sql
SELECT * FROM tickets WHERE id='3af0386a-0843-4f08-b75e-c79a9a0b8ca9';
SELECT id,name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), branch_name='t332-bundling-chunks-too', worktree_path='<repo>/.worktrees/t332', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='3af0386a-0843-4f08-b75e-c79a9a0b8ca9' RETURNING number, lane_id, length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='3af0386a-0843-4f08-b75e-c79a9a0b8ca9' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #332 PRD (session e41cb22d)
```sql
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM tickets WHERE id='3af0386a-0843-4f08-b75e-c79a9a0b8ca9';
SELECT number, length(description), substr(description, instr(description,'PRD')-60, 260) FROM tickets WHERE project_path='<repo>' AND number IN (317,318,319,320);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = description || CAST(readfile('<scratchpad>/append.md') AS TEXT), move_to_lane_id='in-development', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='3af0386a-0843-4f08-b75e-c79a9a0b8ca9' AND lane_id='prd' RETURNING number, lane_id, move_to_lane_id, length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='3af0386a-0843-4f08-b75e-c79a9a0b8ca9' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #332 In Development (session 46517018)
```sql
.schema tickets / swim_lanes / user_paths / projects / project_paths / project_members / workflows
SELECT m.name, group_concat(p.name) FROM sqlite_master m, pragma_table_info(m.name) p WHERE m.type='table' AND p.name LIKE '%path%' GROUP BY m.name;
SELECT id,name,position,closes_ticket FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,move_on_complete,full_auto,labels_json,checklist_json FROM tickets WHERE id='3af0386a-0843-4f08-b75e-c79a9a0b8ca9';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='3af0386a-0843-4f08-b75e-c79a9a0b8ca9' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

App checks on an isolated copy (`.backup` of the live DB), deleted afterwards:

```sql
DELETE FROM projects WHERE path <> '<repo>';
DELETE FROM tickets WHERE number NOT BETWEEN 300 AND 332;
UPDATE tickets SET agent_run_json=NULL, full_auto=0, move_on_complete=0, worktree_path=NULL, pull_request_url=NULL, move_to_lane_id=NULL, external_id=NULL, external_url=NULL, images_json=NULL;
UPDATE swim_lanes SET full_auto=0, auto_run_json=NULL, orchestrator_poll_active=0;
UPDATE tickets SET project_path='<scratchpad>/projects/test-board';
UPDATE swim_lanes SET project_path='<scratchpad>/projects/test-board';
UPDATE workflows SET project_path='<scratchpad>/projects/test-board';
UPDATE project_members SET project_path='<scratchpad>/projects/test-board';
UPDATE projects SET path='<scratchpad>/projects/test-board', name='test-board', github_url=NULL, github_json=NULL, lead_orchestrator_poll_active=0;
DELETE FROM project_paths;
DELETE FROM user_paths;
INSERT INTO user_paths(user_id,kind,path) SELECT id,'scan','<scratchpad>/projects' FROM users;
PRAGMA foreign_key_check;
SELECT count(*) FROM tickets;
SELECT count(*) FROM swim_lanes;
SELECT path FROM projects;
```

## 2026-12-27 — Ticket #331 · Idea
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `ee3eb829-09cd-4859-8e86-534d73476072`.

```sql
SELECT id, lane_id, title, branch_name, worktree_path FROM tickets WHERE project_path='<repo>' AND number=331;
PRAGMA table_info(tickets);
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT description, move_to_lane_id, full_auto FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' RETURNING number, length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #331 · Product Requirements Document
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `ee3eb829-09cd-4859-8e86-534d73476072`; `<design>` is `85cbe823-60ff-4ab2-9268-6e025800da00`.

```sql
.schema tickets
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number, substr(description,1,300) FROM tickets WHERE project_path='<repo>' AND description LIKE '%docs/prd/%' ORDER BY number DESC LIMIT 3;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/prd-note.md') AS TEXT), move_to_lane_id='<design>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, move_to_lane_id;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='<design>', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #331 · Design
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `ee3eb829-09cd-4859-8e86-534d73476072`; `<design>` is `85cbe823-60ff-4ab2-9268-6e025800da00`.

```sql
.schema tickets
.schema swim_lanes
SELECT * FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM tickets WHERE id='<ticket>';
PRAGMA table_info(swim_lanes);
SELECT position,id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,move_rules,next_lane_rules_json,full_auto,images_json,checklist_json,external_links_json,labels_json FROM tickets WHERE id='<ticket>';
SELECT number, substr(images_json,1,700) FROM tickets WHERE project_path='<repo>' AND images_json LIKE '%Design 1%' ORDER BY number DESC LIMIT 2;
SELECT next_lane_id, full_auto, next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' AND id='<design>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(COALESCE(NULLIF(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/a20bae5c-023d-4c01-bfd0-b2643899bc50/Design 1.png'), description=description || CAST(readfile('<scratchpad>/append.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id, images_json, typeof(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

The screenshot came from `bun run test-app` on an isolated copy, deleted afterwards.

## 2026-12-27 — Ticket #331 · In Development
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `ee3eb829-09cd-4859-8e86-534d73476072`.

```sql
SELECT position,id,name,next_lane_id FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,move_on_complete,checklist_json,external_links_json FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

The fix was checked with `bun run test-app` on an isolated copy, deleted afterwards. That script runs its own queries on the copy: backup, scan-path rewrite and ticket Space lookup.

## 2026-12-27 — Ticket #331 · Merge Request Review
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `ee3eb829-09cd-4859-8e86-534d73476072`.

```sql
SELECT id,lane_id,agent_run_json FROM tickets WHERE project_path='<repo>' AND number=331;
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('swim_lanes');
SELECT name FROM pragma_table_info('tickets');
SELECT number,lane_id,move_to_lane_id,move_on_complete,pull_request_url,pull_request_state,worktree_path,ready_lane_id,move_rules,next_lane_rules_json FROM tickets WHERE project_path='<repo>' AND number BETWEEN 312 AND 331 ORDER BY number;
SELECT id,name,next_lane_id,closes_ticket,waits_for_pull_request_merge,full_auto,next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' AND position>=8 ORDER BY position;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%clamp%' OR title LIKE '%resiz%' OR title LIKE '%size%' OR title LIKE '%viewport%' OR title LIKE '%off-screen%') ORDER BY number;
SELECT * FROM tickets WHERE project_path='<repo>' AND number=323;
SELECT max(number) FROM tickets WHERE project_path='<repo>';
.schema tickets
SELECT number,title,substr(description,1,200) FROM tickets WHERE project_path='<repo>' AND number>331;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/356', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' RETURNING number, pull_request_url;
PRAGMA integrity_check;
SELECT agent_run_json FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

App check on an isolated copy from `bun run test-app`, deleted afterwards:

```sql
SELECT path FROM projects WHERE path LIKE '%test-board%';

## 2026-12-27T08:16:47.000Z — ticket #329 (Idea agent, session c0cd9a76)
```sql
SELECT id, lane_id, title, description, branch_name FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=329;
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT group_concat(name) FROM pragma_table_info('tickets') WHERE name LIKE '%pr%' OR name LIKE '%pull%' OR name LIKE '%agent%' OR name LIKE '%worktree%';
.backup '<scratchpad>/db-backup.sqlite'
BEGIN; UPDATE tickets SET description = CAST(readfile('<scratchpad>/desc.md') AS TEXT), branch_name='t329-review-the-dbquerylist', worktree_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t329', lane_id='prd', move_to_lane_id=NULL, updated_at='2026-12-27T08:16:47.000Z' WHERE id='522808f6-6544-4e4e-8671-01809c945b0a' AND lane_id='idea'; SELECT changes(); COMMIT;
PRAGMA integrity_check;
SELECT lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='522808f6-6544-4e4e-8671-01809c945b0a';
```

## 2026-12-27T08:20:08.000Z — Ticket #329 · Product Requirements Document (session a1b28877)
`<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `522808f6-6544-4e4e-8671-01809c945b0a`.

```sql
PRAGMA table_info(tickets);
SELECT lane_id, move_to_lane_id, branch, worktree, length(description), typeof(description), updated_at FROM tickets WHERE id='<ticket>'; -- failed: no column "branch"
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, move_to_lane_id, branch_name, worktree_path, length(description), typeof(description), updated_at FROM tickets WHERE id='<ticket>';
SELECT description FROM tickets WHERE id='<ticket>'; -- twice
SELECT DISTINCT pull_request_state FROM tickets;
SELECT images_json FROM tickets WHERE images_json IS NOT NULL LIMIT 1;
SELECT next_lane_rules_json FROM tickets WHERE id='<ticket>';
SELECT number, instr(description,'# PRD'), length(description), instr(description,'docs/prd/') FROM tickets WHERE project_path LIKE '%ProjectTracker/electron-app' AND number BETWEEN 312 AND 328;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET move_to_lane_id='in-development', description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, move_to_lane_id, typeof(description), length(description);
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, branch_name, worktree_path;
PRAGMA integrity_check;
```

Repository-loading spike, on a `.backup` copy deleted afterwards:

```sql
select version from schema_meta; -- before and after
-- StateRepository constructor (migrations) + updateTicket('<ticket>', { labels: ['spike'] })
select typeof(labels_json),labels_json from tickets where number=329 and project_path like '%electron-app';
```

## 2026-12-27T08:29:11.000Z — Ticket #329 · In Development (session 71b31f6a)
`<ticket>` is `522808f6-6544-4e4e-8671-01809c945b0a`. All writes before the final ones ran through `scripts/pt.mjs` on `.backup` copies, deleted afterwards.

```sql
.backup '<scratchpad>/ud/project999.sqlite'
-- on the copy, after pt ticket update / pr / move / create:
PRAGMA integrity_check;
SELECT version FROM schema_meta;
SELECT typeof(description), instr(description,'Appended by the CLI')>0, labels_json, move_to_lane_id FROM tickets WHERE id='<ticket>';
SELECT lane_id, left_at IS NULL FROM ticket_lane_visits WHERE ticket_id='<ticket>' ORDER BY id DESC LIMIT 2;
-- live DB:
.backup '<scratchpad>/db-backup.sqlite'
-- bun run pt ticket pr 329 --url <pr-url> --state open
-- bun run pt ticket move 329 --to in-pr --from in-development
PRAGMA integrity_check;
```

New statements in `StateRepository`:

```sql
SELECT * FROM swim_lanes WHERE project_path = ? ORDER BY position;
SELECT id FROM tickets WHERE project_path = ? AND number = ?;
```

## 2026-12-27T08:36:00.000Z — Ticket #329 · Merge Request Review (session 2576ef28)
Test writes ran through `scripts/pt.mjs` on a `test-app` copy, deleted afterwards.

```sql
-- live DB, read-only:
SELECT id, lane_id, json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt'), updated_at FROM tickets WHERE project_path='<main-checkout-path>' AND number=329; -- at start and before merging
SELECT id,name FROM swim_lanes WHERE project_path='<main-checkout-path>' ORDER BY position;
SELECT number,lane_id,title FROM tickets WHERE project_path='<main-checkout-path>' AND number IN (311,312,313,323);
-- on the test copy:
select path from projects where path like '%test-board%';
select project_path,id,name from swim_lanes where project_path like '%test-board%';
PRAGMA integrity_check;
select typeof(description) from tickets where project_path like '%test-board' and number=2;
-- live DB, after merging:
-- node scripts/pt.mjs ticket pr 329 --url <pr-url> --state merged
-- node scripts/pt.mjs ticket move 329 --to in-dev --from in-pr
```

## 2026-12-27 — Ticket #326 · Idea
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `7ba7aaf0-b743-4ad4-ac68-ef6d0c58cfa9`.

```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t326-desc.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' RETURNING number, lane_id, length(description);
UPDATE tickets SET lane_id='prd', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #326 · Product Requirements Document
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `7ba7aaf0-b743-4ad4-ac68-ef6d0c58cfa9`; `<design>` is `85cbe823-60ff-4ab2-9268-6e025800da00`.

```sql
PRAGMA table_info(tickets);
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t326-desc.md') AS TEXT), move_to_lane_id='<design>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='<design>', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #326 · Design
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `7ba7aaf0-b743-4ad4-ac68-ef6d0c58cfa9`; `<design>` is `85cbe823-60ff-4ab2-9268-6e025800da00`. `design.md` held the Design section now at the end of the ticket description.

```sql
SELECT lane_id,move_to_lane_id,full_auto,images_json,checklist_json,next_lane_rules_json FROM tickets WHERE id='<ticket>';
SELECT position,id,name,substr(next_lane_rules_json,1,500) FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, substr(description, instr(description,'## Design'||char(10)),2500) FROM tickets WHERE project_path='<repo>' AND number IN (318,319);
SELECT name,next_lane_id,full_auto FROM swim_lanes WHERE project_path='<repo>' AND id IN ('prd','<design>');
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(COALESCE(NULLIF(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/e3f94acb-0786-4aaf-a3c3-a98e5522d041/Design 1.png'), description=rtrim(description,char(10)) || char(10) || CAST(readfile('<scratchpad>/design.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id, images_json, typeof(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #326 · In Development
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `7ba7aaf0-b743-4ad4-ac68-ef6d0c58cfa9`. The app check ran on an isolated copy made by `bun run test-app`.

```sql
SELECT lane_id,move_to_lane_id,full_auto,next_lane_rules_json,checklist_json,pull_request_url FROM tickets WHERE id='<ticket>';
SELECT position,id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT next_lane_id,full_auto,substr(next_lane_rules_json,1,600) FROM swim_lanes WHERE project_path='<repo>' AND id='in-development';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #326 · Merge Request Review
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `7ba7aaf0-b743-4ad4-ac68-ef6d0c58cfa9`. The app check ran on an isolated copy made by `bun run test-app`, deleted afterwards; that script runs its own queries on the copy.

```sql
SELECT agent_run_json FROM tickets WHERE id='<ticket>';
SELECT lane_id, move_to_lane_id FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(tickets);
SELECT pull_request_url, pull_request_state, full_auto, move_on_complete, checklist_json FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/359', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' RETURNING number, pull_request_url;
PRAGMA integrity_check;
SELECT agent_run_json FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #332 Merge Request Review (session e371eec0)
```sql
SELECT id, lane_id, title, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=332;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(tickets);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/357', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='3af0386a-0843-4f08-b75e-c79a9a0b8ca9' RETURNING number, pull_request_url, lane_id;
PRAGMA integrity_check;
SELECT agent_run_json FROM tickets WHERE id='3af0386a-0843-4f08-b75e-c79a9a0b8ca9';
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='3af0386a-0843-4f08-b75e-c79a9a0b8ca9' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

App checks on isolated copies (`bun run test-app` and a `.backup` for the web server), deleted afterwards:

```sql
UPDATE tickets SET full_auto=0, agent_run_json=NULL;
UPDATE swim_lanes SET full_auto=0, auto_run_json=NULL, orchestrator_poll_active=0;
DELETE FROM user_paths WHERE kind='scan';
```

## 2026-12-27 — Ticket #333 · Idea (session b9fa9473)
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `3279725c-484a-47fb-8ff3-ef57688b74c7`.

```sql
SELECT sql FROM sqlite_master WHERE name='tickets';
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT description, labels_json FROM tickets WHERE project_path='<repo>' AND number=319;
SELECT agent_prompt, output_target FROM swim_lanes WHERE project_path='<repo>' AND id='idea';
SELECT labels_json, count(*) FROM tickets WHERE project_path='<repo>' AND labels_json IS NOT NULL AND labels_json NOT IN ('','[]') GROUP BY labels_json ORDER BY 2 DESC LIMIT 6;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t333-desc.md') AS TEXT), labels_json='["feature","settings"]', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, length(description);
PRAGMA integrity_check;
UPDATE tickets SET labels_json='["feature","ui"]', lane_id='prd', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, labels_json;
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #333 · Product Requirements Document (session 2ef24999)
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `3279725c-484a-47fb-8ff3-ef57688b74c7`.

```sql
.schema tickets
SELECT id,lane_id,move_to_lane_id,length(description),updated_at FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT description FROM tickets WHERE project_path='<repo>' AND lane_id IN ('85cbe823-60ff-4ab2-9268-6e025800da00','in-development','in-pr','in-dev') AND description LIKE '%PRD%' ORDER BY updated_at DESC LIMIT 1;
SELECT branch_name,worktree_path,full_auto,description NOT LIKE '%Open questions%' FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t333-desc.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, length(description);
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd';
PRAGMA integrity_check;
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #333 · Design (session c240b075)
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `3279725c-484a-47fb-8ff3-ef57688b74c7`.

```sql
.schema tickets
.schema swim_lanes
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,full_auto,substr(images_json,1,300) FROM tickets WHERE id='<ticket>';
SELECT number,substr(images_json,1,500),substr(description,-500) FROM tickets WHERE project_path='<repo>' AND number IN (318,322);
SELECT next_lane_id,next_lane_rules_json,full_auto FROM swim_lanes WHERE project_path='<repo>' AND id='85cbe823-60ff-4ab2-9268-6e025800da00';
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_array('<attachments>/Design 1.png','<attachments>/Design 2.png'), description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' AND coalesce(images_json,'') IN ('','[]') RETURNING number, lane_id, images_json, length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #333 · In Development (session 339c90d2)
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `3279725c-484a-47fb-8ff3-ef57688b74c7`; `<copy>` is a scratch copy made by `bun run test-app` and deleted after testing.

```sql
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,full_auto,length(checklist_json) FROM tickets WHERE id='<ticket>';
.schema tickets
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
-- <copy>, once per app scenario
.backup '<copy>/<scenario>/userdata/project999.sqlite'
UPDATE user_paths SET path='<copy>/<scenario>/projects' WHERE kind='scan';
```

## 2026-12-27 — Ticket #333 · Merge Request Review (session 4ba3fea9)
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `3279725c-484a-47fb-8ff3-ef57688b74c7`; `<copy>` is a scratch copy made by `bun run test-app` and deleted after testing.

```sql
SELECT id,lane_id,move_to_lane_id,agent_run_json FROM tickets WHERE project_path='<repo>' AND number=333;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets') WHERE name LIKE '%pr%' OR name LIKE '%github%';
SELECT * FROM pragma_table_info('ticket_prs');
SELECT group_concat(name,' ') FROM pragma_table_info('tickets');
SELECT name FROM sqlite_master WHERE type='table';
SELECT id,name,next_lane_id FROM swim_lanes WHERE project_path='<repo>' AND id IN ('in-pr','in-dev','34cd791f-316b-41d6-973d-a59f26f7cb99','383018b4-53a8-4cf2-9de1-d4fe7e094017');
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/360', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' RETURNING number, lane_id, pull_request_url;
PRAGMA integrity_check;
-- <copy>
.backup '<copy>/userdata/project999.sqlite'
UPDATE user_paths SET path='<copy>/projects' WHERE kind='scan';
-- just before the merge, and after it
SELECT agent_run_json FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #334 (session bec07bd6)
```sql
SELECT * FROM tickets WHERE id='4584b1f3-21a4-4119-88b9-777e6f4f9020';
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t334-desc.md') AS TEXT), labels_json='["chore","release"]', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='4584b1f3-21a4-4119-88b9-777e6f4f9020' RETURNING number, length(description), branch_name, worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='4584b1f3-21a4-4119-88b9-777e6f4f9020' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #334 · Product Requirements Document (session b9fc51ff)
`<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `4584b1f3-21a4-4119-88b9-777e6f4f9020`; `<design>` is `85cbe823-60ff-4ab2-9268-6e025800da00`.
```sql
.schema tickets
SELECT id,lane_id,move_to_lane_id,title,updated_at,length(description) FROM tickets WHERE id='<ticket>';
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || '<design note>', move_to_lane_id='<design>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, move_to_lane_id, branch_name, worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='<design>', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #334 · Design (session 5e5421d5)
`<repo>`, `<ticket>` and `<design>` as above.
```sql
SELECT sql FROM sqlite_master WHERE name IN ('tickets','swim_lanes');
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,images_json,updated_at FROM tickets WHERE id='<ticket>';
SELECT number,substr(images_json,1,600) FROM tickets WHERE images_json LIKE '%Design 1%' ORDER BY updated_at DESC LIMIT 2;
SELECT id,next_lane_id,next_lane_rules_json,full_auto,agent_prompt,agent_file_path,output_target FROM swim_lanes WHERE id='<design>' AND project_path LIKE '%ProjectTracker/electron-app';
SELECT id,next_lane_rules_json,full_auto,move_rules FROM tickets WHERE id='<ticket>' OR (number=319 AND project_path LIKE '%ProjectTracker/electron-app');
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(coalesce(images_json,'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' RETURNING number, images_json;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #334 · In Development (session 57377208)
Live database: `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` and `<ticket>` as above.
```sql
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,full_auto,pull_request_url,checklist_json FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr>', description=description || CAST(readfile('<scratchpad>/note.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

Packaged-app checks on an isolated copy (`.backup` of the live DB), deleted afterwards:

```sql
UPDATE tickets SET images_json=replace(images_json,'<live attachments>/','<copy attachments>/');
UPDATE tickets SET agent_run_json=NULL, full_auto=0, move_on_complete=0, move_to_lane_id=NULL;
UPDATE swim_lanes SET full_auto=0, auto_run_json=NULL, orchestrator_poll_active=0;
DELETE FROM user_paths WHERE kind='scan';
INSERT INTO user_paths(user_id,kind,path) SELECT id,'scan','<scratchpad>/projects' FROM users;
SELECT count(*), sum(images_json LIKE '%/Phase999/attachments/%'), sum(images_json LIKE '%/Project999/attachments/%') FROM tickets;
UPDATE tickets SET title='x' WHERE number=1; -- old database, fails: read-only
SELECT json_extract(images_json,'$[0]') FROM tickets WHERE number=334;
UPDATE tickets SET title='second-launch-marker' WHERE number=334;
SELECT count(*), sum(title='second-launch-marker') FROM tickets;
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #334 · Merge Request Review (session 7439ab36)
Live database: `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` and `<ticket>` as above.
```sql
SELECT id,lane_id,move_to_lane_id,agent_run_json FROM tickets WHERE project_path='<repo>' AND number=334;
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id,full_auto,substr(agent_prompt,1,2500) FROM swim_lanes WHERE id='in-dev' AND project_path='<repo>';
SELECT id,project_path FROM swim_lanes WHERE instr(agent_prompt,'Application Support/Pro')>0 OR instr(orchestrator_prompt,'Application Support/Pro')>0;
SELECT sum(images_json LIKE '%/Project Tracker/attachments/%') FROM tickets; -- each file in snapshots/
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

On isolated copies (`.backup` of the live DB, and a copied snapshot), deleted afterwards:

```sql
UPDATE tickets SET images_json=replace(images_json,'<live attachments>/','<copy attachments>/');
UPDATE tickets SET agent_run_json=NULL, full_auto=0, move_on_complete=0, move_to_lane_id=NULL;
UPDATE swim_lanes SET full_auto=0, auto_run_json=NULL, orchestrator_poll_active=0;
DELETE FROM user_paths WHERE kind='scan';
INSERT INTO user_paths(user_id,kind,path) SELECT id,'scan','<scratchpad>/projects' FROM users;
UPDATE tickets SET title='x' WHERE number=1; -- old database, fails: read-only
SELECT count(*), sum(images_json LIKE '%/Phase999/attachments/%'), sum(images_json LIKE '%/Project999/attachments/%') FROM tickets;
SELECT number,title FROM tickets WHERE title='t334 persist check';
```

## 2026-12-27 — ticket #336 (session fa2928c4)
```sql
SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=336;
SELECT id,name,position FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT '<db>', lane_id, updated_at FROM tickets WHERE number=336 AND project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t336-desc.md') AS TEXT), labels_json='["feature","agents"]', updated_at='2026-12-27T17:58:55.000Z' WHERE id='7f696bb0-718d-4c37-b2c9-feec3f036b23';
UPDATE tickets SET lane_id='prd', move_to_lane_id=NULL, updated_at='2026-12-27T17:58:55.000Z' WHERE id='7f696bb0-718d-4c37-b2c9-feec3f036b23';
PRAGMA integrity_check;
SELECT lane_id, labels_json, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='7f696bb0-718d-4c37-b2c9-feec3f036b23';
```

## 2026-12-27 — ticket #336 · PRD (session 6357452b)
Live database: `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` = the main checkout path, `<ticket>` = `7f696bb0-718d-4c37-b2c9-feec3f036b23`.
```sql
PRAGMA table_info(tickets);
SELECT number,lane_id,move_to_lane_id,length(description) dl,checklist_json,agent_run_json,updated_at FROM tickets WHERE id='<ticket>';
SELECT position,id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,entered_at,left_at,backfilled FROM ticket_lane_visits WHERE ticket_id='<ticket>';
SELECT images_json, next_lane_rules_json, worktree_path, branch_name, full_auto, move_on_complete, move_to_lane_id FROM tickets WHERE id='<ticket>';
SELECT number,substr(description,1,1500) FROM tickets WHERE number=326 AND project_path='<repo>';
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/new.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING typeof(description), length(description);
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd';
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #336 · Design (session 226d82e8)
Live database: `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` and `<ticket>` as above, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. Stitch generation (project 11619235795664756494) timed out with no screen, so Design 1 is the HTML mock `Design/t336-open-tab-button.html`.
```sql
SELECT number,lane_id,move_to_lane_id,full_auto,move_on_complete,images_json,next_lane_rules_json FROM tickets WHERE id='<ticket>';
SELECT position,id,name,full_auto FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,images_json FROM tickets WHERE images_json LIKE '%Design%' ORDER BY updated_at DESC LIMIT 4;
SELECT next_lane_id,next_lane_rules_json FROM swim_lanes WHERE id='<design>' AND project_path='<repo>';
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' ORDER BY number DESC LIMIT 25;
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, images_json, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #336 · In Development (session 75504fd9)
No new app queries: `workflowSummaries` now also reads `orchestrator_host` from the lane rows it already loads.

Live database: `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` and `<ticket>` as above.
```sql
SELECT number,lane_id,move_to_lane_id,full_auto,move_on_complete,next_lane_rules_json FROM tickets WHERE id='<ticket>';
SELECT id,name,next_lane_id,next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' AND id IN ('in-development','in-pr');
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr-url>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

On an isolated copy (`bun run test-app`), deleted afterwards; `<board>` is its throwaway `test-board`:
```sql
UPDATE tickets SET full_auto=0, move_on_complete=0;
UPDATE swim_lanes SET full_auto=0;
SELECT t.number, v.entered_at FROM tickets t JOIN ticket_lane_visits v ON v.ticket_id=t.id AND coalesce(v.left_at,'')='' WHERE t.project_path='<repo>' AND t.number IN (336,334,332,326,329,335,327) ORDER BY 2 DESC;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(agents);
SELECT name FROM sqlite_master WHERE type='table';
UPDATE tickets SET lane_id='idea' WHERE project_path='<repo>' AND number=327;
UPDATE tickets SET agent_run_json=json_set(agent_run_json,'$.tabTitle','gone-tab') WHERE project_path='<repo>' AND number=329;
SELECT number, lane_id, json_extract(agent_run_json,'$.tabTitle') FROM tickets WHERE project_path LIKE '%electron-app' AND number IN (327,329);
SELECT * FROM user_settings LIMIT 3;
PRAGMA table_info(user_settings);
PRAGMA table_info(users);
SELECT DISTINCT key FROM user_settings;
SELECT path FROM projects WHERE path LIKE '%test-board';
SELECT name FROM pragma_table_info('projects') WHERE name LIKE 'lead%';
SELECT id,name FROM swim_lanes WHERE project_path LIKE '%test-board';
UPDATE projects SET lead_orchestrator_prompt='- Reply ok and stop. Do not run any tools.', lead_orchestrator_poll_active=0, lead_orchestrator_agent_id='claude-code', lead_orchestrator_model='haiku' WHERE path='<board>';
UPDATE user_settings SET value=json_set(value,'$."<board>"',json_set(coalesce(json_extract(value,'$."<board>"'),'{}'),'$.autoRunDefaults',json('{"terminalId":"ghostty"}'))) WHERE key='board_preferences';
SELECT json_extract(value,'$."<board>"') FROM user_settings WHERE key='board_preferences';
```

## 2026-12-27 — ticket #336 · Merge Request Review (session 66a21215)
No new app queries.

Live database, `<repo>` and `<ticket>` as above.
```sql
SELECT agent_run_json, lane_id, move_to_lane_id FROM tickets WHERE id='<ticket>';
SELECT position,id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id,name,next_lane_id,next_lane_rules_json,closes_ticket FROM swim_lanes WHERE project_path='<repo>' AND position>=9;
SELECT pull_request_url,full_auto,move_on_complete,move_to_lane_id FROM tickets WHERE id='<ticket>';
SELECT agent_run_json FROM tickets WHERE project_path='<repo>' AND number=336;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

On an isolated copy (`bun run test-app`), deleted afterwards:
```sql
UPDATE tickets SET full_auto=0, move_on_complete=0;
UPDATE swim_lanes SET full_auto=0;
UPDATE tickets SET lane_id='idea' WHERE project_path='<repo>' AND number=327;
UPDATE tickets SET agent_run_json=json_set(agent_run_json,'$.tabTitle','gone-tab') WHERE project_path='<repo>' AND number=329;
SELECT count(*) FROM tickets WHERE full_auto=1;
SELECT path FROM projects WHERE path LIKE '%test-board';
SELECT DISTINCT user_id FROM user_settings WHERE key='board_preferences';
SELECT number, json_extract(agent_run_json,'$.tabTitle'), json_extract(agent_run_json,'$.mode'), json_extract(agent_run_json,'$.status') FROM tickets WHERE project_path='<repo>' AND number IN (336,334,332,326,329,335,327);
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT count(*) FROM tickets WHERE project_path='<repo>';
UPDATE projects SET lead_orchestrator_prompt='- Reply ok and stop. Do not run any tools.', lead_orchestrator_poll_active=0, lead_orchestrator_agent_id='claude-code', lead_orchestrator_model='haiku' WHERE path='<board>';
UPDATE user_settings SET value=json_set(value,'$."<board>"',json_set(coalesce(json_extract(value,'$."<board>"'),'{}'),'$.autoRunDefaults',json('{"terminalId":"ghostty"}'))) WHERE key='board_preferences';
SELECT json_extract(value,'$."<board>".autoRunDefaults') FROM user_settings WHERE key='board_preferences';
SELECT lead_orchestrator_model FROM projects WHERE path='<board>';
```

## 2026-12-27 — Ticket #337 · Idea → PRD
Read the ticket and board lanes, sampled a PRD-lane ticket for format, wrote the description and labels, and moved the ticket.

```sql
SELECT * FROM tickets WHERE id='7f4399da-d980-411f-8bc8-562fb2760b63';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, substr(description,1,900), labels_json FROM tickets WHERE project_path='<repo>' AND lane_id='prd' AND description<>'' ORDER BY updated_at DESC LIMIT 1;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t337-desc.md') AS TEXT), labels_json='["chore","agents"]', lane_id='prd', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='7f4399da-d980-411f-8bc8-562fb2760b63' AND lane_id='idea' RETURNING number, lane_id, length(description), branch_name, worktree_path;
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #337 · PRD → In Development
Read the ticket and board lanes, appended the PRD to the description, set the Next Lane, and moved the ticket.

```sql
.schema tickets
.schema swim_lanes
SELECT * FROM tickets WHERE id='7f4399da-d980-411f-8bc8-562fb2760b63';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
SELECT CAST(description AS TEXT) FROM tickets WHERE id='7f4399da-d980-411f-8bc8-562fb2760b63';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/new.md') AS TEXT), move_to_lane_id='in-development', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='7f4399da-d980-411f-8bc8-562fb2760b63' AND lane_id='prd' RETURNING number,length(description),move_to_lane_id,branch_name,worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='7f4399da-d980-411f-8bc8-562fb2760b63' AND lane_id='prd' RETURNING number,lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #337 · In Development → Merge Request Review
Read the ticket and board lanes, probed the Auto Run dialog on an isolated copy of the DB, then saved the PR link and moved the ticket.

```sql
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,branch_name,worktree_path,pull_request_url,checklist_json FROM tickets WHERE id='7f4399da-d980-411f-8bc8-562fb2760b63';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr-url>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='7f4399da-d980-411f-8bc8-562fb2760b63' AND lane_id='in-development' RETURNING number,lane_id,pull_request_url;
PRAGMA integrity_check;
```

Isolated copy only (`bun run test-app`):

```sql
SELECT path FROM projects WHERE path LIKE '%test-board';
.schema tickets
.schema swim_lanes
SELECT id,name,auto_run_model FROM swim_lanes WHERE project_path='<board>';
SELECT substr(value,1,300) FROM user_settings WHERE key LIKE '%etect%';
SELECT DISTINCT key FROM user_settings;
INSERT INTO tickets(id,project_path,lane_id,number,title,description,created_at) VALUES('t337-probe','<board>','idea',1,'Probe','','2026-12-27T00:00:00.000Z');
SELECT id,lane_id FROM tickets WHERE project_path='<board>';
INSERT INTO swim_lanes(id,project_path,name,agent_prompt,agent_file_path,position) VALUES('idea','<board>','Idea','Reply ok.','',0);
```

## 2026-12-27 — Ticket #337 · Merge Request Review → Release
Recorded the ticket's run for the ownership check, checked which lane earlier tickets moved to, re-read the run before merging, and moved the ticket after the merge.

```sql
.schema tickets
.schema swim_lanes
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=337;
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM swim_lanes WHERE project_path='<repo>' AND id='in-pr';
SELECT t.number,v.lane_id,v.entered_at FROM ticket_lane_visits v JOIN tickets t ON t.id=v.ticket_id WHERE t.project_path='<repo>' AND t.number IN (331,332,333,336) ORDER BY v.entered_at DESC LIMIT 14;
SELECT move_to_lane_id,move_on_complete,full_auto,move_rules,next_lane_rules_json,pull_request_url FROM tickets WHERE project_path='<repo>' AND number=337;
SELECT lane_id, json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path='<repo>' AND number=337;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='7f4399da-d980-411f-8bc8-562fb2760b63' AND lane_id='in-pr' RETURNING number,lane_id;
PRAGMA integrity_check;
```

Isolated copy only (`bun run test-app`):

```sql
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT l.id,l.name,l.auto_run_model FROM swim_lanes l WHERE project_path LIKE '%test-board%';
SELECT number,lane_id FROM tickets WHERE number=337;
INSERT INTO swim_lanes(id,project_path,name,agent_prompt,agent_file_path,position) VALUES('idea','<board>','Idea','Reply ok.','',0);
INSERT INTO tickets(id,project_path,lane_id,number,title,description,created_at) VALUES('t337-probe','<board>','idea',1,'Probe','','2026-12-27T00:00:00.000Z');
SELECT value FROM user_settings WHERE key='board_preferences' AND value LIKE '%test-board%';
```

## 2026-12-27 — Follow-up tickets from #322
Live database `~/Library/Application Support/Project999/project999.sqlite`. Two tickets added to `backlog`: the hover highlight bug and the Swimlane Store rename.

```sql
SELECT sql FROM sqlite_master WHERE name='tickets';
SELECT max(number) FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app';
SELECT number,title,lane_id FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number>=311 ORDER BY number;
SELECT * FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=313;
.backup '<scratchpad>/db-backup.sqlite'
BEGIN IMMEDIATE;
INSERT INTO tickets (id,project_path,lane_id,number,title,description,created_at,updated_at,labels_json) SELECT '<uuid>','/Users/nicktag/Code/Projects/ProjectTracker/electron-app','af61e99e-30c1-407c-a215-d9b479ab84f9',max(number)+1,'<title>',CAST(readfile('<scratchpad>/<file>.md') AS TEXT),strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),<labels or NULL> FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' RETURNING number,title,lane_id,typeof(description),length(description);  -- run twice
COMMIT;
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #327 · Design
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<ticket>` is `eb1c604b-eebb-4911-ac25-a6755083488a`; `<design>` is `85cbe823-60ff-4ab2-9268-6e025800da00`. Design 1 is a screenshot of the HTML mock `Design/t327-row-hover.html`.

```sql
SELECT lane_id,move_to_lane_id,full_auto,images_json FROM tickets WHERE id='<ticket>';
SELECT images_json FROM tickets WHERE id='6ce9e6f9-4d6a-4e0b-827b-3535328d0ba7';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(COALESCE(NULLIF(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/3bd4af4c-1813-4324-ae0d-3bc75b18837e/Design 1.png'), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id, images_json;
## 2026-12-27 — Ticket #335 In Development lane (session cbb7d161)
Live database `~/Library/Application Support/Project999/project999.sqlite`. Read the board and saved prompts for the query audit, filed slices 2–6 and two audit findings as #338–#344, and wrote the pattern review into #335.

```sql
SELECT version FROM schema_meta;
SELECT id,name,position,full_auto,next_lane_id FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id,lane_id,title,move_to_lane_id,next_lane_rules_json,full_auto,checklist_json,json_extract(agent_run_json,'$.sessionId') FROM tickets WHERE project_path='<repo>' AND number IN (335,329);
SELECT number,lane_id,title,labels_json FROM tickets WHERE project_path='<repo>' AND number>=325 ORDER BY number;
SELECT project_path,id,name,length(agent_prompt),instr(agent_prompt,'sqlite')>0,instr(orchestrator_prompt,'sqlite')>0,instr(current_agent_orchestrator_prompt,'sqlite')>0 FROM swim_lanes WHERE agent_prompt LIKE '%sqlite%' OR orchestrator_prompt LIKE '%sqlite%' OR current_agent_orchestrator_prompt LIKE '%sqlite%';
SELECT path, instr(lead_orchestrator_prompt,'sqlite')>0 FROM projects WHERE lead_orchestrator_prompt IS NOT NULL;
SELECT key,length(value),instr(value,'sqlite')>0 FROM user_settings WHERE key LIKE '%prompt%';
SELECT value FROM user_settings WHERE key='default_agent_orchestrator_prompt';
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND lane_id<>'in-production' ORDER BY number;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%test-app%' OR title LIKE '%seed%' OR title LIKE '%dbQuery%' OR title LIKE '%sqlite%' OR title LIKE '%API%' OR description LIKE '%seed-tickets%');
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```

Through the ticket CLI:

```
pt ticket get 335
pt ticket get 335 --fields description
pt ticket create --title <t> --lane backlog --description-file <f> --labels <l>   (7 times: #338–#344)
pt ticket update 335 --description-file <f>
pt ticket pr 335 --url <url> --state open
pt ticket move 335 --to in-pr --from in-development
```

## 2026-12-27 — Ticket #333 · hide the setting when forced off (session 4ba3fea9)
No live database writes. `<copy>` is a scratch copy made by `bun run test-app` and deleted after testing.

```sql
.backup '<copy>/userdata/phase999.sqlite'
UPDATE user_paths SET path='<copy>/projects' WHERE kind='scan';
```

## 2026-12-27 — ticket #325 Merge Request Review (session 8eb26574)
```sql
-- live DB (Project999)
SELECT agent_run_json, lane_id FROM tickets WHERE project_path='<repo>' AND number=325;
PRAGMA table_info(tickets);
SELECT id,name,origin_project_path,updated_at FROM workflow_store WHERE name IN ('Development Company','Influencer Content Team');
SELECT path FROM projects WHERE path LIKE '%zz-persona%';
SELECT count(*) FROM swim_lanes WHERE project_path LIKE '%zz-persona%';
SELECT count(*) FROM workflows WHERE project_path LIKE '%zz-persona%';
PRAGMA table_info(workflow_store);
SELECT substr(lanes_json,1,300) FROM workflow_store WHERE name='Development Company';
SELECT lanes_json FROM workflow_store WHERE name = ?;  -- read-only diff vs repo sources, both workflows
-- isolated test-app copy (phase999.sqlite)
SELECT path FROM projects WHERE path LIKE '%pt-test-app%';
-- via app IPC on the copy: deleteWorkflowStoreEntry x2, then publish.mjs publish + verify
```

## 2026-12-27 — ticket #335 Merge Request Review (session d58d1523)
Live database, read-only apart from the final move:

```sql
SELECT id,lane_id,move_to_lane_id,branch,agent_run_json FROM tickets WHERE project_path='<repo>' AND number=335; -- failed: no such column: branch
SELECT id,lane_id,move_to_lane_id,next_lane_rules_json,branch_name,worktree_path,pull_request_url,pull_request_state,agent_run_json,checklist_json FROM tickets WHERE project_path='<repo>' AND number=335;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND number IN (329,338,339,340,341,342,343,344);
SELECT id,name,next_lane_id FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,agent_run_json FROM tickets WHERE project_path='<repo>' AND number=335; -- again just before merging
```

Correcting the #338 description after the code review:

```sql
SELECT number,description FROM tickets WHERE project_path='<repo>' AND number IN (338,339,340);
.backup '<scratchpad>/db-backup.sqlite'
-- write: pt ticket update 338 --description-file <f>
PRAGMA integrity_check;
SELECT number,lane_id,typeof(description),instr(description,?) FROM tickets WHERE number=338 AND project_path='<repo>';
```

Through the ticket CLI, after the merge:

```
pt ticket pr 335 --url <url> --state merged
pt ticket move 335 --to in-dev --from in-pr
```

## 2026-12-27 — ticket #325 Merge Request Review, post-merge (session 8eb26574)
```sql
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt'), lane_id, pull_request_url FROM tickets WHERE project_path='<repo>' AND number=325;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' AND name LIKE '%Dev Env%';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT project_path,name FROM workflows WHERE store_entry_id IN ('<dev-company-entry>','<influencer-entry>');
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #333 · PR #367 Merge Request Review (session a23f1350)
```sql
-- live DB (Project999)
SELECT agent_run_json, lane_id, move_to_lane_id FROM tickets WHERE project_path='<repo>' AND number=333;
-- isolated test-app copies (x3: normal, PHASE999_DISABLE_GPU=1, =false), via bun run test-app
.backup '<copy>/userdata/phase999.sqlite'
UPDATE user_paths SET path='<copy>/projects' WHERE kind='scan';
```

## 2026-12-27 — Ticket #333 · PR #367 Merge Request Review, post-merge (session a23f1350)
```sql
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt'), lane_id, pull_request_url FROM tickets WHERE project_path='<repo>' AND number=333;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/367', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' RETURNING number, pull_request_url;
PRAGMA integrity_check;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #328 In Development, re-move after merging main (session 9318e783)
```sql
SELECT lane_id, move_to_lane_id, pull_request_url, updated_at FROM tickets WHERE id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3';
SELECT lane_id, entered_at, left_at FROM ticket_lane_visits WHERE ticket_id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3' ORDER BY entered_at DESC LIMIT 4;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='https://github.com/notTag/ProjectTrackerElectronApp/pull/370', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3' AND lane_id='in-development';
PRAGMA integrity_check;
SELECT lane_id, move_to_lane_id, pull_request_url, updated_at FROM tickets WHERE id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3';
SELECT lane_id, entered_at FROM ticket_lane_visits WHERE ticket_id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3' ORDER BY entered_at DESC LIMIT 2;
```

## 2026-12-27 — ticket #325 live store republish of "Development Company" (session 8eb26574)
```sql
-- live DB; store writes went through the running app's IPC (deleteWorkflowStoreEntry, then create/publish on a scratch board)
.backup '<scratchpad>/db-backup-republish.sqlite'
PRAGMA integrity_check;  -- on the backup
SELECT * FROM workflow_store WHERE name='Development Company';
SELECT v.* FROM workflow_store_versions v JOIN workflow_store s ON s.id=v.entry_id WHERE s.name='Development Company';
SELECT path FROM user_paths WHERE kind='scan';
SELECT count(*) FROM projects;
SELECT count(*) FROM workflows WHERE store_entry_id=(SELECT id FROM workflow_store WHERE name='Development Company');
SELECT path FROM projects WHERE path LIKE '%zz-persona%';
SELECT lanes_json FROM workflow_store WHERE name = ?;  -- read-only diff vs repo sources, both workflows
SELECT instr(lanes_json,'Do not tick the checklist yet')>0 FROM workflow_store WHERE name='Development Company';
SELECT count(*) FROM workflow_store WHERE name IN ('Development Company','Influencer Content Team');
SELECT count(*) FROM projects WHERE path LIKE '%zz-persona%';
SELECT count(*) FROM workflows WHERE project_path LIKE '%zz-persona%';
SELECT count(*) FROM swim_lanes WHERE project_path LIKE '%zz-persona%';
## 2026-12-27 — Ticket #330 · Product Requirements Document
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `0b7b29c2-2bab-4e5e-8dc6-b3072a619039`. `<design>` is lane `85cbe823-60ff-4ab2-9268-6e025800da00` ("Design").

```sql
SELECT id, lane_id, move_to_lane_id, title, length(description) FROM tickets WHERE project_path='<repo>' AND number=330;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT group_concat(name) FROM pragma_table_info('tickets');
SELECT number, substr(description, 1, 300) FROM tickets WHERE project_path='<repo>' AND description LIKE '%## PRD%' ORDER BY updated_at DESC LIMIT 1;
SELECT branch_name, worktree_path FROM tickets WHERE id='<ticket>';
SELECT substr(description, instr(description,'## PRD')-5, 400) FROM tickets WHERE description LIKE '%docs/prd/%' ORDER BY updated_at DESC LIMIT 1;
.backup '<scratchpad>/db-backup.sqlite'
BEGIN;
UPDATE tickets SET description = description || CAST(readfile('<scratchpad>/prd-section.md') AS TEXT), move_to_lane_id='<design>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd';
UPDATE tickets SET lane_id='<design>', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd';
COMMIT;
SELECT number, lane_id, move_to_lane_id, typeof(description), length(description) FROM tickets WHERE id='<ticket>';
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #330 · Design (session 83ff9025)
Live database: `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`, `<ticket>` = `0b7b29c2-2bab-4e5e-8dc6-b3072a619039`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. Stitch generation (project 11619235795664756494) timed out with no screen, so Design 1 is the HTML mock `Design/t330-hide-from-right-click.html`.
```sql
SELECT number,lane_id,move_to_lane_id,images_json FROM tickets WHERE id='<ticket>';
SELECT number,images_json FROM tickets WHERE images_json LIKE '%Design 1%' ORDER BY updated_at DESC LIMIT 2;
SELECT position,id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, images_json;
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #330 · In Development (session dc2dad4f)
Live database: `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`, `<ticket>` = `0b7b29c2-2bab-4e5e-8dc6-b3072a619039`. Moved In Development → Merge Request Review (`in-pr`), PR #372. The live-app check ran on an isolated copy made by `bun run test-app` (its queries are in that script).
```sql
.backup '<scratchpad>/db-backup.sqlite'
SELECT id, lane_id, title, move_to_lane_id FROM tickets WHERE project_path = '<repo>' AND number = 330;
SELECT id, name FROM swim_lanes WHERE project_path = '<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
SELECT pull_request_json, branch, worktree FROM tickets WHERE id = '<ticket>'; -- failed: no such column
SELECT pull_request_url, pull_request_state, branch_name, worktree_path FROM tickets WHERE id = '<ticket>';
UPDATE tickets SET lane_id = 'in-pr', move_to_lane_id = NULL, pull_request_url = 'https://github.com/notTag/ProjectTrackerElectronApp/pull/372', pull_request_state = 'open', updated_at = '2026-12-27T23:51:14.000Z' WHERE id = '<ticket>';
SELECT lane_id, pull_request_url, pull_request_state, updated_at FROM tickets WHERE id = '<ticket>';
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #330 · Merge Request Review (session 7cb77055)
Live database: `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`, `<ticket>` = `0b7b29c2-2bab-4e5e-8dc6-b3072a619039`.
```sql
SELECT agent_run_json, lane_id, github_pr_url FROM tickets WHERE project_path = '<repo>' AND number = 330; -- failed: no such column
SELECT agent_run_json, lane_id, move_to_lane_id FROM tickets WHERE project_path = '<repo>' AND number = 330;
SELECT group_concat(name, ',') FROM pragma_table_info('tickets');
SELECT pull_request_url FROM tickets WHERE id = '<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path = '<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
SELECT id, number, title, labels_json, checklist_json, full_auto, move_on_complete, version, lane_position, created_at FROM tickets WHERE project_path = '<repo>' AND lane_id = '<backlog>' ORDER BY created_at DESC LIMIT 1;
SELECT max(number) FROM tickets WHERE project_path = '<repo>';
SELECT number, title FROM tickets WHERE project_path = '<repo>' AND (title LIKE '%before%save%' OR title LIKE '%side effect%');
BEGIN; INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at, updated_at, labels_json, checklist_json, full_auto, move_on_complete) SELECT lower(hex(randomblob(16))), '<repo>', '<backlog>', max(number)+1, 'Side effects run before the save they depend on succeeds', CAST(readfile('<scratchpad>/desc.md') AS TEXT), '<now>', '<now>', '["bug"]', '[]', 0, 0 FROM tickets WHERE project_path = '<repo>'; COMMIT;
SELECT number, typeof(description) FROM tickets WHERE project_path = '<repo>' ORDER BY created_at DESC LIMIT 1;
PRAGMA integrity_check;
```
`<backlog>` = `af61e99e-30c1-407c-a215-d9b479ab84f9`. Filed #350 from the bugs.md pattern review.

## 2026-12-27 — Ticket #327 · In Development
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `eb1c604b-eebb-4911-ac25-a6755083488a`.

```sql
-- READ: ticket row before the lane move
SELECT id, lane_id, title, move_to_lane_id FROM tickets WHERE project_path = '<repo>' AND number = 327;
-- READ: board lanes, to find the Merge Request lane id
SELECT id, name FROM swim_lanes WHERE project_path = '<repo>' ORDER BY position;
-- UPDATE: In Development → Merge Request Review (in-pr)
UPDATE tickets SET lane_id = 'in-pr', move_to_lane_id = NULL, updated_at = '2026-12-27T23:45:25.000Z' WHERE id = '<ticket>';
-- READ: confirm the move
SELECT lane_id FROM tickets WHERE id = '<ticket>';
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #327 · Merge Request Review
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `eb1c604b-eebb-4911-ac25-a6755083488a`. The app run used an isolated copy (`bun run test-app`), not this database.

```sql
-- READ: ownership check, ticket run + columns
SELECT agent_run_json FROM tickets WHERE project_path = '<repo>' AND number = 327;
PRAGMA table_info(tickets);
SELECT pull_request_url, lane_id FROM tickets WHERE id = '<ticket>';
-- UPDATE: GitHub PR link field
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url = 'https://github.com/notTag/ProjectTrackerElectronApp/pull/371', updated_at = '<now>' WHERE id = '<ticket>' RETURNING pull_request_url;
PRAGMA integrity_check;
-- READ: bug pattern review, look for existing contrast/theme tickets and next number
SELECT number, lane_id, title FROM tickets WHERE project_path = '<repo>' AND (title LIKE '%contrast%' OR title LIKE '%theme%' OR title LIKE '%hover%') ORDER BY number DESC LIMIT 15;
SELECT max(number) FROM tickets WHERE project_path = '<repo>';
SELECT id, name FROM swim_lanes WHERE project_path = '<repo>' ORDER BY position LIMIT 3;
-- INSERT: mitigation ticket #349 (lane_id first written as 'backlog', fixed below)
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at, updated_at, labels_json, checklist_json) SELECT lower(hex(randomblob(16))), '<repo>', 'backlog', max(number)+1, 'Theme tokens have no contrast check across all themes', CAST(readfile('<scratchpad>/desc.txt') AS TEXT), '<now>', '<now>', '["bug"]', '[]' FROM tickets WHERE project_path = '<repo>' RETURNING number, lane_id, typeof(description);
PRAGMA integrity_check;
-- UPDATE: #349 into the real backlog lane id
UPDATE tickets SET lane_id = 'af61e99e-30c1-407c-a215-d9b479ab84f9', updated_at = '<now>' WHERE project_path = '<repo>' AND number = 349 AND lane_id = 'backlog' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-27 — Ticket #327 · Merge Request Review, post-merge
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `eb1c604b-eebb-4911-ac25-a6755083488a`.

```sql
-- READ: ownership re-check before merge
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path = '<repo>' AND number = 327;
SELECT json_extract(agent_run_json,'$.sessionId') FROM tickets WHERE id = '<ticket>';
-- READ: In Dev Env lane lookup; no match, so no move (open question)
SELECT id FROM swim_lanes WHERE project_path = '<repo>' AND name = 'In Dev Env';
SELECT id, name FROM swim_lanes WHERE project_path = '<repo>' ORDER BY position;
```

## 2026-12-27 — Ticket #327 · move to In Dev Env (`in-dev`)
Live database `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` is `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`; `<ticket>` is `eb1c604b-eebb-4911-ac25-a6755083488a`.

```sql
PRAGMA table_info(swim_lanes);
SELECT number, lane_id FROM tickets WHERE project_path = '<repo>' AND number IN (325,333,335,327);
SELECT next_lane_id FROM swim_lanes WHERE project_path = '<repo>' AND id = 'in-pr';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id = 'in-dev', move_to_lane_id = NULL, updated_at = '<now>' WHERE id = '<ticket>' AND lane_id = 'in-pr' RETURNING lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #330 · post-merge (session 7cb77055)
Live database: `~/Library/Application Support/Project999/project999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/ProjectTracker/electron-app`, `<ticket>` = `0b7b29c2-2bab-4e5e-8dc6-b3072a619039`. PR #372 merged as ee7b47c; moved Merge Request Review (`in-pr`) → Release (`in-dev`), the board's stand-in for "In Dev Env".
```sql
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE project_path = '<repo>' AND number = 330;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id = 'in-dev', move_to_lane_id = NULL, pull_request_state = 'merged', pull_request_merged_at = '2026-12-28T00:05:09.000Z', updated_at = '2026-12-28T00:05:09.000Z' WHERE id = '<ticket>' AND lane_id = 'in-pr' RETURNING number, lane_id, pull_request_state;
PRAGMA integrity_check;
```

## 2026-12-27 — ticket #328 Merge Request Review (session 521d6fa9)
```sql
SELECT agent_run_json, lane_id, pr_url FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=328;  -- failed: no pr_url column
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' AND number=328;
PRAGMA table_info(tickets);
SELECT id, name FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/ProjectTracker/electron-app' ORDER BY position;
SELECT pull_request_url, move_to_lane_id FROM tickets WHERE id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3';
-- bun run test-app: .backup of the live DB into its scratch userdata, app run against the copy
```

## 2026-12-27 — ticket #328 Merge Request Review, post-merge (session 521d6fa9)
```sql
SELECT json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt'), lane_id FROM tickets WHERE project_path='<repo>' AND number=328;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, pull_request_state='merged', pull_request_merged_at='2026-12-28T00:08:30.000Z', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3' AND lane_id='in-pr' RETURNING number, lane_id, pull_request_url;
PRAGMA integrity_check;
SELECT pull_request_state, pull_request_merged_at, count(*) FROM tickets WHERE project_path='<repo>' AND pull_request_state IS NOT NULL GROUP BY 1 ORDER BY 3 DESC LIMIT 5;
UPDATE tickets SET pull_request_merged_at='2026-12-28T00:08:30Z' WHERE id='16e7a8b1-dc74-45ee-adc2-ef6048d711c3' RETURNING lane_id, pull_request_state, pull_request_merged_at;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #351 Idea (session 32231a5f)
`<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `be37da9e-9f05-4436-ad78-67601c2c7555`. Reads used `-readonly` / `mode=ro`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id, name, origin_project_path, created_at, updated_at, json_array_length(lanes_json) FROM workflow_store;
SELECT project_path, id, name, store_entry_id, synced_at, position FROM workflows ORDER BY 1, position;
SELECT path FROM projects;
SELECT lanes_json, prompts_json FROM workflow_store WHERE id='44fc6bbd-0846-4551-a67e-91e08f81fbd9';
SELECT id, name, lanes_json FROM workflows WHERE project_path=?;  -- syzr, syzr-website, Dawn-Security-Project, P999-Web, Space-Tag-App, golden-lock
SELECT name FROM swim_lanes WHERE project_path=? ORDER BY position;  -- same boards
SELECT name, agent_file_path, orchestrator_file_path FROM swim_lanes WHERE project_path='/Users/nicktag/Code/Projects/syzr' AND (agent_file_path LIKE '%Idea%' OR orchestrator_file_path LIKE '%Idea%');
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%workflow%' OR description LIKE '%different prompt%') ORDER BY number DESC LIMIT 25;
SELECT number, description FROM tickets WHERE project_path='<repo>' AND number IN (346,348);
SELECT number, branch_name, worktree_path FROM tickets WHERE worktree_path IS NOT NULL ORDER BY created_at DESC LIMIT 3;
SELECT '#'||number||char(10)||description FROM tickets WHERE project_path='<repo>' AND number IN (323,309,308,293,312);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t351.md') AS TEXT), branch_name='t351-issue-when-adding', worktree_path='<repo>/.worktrees/t351', lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, branch_name, worktree_path, typeof(description), length(description);
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #351 PRD (session cb18898f)
`<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `be37da9e-9f05-4436-ad78-67601c2c7555`. Reads used `-readonly`.
```sql
SELECT lane_id, move_to_lane_id, updated_at, length(description), substr(description,1,300) FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(tickets);
SELECT branch_name, worktree_path, move_rules, next_lane_rules_json, checklist_json FROM tickets WHERE id='<ticket>';
SELECT number,lane_id FROM tickets WHERE project_path='<repo>' AND number IN (312,323);
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/after.md') AS TEXT), move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING lane_id, move_to_lane_id, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, branch_name, worktree_path;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #351 In Development (session 560351b6)
`<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `be37da9e-9f05-4436-ad78-67601c2c7555`.

New in the app code (`stateRepository.ts`)
```sql
SELECT name FROM workflows WHERE project_path = ? AND id = ?;  -- active workflow's name, for the lane's own prompt folder
UPDATE swim_lanes SET agent_file_path = ?, orchestrator_file_path = ? WHERE project_path = ? AND id = ?;  -- published lane that got its own folder
```
A workflow's new paths are part of the existing `INSERT INTO workflows` / `UPDATE workflows SET lanes_json`.

Test app, on a throwaway copy of the database
```sql
SELECT id,name FROM workflow_store;
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT kind,path FROM user_paths WHERE kind='scan';
SELECT name,id,store_entry_id FROM workflows WHERE project_path LIKE '%test-board';
SELECT w.name, json_extract(l.value,'$.name'), json_extract(l.value,'$.agent_file_path') FROM workflows w, json_each(w.lanes_json) l WHERE w.project_path LIKE '%test-board' AND w.name='Development Workflow';
SELECT json_extract(p.value,'$.agent') FROM workflow_store, json_each(prompts_json) p WHERE name='Development Workflow' AND p.key='idea';
```

Live database
```sql
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, move_to_lane_id FROM tickets WHERE id='<ticket>';
SELECT count(*) FROM tickets WHERE number=9046;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #351 Merge Request Review (session d77ddfb8)
`<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `be37da9e-9f05-4436-ad78-67601c2c7555`. Reads used `-readonly` / `mode=ro`.

Live database
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=351;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
SELECT pull_request_url, updated_at FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/Phase999/pull/379', updated_at='<now>' WHERE id='<ticket>';
SELECT pull_request_url FROM tickets WHERE id='<ticket>';
PRAGMA integrity_check;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND number=352;
SELECT lane_id, substr(description,1,5000) FROM tickets WHERE number=352 AND project_path='<repo>';
```

Test app, on a throwaway copy of the database
```sql
SELECT id,name,origin_project_path,json_array_length(lanes_json) FROM workflow_store;
SELECT path,active_workflow_id FROM projects WHERE path LIKE '%test-board%';
SELECT id,name,project_path FROM workflows WHERE project_path LIKE '%test-board%';
SELECT w.name, w.synced_at IS NOT NULL, json_extract(l.value,'$.name'), json_extract(l.value,'$.agent_file_path') FROM workflows w, json_each(w.lanes_json) l WHERE w.project_path LIKE '%test-board' AND w.name IN ('Development Company','GenDev-Test') AND json_extract(l.value,'$.agent_file_path')<>'';
SELECT count(*) FROM workflows WHERE project_path LIKE '%test-board';
SELECT agent_file_path FROM swim_lanes WHERE id='collide';
SELECT prompts_json FROM workflow_store WHERE name=?;
SELECT lanes_json FROM workflows WHERE name=? AND project_path LIKE '%test-board';
```

Merge, live database
```sql
SELECT lane_id, json_extract(agent_run_json,'$.sessionId'), pull_request_url FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #352 Idea lane (session 3f7dff8a)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `86060bd9-12e6-48ef-aa92-a4f36cb5aab7`.
```sql
SELECT * FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM tickets WHERE id='<ticket>';
SELECT position,id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,number,title,description,created_at,updated_at,branch_name,worktree_path,labels_json,checklist_json,substr(agent_run_json,1,500),version,move_to_lane_id,substr(move_rules,1,500) FROM tickets WHERE id='<ticket>';
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%determin%' OR title LIKE '%release%' OR title LIKE '%build%' OR title LIKE '%crash%');
SELECT number,title,substr(description,1,1800) FROM tickets WHERE project_path='<repo>' AND number IN (337,336);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t352-desc.md') AS TEXT), branch_name='t352-bug-app-crashed', worktree_path='<repo>/.worktrees/t352', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND description='' RETURNING number, lane_id;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
SELECT typeof(description), length(description), branch_name, worktree_path, lane_id FROM tickets WHERE id='<ticket>';
```

## 2026-12-28 — ticket #352 PRD lane (session d70501d5)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `86060bd9-12e6-48ef-aa92-a4f36cb5aab7`.
```sql
.schema tickets
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, move_to_lane_id FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/t352-prd.md') AS TEXT), branch_name='t352-bug-app-crashed', worktree_path='<repo>/.worktrees/t352', move_to_lane_id='in-development', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' AND instr(description,'# PRD — Ticket #352')=0 RETURNING number, lane_id, move_to_lane_id;
PRAGMA integrity_check;
SELECT typeof(description), length(description), branch_name, worktree_path, lane_id FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #352 In Development lane (session 8a59f2ed)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `86060bd9-12e6-48ef-aa92-a4f36cb5aab7`. No app queries changed.
```sql
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, move_to_lane_id, pull_request_state FROM tickets WHERE id='<ticket>';
SELECT name FROM pragma_table_info('tickets') WHERE name LIKE 'pull_request%';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', pull_request_url='<pr-url>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #352 Merge Request Review lane (session 9c0dd688)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `86060bd9-12e6-48ef-aa92-a4f36cb5aab7`. No app queries changed.
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=352;
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, json_extract(agent_run_json,'$.sessionId'), pull_request_url FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #355 Idea lane (session 662653c2)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `d9c44e2d-89e6-4a0e-9fe8-3b0ddc6ab5d2`. No app queries changed.
```sql
.schema tickets
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM tickets WHERE id='<ticket>';
SELECT name FROM pragma_table_info('swim_lanes');
SELECT project_path,id,name,agent_file_path, instr(agent_prompt,'In Dev Env'), instr(coalesce(orchestrator_prompt_override,''),'In Dev Env') FROM swim_lanes WHERE agent_prompt LIKE '%In Dev Env%' OR orchestrator_prompt_override LIKE '%In Dev Env%' OR name='In Dev Env';
SELECT id,name,agent_file_path,length(orchestrator_prompt_override), substr(orchestrator_prompt_override,1,200) FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT project_path,id,name,length(orchestrator_prompt_override),length(current_agent_orchestrator_prompt),instr(current_agent_orchestrator_prompt,'In Dev Env'),orchestrator_file_path FROM swim_lanes WHERE length(orchestrator_prompt_override)>0 OR length(current_agent_orchestrator_prompt)>0;
SELECT project_path,name,substr(current_agent_orchestrator_prompt,1,90) FROM swim_lanes WHERE current_agent_orchestrator_prompt LIKE '%orchestrator for the "%' AND current_agent_orchestrator_prompt NOT LIKE '%{{lane_name}}%';
SELECT project_path,id,name,next_lane_id FROM swim_lanes WHERE id IN ('idea','prd','in-development','in-pr','in-dev') OR project_path='<repo>';
SELECT name||' AGENT', agent_prompt FROM swim_lanes WHERE project_path='<repo>' UNION ALL SELECT name||' ORCH', current_agent_orchestrator_prompt FROM swim_lanes WHERE project_path='<repo>';
SELECT current_agent_orchestrator_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='in-dev';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), branch_name='t355-agent-prompts-should', worktree_path='<repo>/.worktrees/t355', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
SELECT typeof(description), length(description), branch_name, worktree_path, lane_id FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #355 PRD lane (session b2159b26)
Live database, `<repo>` and `<ticket>` as in the Idea lane entry above. No app queries changed.
```sql
.schema swim_lanes
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT sql FROM sqlite_master WHERE name='tickets';
SELECT id,lane_id,move_to_lane_id,length(description) FROM tickets WHERE id='<ticket>';
SELECT id, next_lane_id, agent_file_path, orchestrator_file_path, agent_prompt, current_agent_orchestrator_prompt, orchestrator_prompt_override, orchestrator_prompt FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description||char(10)||char(10)||CAST(readfile('docs/prd/t355-lane-names-in-agent-prompts.md') AS TEXT), move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
SELECT typeof(description), length(description), branch_name, worktree_path, move_to_lane_id FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #355 In Development lane (session b4dbd3d3)
Live database, `<repo>` and `<ticket>` as in the Idea lane entry above. No app queries changed.
```sql
SELECT id,name,next_lane_id,agent_file_path,orchestrator_file_path,agent_prompt,current_agent_orchestrator_prompt,orchestrator_prompt_override FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT count(*) FROM tickets WHERE number=9046;
PRAGMA table_info(swim_lanes);
PRAGMA table_info(workflows);
SELECT id,name,length(lanes_json),instr(lanes_json,'In Dev Env'),instr(lanes_json,'this Idea Swimlane') FROM workflows WHERE project_path='<repo>';
SELECT key,length(value),instr(value,'In Dev Env') FROM user_settings WHERE key LIKE '%prompt%' OR key LIKE '%rule%';
SELECT id,orchestrator_prompt FROM swim_lanes WHERE project_path='<repo>' AND trim(coalesce(orchestrator_prompt,''))<>'';
SELECT name,sql FROM sqlite_master WHERE sql LIKE '%workflow%';
SELECT json_extract(value,'$.id'),json_extract(value,'$.name'),instr(value,'In Dev Env') FROM workflows, json_each(lanes_json) WHERE workflows.id='default' AND project_path='<repo>';
SELECT active_workflow_id,default_workflow_id,length(lead_orchestrator_prompt),instr(coalesce(lead_orchestrator_prompt,'')||coalesce(global_agent_rules_json,'')||coalesce(global_orchestrator_rules_json,''),'In Dev Env') FROM projects WHERE path='<repo>';
SELECT id,name,locked FROM workflows WHERE project_path='<repo>';
SELECT id,name,origin_project_path,instr(lanes_json||prompts_json,'In Dev Env') FROM workflow_store;
.backup '<scratchpad>/db-backup.sqlite'
BEGIN IMMEDIATE;
UPDATE swim_lanes SET current_agent_orchestrator_prompt = replace(current_agent_orchestrator_prompt, '"In Dev Env" lane', '"{{lane_name}}" lane ({{lane_id}})') WHERE project_path='<repo>' AND id='in-dev' AND instr(current_agent_orchestrator_prompt, '"In Dev Env" lane')>0 RETURNING 'own name', id;
UPDATE swim_lanes SET current_agent_orchestrator_prompt = replace(current_agent_orchestrator_prompt, '"Merge Request" lane', '"{{lane_name}}" lane ({{lane_id}})') WHERE project_path='<repo>' AND id='in-pr' AND instr(current_agent_orchestrator_prompt, '"Merge Request" lane')>0 RETURNING 'own name', id;
UPDATE swim_lanes SET current_agent_orchestrator_prompt = replace(current_agent_orchestrator_prompt, 'not in this Idea Swimlane then', 'not in the "{{lane_name}}" lane ({{lane_id}}) then') WHERE project_path='<repo>' AND id IN ('idea','prd','85cbe823-60ff-4ab2-9268-6e025800da00','in-development','in-pr','in-dev') AND instr(current_agent_orchestrator_prompt, 'not in this Idea Swimlane then')>0 RETURNING 'track rule', id;
UPDATE swim_lanes SET agent_prompt = replace(agent_prompt, 'Move the ticket to "In Dev Env".', 'Move the ticket to "{{next_lane}}" ({{next_lane_id}}).') WHERE project_path='<repo>' AND id='in-pr' AND next_lane_id='in-dev' AND instr(agent_prompt, 'Move the ticket to "In Dev Env".')>0 RETURNING 'agent', id;
UPDATE swim_lanes SET agent_prompt = replace(agent_prompt, 'to the Merge request swimlane', 'to the "{{next_lane}}" swimlane ({{next_lane_id}})') WHERE project_path='<repo>' AND id='in-development' AND next_lane_id='in-pr' AND instr(agent_prompt, 'to the Merge request swimlane')>0 RETURNING 'agent', id;
UPDATE swim_lanes SET agent_prompt = replace(agent_prompt, 'ticket status to ''PRD''.', 'ticket status to "{{next_lane}}" ({{next_lane_id}}).') WHERE project_path='<repo>' AND id='idea' AND next_lane_id='prd' AND instr(agent_prompt, 'ticket status to ''PRD''.')>0 RETURNING 'agent', id;
COMMIT;
PRAGMA integrity_check;
BEGIN IMMEDIATE;
UPDATE swim_lanes SET agent_prompt = replace(agent_prompt, 'Move the ticket to "{{next_lane}}" ({{next_lane_id}}).', 'Move the ticket to "Release" (in-dev).') WHERE project_path='<repo>' AND id='in-pr' AND instr(agent_prompt,'{{next_lane}}')>0 RETURNING id;
UPDATE swim_lanes SET agent_prompt = replace(agent_prompt, 'to the "{{next_lane}}" swimlane ({{next_lane_id}})', 'to the "Merge Request Review" swimlane (in-pr)') WHERE project_path='<repo>' AND id='in-development' AND instr(agent_prompt,'{{next_lane}}')>0 RETURNING id;
COMMIT;
PRAGMA integrity_check;
SELECT id,agent_prompt,current_agent_orchestrator_prompt,orchestrator_prompt_override FROM swim_lanes ORDER BY project_path,position;
SELECT * FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT value FROM user_settings WHERE key='default_agent_orchestrator_prompt';
SELECT lane_id,move_to_lane_id,branch_name,json_extract(agent_run_json,'$.sessionId') FROM tickets WHERE id='<ticket>';
SELECT name,sql FROM sqlite_master WHERE type='trigger' AND tbl_name='tickets';
SELECT number,lane_id,move_to_lane_id,next_lane_rules_json FROM tickets WHERE project_path='<repo>' AND lane_id<>'in-production' AND (coalesce(move_to_lane_id,'')<>'' OR coalesce(next_lane_rules_json,'') NOT IN ('','[]','null'));
SELECT lane_id,move_to_lane_id,count(*),max(number) FROM tickets WHERE project_path='<repo>' AND coalesce(move_to_lane_id,'')<>'' GROUP BY 1,2;
SELECT number,lane_id,move_to_lane_id,json_extract(agent_run_json,'$.startedAt'),json_extract(agent_run_json,'$.laneId'),json_extract(agent_run_json,'$.tabTitle') FROM tickets WHERE project_path='<repo>' AND json_extract(agent_run_json,'$.startedAt')>'2026-12-28T17:00';
SELECT v.ticket_id,t.number,v.lane_id,v.entered_at,v.left_at FROM ticket_lane_visits v JOIN tickets t ON t.id=v.ticket_id WHERE t.project_path='<repo>' AND v.lane_id IN ('in-pr','in-development') AND v.entered_at>'2026-12-28T17:00';
SELECT id,instr(agent_prompt,'{{next_lane}}') FROM swim_lanes WHERE project_path='<repo>' AND id IN ('idea','in-pr','in-development');
SELECT number,lane_id,move_to_lane_id,next_lane_rules_json FROM tickets WHERE project_path='<repo>' AND number IN (361,365);
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #355 Merge Request Review lane (session 98748b97)
Live database, `<repo>` and `<ticket>` as in the Idea lane entry above. No app queries changed. The test app ran on a scratch copy, where six lanes were renamed.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=355;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id,next_lane_id,instr(coalesce(agent_prompt,'')||coalesce(current_agent_orchestrator_prompt,''),'In Dev Env'),instr(coalesce(current_agent_orchestrator_prompt,''),'Idea Swimlane'),instr(current_agent_orchestrator_prompt,'"{{lane_name}}" lane ({{lane_id}})') FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND number IN (339,344);
SELECT max(number) FROM tickets WHERE project_path='<repo>';
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (description LIKE '%{{next_lane}}%' OR title LIKE '%next_lane%');
SELECT sql FROM sqlite_master WHERE name='tickets';
SELECT name FROM sqlite_master WHERE type='trigger' AND tbl_name='tickets';
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' ORDER BY number DESC LIMIT 2;
SELECT pull_request_url,lane_id FROM tickets WHERE project_path='<repo>' AND number=355;
```
Writes through `scripts/pt.mjs`:
```
pt ticket pr 355 --url https://github.com/notTag/Phase999/pull/384 --state open
pt ticket create --title "Agent prompts name the next lane as text, so a rename leaves the old name" --lane <backlog> --labels bug --description-file <scratchpad>/desc.md
pt ticket pr 355 --url https://github.com/notTag/Phase999/pull/384 --state merged
pt ticket move 355 --to in-dev --from in-pr
```

## 2026-12-28 — ticket #356 Idea lane (session b4a573d1)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `166761f3-cbe1-4cdc-9b8a-7779171d0008`. No app queries changed.
```sql
.schema tickets
.schema swim_lanes
.schema projects
.schema user_settings
.tables
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number,lane_id,title,description FROM tickets WHERE project_path='<repo>' AND number=345;
SELECT 'agent',global_agent_rules_json FROM projects WHERE path='<repo>' UNION ALL SELECT 'orch',global_orchestrator_rules_json FROM projects WHERE path='<repo>';
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (description LIKE '%global rule%' OR description LIKE '%standing answer%' OR title LIKE '%standing%');
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t356.md') AS TEXT), branch_name='t356-standing-answers-stop', worktree_path='<repo>/.worktrees/t356', lane_id='prd', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
SELECT typeof(description), length(description), branch_name, worktree_path, lane_id FROM tickets WHERE id='<ticket>';
```

## 2026-12-28 — ticket #356 Product Requirements Document lane (session 6550cd36)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `166761f3-cbe1-4cdc-9b8a-7779171d0008`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. No app queries changed.
```sql
SELECT id,name,length(agent_prompt) FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,move_to_lane_id,branch_name,worktree_path,updated_at,length(description) FROM tickets WHERE id='<ticket>';
PRAGMA table_info(tickets);
SELECT number, substr(description, max(1,instr(description,'PRD')-60),160) FROM tickets WHERE project_path='<repo>' AND description LIKE '%docs/prd/%' ORDER BY number DESC LIMIT 3;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/t356-prd.md') AS TEXT), move_to_lane_id='<design>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, move_to_lane_id;
UPDATE tickets SET lane_id='<design>', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
SELECT typeof(description), length(description), lane_id, branch_name, worktree_path FROM tickets WHERE id='<ticket>';
```

## 2026-12-28 — ticket #356 Design lane (session 1e3a5077)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>`, `<ticket>` and `<design>` as above. Stitch generation (project 11619235795664756494) timed out with no screen, so Design 1 is the HTML mock `Design/t356-standing-answers.html`. No app queries changed.
```sql
SELECT number,lane_id,move_to_lane_id,full_auto,move_on_complete,images_json,next_lane_rules_json FROM tickets WHERE id='<ticket>';
SELECT position,id,name,full_auto,next_lane_id FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,images_json FROM tickets WHERE images_json LIKE '%Design%' ORDER BY updated_at DESC LIMIT 3;
SELECT next_lane_id,next_lane_rules_json FROM swim_lanes WHERE id='<design>' AND project_path='<repo>';
SELECT substr(description,-1500) FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, images_json, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #356 In Development lane (session bb7925e3)
App queries (new or changed, `electron/storage/`):
```sql
ALTER TABLE projects ADD COLUMN standing_answers_json TEXT;
UPDATE projects SET standing_answers_json = ? WHERE path = ?;
SELECT path, global_agent_rules_json, global_orchestrator_rules_json, standing_answers_json FROM projects WHERE COALESCE(global_agent_rules_json, global_orchestrator_rules_json, standing_answers_json) IS NOT NULL AND path IN (<visible projects>);
```
Isolated test-app DB copy:
```sql
SELECT path, standing_answers_json FROM projects LIMIT 12;
```
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as above.
```sql
SELECT id,name,next_lane_id FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,next_lane_rules_json,pull_request_url FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', pull_request_url='<pr>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #356 Merge Request Review lane (session 0686268f)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as above. No app queries changed.
```sql
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=356;
SELECT number,lane_id,title,substr(description,1,1500) FROM tickets WHERE project_path='<repo>' AND number=350;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%save%' OR title LIKE '%draft%') ORDER BY number DESC LIMIT 12;
.schema tickets
SELECT * FROM tickets WHERE project_path='<repo>' AND number=350;
SELECT max(number) FROM tickets WHERE project_path='<repo>';
.backup '<scratchpad>/db-backup.sqlite'
-- pt ticket create (#369, backlog): one INSERT INTO tickets
PRAGMA integrity_check;
SELECT number,lane_id,labels_json,title FROM tickets WHERE project_path='<repo>' ORDER BY number DESC LIMIT 1;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Isolated test-app DB copy:
```sql
SELECT standing_answers_json FROM projects WHERE path='<repo>';
CREATE TRIGGER t356_fail BEFORE UPDATE OF standing_answers_json ON projects BEGIN SELECT RAISE(ABORT,'t356 forced failure'); END;
DROP TRIGGER t356_fail;
```

## 2026-12-28 — ticket #366 Idea lane (session 31a53d76)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `043628f8-801c-4d3e-b298-ed3f28077608`. No app queries changed.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND title LIKE '%tab%' ORDER BY number;
SELECT description FROM tickets WHERE project_path='<repo>' AND number=336;
SELECT labels_json,count(*) FROM tickets WHERE project_path='<repo>' AND number>300 GROUP BY 1 ORDER BY 2 DESC LIMIT 12;
SELECT count(*) FROM projects;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description, updated_at FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), labels_json='["feature","agents"]', branch_name='t366-add-open-tab', worktree_path='<repo>/.worktrees/t366', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND updated_at='2026-12-28T17:16:02.213Z' RETURNING number, lane_id;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
SELECT lane_id, typeof(description), branch_name, worktree_path, labels_json FROM tickets WHERE id='<ticket>';
```

## 2026-12-28 — ticket #366 Product Requirements Document lane (session 9a9cb9fe)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `043628f8-801c-4d3e-b298-ed3f28077608`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. No app queries changed.
```sql
PRAGMA table_info(tickets);
SELECT lane_id, move_to_lane_id, title, length(description), updated_at FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT count(*), sum(json_extract(agent_run_json,'$.mode')='terminal'), count(DISTINCT project_path) FROM tickets;
SELECT count(*), sum(length(coalesce(json_extract(agent_run_json,'$.tabTitle'),title))) FROM tickets WHERE json_extract(agent_run_json,'$.mode')='terminal';
SELECT project_path, count(*) FROM tickets WHERE json_extract(agent_run_json,'$.mode')='terminal' GROUP BY 1 ORDER BY 2 DESC LIMIT 8;
SELECT count(*), count(DISTINCT id) FROM swim_lanes;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/prd-section.md') AS TEXT), move_to_lane_id='<design>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND instr(description,'# PRD — #366')=0 RETURNING number, lane_id, move_to_lane_id;
PRAGMA integrity_check;
SELECT lane_id, move_to_lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='<design>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
```

## 2026-12-28 — ticket #366 Design lane (session 1e3bd936)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `043628f8-801c-4d3e-b298-ed3f28077608`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. No app queries changed. Stitch generation (project 11619235795664756494) timed out with no screen, so Design 1 is the HTML mock `Design/t366-dashboard-open-tab.html`.
```sql
SELECT number,lane_id,move_to_lane_id,full_auto,move_on_complete,images_json,next_lane_rules_json,length(description),updated_at FROM tickets WHERE id='<ticket>';
SELECT position,id,name,next_lane_id,next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,images_json FROM tickets WHERE images_json LIKE '%Design%' ORDER BY updated_at DESC LIMIT 3;
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' AND length(description)=9755 RETURNING number, images_json, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #366 In Development lane (session ab28f79f)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `043628f8-801c-4d3e-b298-ed3f28077608`. No app queries changed. The app was checked with `scripts/test-app.mjs --ticket 366`, whose own queries ran on a copy of the database.
```sql
SELECT position,id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr-url>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #366 Merge Request Review lane (session 2e95cfcf)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `043628f8-801c-4d3e-b298-ed3f28077608`. No app queries changed.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=366;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT agent_run_json, pull_request_url FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, pull_request_url='<pr-url>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
On the test app's copy of the database (`scripts/test-app.mjs --ticket 366`), to show a machine that doesn't answer:
```sql
SELECT name FROM sqlite_master WHERE type='table';
SELECT name FROM pragma_table_info('<table>');
SELECT count(*) FROM <table> WHERE <column> LIKE '%headlessOrch%' OR <column> LIKE '%autoRunDefaults%';
SELECT path FROM projects WHERE path LIKE '%<name>%' LIMIT 1;
SELECT key, value FROM user_settings WHERE value LIKE '%autoRunDefaults%';
SELECT value FROM user_settings WHERE key='board_preferences';
UPDATE user_settings SET value='<json>' WHERE key='board_preferences';
```

## 2026-12-28 — ticket #361 Idea lane (session d500d14e)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `5914d632-aa2e-440f-8423-b2d482817141`. No app queries changed.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number||' ['||lane_id||'] '||title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%audit%' OR title LIKE '%simplif%' OR title LIKE '%refactor%' OR title LIKE '%dead code%' OR title LIKE '%bottleneck%' OR title LIKE '%perf%' OR title LIKE '%slow%' OR title LIKE '%split%' OR title LIKE '%lag%') ORDER BY number;
SELECT number, lane_id, substr(description,1,1800), substr(checklist_json,1,500), labels_json, branch_name, worktree_path FROM tickets WHERE project_path='<repo>' AND lane_id='prd' AND description!='' ORDER BY number DESC LIMIT 2;
.backup '<scratchpad>/bench/phase999.sqlite'
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
Through the ticket CLI, on the live database:
```
bun run pt ticket get 361 --fields number,laneId
bun run pt ticket update 361 --description-file <scratchpad>/desc.md --branch t361-audit-codebase-for --worktree <repo>/.worktrees/t361 --labels bug,performance,refactor
bun run pt ticket move 361 --from idea --to prd
```
On the scratch copy only (deleted afterwards):
```sql
SELECT count(*), count(DISTINCT project_path), sum(length(description)), sum(length(agent_run_json)) FROM tickets;
SELECT count(*) FROM projects;
SELECT key, length(value) l FROM settings ORDER BY l DESC LIMIT 5;
SELECT 'versions', count(*) FROM sqlite_master;
SELECT * FROM schema_meta;
SELECT kind, path FROM user_paths;
SELECT terminal, count(*) FROM (SELECT json_extract(agent_run_json,'$.terminalId') terminal FROM tickets) GROUP BY 1;
SELECT json_extract(agent_run_json,'$.agentId'), count(*) FROM tickets GROUP BY 1;
SELECT count(*), sum(length(description)) FROM tickets WHERE closed_at IS NOT NULL;
SELECT count(*), sum(length(description)) FROM tickets WHERE closed_at IS NULL;
SELECT project_path, count(*), sum(length(description)) d FROM tickets GROUP BY 1 ORDER BY d DESC LIMIT 5;
SELECT number, lane_id, title, substr(coalesce(description,''),1,150) FROM tickets WHERE project_path LIKE '%electron-app' AND lane_id NOT IN ('in-production') ORDER BY number;
SELECT description FROM tickets WHERE number=348 AND project_path LIKE '%electron-app';
SELECT number, substr(description,1,900) FROM tickets WHERE number IN (360,342) AND project_path LIKE '%electron-app';
SELECT labels_json, count(*) FROM tickets WHERE project_path LIKE '%electron-app' AND labels_json LIKE '%"%' GROUP BY 1 ORDER BY 2 DESC LIMIT 8;
UPDATE tickets SET title='OUTSIDE EDIT' WHERE id='<ticket>';
SELECT title FROM tickets WHERE id='<ticket>';
```

## 2026-12-28 — ticket #361 Product Requirements Document lane (session 5c8ce91e)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `5914d632-aa2e-440f-8423-b2d482817141`. No app queries changed.
```sql
SELECT number,id,lane_id,move_to_lane_id,length(description) FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,title,substr(description,1,2500) FROM tickets WHERE number=348 AND project_path='<repo>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET move_to_lane_id='in-development', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd';
PRAGMA table_info(tickets);
SELECT lane_id, move_to_lane_id, branch_name, worktree_path, typeof(description), length(description) FROM tickets WHERE id='<ticket>';
PRAGMA integrity_check;
```
Through the ticket CLI, on the live database:
```
bun run pt ticket update 361 --description-file <scratchpad>/desc.md --branch t361-audit-codebase-for --worktree <repo>/.worktrees/t361
bun run pt ticket move 361 --from prd --to in-development
```

## 2026-12-28 — ticket #361 In Development lane (session 43e448a5)
App query changes. No new SQL:
- Path checks run only `SELECT path FROM user_paths WHERE user_id = ? AND kind = ? ORDER BY path` (`scanDirectories()`), not the whole-state read
- Prompt folder checks run `SELECT * FROM swim_lanes WHERE project_path = ? ORDER BY position` (`lanesOf()`), not the whole-state read
- `peekState()` runs the same reads as `getState()`, without `PRAGMA data_version`, `SELECT 1 FROM projects LIMIT 1` or the seed writes

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `5914d632-aa2e-440f-8423-b2d482817141`.
```sql
SELECT id,lane_id,title,description FROM tickets WHERE number=348 AND project_path='<repo>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE number=348 AND project_path='<repo>';
SELECT number,lane_id,pull_request_url FROM tickets WHERE project_path='<repo>' AND number IN (348,361);
PRAGMA integrity_check;
```
Through the ticket CLI, on the live database:
```
bun run pt ticket update 348 --append-description-file <scratchpad>/348.md
bun run pt ticket pr 361 <pr-url>
bun run pt ticket move 361 --from in-development --to in-pr
```
On scratch copies only (old and fixed build, two runs each, deleted afterwards):
```sql
SELECT count(*) FROM tickets;
BEGIN; DELETE FROM user_paths WHERE kind = 'scan'; INSERT INTO user_paths (user_id, kind, path) SELECT id, 'scan', '<projects>' FROM users; COMMIT;
SELECT lane_id FROM tickets WHERE id='<test-ticket>';
UPDATE tickets SET lane_id='review' WHERE id='<test-ticket>';
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #361 Merge Request Review lane (session d5f03835)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `5914d632-aa2e-440f-8423-b2d482817141`.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=361;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
SELECT number,lane_id,closed_at,title FROM tickets WHERE project_path='<repo>' AND (number IN (348,313,341,360) OR title LIKE '%whole-state%' OR title LIKE '%whole state%' OR title LIKE '%getState%' OR title LIKE '%stale%' OR title LIKE '%overwrit%');
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
Through the ticket CLI, on the live database:
```
bun run pt ticket agent-run 361
bun run pt ticket pr 361 --url https://github.com/notTag/Phase999/pull/385 --state merged
bun run pt ticket move 361 --from in-pr --to in-dev
bun run pt ticket move 348 --to in-production
```
On test app copies only (deleted afterwards):
```sql
SELECT path FROM projects WHERE path LIKE '%test-app%';
SELECT * FROM user_paths WHERE kind='scan';
SELECT id,name FROM swim_lanes WHERE project_path LIKE '%test-board%' LIMIT 5;
UPDATE tickets SET lane_id='<lane>' WHERE id='<test-ticket>';
SELECT lane_id FROM tickets WHERE id='<test-ticket>';
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #353 Idea lane (session d6d9dff3)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `85ec01c3-aa55-4043-81f9-8d377f7c5247`. No app queries changed.
```sql
PRAGMA table_info(tickets);
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t353.md') AS TEXT), branch_name='t353-a-pending-release', worktree_path='<repo>/.worktrees/t353', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND updated_at IS NULL RETURNING number, lane_id;
PRAGMA integrity_check;
SELECT typeof(description), length(description), branch_name, worktree_path, lane_id FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #353 Product Requirements Document lane (session eb043167)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `85ec01c3-aa55-4043-81f9-8d377f7c5247`. No app queries changed.
```sql
SELECT name FROM pragma_table_info('swim_lanes');
SELECT position,id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT position,id,name,agent_file_path,orchestrator_file_path,length(agent_prompt),instr(lower(agent_prompt),'merge') FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id,agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id IN ('in-pr','383018b4-53a8-4cf2-9de1-d4fe7e094017','34cd791f-316b-41d6-973d-a59f26f7cb99','in-dev');
SELECT lane_id, move_to_lane_id, branch_name, worktree_path, length(description) FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/t353-prd.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND instr(description,'# PRD — Ticket #353')=0 RETURNING number, lane_id, move_to_lane_id;
PRAGMA integrity_check;
SELECT typeof(description), length(description), branch_name, worktree_path, lane_id, move_to_lane_id FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #353 Design lane (session 7082b5cd)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `85ec01c3-aa55-4043-81f9-8d377f7c5247`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. Design 1 is a screenshot of `Design/t353-resume-pending-release.html`. No app queries changed.
```sql
SELECT lane_id,move_to_lane_id,full_auto,images_json,typeof(description),length(description) FROM tickets WHERE id='<ticket>';
SELECT position,id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,images_json FROM tickets WHERE project_path='<repo>' AND number IN (327,333,336);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/design.md') AS TEXT), images_json=json_insert(COALESCE(NULLIF(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' AND instr(description,'# Design — Ticket #353')=0 RETURNING number, lane_id, images_json;
PRAGMA integrity_check;
SELECT typeof(description), length(description), images_json FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #353 In Development lane (session 4ac90bee)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `85ec01c3-aa55-4043-81f9-8d377f7c5247`. No app queries changed.
```sql
SELECT id,name,length(agent_prompt),length(orchestrator_prompt),agent_file_path,orchestrator_file_path,instr(orchestrator_prompt,'ff-only'),instr(agent_prompt,'2. Merge the branch into Main.'),instr(agent_prompt,'- Merge:') FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,branch_name,pull_request_url,full_auto FROM tickets WHERE id='<ticket>';
SELECT agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='in-pr';
SELECT orchestrator_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='in-dev';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE swim_lanes SET agent_prompt=replace(agent_prompt,'2. Merge the branch into Main.'||char(10),'2. Merge the branch into Main.'||char(10)||'3. A pending release never holds up a merge. Don''t ask. Never move, delete or push its tag.'||char(10)) WHERE project_path='<repo>' AND id='in-pr' AND instr(agent_prompt,'A pending release never holds up a merge')=0 RETURNING id,length(agent_prompt);
PRAGMA integrity_check;
SELECT substr(agent_prompt,instr(agent_prompt,'Merge:'),330) FROM swim_lanes WHERE project_path='<repo>' AND id='in-pr';
UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Scratch copy made by `bun run test-app` (deleted afterwards): seeded a `test-353` board.
```sql
SELECT group_concat(name) FROM pragma_table_info('<table>');
INSERT INTO projects (<columns>) SELECT <columns, path and name replaced> FROM projects WHERE path='<repo>';
INSERT INTO swim_lanes (<columns>) SELECT <columns, project_path replaced> FROM swim_lanes WHERE project_path='<repo>';
INSERT INTO tickets (<columns>) SELECT <columns, id, number, title, lane and pull request replaced> FROM tickets WHERE project_path='<repo>' AND number=353;
INSERT OR IGNORE INTO project_members SELECT '<test-353>', user_id, joined_at FROM project_members WHERE project_path='<repo>';
SELECT count(*) FROM project_members WHERE project_path='<test-353>';
SELECT count(*) FROM tickets WHERE project_path='<test-353>';
SELECT count(*) FROM swim_lanes WHERE project_path='<test-353>';
```

## 2026-12-28 — ticket #353 Merge Request Review lane (session d61ea0a7)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `85ec01c3-aa55-4043-81f9-8d377f7c5247`. No app queries changed.
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=353;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
SELECT id, instr(agent_prompt,'A pending release never holds up a merge'), instr(current_agent_orchestrator_prompt,'ff-only'), instr(orchestrator_prompt,'ff-only') FROM swim_lanes WHERE project_path='<repo>' AND id IN ('in-pr','in-dev');
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%release%' OR title LIKE '%worktree%') AND lane_id<>'in-production';
SELECT max(number) FROM tickets WHERE project_path='<repo>';
SELECT number,pull_request_url,external_links_json FROM tickets WHERE project_path='<repo>' AND number IN (353,355);
.schema tickets
SELECT * FROM tickets WHERE project_path='<repo>' AND number=(SELECT max(number) FROM tickets WHERE project_path='<repo>' AND lane_id LIKE 'af61%');
.backup '<scratchpad>/db-backup.sqlite'
INSERT INTO tickets (id,project_path,lane_id,number,title,description,created_at,labels_json) SELECT '<uuid>','<repo>','af61e99e-30c1-407c-a215-d9b479ab84f9',max(number)+1,'<title>',CAST(readfile('<scratchpad>/ticket.md') AS TEXT),'<now>','["bug"]' FROM tickets WHERE project_path='<repo>' RETURNING number;  -- #375
PRAGMA integrity_check;
SELECT typeof(description),lane_id FROM tickets WHERE id='<uuid>';
SELECT agent_run_json FROM tickets WHERE project_path='<repo>' AND number=353;
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Scratch copy made by `bun run test-app` (deleted afterwards): seeded a `test-353` board.
```sql
SELECT group_concat(name) FROM pragma_table_info('projects');
SELECT group_concat(name) FROM pragma_table_info('project_members');
PRAGMA table_info(<table>);
SELECT <columns> FROM <projects|swim_lanes|tickets|project_members> WHERE <repo row>;
INSERT OR REPLACE INTO <projects|swim_lanes|tickets|project_members> (<columns>) VALUES (…);
SELECT id,lane_id FROM tickets WHERE project_path='<test-353>';
UPDATE tickets SET pull_request_url='<url or empty>' WHERE id='t353-1';
```

## 2026-12-28 — ticket #363 Idea lane (session 969bde42)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `f1f5926d-b9a0-42ae-98a9-9e2678d426f6`. No app queries changed.
```sql
.schema tickets
SELECT id, lane_id, title FROM tickets WHERE project_path='<repo>' AND number=363;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT description,branch_name,worktree_path,labels_json,checklist_json,next_lane_rules_json,move_rules FROM tickets WHERE id='<ticket>';
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%window%' OR title LIKE '%orchestrator%');
SELECT description FROM tickets WHERE project_path='<repo>' AND number=274;
SELECT lane_id, move_to_lane_id, full_auto, json_extract(agent_run_json,'$.status') FROM tickets WHERE id='<ticket>';
SELECT DISTINCT labels_json FROM tickets WHERE labels_json LIKE '%terminal%' LIMIT 3;
SELECT name FROM pragma_table_info('projects') UNION ALL SELECT name FROM pragma_table_info('swim_lanes');
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), branch_name='t363-auto-run-separate', worktree_path='<repo>/.worktrees/t363', labels_json='["feature","auto-run","terminal"]', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
SELECT typeof(description), length(description), branch_name, worktree_path, labels_json FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #363 Product Requirements Document lane (session 14582cbc)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `f1f5926d-b9a0-42ae-98a9-9e2678d426f6`. No app queries changed.
```sql
PRAGMA table_info(tickets);
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,move_to_lane_id,length(description) FROM tickets WHERE id='<ticket>';
SELECT number,lane_id,description FROM tickets WHERE project_path='<repo>' AND number=274; -- and 336
SELECT number, substr(description, max(1,instr(description,'PRD')-60), 500) FROM tickets WHERE project_path='<repo>' AND number IN (336,351,352);
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = description || CAST(readfile('<scratchpad>/prd-section.md') AS TEXT), branch_name='t363-auto-run-separate', worktree_path='<repo>/.worktrees/t363', move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, move_to_lane_id;
PRAGMA integrity_check;
SELECT typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #363 Design lane (session ca512676)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as above, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. No app queries changed.
```sql
.schema tickets
SELECT name FROM sqlite_master WHERE type='table';
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,move_rules,next_lane_rules_json,full_auto,images_json,ready_lane_id,length(description) FROM tickets WHERE id='<ticket>';
SELECT number,images_json FROM tickets WHERE images_json LIKE '%Design 1%' ORDER BY number DESC LIMIT 3;
SELECT id,full_auto,next_lane_id,next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' AND id='<design>';
SELECT substr(description,instr(description,'## Design')) FROM tickets WHERE number=336 AND project_path LIKE '%Phase999/electron-app';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), description=description || CAST(readfile('<scratchpad>/design.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, images_json, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #363 In Development lane (session 9b2ae6ac)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as above. No app queries changed: the window choice is saved inside the existing `boardPreferences` JSON.
```sql
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,next_lane_rules_json,checklist_json,github_pr_url FROM tickets WHERE id='<ticket>'; -- failed: no such column github_pr_url
SELECT group_concat(name,' ') FROM pragma_table_info('tickets');
SELECT lane_id,move_to_lane_id,next_lane_rules_json,checklist_json,pull_request_url,labels_json FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='<pr-url>', lane_id='in-pr', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #363 Merge Request Review lane (session d392bb95)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as above. No app queries changed.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=363;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
-- pt ticket create (#376, #377, backlog): one INSERT INTO tickets each
PRAGMA integrity_check;
SELECT number,lane_id,title,typeof(description) FROM tickets WHERE project_path='<repo>' ORDER BY number DESC LIMIT 4;
SELECT pull_request_url FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Isolated test-app DB copy:
```sql
UPDATE tickets SET lane_id='in-production', updated_at='<now>' WHERE title='t363 window test' AND lane_id='idea';
```

## 2026-12-28 — ticket #354 Idea lane (session 0208b460)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `1cf56f17-e94c-4eb2-912a-6025eb1e4bf6`. No app queries changed.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id,name,next_lane_id,next_lane_rules_json,full_auto,waits_for_pull_request_merge,agent_file_path,agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id IN ('idea','prd','b7f35555-ec12-4ded-8094-3a24b30a8510','85cbe823-60ff-4ab2-9268-6e025800da00','in-development');
SELECT number,lane_id,title,next_lane_rules_json,move_rules FROM tickets WHERE project_path='<repo>' AND (next_lane_rules_json IS NOT NULL OR title LIKE '%rule%' OR title LIKE '%next lane%' OR title LIKE '%open question%');
SELECT number,lane_id,substr(description,-1500) FROM tickets WHERE project_path='<repo>' AND number IN (351,352);
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND number>=344;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t354.md') AS TEXT), branch_name='t354-decide-needs-design', worktree_path='<repo>/.worktrees/t354', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='idea' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #354 Product Requirements Document lane (session 7f800e7a)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `1cf56f17-e94c-4eb2-912a-6025eb1e4bf6`. No app queries changed.
```sql
SELECT * FROM swim_lanes WHERE project_path='<repo>' AND id='prd';
SELECT position,id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT description FROM tickets WHERE id='<ticket>';
SELECT number,lane_id,length(description),next_lane_rules_json FROM tickets WHERE project_path='<repo>' AND number IN (351,352,354,355,356);
SELECT description FROM tickets WHERE project_path='<repo>' AND number=351;
SELECT description FROM tickets WHERE project_path='<repo>' AND number=356;
SELECT id,next_lane_id,agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='85cbe823-60ff-4ab2-9268-6e025800da00';
SELECT name,sql FROM sqlite_master WHERE type='table' AND name LIKE '%workflow%';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' AND agent_file_path LIKE '%SwimlaneAgentPrompt/PRD/%';
SELECT id,name,position,locked,store_entry_id,synced_at,length(lanes_json),instr(lanes_json,'SwimlaneAgentPrompt/PRD/')>0 FROM workflows WHERE project_path='<repo>';
PRAGMA table_info(projects);
SELECT active_workflow_id,lead_orchestrator_agent_id,global_agent_rules_json FROM projects WHERE path='<repo>';
SELECT p.path,count(*) FROM swim_lanes s JOIN projects p ON p.path=s.project_path WHERE s.next_lane_rules_json LIKE '%UX component%' GROUP BY 1;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/new.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET move_to_lane_id='in-development', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd';
UPDATE tickets SET lane_id='in-development', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, branch_name, worktree_path;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #354 In Development lane (session 2484fdcd)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `1cf56f17-e94c-4eb2-912a-6025eb1e4bf6`. No app queries changed.
```sql
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id,lane_id,title FROM tickets WHERE project_path='<repo>' AND number=354;
SELECT next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' AND id='prd';
SELECT agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='prd';
.schema swim_lanes
.backup '<scratchpad>/db-backup.sqlite'
BEGIN IMMEDIATE;
SELECT agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='prd';
UPDATE swim_lanes SET agent_prompt='<new prompt>', next_lane_rules_json='<new rules>' WHERE project_path='<repo>' AND id='prd';
COMMIT;
PRAGMA integrity_check;
SELECT agent_prompt, next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' AND id='prd';
SELECT id,name,agent_prompt,agent_file_path,next_lane_id,next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
SELECT number,lane_id,move_to_lane_id,updated_at FROM tickets WHERE project_path='<repo>' AND (number=354 OR lane_id='in-pr') ORDER BY updated_at DESC LIMIT 8;
UPDATE tickets SET move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' AND move_to_lane_id='in-development' RETURNING number, lane_id, move_to_lane_id IS NULL;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #354 Merge Request Review lane (session e6d033da)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `1cf56f17-e94c-4eb2-912a-6025eb1e4bf6`. No app queries changed.
```sql
SELECT agent_run_json FROM tickets WHERE project_path='<repo>' AND number=354;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' AND id='prd';
SELECT agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='prd';
SELECT name FROM pragma_table_info('tickets');
SELECT id,name,next_lane_id,next_lane_rules_json,full_auto,waits_for_pull_request_merge,agent_file_path FROM swim_lanes WHERE project_path='<repo>' AND id IN ('in-pr','34cd791f-316b-41d6-973d-a59f26f7cb99','383018b4-53a8-4cf2-9de1-d4fe7e094017','in-dev');
SELECT pull_request_url,lane_id,move_to_lane_id,next_lane_rules_json,move_rules FROM tickets WHERE project_path='<repo>' AND number=354;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/Phase999/pull/381', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id, pull_request_url;
PRAGMA integrity_check;
SELECT lane_id, json_extract(agent_run_json,'$.sessionId'), pull_request_url FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #365 Idea lane (session 9077cc50)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `2f5908fe-0ba4-4178-b0ae-155c2502959e`. No app queries changed.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title, description FROM tickets WHERE project_path='<repo>' AND number IN (317,318,326,352);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), branch_name='t365-swimlane-modal-delete', worktree_path='<repo>/.worktrees/t365', lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND updated_at='<last read>' RETURNING number, lane_id;
PRAGMA integrity_check;
SELECT lane_id, branch_name, worktree_path, typeof(description), length(description) FROM tickets WHERE id='<ticket>';
```

## 2026-12-28 — ticket #365 Product Requirements Document lane (session 15a31f3f)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `2f5908fe-0ba4-4178-b0ae-155c2502959e`. No app queries changed.
```sql
.schema tickets
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, move_to_lane_id, branch_name, worktree_path, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT updated_at, move_to_lane_id, move_on_complete, full_auto, substr(json_extract(agent_run_json,'$.sessionId'),1,8) FROM tickets WHERE id='<ticket>';
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND updated_at='<last read>' RETURNING number, lane_id;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
SELECT lane_id, move_to_lane_id, branch_name, worktree_path, typeof(description), length(description) FROM tickets WHERE id='<ticket>';
```

## 2026-12-28 — ticket #365 Design lane (session 0102f579)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `2f5908fe-0ba4-4178-b0ae-155c2502959e`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. No app queries changed.
```sql
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id,lane_id,title FROM tickets WHERE project_path='<repo>' AND number=365;
SELECT sql FROM sqlite_master WHERE name IN ('tickets');
SELECT number, length(images_json), substr(images_json,1,250) FROM tickets WHERE project_path='<repo>' AND (images_json LIKE '%Design%' OR number=365) ORDER BY number DESC LIMIT 6;
SELECT move_to_lane_id, move_on_complete, full_auto, ready_lane_id, move_rules, next_lane_rules_json FROM tickets WHERE id='<ticket>';
SELECT lane_id, updated_at, move_to_lane_id, images_json, length(description), json_extract(agent_run_json,'$.sessionId') FROM tickets WHERE id='<ticket>';
SELECT next_lane_id,next_lane_rules_json FROM swim_lanes WHERE id='<design>';
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' AND updated_at='<last read>' RETURNING number, images_json, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #365 In Development lane (session 368a33b6)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `2f5908fe-0ba4-4178-b0ae-155c2502959e`. No app queries changed.
```sql
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, move_to_lane_id, updated_at FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Throwaway test app copy (`scripts/test-app.mjs`), deleted afterwards:
```sql
SELECT sql FROM sqlite_master WHERE name LIKE '%workflow%' AND type='table';
SELECT name, agent_prompt, orchestrator_poll_minutes, orchestrator_poll_active, auto_run_terminal_id, current_agent_orchestrator_prompt, full_auto FROM swim_lanes WHERE project_path LIKE '%/test-board' AND name LIKE 'Idea%';
SELECT group_concat(name) FROM swim_lanes WHERE project_path LIKE '%/test-board';
UPDATE workflows SET locked=<0|1> WHERE project_path LIKE '%/test-board' RETURNING id;
UPDATE swim_lanes SET name='Idea' WHERE project_path LIKE '%/test-board' AND name='IdeaY';
SELECT name FROM swim_lanes WHERE project_path LIKE '%/test-board' AND name LIKE 'Idea%';
```

## 2026-12-28 — ticket #365 Merge Request Review lane (session 7252ee02)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `2f5908fe-0ba4-4178-b0ae-155c2502959e`. No app queries changed.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=365;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(tickets);
SELECT lane_id, updated_at, json_extract(agent_run_json,'$.sessionId'), pull_request_url, pull_request_state FROM tickets WHERE id='<ticket>';
pt ticket pr 365 --url https://github.com/notTag/Phase999/pull/386 --state <open|merged>
pt ticket move 365 --to in-dev --from in-pr
```
Throwaway test app copy (`scripts/test-app.mjs`), deleted afterwards. `<board>` = its `projects/test-board`:
```sql
SELECT path,name FROM projects LIMIT 5;
SELECT project_path,position,name,full_auto FROM swim_lanes WHERE project_path LIKE '%test%';
SELECT project_path,id,name,locked FROM workflows WHERE project_path LIKE '%test-board%';
SELECT sql FROM sqlite_master WHERE name IN ('workflows','swim_lanes_closed_at_on_flag');
CREATE TEMP TABLE p AS SELECT * FROM projects LIMIT 1; UPDATE p SET path='<board>', name='test-board'; INSERT INTO projects SELECT * FROM p;
INSERT OR IGNORE INTO workflows(id,project_path,name,position,lanes_json) SELECT 'default','<board>','Development Workflow',0,'[]';
INSERT INTO tickets(id,project_path,lane_id,number,title,description,created_at) VALUES('t365-test','<board>','idea',1,'T365 test ticket','','<now>');
DELETE FROM tickets WHERE project_path='<board>'; DELETE FROM workflows WHERE project_path='<board>'; DELETE FROM swim_lanes WHERE project_path='<board>';
SELECT name,agent_prompt,full_auto,orchestrator_poll_minutes FROM swim_lanes WHERE project_path LIKE '%test-board' AND id='idea';
UPDATE swim_lanes SET name='Idea' WHERE project_path LIKE '%test-board' AND id='idea';
UPDATE swim_lanes SET agent_prompt='- Lane rule' WHERE project_path LIKE '%test-board' AND id='idea';
SELECT count(*),sum(full_auto) FROM swim_lanes WHERE project_path LIKE '%test-board';
```

## 2026-12-28 — ticket #362 Idea lane (session 5ee8ac2d)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `0873b767-e315-4c24-84eb-22276f1a3496`. No app queries changed.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%select%' OR title LIKE '%bulk%' OR title LIKE '%shortcut%');
SELECT number,description,labels_json,checklist_json,branch_name,worktree_path FROM tickets WHERE project_path='<repo>' AND number IN (351,336);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), labels_json='["feature"]', branch_name='t362-bulk-select-keyboard', worktree_path='<repo>/.worktrees/t362', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, branch_name, typeof(description);
PRAGMA integrity_check;
-- after the user answered the open question
SELECT description FROM tickets WHERE id='<ticket>' AND lane_id='idea';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, typeof(description);
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #362 PRD lane (session 167313a1)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `0873b767-e315-4c24-84eb-22276f1a3496`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. No app queries changed.
```sql
SELECT id, lane_id, move_to_lane_id, updated_at, length(description), typeof(description) FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
-- after the user approved the ticket write
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), move_to_lane_id='<design>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, move_to_lane_id, typeof(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='<design>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
```

## 2026-12-28 — ticket #362 Design lane (session 14560272)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `0873b767-e315-4c24-84eb-22276f1a3496`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. No app queries changed.
```sql
.schema tickets
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,title FROM tickets WHERE id='<ticket>';
SELECT move_to_lane_id, move_on_complete, full_auto, images_json, next_lane_rules_json, move_rules FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, substr(images_json,1,400) FROM tickets WHERE project_path='<repo>' AND number IN (365,363,356,330);
SELECT name FROM pragma_table_info('swim_lanes');
SELECT next_lane_id,next_lane_rules_json FROM swim_lanes WHERE id='<design>';
SELECT lane_id, updated_at, move_to_lane_id, images_json, length(description) FROM tickets WHERE id='<ticket>';
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' AND updated_at='<last read>' RETURNING number, images_json, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #362 In Development lane (session 2601bf99)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<ticket>` = `0873b767-e315-4c24-84eb-22276f1a3496`. No app queries changed.
```sql
.backup '<scratchpad>/db-backup.sqlite'
pt lanes list
pt ticket pr 362 --url <pull request> --state open
pt ticket move 362 --to in-pr --from in-development
SELECT lane_id, move_to_lane_id, pull_request_url FROM tickets WHERE id='<ticket>';
PRAGMA integrity_check;
```
Throwaway test app copy (`scripts/test-app.mjs`), deleted afterwards. `<board>` = its `projects/test-board` and `projects/test-board-2`:
```sql
.schema projects
.schema tickets
.schema swim_lanes
.schema project_members
.tables
SELECT path,name FROM projects WHERE path LIKE '%test-board%';
SELECT project_path,position,id,name FROM swim_lanes WHERE project_path LIKE '%test-board%';
SELECT DISTINCT source,status,priority FROM projects;
SELECT id FROM users;
INSERT OR IGNORE INTO projects(path,name,status,priority,notes,source,has_git,has_package_json,has_readme,last_scanned_at) VALUES('<board>',...);
INSERT INTO project_members(project_path,user_id,joined_at) SELECT path,'local','<now>' FROM projects WHERE path LIKE '%test-board%';
INSERT OR REPLACE INTO swim_lanes(id,project_path,name,agent_prompt,agent_file_path,position) VALUES('idea','<board>','Lane A','','',0),('backlog2','<board>','Lane B','','',1);
DELETE FROM tickets WHERE project_path='<board>';
INSERT INTO tickets(id,project_path,lane_id,number,title,description,created_at,pull_request_url) SELECT ... FROM c; -- 65 test tickets
SELECT project_path,count(*),min(lane_id) FROM tickets WHERE project_path LIKE '%test-board%' GROUP BY 1;
SELECT group_concat(lane_id) FROM (SELECT lane_id FROM tickets WHERE id IN (<ids>) ORDER BY number);
PRAGMA journal_mode;
PRAGMA wal_checkpoint;
```

## 2026-12-28 — ticket #362 Merge Request Review lane (session 1d40f3d4)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `0873b767-e315-4c24-84eb-22276f1a3496`. No app queries changed.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=362; -- again just before the merge
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT pull_request_url, move_to_lane_id FROM tickets WHERE id='<ticket>';
SELECT id,next_lane_id FROM swim_lanes WHERE project_path='<repo>' AND id='in-pr';
-- after the merge
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, pull_request_state='merged', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Throwaway test app copy (`scripts/test-app.mjs`), deleted afterwards. `<board>` = its `projects/test-board`:
```sql
.schema tickets
INSERT OR IGNORE INTO projects(path,name,status,priority,notes,source,has_git,has_package_json,has_readme,last_scanned_at) SELECT '<board>','test-362',... FROM projects LIMIT 1;
INSERT OR IGNORE INTO project_members(project_path,user_id,joined_at) SELECT '<board>',id,'<now>' FROM users;
INSERT OR REPLACE INTO swim_lanes(id,project_path,name,agent_prompt,agent_file_path,position) VALUES('idea','<board>','Lane A','','',0),('backlog2','<board>','Lane B','','',1);
INSERT INTO tickets(id,project_path,lane_id,number,title,description,created_at,pull_request_url) SELECT ... FROM c; -- 65 test tickets
SELECT path,name FROM projects WHERE path LIKE '%test-board%';
SELECT project_path,count(*) FROM tickets WHERE project_path LIKE '%test-board%' GROUP BY 1;
```

## 2026-12-28 — ticket #342 Idea lane (session b56b0b06)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `39f7037a-1f41-4bd6-9f06-406a23d7f20c`. No app queries changed.
```sql
.schema tickets
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND number IN (335,337,338,339,340,341,342);
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT group_concat(name) FROM pragma_table_info('swim_lanes');
SELECT project_path, sum(orchestrator_prompt LIKE '%sqlite3%'), sum(agent_prompt LIKE '%sqlite3%'), ... , count(*) FROM swim_lanes GROUP BY 1;
SELECT number,lane_id,length(description),branch_name,json_extract(agent_run_json,'$.status') FROM tickets WHERE project_path='<repo>' AND number BETWEEN 335 AND 342;
SELECT description FROM tickets WHERE project_path='<repo>' AND number IN (339,341);
SELECT project_path, id, agent_file_path, orchestrator_file_path, current_agent_orchestrator_prompt LIKE '%sqlite3%', ... FROM swim_lanes WHERE current_agent_orchestrator_prompt LIKE '%sqlite3%' OR agent_prompt LIKE '%FROM tickets%' OR ...;
SELECT key, length(value), value LIKE '%sqlite3%', value LIKE '%FROM tickets%' FROM user_settings WHERE value LIKE '%sqlite%' OR key LIKE '%prompt%' OR key LIKE '%rules%';
SELECT number, lane_id, branch_name, worktree_path, instr(description,'## Open questions') FROM tickets WHERE project_path='<repo>' AND number IN (338,339,340,341,370,379);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), branch_name='t342-go-backend-6', worktree_path='<repo>/.worktrees/t342', lane_id='prd', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND updated_at='2026-12-28T19:31:50.360Z' RETURNING number, lane_id;
SELECT lane_id, branch_name, worktree_path, typeof(description), length(description) FROM tickets WHERE id='<ticket>';
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #342 Product Requirements Document lane (session 711a7333)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `39f7037a-1f41-4bd6-9f06-406a23d7f20c`. No app queries changed.
```sql
SELECT id,lane_id,move_to_lane_id,title,updated_at,length(description) FROM tickets WHERE project_path='<repo>' AND number=342;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND number IN (335,338,339,340,341);
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT description FROM tickets WHERE project_path='<repo>' AND number=339; -- and 341
SELECT project_path,id,agent_file_path,orchestrator_file_path,orchestrator_prompt LIKE '%sqlite3%', ... FROM swim_lanes WHERE project_path LIKE '%Phase999/electron-app' ORDER BY position;
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/new.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND updated_at='2026-12-28T21:10:01.131Z' RETURNING number, typeof(description), length(description);
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd';
PRAGMA integrity_check;
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
SELECT lane_id, move_to_lane_id, branch_name, worktree_path FROM tickets WHERE id='<ticket>';
```

## 2026-12-28 — ticket #342 Design lane (session bf713362)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `39f7037a-1f41-4bd6-9f06-406a23d7f20c`. No app queries changed.
```sql
.schema tickets
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,title,length(description),updated_at FROM tickets WHERE project_path='<repo>' AND number IN (335,338,339,340,341,342);
SELECT group_concat(name) FROM pragma_table_info('swim_lanes');
SELECT * FROM swim_lanes WHERE project_path='<repo>' AND id='85cbe823-60ff-4ab2-9268-6e025800da00';
SELECT move_to_lane_id,move_on_complete,move_rules,next_lane_rules_json,images_json,full_auto,agent_run_json FROM tickets WHERE project_path='<repo>' AND number IN (342,341);
SELECT number, substr(images_json,1,500) FROM tickets WHERE project_path='<repo>' AND images_json LIKE '%Design 1%' ORDER BY number DESC LIMIT 3;
SELECT description FROM tickets WHERE project_path='<repo>' AND number=341; -- and 339
SELECT t.number, v.lane_id, v.entered_at, v.left_at FROM ticket_lane_visits v JOIN tickets t ON t.id=v.ticket_id WHERE t.project_path='<repo>' AND t.number BETWEEN 338 AND 342 ORDER BY t.number, v.entered_at;
SELECT number,id,images_json FROM tickets WHERE number=366 AND images_json LIKE '%Design 1%';
SELECT updated_at, lane_id, images_json FROM tickets WHERE id='<ticket>';
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), images_json=json_array('<attachments>/<ticket>/<uuid>/Design 1.png'), updated_at='<now>' WHERE id='<ticket>' AND updated_at='2026-12-28T21:15:29.808Z' AND images_json IS NULL RETURNING number, lane_id, typeof(description), length(description), images_json;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #379 Idea lane (session 135ac21a)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `5032e52d-0fd2-482b-86f5-5b5cc1da26f5`. No app queries changed.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,branch_name,worktree_path FROM tickets WHERE project_path='<repo>' AND worktree_path IS NOT NULL ORDER BY number DESC LIMIT 3;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), branch_name='t379-create-a-coffee', worktree_path='<repo>/.worktrees/t379', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
SELECT typeof(description), length(description), branch_name, worktree_path, lane_id FROM tickets WHERE id='<ticket>';
-- last step of the lane
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #379 Product Requirements Document lane (session 3805af67)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `5032e52d-0fd2-482b-86f5-5b5cc1da26f5`. No app queries changed.
```sql
.schema tickets
SELECT id,lane_id,move_to_lane_id,updated_at,length(description) FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/append.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, move_to_lane_id;
PRAGMA integrity_check;
SELECT typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='<ticket>';
-- last step of the lane
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #379 Design lane (session aeab0cec)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `5032e52d-0fd2-482b-86f5-5b5cc1da26f5`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. No app queries changed.
```sql
.schema tickets
.tables
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number, length(images_json), substr(images_json,1,250), substr(images_json,-60) FROM tickets WHERE project_path='<repo>' AND images_json LIKE '%Design%' ORDER BY number DESC LIMIT 4;
SELECT agent_prompt FROM swim_lanes WHERE id='<design>' AND project_path='<repo>';
SELECT 'next',next_lane_id,next_lane_rules_json FROM swim_lanes WHERE id='<design>';
SELECT lane_id,updated_at,images_json,move_to_lane_id,length(description) FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), description=description || CAST(readfile('<scratchpad>/design.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' AND updated_at='<last read>' RETURNING number, images_json, typeof(description), length(description);
PRAGMA integrity_check;
-- last step of the lane
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #364 Merge Request Review (session c0a7d591)
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=364;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT pull_request_url,pull_request_state,pull_request_merged_at,move_to_lane_id,created_at,updated_at FROM tickets WHERE id='039f8f0a-163a-4ff6-9663-36af32bfc397';
-- post-merge
SELECT lane_id, json_extract(agent_run_json,'$.sessionId') FROM tickets WHERE id='039f8f0a-163a-4ff6-9663-36af32bfc397';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='039f8f0a-163a-4ff6-9663-36af32bfc397' AND lane_id='in-pr' RETURNING number, lane_id, pull_request_url;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #379 In Development lane (session 10ba43c7)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `5032e52d-0fd2-482b-86f5-5b5cc1da26f5`. No app queries changed. `bun run test-app` ran twice on scratch copies, since deleted.
```sql
SELECT name FROM pragma_table_info('tickets');
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,updated_at,length(description) FROM tickets WHERE id='<ticket>';
SELECT next_lane_id,next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' AND id='in-development';
.backup '<scratchpad>/db-backup.sqlite'
-- last step of the lane
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/append.md') AS TEXT), lane_id='in-pr', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id, typeof(description);
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #379 Merge Request Review (session 999b6b05)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `5032e52d-0fd2-482b-86f5-5b5cc1da26f5`. No app queries changed. `bun run test-app` ran once on a scratch copy, since deleted.
```sql
SELECT lane_id, updated_at, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=379;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
SELECT pull_request_url,move_to_lane_id,full_auto FROM tickets WHERE id='<ticket>';
SELECT next_lane_id,next_lane_rules_json FROM swim_lanes WHERE id='in-pr' AND project_path='<repo>';
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%dbQueryList%' OR title LIKE '%openquestions%' OR title LIKE '%merge conflict%' OR title LIKE '%append%' OR description LIKE '%merge=union%');
SELECT description FROM tickets WHERE project_path='<repo>' AND number=370;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/Phase999/pull/391', updated_at='<now>' WHERE id='<ticket>' RETURNING number, pull_request_url;
PRAGMA integrity_check;
-- just before the merge
SELECT lane_id, json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE id='<ticket>';
-- last step of the lane
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #378 Idea lane (session ac6bcc27)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `b8e082f1-37ce-49eb-9dc0-faca74aa5a18`. No app queries changed.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,updated_at,agent_run_json,pull_request_url FROM tickets WHERE project_path='<repo>' AND number=367;
SELECT number,title,lane_id,substr(description,1,300) FROM tickets WHERE project_path='<repo>' AND (title LIKE '%tab%' OR title LIKE '%running%' OR title LIKE '%kill%') ORDER BY number DESC LIMIT 25;
SELECT number,substr(description,1,1500),labels_json,checklist_json FROM tickets WHERE project_path='<repo>' AND number=366;
SELECT number,title,lane_id,json_extract(agent_run_json,'$.laneId'),json_extract(agent_run_json,'$.startedAt'),json_extract(agent_run_json,'$.tabTitle') FROM tickets WHERE json_extract(agent_run_json,'$.status')='running';
SELECT number,branch_name,worktree_path,labels_json FROM tickets WHERE project_path='<repo>' AND worktree_path IS NOT NULL ORDER BY number DESC LIMIT 4;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), labels_json='["bug","agents"]', branch_name='t378-potential-bug-go', worktree_path='<repo>/.worktrees/t378', updated_at='<now>' WHERE id='<ticket>';
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #378 PRD lane (session 547f1ed0)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `b8e082f1-37ce-49eb-9dc0-faca74aa5a18`. No app queries changed.
```sql
SELECT id, lane_id, move_to_lane_id, title, length(description), updated_at FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.schema tickets
SELECT description FROM tickets WHERE id='<ticket>';
SELECT number,lane_id,json_extract(agent_run_json,'$.agentId'),json_extract(agent_run_json,'$.sessionId'),json_extract(agent_run_json,'$.terminalId'),json_extract(agent_run_json,'$.host'),json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE json_extract(agent_run_json,'$.status')='running';
SELECT number,lane_id,json_extract(agent_run_json,'$.laneId') FROM tickets WHERE json_extract(agent_run_json,'$.status')='running';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd';
SELECT lane_id, move_to_lane_id, branch_name, worktree_path, typeof(description), length(description) FROM tickets WHERE id='<ticket>';
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
```

## 2026-12-28 — ticket #378 In Development lane (session 6b4214c9)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `b8e082f1-37ce-49eb-9dc0-faca74aa5a18`. No app queries changed.
```sql
SELECT number, json_extract(agent_run_json,'$.status') FROM tickets WHERE project_path='<repo>' AND number IN (362,370,372);
SELECT id, lane_id, move_to_lane_id FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Test app database (a throwaway copy, deleted after the test). `scripts/test-app.mjs` also ran its own backup, integrity check, ticket counts and scan-path edits.
```sql
SELECT number, lane_id, title, agent_run_json fields FROM tickets WHERE project_path='<repo>' AND (json_extract(agent_run_json,'$.status')='running' OR number IN (366,367,370,372,378));
SELECT lane_id FROM tickets WHERE project_path='<repo>' AND number=366;
UPDATE tickets SET agent_run_json=json_remove(json_set(agent_run_json, <run fields>),'$.host','$.succeeded','$.seenAt') WHERE project_path='<repo>' AND number=<366|367|372|378>;
SELECT json_extract(agent_run_json,'$.status') FROM tickets WHERE project_path='<repo>' AND number=<366|367|372|378>;
```

## 2026-12-28 — ticket #378 Merge Request Review (session 16355e36)
`<repo>` and `<ticket>` as in the In Development entry. The app's saved run JSON gains `launchedAt`; no app queries changed.
```sql
SELECT lane_id, agent_run_json, updated_at FROM tickets WHERE project_path='<repo>' AND number=378;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
SELECT pull_request_url, pull_request_state, machine FROM tickets WHERE id='<ticket>';
UPDATE tickets SET pull_request_url=<url>, pull_request_state='open' WHERE id='<ticket>'; -- via `bun run pt ticket pr`
-- before and after the merge
SELECT lane_id, json_extract(agent_run_json,'$.sessionId') FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Test app database (a throwaway copy, deleted after the test).
```sql
SELECT id, number, lane_id FROM tickets WHERE project_path='<repo>' ORDER BY number DESC LIMIT 5;
UPDATE tickets SET agent_run_json=<test run> WHERE id=<test ticket>;
SELECT number, agent_run_json FROM tickets WHERE id IN (<test tickets>);
```
Backlog ticket created with `bun run pt ticket create` (one INSERT into tickets).

## Ticket #370, Idea lane, 2026-12-28

`<repo>` = the main checkout path, `<ticket>` = the ticket id.
```sql
PRAGMA table_info(tickets);
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM sqlite_master WHERE type='table' AND sql LIKE '%prompt%';
SELECT group_concat(name) FROM pragma_table_info('<table>'); -- projects, swim_lanes, tickets, workflow_store, workflow_store_versions
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%question%' OR title LIKE '%dbQueryList%' OR title LIKE '%dirty%' OR description LIKE '%openquestions%') ORDER BY number;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t370-description.md') AS TEXT), branch_name='t370-openquestions-md-edits', worktree_path='<repo>/.worktrees/t370', lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #370, Product Requirements Document lane, 2026-12-28

`<repo>` = the main checkout path, `<ticket>` = the ticket id. No app queries changed.
```sql
SELECT name FROM sqlite_master WHERE type='table';
PRAGMA table_info(<each table>);
SELECT rowid,* FROM <each table except tickets>; -- searched for openquestions / dbQueryList
SELECT path,global_agent_rules_json,global_orchestrator_rules_json,lead_orchestrator_prompt,lead_orchestrator_file_path FROM projects;
SELECT * FROM swim_lanes WHERE project_path='<repo>';
SELECT current_agent_orchestrator_prompt FROM swim_lanes WHERE project_path LIKE '%Phase999/electron-app' AND id='in-dev';
SELECT * FROM workflow_store;
SELECT * FROM workflow_store_versions;
SELECT description FROM tickets WHERE id='<ticket>';
SELECT lane_id,move_to_lane_id,branch_name,worktree_path FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t370-description.md') AS TEXT), move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd';
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #370, In Development lane, 2026-12-28

`<repo>` = the main checkout path, `<ticket>` = the ticket id. No app queries changed.
```sql
SELECT lead_orchestrator_prompt FROM projects WHERE path='<repo>';
SELECT id,name,length(current_agent_orchestrator_prompt) FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT current_agent_orchestrator_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='in-dev';
SELECT global_orchestrator_rules_json FROM projects WHERE path='<repo>';
SELECT key,value FROM json_each((SELECT global_agent_rules_json FROM projects WHERE path='<repo>'));
.backup '<scratchpad>/db-backup.sqlite'
BEGIN IMMEDIATE;
UPDATE projects SET lead_orchestrator_prompt=replace(lead_orchestrator_prompt,'<old line>','<new line>') WHERE path='<repo>' AND instr(lead_orchestrator_prompt,'<old line>')>0;
UPDATE projects SET global_orchestrator_rules_json=json_insert(global_orchestrator_rules_json,'$[#]','<new rule>') WHERE path='<repo>' AND instr(global_orchestrator_rules_json,'orchestrator-notes')=0;
UPDATE swim_lanes SET current_agent_orchestrator_prompt=replace(current_agent_orchestrator_prompt,'<old line>','<new line>') WHERE project_path='<repo>' AND id='in-dev' AND instr(current_agent_orchestrator_prompt,'<old line>')>0;
COMMIT;
PRAGMA integrity_check;
.backup '<scratchpad>/db-live.sqlite' -- read below to check the built prompts
SELECT * FROM projects WHERE path='<repo>';
SELECT * FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,pull_request_url FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-pr', pull_request_url='<pr>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
```

## Ticket #370, Merge Request Review lane, 2026-12-28

`<repo>` = the main checkout path, `<ticket>` = the ticket id. No app queries changed.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=370; -- at start and before merging
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT substr(lead_orchestrator_prompt,-900) FROM projects WHERE lead_orchestrator_prompt LIKE '%openquestions%';
SELECT current_agent_orchestrator_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='in-dev';
.backup '<scratchpad>/db-live.sqlite' -- read below to check the built prompts
SELECT * FROM projects WHERE path='<repo>';
SELECT * FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id, pull_request_url;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #338 Idea lane (session 69639e75)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `70b86a8d-01fd-4018-b0ba-a2c493a06c01`. No app queries changed.
```sql
.schema tickets
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND number IN (335,338,339,340,341,342,78,14);
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA user_version;
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number,project_path,lane_id,substr(images_json,1,400) FROM tickets WHERE images_json LIKE '%Project999%';
SELECT id,name,created_at FROM users;
SELECT name FROM sqlite_master WHERE type='table'; -- fresh in-memory schema only
SELECT name,type,"notnull",dflt_value,pk FROM pragma_table_info('<table>'); -- all 15 tables, compared with schema.ts
SELECT count(*),count(auto_run_json),sum(coalesce(auto_run_json,'')<>'') FROM swim_lanes;
SELECT count(*) FROM lane_store WHERE updated_at IS NULL;
SELECT count(*) FROM workflows WHERE display_number IS NULL;
SELECT count(*) FROM lane_store e WHERE NOT EXISTS (SELECT 1 FROM lane_store_versions v WHERE v.entry_id=e.id); -- same for workflow_store
SELECT min(length(created_at)),max(length(created_at)),max(length(updated_at)) FROM tickets;
SELECT count(*) FROM (SELECT 1 FROM lane_store_versions GROUP BY entry_id,published_at HAVING count(*)>1);
VACUUM INTO '<scratchpad>/v.sqlite'; -- from a read-only connection
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<file>') AS TEXT), branch_name='t338-go-backend-2', worktree_path='<repo>/.worktrees/t338', lane_id='prd', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
SELECT lane_id,branch_name,worktree_path,typeof(description),length(description),description LIKE '%row replaces it%' FROM tickets WHERE id='<ticket>';
```
Temporary snapshot, deleted afterwards, checked for values Postgres would reject:
```sql
SELECT * FROM schema_meta;
PRAGMA journal_mode;
PRAGMA foreign_key_check;
SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'; -- also indexes and triggers
PRAGMA table_info(<table>);
SELECT count(*) FROM <table>;
SELECT typeof(<column>),count(*) FROM <table> GROUP BY 1;
SELECT <column> FROM <table> WHERE <column> IS NOT NULL; -- text columns
SELECT min(<column>),max(<column>) FROM <table>; -- integer columns
SELECT count(*) FROM ticket_lane_visits WHERE ticket_id NOT IN (SELECT id FROM tickets);
SELECT count(*) FROM tickets WHERE images_json LIKE '%Project999%';
```

## Ticket #338, Product Requirements Document lane, 2026-12-28
Live DB, by the PRD agent. `<ticket>` is `70b86a8d-01fd-4018-b0ba-a2c493a06c01`. No app queries changed.
```sql
SELECT number,lane_id,move_to_lane_id,length(description) FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT count(*) FROM schema_meta;
SELECT count(*) FROM <table> WHERE <text primary key> IS NULL; -- users, projects, tickets, both stores and their versions
SELECT id FROM users;
SELECT count(*) FROM tickets;
SELECT count(*) FROM tickets WHERE images_json LIKE '%/Project999/attachments/%' OR images_json LIKE '%/Project Tracker/attachments/%';
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<prd>') AS TEXT), branch_name='t338-go-backend-2', worktree_path='<repo>/.worktrees/t338', move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd';
PRAGMA integrity_check;
SELECT lane_id,move_to_lane_id,branch_name,worktree_path,typeof(description),length(description) FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
```
Throwaway database in the scratchpad, through `modernc.org/sqlite`:
```sql
PRAGMA journal_mode=WAL;
CREATE TABLE t(a);
INSERT INTO t VALUES(1);
PRAGMA wal_checkpoint(TRUNCATE);
VACUUM INTO ?; -- from a read-only connection
SELECT count(*) FROM t;
```

## 2026-12-28 — ticket #338 In Development lane (session f63656f5)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`. No app queries changed.
```sql
.backup '<scratchpad>/t338-real.sqlite' -- the real-data copy for the migration test, deleted afterwards
.backup '<scratchpad>/db-backup.sqlite'
-- via `bun run pt ticket pr 338` and `bun run pt ticket move 338 --from in-development --to in-pr`
UPDATE tickets SET pull_request_url=<url>, pull_request_state='open' WHERE project_path='<repo>' AND number=338;
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at='<now>' WHERE project_path='<repo>' AND number=338 AND lane_id='in-development';
SELECT lane_id, move_to_lane_id, pull_request_url FROM tickets WHERE project_path='<repo>' AND number=338;
PRAGMA integrity_check;
```
Go server, Postgres (`server/internal/postgres/`). The table and trigger definitions are in `schema.sql`.
```sql
SELECT version FROM schema_meta;                          -- health and startup
SELECT pg_advisory_xact_lock(<id>);                       -- startup and migration
SHOW server_encoding;
SELECT tablename FROM pg_tables WHERE schemaname = current_schema();
INSERT INTO schema_meta (version) VALUES (12);
INSERT INTO users (id, name, created_at) VALUES ('local', 'Local', statement_time_text());
-- migration only
SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = <table>;
ALTER TABLE <table> DISABLE TRIGGER USER;                 -- ENABLE before commit
SELECT EXISTS (SELECT 1 FROM <table>);                    -- users: WHERE id <> 'local'
DELETE FROM users; DELETE FROM schema_meta;               -- the startup rows, replaced by the source's
COPY <table> (<columns>) FROM STDIN BINARY;
SELECT count(*) FROM <table>;
SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = current_schema() AND is_identity = 'YES';
SELECT GREATEST(COALESCE(max(<identity>), 0) + 1, 1) FROM <table>;
ALTER TABLE <table> ALTER COLUMN <identity> RESTART WITH <next>;
```
`migrate-sqlite`, SQLite (`server/internal/migration/`). Only the first statement touches the source file; the rest read the temporary snapshot.
```sql
VACUUM INTO '<snapshot>';
SELECT count(*) FROM sqlite_schema WHERE type='table' AND name='schema_meta';
SELECT CAST(version AS TEXT) FROM schema_meta;
SELECT count(*) FROM schema_meta WHERE version > 12;
SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite\_%' ESCAPE '\' ORDER BY name;
SELECT name FROM pragma_table_xinfo(<table>);
SELECT name FROM pragma_table_info(<table>) WHERE pk > 0 ORDER BY pk;
SELECT count(*) FROM <table> WHERE <unknown column> <> '';
SELECT violation."table", violation.rowid, violation.parent, foreign_key."from", foreign_key."to" FROM pragma_foreign_key_check AS violation JOIN pragma_foreign_key_list(violation."table") AS foreign_key ON foreign_key.id = violation.fkid;
SELECT count(*) FROM <parent> WHERE CAST(<parent column> AS TEXT) = (SELECT CAST(<column> AS TEXT) FROM <table> WHERE rowid = ?);
SELECT CAST(id AS TEXT) FROM tickets WHERE instr(CAST(images_json AS TEXT), '/Project999/attachments/') > 0 OR instr(CAST(images_json AS TEXT), '/Project Tracker/attachments/') > 0 ORDER BY id;
SELECT count(*) FROM workflows WHERE display_number IS NULL;
SELECT count(*) FROM <lane_store|workflow_store> AS entry WHERE NOT EXISTS (SELECT 1 FROM <versions table> WHERE CAST(entry_id AS TEXT) = CAST(entry.id AS TEXT));
SELECT count(*) FROM users WHERE CAST(id AS TEXT) = 'local';
SELECT <key column> FROM <table> WHERE rowid = ?;
SELECT rowid, <columns> FROM <table> ORDER BY rowid;
SELECT count(*) FROM <table>;
```
Tests create and drop databases named `t338_<random>` (`CREATE DATABASE`, `DROP DATABASE … WITH (FORCE)`).

## Ticket #338, Merge Request Review lane, 2026-12-28 (session 0919daf9)

App database, SQLite:
```sql
SELECT name FROM pragma_table_info('tickets');
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=338;   -- ownership check, again before the merge
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/t338-copy.sqlite'
-- after the merge, via `bun run pt ticket move 338 --from in-pr --to in-dev`
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE project_path='<repo>' AND number=338 AND lane_id='in-pr';
SELECT lane_id, move_to_lane_id, pull_request_url FROM tickets WHERE project_path='<repo>' AND number=338;
PRAGMA integrity_check;
```
Migration check, run on the copy and on a temporary Postgres database `t338_real` (`createdb`, `dropdb`), comparing checksums:
```sql
SELECT id, project_path, lane_id, number, title, description, closed_at, updated_at FROM tickets ORDER BY id;
SELECT id, ticket_id, lane_id, entered_at, left_at, backfilled FROM ticket_lane_visits ORDER BY id;
```

## 2026-12-28 — ticket #372 Idea lane (session a07838f0)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `568005bb-c324-4862-802e-f6c79ab425fc`. No app queries changed.
```sql
.schema tickets
.schema swim_lanes
SELECT id,name,position,next_lane_id,move_on_complete,move_rules FROM swim_lanes WHERE project_path='<repo>' ORDER BY position; -- failed: those columns are on tickets
SELECT id,name,position,next_lane_id,waits_for_pull_request_merge,full_auto,closes_ticket,next_lane_rules_json,(auto_run_json IS NOT NULL) FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id,lane_id,branch_name,labels_json,checklist_json,worktree_path,move_to_lane_id,version,length(description),agent_run_json FROM tickets WHERE id='<ticket>';
SELECT number,lane_id,pull_request_state,pull_request_merged_at,pull_request_url,move_to_lane_id,full_auto,json_extract(agent_run_json,'$.status') FROM tickets WHERE project_path='<repo>' AND (number IN (364,327) OR (pull_request_state='merged' AND closed_at IS NULL)) LIMIT 40;
SELECT v.* FROM ticket_lane_visits v JOIN tickets t ON t.id=v.ticket_id WHERE t.project_path='<repo>' AND t.number IN (364,327) ORDER BY v.entered_at;
SELECT number,lane_id,labels_json,checklist_json,substr(description,1,1800) FROM tickets WHERE project_path='<repo>' AND number IN (369,370,371);
SELECT number,title,lane_id FROM tickets WHERE project_path='<repo>' AND (title LIKE '%merge%' OR title LIKE '%ready%' OR number>366) ORDER BY number DESC LIMIT 25;
SELECT DISTINCT labels_json FROM tickets WHERE project_path='<repo>' LIMIT 15;
SELECT agent_run_json, ready_lane_id, checklist_json FROM tickets WHERE project_path='<repo>' AND number=364;
SELECT description FROM tickets WHERE project_path='<repo>' AND number=364;
SELECT t.number,t.lane_id,t.pull_request_state,t.pull_request_merged_at,v.entered_at FROM tickets t JOIN ticket_lane_visits v ON v.ticket_id=t.id AND v.lane_id='in-dev' WHERE t.project_path='<repo>' AND t.pull_request_merged_at IS NOT NULL ORDER BY v.entered_at DESC LIMIT 12;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), labels_json='["feature","board"]', branch_name='t372-a-ticket-whose', worktree_path='<repo>/.worktrees/t372', lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
SELECT lane_id,branch_name,worktree_path,labels_json,typeof(description),length(description) FROM tickets WHERE id='<ticket>';
```

## 2026-12-28 — ticket #372 Product Requirements Document lane (session b96b51a7)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `568005bb-c324-4862-802e-f6c79ab425fc`. No app queries changed.
```sql
SELECT id,name,next_lane_id,closes_ticket,full_auto FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,full_auto,branch_name,worktree_path,length(description),next_lane_rules_json FROM tickets WHERE id='<ticket>';
SELECT sql FROM sqlite_master WHERE name='ticket_lane_visits';
SELECT project_path, count(*) FROM tickets WHERE closed_at IS NULL AND (branch_name IS NOT NULL OR pull_request_url IS NOT NULL) AND coalesce(pull_request_state,'') NOT IN ('merged','closed') GROUP BY 1;
SELECT t.project_path,t.number,t.lane_id,t.pull_request_merged_at,(SELECT max(entered_at) FROM ticket_lane_visits v WHERE v.ticket_id=t.id),t.full_auto,json_extract(t.agent_run_json,'$.status'),json_extract(t.agent_run_json,'$.mode'),l.closes_ticket FROM tickets t JOIN swim_lanes l ON l.id=t.lane_id AND l.project_path=t.project_path WHERE pull_request_state='merged' AND l.closes_ticket=0;
SELECT number,lane_id,pull_request_state,json_extract(agent_run_json,'$.status'),json_extract(agent_run_json,'$.mode'),json_extract(agent_run_json,'$.laneId'),full_auto FROM tickets WHERE project_path='<repo>' AND (number IN (327,364) OR (branch_name IS NOT NULL AND coalesce(pull_request_state,'')<>'merged'));
SELECT number,title,lane_id,substr(description,1,1500) FROM tickets WHERE number=378 AND project_path LIKE '%Phase999/electron-app';
SELECT description FROM tickets WHERE id='<ticket>';
SELECT t.project_path,t.number,l.name,t.full_auto FROM tickets t JOIN swim_lanes l ON l.id=t.lane_id AND l.project_path=t.project_path JOIN ticket_lane_visits v ON v.ticket_id=t.id AND v.left_at IS NULL AND v.lane_id=t.lane_id WHERE pull_request_state='merged' AND l.closes_ticket=0 AND julianday(pull_request_merged_at)>julianday(v.entered_at);
SELECT max(c) FROM (SELECT count(*) c FROM tickets WHERE (coalesce(branch_name,'')<>'' OR coalesce(pull_request_url,'')<>'') AND coalesce(pull_request_state,'')<>'merged' GROUP BY project_path);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd';
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd';
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
SELECT lane_id, typeof(description), length(description), branch_name, worktree_path FROM tickets WHERE id='<ticket>';
```

## 2026-12-28 — ticket #372 Design lane (session 0cb7d223)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `568005bb-c324-4862-802e-f6c79ab425fc`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. No app queries changed.
```sql
SELECT id,name,next_lane_id,next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,full_auto,images_json,next_lane_rules_json,length(description),updated_at FROM tickets WHERE id='<ticket>';
SELECT images_json FROM tickets WHERE project_path='<repo>' AND number=362;
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' AND updated_at='<last read>' RETURNING number, images_json, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #372 In Development lane (session 0c5236a4)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `568005bb-c324-4862-802e-f6c79ab425fc`. No app queries changed.
```sql
SELECT DISTINCT source,status,priority FROM projects;
SELECT github_url FROM projects WHERE path LIKE '%Phase999/electron-app';
SELECT name FROM sqlite_master WHERE type='table';
.schema project_members
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,full_auto,move_to_lane_id,branch_name,worktree_path,pull_request_url,checklist_json FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr-url>', pull_request_state='open', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Test app only, on a throwaway copy of the database (three runs, copies deleted):
```sql
.backup '<copy>'
PRAGMA integrity_check;
SELECT count(*) FROM tickets; -- on the live database and the copy
DELETE FROM user_paths WHERE kind='scan';
INSERT INTO user_paths (user_id, kind, path) SELECT id, 'scan', '<scratch>/projects' FROM users;
DELETE FROM tickets; DELETE FROM swim_lanes; DELETE FROM projects; DELETE FROM ticket_lane_visits;
INSERT INTO projects (path,name,status,priority,notes,source,github_url,has_git,has_package_json,has_readme,last_scanned_at) VALUES (...);
INSERT INTO project_members (project_path,user_id,joined_at) SELECT '<test-board>', id, '2026-12-01T00:00:00.000Z' FROM users;
INSERT INTO swim_lanes (id,project_path,name,agent_prompt,agent_file_path,position,next_lane_id,closes_ticket) VALUES (...); -- 3 lanes
INSERT INTO tickets (id,project_path,lane_id,number,title,description,created_at,full_auto,branch_name,agent_run_json) VALUES (...); -- 6 tickets
UPDATE ticket_lane_visits SET entered_at='2026-12-28T10:00:00.000Z' WHERE ticket_id<>'c';
SELECT number,lane_id,ready_lane_id,pull_request_state,json_extract(agent_run_json,'$.status') FROM tickets ORDER BY number;
SELECT count(*) FROM tickets WHERE pull_request_state='merged';
UPDATE tickets SET agent_run_json=json_set(agent_run_json,'$.status','interrupted') WHERE id='e';
UPDATE tickets SET branch_name='t362-bulk-select-keyboard' WHERE id='f';
SELECT coalesce(ready_lane_id,'') FROM tickets WHERE id='f';
```

## 2026-12-28 — ticket #372 Merge Request Review lane (session f2b8a8f7)
`<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `568005bb-c324-4862-802e-f6c79ab425fc`. Created #384 in backlog. After the merge: moved Merge Request Review (`in-pr`) → Release (`in-dev`).
```sql
SELECT lane_id, full_auto, pull_request_url, move_to_lane_id, substr(agent_run_json,1,900) FROM tickets WHERE id='<ticket>'; -- also at the ownership check
SELECT id,name,position,closes_ticket,next_lane_id FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT group_concat(name) FROM pragma_table_info('<table>'); -- tickets, ticket_lane_visits, projects, swim_lanes
SELECT t.pull_request_state, t.pull_request_merged_at IS NULL, l.closes_ticket, count(*) FROM tickets t LEFT JOIN swim_lanes l ON l.id=t.lane_id AND l.project_path=t.project_path WHERE t.pull_request_state IS NOT NULL GROUP BY 1,2,3;
SELECT t.project_path,t.number,t.lane_id,t.full_auto,t.ready_lane_id,v.entered_at,l.next_lane_id FROM tickets t JOIN swim_lanes l ON l.id=t.lane_id AND l.project_path=t.project_path LEFT JOIN ticket_lane_visits v ON v.ticket_id=t.id AND v.left_at IS NULL WHERE t.pull_request_state='merged' AND l.closes_ticket=0 AND julianday(t.pull_request_merged_at)>julianday(v.entered_at); -- no rows
SELECT number,lane_id,title,substr(description,1,1800) FROM tickets WHERE project_path='<repo>' AND number=381;
.backup '<scratchpad>/db-backup.sqlite'
-- bun run pt ticket create (INSERT INTO tickets, #384)
SELECT number,lane_id,labels_json FROM tickets WHERE project_path='<repo>' ORDER BY number DESC LIMIT 2;
-- bun run pt ticket move 372 --from in-pr --to in-dev (UPDATE tickets, after the merge)
PRAGMA integrity_check;
```
Test app only, on a throwaway copy of the database (deleted):
```sql
.backup '<copy>'
PRAGMA integrity_check;
SELECT count(*) FROM tickets; -- on the live database and the copy
DELETE FROM user_paths WHERE kind='scan';
INSERT INTO user_paths (user_id, kind, path) SELECT id, 'scan', '<scratch>/projects' FROM users;
DELETE FROM tickets; DELETE FROM ticket_lane_visits; DELETE FROM swim_lanes; DELETE FROM project_members; DELETE FROM projects;
INSERT INTO projects (...) VALUES (...); INSERT INTO project_members (...) SELECT ... FROM users; INSERT INTO swim_lanes (...) VALUES (...); INSERT INTO tickets (...) VALUES (...); -- 3 lanes, 6 tickets
INSERT INTO ticket_lane_visits (ticket_id,lane_id,entered_at) SELECT id,lane_id,'<time>' FROM tickets;
SELECT number,lane_id,ready_lane_id,pull_request_state,pull_request_merged_at,json_extract(agent_run_json,'$.status') FROM tickets ORDER BY number;
UPDATE tickets SET agent_run_json=json_set(agent_run_json,'$.status','interrupted') WHERE id='t5';
```

## 2026-12-28 — ticket #339 Idea lane (session 621c5624)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `dc75c4d5-ec1c-4d52-846e-1e64b760c33c`. No app queries changed.
```sql
.schema tickets
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND number IN (14,20,52,329,335,336,337,338,339,340,341,342);
SELECT lane_id, branch_name, worktree_path, pull_request_url, json_extract(agent_run_json,'$.status'), description FROM tickets WHERE project_path='<repo>' AND number=<n>; -- 14, 20, 52, 338, 340
SELECT lane_id,updated_at,length(description),branch_name FROM tickets WHERE project_path='<repo>' AND number IN (338,340,341,342);
SELECT description FROM tickets WHERE project_path='<repo>' AND number IN (341,342);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = rtrim(description, char(10)) || char(10) || CAST(readfile('<scratchpad>/details.md') AS TEXT), branch_name='t339-go-backend-3', worktree_path='<repo>/.worktrees/t339', lane_id='prd', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
SELECT lane_id, typeof(description), length(description), branch_name, worktree_path, move_to_lane_id FROM tickets WHERE id='<ticket>';
```

## 2026-12-28 — ticket #339 Product Requirements Document lane (session 4233176d)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `dc75c4d5-ec1c-4d52-846e-1e64b760c33c`. No app queries changed.
```sql
SELECT number, lane_id, length(description), updated_at, title FROM tickets WHERE project_path='<repo>' AND number IN (14,20,52,335,336,337,338,339,340,341,342);
SELECT description FROM tickets WHERE project_path='<repo>' AND number IN (338);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = rtrim(replace(description, '- Depends on: #338', '<start gate>'), char(10)) || char(10,10) || CAST(readfile('<scratchpad>/ticket-prd.md') AS TEXT), branch_name='t339-go-backend-3', worktree_path='<repo>/.worktrees/t339', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #339, In Development lane, 2026-12-28 (session 8c6ba57d)

Go server, Postgres (`server/internal/postgres/tickets.go`). `<columns>` are the ones the request needs; lane visits are read with the ticket.
```sql
SELECT path FROM projects WHERE path = $1;
SELECT path FROM projects WHERE path = $1 FOR NO KEY UPDATE;                                   -- create
SELECT <columns> FROM swim_lanes WHERE project_path = $1 ORDER BY position, id;
SELECT id, full_auto FROM swim_lanes WHERE project_path = $1 AND id = $2 FOR KEY SHARE;        -- create, move, next lane
SELECT <columns> FROM tickets WHERE project_path = $1 [AND number = $n] [AND lane_id = $n] [AND (lane_id = $n OR number = ANY($n))]
  [AND (strpos(lower(title), lower($n::text COLLATE "C")) > 0 OR <description, labels_json, images_json, external_links_json>)]
  ORDER BY COALESCE(updated_at, created_at) DESC, number [LIMIT $n];
SELECT <columns> FROM tickets WHERE id = $1;
(SELECT json_agg(json_strip_nulls(json_build_object('laneId', lane_id, …)) ORDER BY entered_at, id)::text FROM ticket_lane_visits WHERE ticket_id = tickets.id) AS lane_visits_json;
SELECT * FROM tickets WHERE id = $1 FOR UPDATE;                                                -- edit, move, next lane, create
SELECT * FROM tickets WHERE project_path = $1 AND number = ANY($2) ORDER BY id FOR UPDATE;     -- version
SELECT COALESCE(MAX(number), 0) + 1 AS next FROM tickets WHERE project_path = $1;
INSERT INTO users (id, name, created_at) VALUES ($1, $1, statement_time_text()) ON CONFLICT (id) DO NOTHING;
INSERT INTO tickets (<sent and default columns>) VALUES (…);
UPDATE tickets SET <changed columns> WHERE id = $1;
DELETE FROM tickets WHERE id = $1;
```
Tests create and drop databases named `t338_<random>` (Go) and `t339_<random>` (`scripts/go-cli.test.mjs`), and seed, read or change `projects`, `swim_lanes`, `tickets` and `ticket_lane_visits` in them.

Live database, SQLite. The copy was compared with the API in a temporary Postgres database `t339_parity`, through `getState`, `lanesOf`, `ticket get` and `lanes list`:
```sql
.backup '<scratchpad>/parity/phase999.sqlite'
-- last step of the lane, through `bun run pt ticket pr` and `ticket move --to in-pr --from in-development`
UPDATE tickets SET pull_request_url=?, pull_request_state='open', updated_at=? WHERE id=?;
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, ready_lane_id=NULL, updated_at=? WHERE id=?;
```

## Ticket #339, Merge Request Review lane, 2026-12-28 (session f9c0b7a2)

`<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`. The only app query added is the CLI's lookup of a lane that is off the board: the ticket list above with `lane_id = $n` and `LIMIT 1`.

Live database, SQLite:
```sql
SELECT lane_id, json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt'), json_extract(agent_run_json,'$.status') FROM tickets WHERE project_path='<repo>' AND number=339; -- ownership check, at start and before the merge
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets') WHERE name LIKE '%pull%' OR name LIKE '%pr%';
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number IN (339,340,341);
SELECT pull_request_url, pull_request_state FROM tickets WHERE project_path='<repo>' AND number=339;
.backup '<scratchpad>/t339-copy.sqlite'
-- after the merge, through `bun run pt ticket pr --state merged` and `ticket move --to in-dev --from in-pr`
UPDATE tickets SET pull_request_state='merged', pull_request_merged_at=?, updated_at=? WHERE id=?;
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, ready_lane_id=NULL, updated_at=? WHERE id=?;
```
The copy was migrated into a temporary Postgres database `t339_manual`. The Go CLI created, edited, moved and versioned one test ticket there.


## 2026-12-28 — ticket #340 Idea lane (session c6273c9b)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `6621c369-d88d-4d80-b955-f46744de60db`. No app queries changed.
```sql
.schema tickets
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND number IN (335,336,337,338,339,340,341,342);
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND number IN (338,339,343,344);
SELECT number||': '||description FROM tickets WHERE project_path='<repo>' AND number IN (338,339);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t340-description.md') AS TEXT), branch_name='t340-go-backend-4', worktree_path='<repo>/.worktrees/t340', lane_id='prd', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, branch_name, worktree_path, typeof(description), length(description);
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #340 Product Requirements Document lane (session d12e88fc)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `6621c369-d88d-4d80-b955-f46744de60db`. No app queries changed.
```sql
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number IN (335,336,337,338,339,340,341,342,343,344,351);
SELECT length(description), updated_at, lane_id, move_to_lane_id FROM tickets WHERE id='<ticket>';
.schema tickets
SELECT number||' '||lane_id||': '||description FROM tickets WHERE project_path='<repo>' AND number IN (338,339,344);
SELECT description FROM tickets WHERE project_path='<repo>' AND number=341; -- same for 338 and 339
SELECT description FROM tickets WHERE id='<ticket>';
SELECT lane_id, next_lane_rules_json FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' AND id='in-development';
.backup '<scratchpad>/db-backup.sqlite'
BEGIN IMMEDIATE;
UPDATE tickets SET move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t340-new.md') AS TEXT), lane_id='in-development', move_to_lane_id=NULL, ready_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, typeof(description), length(description), branch_name, worktree_path;
COMMIT;
PRAGMA integrity_check;
```
Scratch copy of the live database (`.backup`), read only by the fingerprint check and deleted afterwards:
```sql
PRAGMA table_info(swim_lanes);
SELECT * FROM swim_lanes WHERE store_entry_id IS NOT NULL;
SELECT * FROM workflows WHERE store_entry_id IS NOT NULL;
SELECT * FROM workflow_store WHERE id='<entry>';
SELECT lanes_json FROM workflows;
SELECT count(*) FROM lane_store WHERE lane_json LIKE '%auto_run_json%'; -- same for workflow_store and workflows on lanes_json
SELECT count(*) FROM swim_lanes WHERE auto_run_json IS NOT NULL AND auto_run_json<>'';
```

## 2026-12-28 — ticket #340 In Development lane (session cd0e7d59)
Live database, read only: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`. No app queries changed.
```sql
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number IN (338,339,340,341,342,344);
-- counts stored lanes that hold default_agent_orchestrator_prompt or auto_run_json, same for workflow_store, workflow_store_versions, lane_store and lane_store_versions
SELECT count(*), sum(lane.value->>'default_agent_orchestrator_prompt' <> ''), sum(lane.value->>'auto_run_json' IS NOT NULL) FROM workflows, json_each(workflows.lanes_json) lane;
.backup '<scratchpad>/live/phase999.sqlite'
```
The copy was migrated into a temporary Postgres database `t340_live`, to compare `GET /v1/state` with `peekState`.

New Go server queries (Postgres). Every write takes the first lock, then the project rows, in one transaction:
```sql
SELECT pg_advisory_xact_lock($1);        -- E10-E26 writes
SELECT pg_advisory_xact_lock_shared($1); -- E3-E8
SELECT path FROM projects WHERE path = $1 FOR NO KEY UPDATE;
SELECT pg_notify($1, $2);                -- once per write that changed a row
LISTEN phase999_changes;
-- table and column names come from constants in server/internal/adapter
SELECT <columns> FROM <table> WHERE <column> = $1 AND <column> = ANY($2) ORDER BY <column> NULLS FIRST;
INSERT INTO <table> (<columns>) VALUES (...);
INSERT INTO <table> (<columns>) VALUES (...) ON CONFLICT DO NOTHING;
INSERT INTO <table> (<columns>) VALUES (...) ON CONFLICT (<key>) DO UPDATE SET <column> = excluded.<column>;
UPDATE <table> SET <column> = $1 WHERE <column> = $2;
DELETE FROM <table> WHERE <column> = $1;
```
| Tables | Read | Insert or upsert | Update | Delete |
|---|---|---|---|---|
| `swim_lanes` | E10-E13, E15, E16, E21-E26 | E10, E11, E16, E22, E23, E25, E26 | E11, E12, E26 | E13, E16, E23, E25 |
| `tickets` | E14-E16, E44 | E16 | E14, E16, E23, E25 | E7, E16 |
| `projects`, `project_members` | E10-E26, E43, E44 | E16 | E19, E22-E25 | E16 |
| `workflows` | E10-E13, E15, E16, E19, E21-E26 | E19, E22-E25 | E10-E13, E16, E23, E24, E26 | E25 |
| `user_settings` | E15, E20 | E16, E20 | | |
| `user_paths`, `project_paths` | E15 | E16 | | E16 |
| `lane_store`, `workflow_store` | E15, E21-E25 | | | |

E43 counts closed tickets with one grouped `SELECT` over `projects`, `project_members`, `tickets` and `swim_lanes` (`server/internal/postgres/metrics.go`).

Stores (E27-E42), Go server on Postgres. Same statement shapes as above:
| Tables | Read | Insert | Update | Delete |
|---|---|---|---|---|
| `lane_store` | E27-E32, E34 | E28 | E28, E30 | E29 |
| `lane_store_versions` | E30-E33 | E28, E30 | | cascade |
| `workflow_store` | E35, E36, E39-E42 | E36 | E36, E40 | E37 |
| `workflow_store_versions` | E38-E41 | E36, E40 | | cascade |
| `swim_lanes` | E27-E32, E34, E36, E39-E41 | E31, E40, E41 | E28, E29, E31, E32 | E40, E41 |
| `workflows` | E27-E32, E35-E42 | E36, E39-E41 | E28, E29, E31, E32, E36, E37, E39-E41 | |
| `tickets` | | | E40, E41 (clears `closed_at` in open lanes) | |
| `projects` | E28-E33, E36-E41 | | E36, E39-E41 | |

Run on the temporary database `t340_live`, to compare "has local edits" with the app's code:
```sql
UPDATE workflows SET synced_at = NULL, locked = 0 WHERE store_entry_id IS NOT NULL;
UPDATE swim_lanes SET synced_at = NULL WHERE store_entry_id IS NOT NULL;
UPDATE workflows SET locked = 0;
```

Ticket move at the end, live database. `<ticket>` = `6621c369-d88d-4d80-b955-f46744de60db`:
```sql
SELECT id, lane_id, move_to_lane_id, ready_lane_id, next_lane_rules_json, branch_name FROM tickets WHERE project_path='<repo>' AND number=340;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' AND id='in-pr';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, ready_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #340 Merge Request Review lane (session 6b6c5e1a)

App database (`phase999.sqlite`), read-only:

```sql
SELECT id, lane_id, title, agent_run_json, updated_at FROM tickets WHERE project_path='<repo>' AND number=340;
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
-- count stored lanes that still hold a filled legacy orchestrator default; repeated for workflow_store and workflow_store_versions
SELECT w.project_path, w.id, length(json_extract(j.value,'$.default_agent_orchestrator_prompt')), count(*) FROM workflows w, json_each(w.lanes_json) j WHERE trim(coalesce(json_extract(j.value,'$.default_agent_orchestrator_prompt'),''))<>'' GROUP BY 1,2,3;
SELECT lane_id, json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt'), pull_request_url FROM tickets WHERE id='<ticket>';
```

At the end, after a `.backup`:

```sql
UPDATE tickets SET pull_request_url='https://github.com/notTag/Phase999/pull/398', lane_id='in-dev', move_to_lane_id=NULL, ready_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #383 Idea lane (session a06d0075)

App database (`phase999.sqlite`), read-only:

```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title, substr(description,1,300) FROM tickets WHERE project_path='<repo>' AND (description LIKE '%fetch origin%' OR title LIKE '%fetch%' OR description LIKE '%ref-lock%' OR description LIKE '%cannot lock ref%');
SELECT description FROM tickets WHERE project_path='<repo>' AND number=277;
```

At the end, after a `.backup`:

```sql
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t383.md') AS TEXT), branch_name='t383-auto-run-err', worktree_path='<repo>/.worktrees/t383', updated_at='<now>' WHERE id='<ticket>' RETURNING number, lane_id;
UPDATE tickets SET lane_id='prd', move_to_lane_id=NULL, ready_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-29 — ticket #383 Product Requirements Document lane (session 31de219d)

App database (`phase999.sqlite`), read-only:

```sql
SELECT id, lane_id, move_to_lane_id, title, length(description), updated_at FROM tickets WHERE project_path='<repo>' AND number=383;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT description FROM tickets WHERE id='<ticket>';
```

At the end, after a `.backup`:

```sql
UPDATE tickets SET description=description || char(10) || char(10) || '---' || char(10) || char(10) || CAST(readfile('<repo>/.worktrees/t383/docs/prd/t383-fetch-timeout-retry.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, move_to_lane_id;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, ready_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-29 — ticket #383 Design lane (session 91886f59)

App database (`phase999.sqlite`), read-only:

```sql
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id, lane_id, title, updated_at FROM tickets WHERE id='<ticket>';
SELECT name FROM pragma_table_info('tickets');
SELECT number, lane_id, move_to_lane_id, move_on_complete, move_rules, ready_lane_id, next_lane_rules_json, full_auto, substr(images_json,1,600) FROM tickets WHERE id='<ticket>';
SELECT number, substr(images_json,1,500) FROM tickets WHERE images_json LIKE '%Design 1%' ORDER BY number DESC LIMIT 3;
SELECT sql FROM sqlite_master WHERE name='swim_lanes';
SELECT id, name, next_lane_id, next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' AND position IN (6,7,8);
SELECT agent_prompt FROM swim_lanes WHERE id='85cbe823-60ff-4ab2-9268-6e025800da00';
SELECT id, number FROM tickets WHERE number IN (385,379) AND project_path='<repo>';
```

At the end, after a `.backup`:

```sql
UPDATE tickets SET images_json=json_array('<attachments>/<ticket>/<uuid>/Design 1.png'), description=description || char(10) || char(10) || '---' || char(10) || char(10) || CAST(readfile('<scratchpad>/design383.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND COALESCE(images_json,'') IN ('','[]') RETURNING number, images_json;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, ready_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #341 Idea lane (session 47b6174b)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `8bd5fef6-2b0a-48d6-9669-681af6cf78db`. No app queries changed.
```sql
.schema tickets
SELECT number,lane_id,title,updated_at FROM tickets WHERE project_path='<repo>' AND number IN (335,337,338,339,340,341,342);
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,description FROM tickets WHERE project_path='<repo>' AND number IN (338,340);
SELECT labels_json,checklist_json,worktree_path,branch_name,external_links_json,version,length(description) FROM tickets WHERE id='<ticket>';
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), branch_name='t341-go-backend-5', worktree_path='<repo>/.worktrees/t341', lane_id='prd', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #341 Product Requirements Document lane (session 0b60bacf)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `8bd5fef6-2b0a-48d6-9669-681af6cf78db`. No app queries changed.
```sql
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND number IN (335,337,338,339,340,341,342);
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT length(description), updated_at, move_to_lane_id FROM tickets WHERE id='<ticket>';
SELECT number, description FROM tickets WHERE project_path='<repo>' AND number IN (340,342);
SELECT number, description FROM tickets WHERE project_path='<repo>' AND number IN (338,339);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<repo>/.worktrees/t341/docs/prd/t341-app-api-backend.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
-- last step
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
```

## 2026-12-28 — ticket #341 Design lane (session e93e66db)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `8bd5fef6-2b0a-48d6-9669-681af6cf78db`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. No app queries changed.
```sql
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(tickets);
SELECT id,lane_id,title FROM tickets WHERE project_path='<repo>' AND number=341;
SELECT full_auto,move_to_lane_id,move_on_complete,move_rules,next_lane_rules_json,ready_lane_id,substr(images_json,1,600),length(images_json) FROM tickets WHERE project_path='<repo>' AND number=341;
SELECT number,lane_id,pull_request_state FROM tickets WHERE project_path='<repo>' AND number BETWEEN 335 AND 342;
SELECT number,substr(images_json,1,500) FROM tickets WHERE project_path='<repo>' AND images_json LIKE '%Design %' ORDER BY number DESC LIMIT 4;
SELECT id,next_lane_id,next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' AND id IN ('<design>','in-development');
SELECT number,updated_at,lane_id,agent_run_json,move_to_lane_id,ready_lane_id,move_rules,next_lane_rules_json,branch_name FROM tickets WHERE project_path='<repo>' AND number IN (338,339,340,342);
SELECT substr(description,max(1,instr(description,'## Design')),2800) FROM tickets WHERE project_path='<repo>' AND number=<340|362|336>;
SELECT description FROM tickets WHERE project_path='<repo>' AND number=338;
SELECT description FROM tickets WHERE id='<ticket>';
SELECT updated_at,lane_id,images_json FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), description=CAST(readfile('<repo>/.worktrees/t341/docs/prd/t341-app-api-backend.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' AND updated_at='<last read>' RETURNING number, images_json, typeof(description), length(description);
PRAGMA integrity_check;
-- last step
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #341 In Development lane (session b94c6411)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`. Read-only checks while on hold for #340. No app queries changed.
```sql
SELECT number, lane_id, title, updated_at FROM tickets WHERE project_path='<repo>' AND number BETWEEN 335 AND 342;
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
```

## 2026-12-28 — ticket #341 In Development lane (session b94c6411)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `8bd5fef6-2b0a-48d6-9669-681af6cf78db`.

App queries: none added or changed in SQLite. With `"backend": "api"` in `backend.json` the app sends no SQL. `ApiStorage` calls the endpoints in `docs/api/db-query-audit.md` section 6, and the Go server runs the Postgres queries listed under #338, #339 and #340.

Tests only, on throwaway databases:
```sql
CREATE DATABASE phase999_test_<id>;
SELECT id FROM users;
SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ('schema_meta', 'users');
TRUNCATE <those tables>;
DELETE FROM users WHERE id <> '<default user>';
SELECT * FROM lane_store;
SELECT * FROM workflow_store;
SELECT * FROM workflow_store_versions ORDER BY published_at;
DROP DATABASE phase999_test_<id> WITH (FORCE);
```

Ticket tracking, live database:
```sql
SELECT id, lane_id, title, updated_at, full_auto, move_to_lane_id FROM tickets WHERE id='<ticket>' AND project_path='<repo>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='<pr>', pull_request_state='open', lane_id='in-pr', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #341 Merge Request Review lane (session d6cba7bf)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `8bd5fef6-2b0a-48d6-9669-681af6cf78db`. No app queries changed.
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=341;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%link%' OR title LIKE '%url%' OR title LIKE '%scheme%' OR title LIKE '%Go backend%' OR title LIKE '%lane store%' OR title LIKE '%unreadable%');
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
-- copy for the app test, migrated into a throwaway Postgres
.backup '<temp folder>/userdata/phase999.sqlite'
SELECT count(*) FROM tickets;
PRAGMA integrity_check;
-- on the copy only
DELETE FROM user_paths WHERE kind = 'scan';
INSERT INTO user_paths (user_id, kind, path) SELECT id, 'scan', '<temp folder>/projects' FROM users;
-- before merging
SELECT agent_run_json, lane_id, pull_request_url FROM tickets WHERE id='<ticket>';
-- after merging
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_state='merged', pull_request_merged_at='<merged at>', lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;

## 2026-12-28 — ticket #385 Idea lane (session 565ea1a5)

App database (`phase999.sqlite`), read-only:

```sql
SELECT * FROM tickets WHERE id='bc4bb3a6-a368-4ec8-b2ec-de8ef9d93b95';
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%tab%' OR title LIKE '%session%' OR title LIKE '%kill%' OR title LIKE '%stop%') ORDER BY number DESC LIMIT 30;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, description FROM tickets WHERE project_path='<repo>' AND number IN (367,378);
SELECT number, branch_name, worktree_path, labels_json FROM tickets WHERE project_path='<repo>' AND number IN (363,366,367,378);
```

At the end, after a `.backup`. The description comes from a file, and the lane move is a separate, last write:

```sql
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), labels_json='["feature","agents"]', branch_name='t385-open-tab-updates', worktree_path='<repo>/.worktrees/t385', updated_at='<now>' WHERE id='bc4bb3a6-a368-4ec8-b2ec-de8ef9d93b95' AND lane_id='idea' RETURNING number, lane_id, branch_name, worktree_path, length(description), typeof(description);
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='bc4bb3a6-a368-4ec8-b2ec-de8ef9d93b95' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #385 PRD lane (session 1f2d8e02)

App database (`phase999.sqlite`), read-only:

```sql
SELECT lane_id, move_to_lane_id, updated_at, length(description), description FROM tickets WHERE id='bc4bb3a6-a368-4ec8-b2ec-de8ef9d93b95';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
```

At the end, after a `.backup`. The description is the PRD file, and the lane move is a separate, last write:

```sql
UPDATE tickets SET description=CAST(readfile('<worktree>/docs/prd/t385-open-tab-close-agent.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='bc4bb3a6-a368-4ec8-b2ec-de8ef9d93b95' AND lane_id='prd' RETURNING number, lane_id, move_to_lane_id, branch_name, worktree_path, length(description), typeof(description);
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at='<now>' WHERE id='bc4bb3a6-a368-4ec8-b2ec-de8ef9d93b95' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #385 Design lane (session a0720777)

App database (`phase999.sqlite`), read-only:

```sql
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM tickets WHERE id='bc4bb3a6-a368-4ec8-b2ec-de8ef9d93b95';
SELECT number, images_json FROM tickets WHERE project_path='<repo>' AND number IN (366,379,336,385);
SELECT t.lane_id, t.move_to_lane_id, t.full_auto, t.images_json, t.next_lane_rules_json AS ticket_rules, l.next_lane_id, l.next_lane_rules_json AS lane_rules FROM tickets t JOIN swim_lanes l ON l.id=t.lane_id AND l.project_path=t.project_path WHERE t.id='bc4bb3a6-a368-4ec8-b2ec-de8ef9d93b95';
SELECT lane_id, updated_at, length(description) FROM tickets WHERE id='bc4bb3a6-a368-4ec8-b2ec-de8ef9d93b95';
```

At the end, after a `.backup`. The description is the PRD file, and the lane move is a separate, last write:

```sql
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), description=CAST(readfile('<worktree>/docs/prd/t385-open-tab-close-agent.md') AS TEXT), updated_at='<now>' WHERE id='bc4bb3a6-a368-4ec8-b2ec-de8ef9d93b95' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' RETURNING number, lane_id, images_json, length(description), typeof(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='bc4bb3a6-a368-4ec8-b2ec-de8ef9d93b95' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #385 In Development lane (session 45646905)

Scratch copy of the app database, made by `bun run test-app` and deleted afterwards:

```sql
SELECT path, name FROM projects WHERE path LIKE '%test-board%';
SELECT path FROM projects WHERE archived=0;
UPDATE projects SET status='active' WHERE path='<test-board>';
SELECT id, name FROM swim_lanes WHERE project_path='<test-board>' ORDER BY position;
SELECT count(*) FROM tickets WHERE project_path LIKE '%test-board%';
PRAGMA table_info(tickets);
SELECT sql FROM sqlite_master WHERE name='tickets';
DELETE FROM tickets WHERE project_path='<test-board>';
INSERT INTO tickets(id, project_path, lane_id, number, title, description, created_at, agent_run_json) VALUES (...);
SELECT number, lane_id, json_extract(agent_run_json,'$.status'), json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.output') FROM tickets WHERE project_path='<test-board>';
```

App database (`phase999.sqlite`):

```sql
SELECT name FROM sqlite_master WHERE name LIKE '%machine%' OR name LIKE '%setting%';
SELECT t.lane_id, t.move_to_lane_id, t.updated_at, l.id, l.name FROM tickets t JOIN swim_lanes l ON l.project_path=t.project_path WHERE t.id='bc4bb3a6-a368-4ec8-b2ec-de8ef9d93b95' ORDER BY l.position;
```

At the end, after a `.backup`:

```sql
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr>', updated_at='<now>' WHERE id='bc4bb3a6-a368-4ec8-b2ec-de8ef9d93b95' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #385 Merge Request Review lane (session 4843f1d0)

Scratch copy of the app database, made by `bun run test-app` and deleted afterwards:

```sql
PRAGMA table_info(tickets);
SELECT path, status, archived FROM projects WHERE path LIKE '%test-board%' OR archived=0;
SELECT id, name, position FROM swim_lanes WHERE project_path LIKE '%test-board%';
SELECT count(*) FROM tickets WHERE project_path LIKE '%test-board%';
UPDATE projects SET status='active' WHERE path='<test-board>';
INSERT INTO tickets(id, project_path, lane_id, number, title, description, created_at, updated_at, agent_run_json, full_auto, model, move_on_complete, machine) VALUES (...);
UPDATE tickets SET agent_run_json=json_set(agent_run_json,'$.status','running','$.startedAt','<later>') WHERE id='t385-903';
SELECT number, json_extract(agent_run_json,'$.status'), lane_id FROM tickets WHERE project_path='<test-board>' ORDER BY number;
```

App database (`phase999.sqlite`):

```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=385;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND closed_at IS NULL AND (title LIKE '%tab%' OR title LIKE '%headless%' OR title LIKE '%kill%' OR title LIKE '%codex%') ORDER BY number DESC LIMIT 40;
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
```

After a `.backup`, `pt ticket create` added #387 and #388 to the backlog, then:

```sql
PRAGMA integrity_check;
```

On 2026-12-29, after a `.backup`, `pt ticket create` added #398 (test closing an orchestrator on a second machine) to the backlog. Before and after it:

```sql
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (number IN (385,387,388) OR title LIKE '%remote%' OR title LIKE '%machine%' OR title LIKE '%ssh%') ORDER BY number;
PRAGMA integrity_check;
SELECT t.number, l.name, t.title, length(t.description), t.project_path FROM tickets t LEFT JOIN swim_lanes l ON l.id=t.lane_id AND l.project_path=t.project_path WHERE t.title='Test closing an orchestrator on a second machine';
```

At the merge, after a `.backup`:

```sql
SELECT agent_run_json FROM tickets WHERE project_path='<repo>' AND number=385;
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, pull_request_state='merged', pull_request_merged_at='<merged-at>', updated_at='<now>' WHERE id='bc4bb3a6-a368-4ec8-b2ec-de8ef9d93b95' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #371 Idea lane (session 448f8384)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `308e3a6a-cc76-452f-9b1d-549fac6e1cb5`. No app queries changed.
```sql
.schema tickets
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,title,substr(description,1,900) FROM tickets WHERE project_path='<repo>' AND number IN (52,20,14,356);
SELECT substr(description,900,2500) FROM tickets WHERE number=<14|52|20> AND project_path='<repo>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t371.md') AS TEXT), branch_name='t371-routine-agent-steps', worktree_path='<repo>/.worktrees/t371', updated_at='<now>' WHERE id='<ticket>' RETURNING number, lane_id, branch_name, typeof(description), length(description);
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #371 Idea lane, second session (session db16a499)
Same database, `<repo>` and `<ticket>` as the section above. No app queries changed.
```sql
.schema tickets
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, updated_at FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=replace(description,'<old "Not tested yet" line>','<dry run result>'), updated_at='<now>' WHERE id='<ticket>' AND updated_at='2026-12-28T20:32:52.000Z' RETURNING number, lane_id, typeof(description), instr(description,'Dry run 2026-12-28')>0;
PRAGMA integrity_check;
```
After the user's answer:
```sql
SELECT number,lane_id,title,substr(description,1,1200) FROM tickets WHERE project_path='<repo>' AND number=286;
SELECT lane_id, updated_at FROM tickets WHERE id='<ticket>';
SELECT name, sql FROM sqlite_master WHERE type='table' AND sql LIKE '%rule%' AND name<>'tickets';
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t371.md') AS TEXT), lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND updated_at='2026-12-28T21:36:48.813Z' RETURNING number, lane_id, typeof(description), length(description), branch_name, worktree_path;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #371 Product Requirements Document lane (session 69dd8d4b)
Same database, `<repo>` and `<ticket>` as the sections above. No app queries changed.
```sql
SELECT global_agent_rules_json, global_orchestrator_rules_json FROM projects WHERE path='<repo>';
SELECT lane_id, move_to_lane_id, length(description), updated_at FROM tickets WHERE id='<ticket>';
SELECT id, name, instr(COALESCE(agent_prompt,''),'grep'), instr(COALESCE(orchestrator_prompt,''),'grep') FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t371-new.md') AS TEXT), move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND updated_at='2026-12-28T23:23:36.000Z' RETURNING number, lane_id, move_to_lane_id, typeof(description), length(description), branch_name, worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
```

## 2026-12-28 — ticket #371 In Development lane (session a90a0ea3)
Same database, `<repo>` and `<ticket>` as the sections above. `<rule>` = `rtrim(CAST(readfile('<scratchpad>/rule.txt') AS TEXT),char(10))`. No app queries changed.
```sql
.backup '<scratchpad>/db-backup.sqlite'
SELECT typeof(global_agent_rules_json), global_agent_rules_json, typeof(global_orchestrator_rules_json), global_orchestrator_rules_json FROM projects WHERE path='<repo>';
BEGIN IMMEDIATE;
UPDATE projects SET global_agent_rules_json=json_insert(global_agent_rules_json,'$[#]',<rule>) WHERE path='<repo>' AND NOT EXISTS (SELECT 1 FROM json_each(global_agent_rules_json) WHERE value=<rule>);
UPDATE projects SET global_orchestrator_rules_json=json_insert(global_orchestrator_rules_json,'$[#]',<rule>) WHERE path='<repo>' AND NOT EXISTS (SELECT 1 FROM json_each(global_orchestrator_rules_json) WHERE value=<rule>);
COMMIT;
PRAGMA integrity_check;
SELECT p.global_agent_rules_json, p.global_orchestrator_rules_json, l.agent_prompt, l.orchestrator_prompt FROM projects p JOIN swim_lanes l ON l.project_path=p.path AND l.id='in-development' WHERE p.path='<repo>';
SELECT group_concat(name) FROM pragma_table_info('tickets');
SELECT lane_id, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT group_concat(id) FROM swim_lanes WHERE project_path='<repo>';
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/notes.md') AS TEXT), pull_request_url='<pr url>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id, typeof(description), pull_request_url;
PRAGMA integrity_check;
```
After the user's answers:
```sql
SELECT 'agent', r.key, substr(r.value,1,70) FROM projects p, json_each(p.global_agent_rules_json) r WHERE p.path='<repo>' UNION ALL SELECT 'orchestrator', r.key, substr(r.value,1,70) FROM projects p, json_each(p.global_orchestrator_rules_json) r WHERE p.path='<repo>';
SELECT lane_id, updated_at FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
BEGIN IMMEDIATE;
UPDATE projects SET global_agent_rules_json=json_remove(global_agent_rules_json,'$[5]') WHERE path='<repo>' AND json_extract(global_agent_rules_json,'$[5]') LIKE 'Never use grep or rg in a shell command%';
UPDATE projects SET global_orchestrator_rules_json=json_remove(global_orchestrator_rules_json,'$[5]') WHERE path='<repo>' AND json_extract(global_orchestrator_rules_json,'$[5]') LIKE 'Never use grep or rg in a shell command%';
UPDATE tickets SET description=substr(description,1,instr(description,'## Development notes (2026-12-28)')-1) || CAST(readfile('<scratchpad>/notes.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' AND instr(description,'## Development notes (2026-12-28)')>0;
COMMIT;
SELECT json_array_length(global_agent_rules_json), json_array_length(global_orchestrator_rules_json) FROM projects WHERE path='<repo>';
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
```

## 2026-12-29 — ticket #371 Merge Request Review lane (session 11530578)
Same database, `<repo>` and `<ticket>` as the sections above. No app queries changed. The writes after the merge go through `bun run pt`.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=371;
.backup '<scratchpad>/db-backup.sqlite'
```
```
pt ticket agent-run 371 --path sessionId
pt ticket pr 371 --url <pr url> --state merged
pt ticket move 371 --to in-dev --from in-pr
pt ticket get 371 --fields lane_id,pull_request_url,pull_request_state
```

## 2026-12-29 — ticket #383 In Development lane (session 86573df0)

App database (`phase999.sqlite`), read-only:

```sql
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, move_to_lane_id, ready_lane_id, pull_request_url FROM tickets WHERE id='<ticket>';
```

At the end, after a `.backup`:

```sql
UPDATE tickets SET pull_request_url='<pr-url>', lane_id='in-pr', move_to_lane_id=NULL, ready_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-29 — ticket #383 Merge Request Review lane (session c8297fa3)

App database (`phase999.sqlite`). The test app used its own copy. No app queries changed.

```sql
SELECT id, lane_id, title, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=383;
```

Before the merge and after it, with a `.backup` before the write:

```sql
SELECT lane_id, agent_run_json FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
UPDATE tickets SET pull_request_state='merged', pull_request_merged_at='<merged-at>', lane_id='in-dev', move_to_lane_id=NULL, ready_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #367 Idea lane (session 25bae900)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `463e1687-c64b-438c-ba3c-d7521e72b8b8`. No app queries changed.
```sql
.schema tickets
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%open tab%' OR number=336);
SELECT branch_name,pull_request_url,pull_request_state,lane_id FROM tickets WHERE project_path='<repo>' AND number=366;
SELECT name,sql FROM sqlite_master WHERE name='swim_lanes';
SELECT labels_json,count(*) FROM tickets WHERE project_path='<repo>' AND labels_json NOT IN ('','[]') GROUP BY 1 ORDER BY 2 DESC LIMIT 8;
SELECT branch_name,worktree_path,lane_id FROM tickets WHERE number=367 AND project_path='<repo>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t367.md') AS TEXT), labels_json='["feature","ui"]', branch_name='t367-add-an-open', worktree_path='<repo>/.worktrees/t367', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
SELECT typeof(description), length(description), branch_name, worktree_path, labels_json, lane_id FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-28 — ticket #367 Product Requirements Document lane (session 0512ac82)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `463e1687-c64b-438c-ba3c-d7521e72b8b8`. No app queries changed.
```sql
.schema tickets
SELECT lane_id, move_to_lane_id, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,pull_request_state,branch_name FROM tickets WHERE project_path='<repo>' AND number IN (336,366);
SELECT description,branch_name,worktree_path,move_to_lane_id,lane_id FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<worktree>/docs/prd/t367-lane-open-tab.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
SELECT typeof(description), length(description), branch_name, worktree_path, move_to_lane_id, lane_id FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-29 — ticket #367 Design lane (session 26bd9a10)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `463e1687-c64b-438c-ba3c-d7521e72b8b8`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. No app queries changed.
```sql
SELECT number,lane_id,move_to_lane_id,full_auto,images_json,next_lane_rules_json,length(description) FROM tickets WHERE id='<ticket>';
SELECT position,id,name,next_lane_id,next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT images_json FROM tickets WHERE number=366 AND project_path='<repo>';
SELECT description FROM tickets WHERE number=366 AND project_path='<repo>';
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), description=CAST(readfile('<worktree>/docs/prd/t367-lane-open-tab.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id, images_json, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-29 — ticket #367 In Development lane (session fd8f36e9)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `463e1687-c64b-438c-ba3c-d7521e72b8b8`. No app queries changed.
```sql
.schema tickets
.schema swim_lanes
.schema projects
SELECT agent_run_json FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, pull_request_url, pull_request_state FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr-url>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Throwaway copy for the #367 running-app check (deleted afterwards): `bun run test-app` made the copy, and `window.phase999.createTicket` added tickets `t367-1` to `t367-5`.
```sql
SELECT id, project_path, lane_id, substr(agent_run_json,1,80) FROM tickets WHERE id LIKE 't367-%';
SELECT 1 FROM tickets WHERE id='t367-5';
INSERT OR IGNORE INTO swim_lanes (id, project_path, name, agent_prompt, agent_file_path, position) VALUES ('idea','<board>','Merge Request Review','','',0), ('prd','<board>','In Development','','',1), ('empty','<board>','Release','','',2);
UPDATE tickets SET agent_run_json='<run>' WHERE id IN ('t367-1','t367-3','t367-4');
UPDATE tickets SET agent_run_json='<run>' WHERE id='t367-2';
UPDATE tickets SET agent_run_json='<run>' WHERE id='t367-5';
```

## 2026-12-29 — ticket #367 Merge Request Review lane (session 009e0c69)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `463e1687-c64b-438c-ba3c-d7521e72b8b8`. No app queries changed. The last three run after the merge.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=367;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('projects');
SELECT m.name||'.'||p.name FROM sqlite_master m, pragma_table_info(m.name) p WHERE m.type='table' AND (p.name LIKE '%headless%' OR p.name LIKE '%preferences%' OR p.name LIKE '%orchestrators%');
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%headless%' OR title LIKE '%orchestrator%' OR description LIKE '%headlessOrchestrators%') ORDER BY number DESC LIMIT 30;
SELECT pull_request_url, pull_request_state FROM tickets WHERE id='<ticket>';
SELECT agent_run_json FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_state='merged', pull_request_merged_at='<merged-at>', lane_id='in-dev', move_to_lane_id=NULL, ready_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Throwaway copy made by `bun run test-app --ticket 367` (deleted afterwards):
```sql
SELECT lane_id, number, json_extract(agent_run_json,'$.status'), json_extract(agent_run_json,'$.mode'), json_extract(agent_run_json,'$.terminalId'), json_extract(agent_run_json,'$.tabTitle') FROM tickets WHERE project_path='<repo>' AND json_extract(agent_run_json,'$.status')='running' ORDER BY lane_id LIMIT 25;
SELECT path FROM projects LIMIT 12;
```

## 2026-12-29 — ticket #386 Idea lane (session 38db931a)
Same database, `<repo>` and `<ticket>` as the sections above. No app queries changed.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%project creation%' OR title LIKE '%new project%' OR title LIKE '%create project%');
SELECT number, description FROM tickets WHERE project_path='<repo>' AND lane_id='prd' ORDER BY updated_at DESC LIMIT 1;
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt ticket update 386 --description-file <scratchpad>/desc.md --branch t386-project-creation-modal --worktree <worktree>
pt ticket get 386 --fields laneId,description
pt ticket move 386 --to prd --from idea
```

## 2026-12-29 — ticket #386 Product Requirements Document lane (session 5e183bf5)
Same database, `<repo>` and `<ticket>` as the sections above. No app queries changed.
```sql
SELECT t.*, NULL AS description, length(t.description) AS description_length FROM tickets t WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = rtrim(description, char(10)) || char(10) || char(10) || CAST(readfile('<worktree>/docs/prd/t386-project-creation-modal.md') AS TEXT), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd';
SELECT typeof(description), length(description), instr(description, '## Design'), instr(description, '# PRD: Ticket #386'), lane_id FROM tickets WHERE id='<ticket>';
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd';
PRAGMA integrity_check;
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd';
SELECT lane_id, move_to_lane_id FROM tickets WHERE id='<ticket>';
```

## 2026-12-29 — ticket #386 Design lane (session 9fd8e5c5)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `d41faaf2-261d-4b38-9d72-bdbc39be3613`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. No app queries changed. Stitch generation (project 11619235795664756494) timed out with no screen, so Design 1 is the HTML mock `Design/t386-project-creation-modal.html`.
```sql
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,updated_at,move_to_lane_id,move_on_complete,ready_lane_id,move_rules,next_lane_rules_json,images_json FROM tickets WHERE id='<ticket>';
SELECT id,next_lane_id,next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' AND id='<design>';
SELECT substr(images_json,-400) FROM tickets WHERE project_path='<repo>' AND number=366;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description,updated_at FROM tickets WHERE id='<ticket>';
SELECT updated_at FROM tickets WHERE id='<ticket>';
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' AND updated_at='<last read>' RETURNING number, images_json, typeof(description), length(description);
PRAGMA integrity_check;
-- last step
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-29 — ticket #386 In Development lane (session 1045cecd)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `d41faaf2-261d-4b38-9d72-bdbc39be3613`. No SQL in the app changed: creating a project now also calls the existing `updateProject` write with `status` and `priority`.
```sql
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,updated_at,move_to_lane_id,move_on_complete,ready_lane_id,move_rules FROM tickets WHERE id='<ticket>';
SELECT group_concat(name) FROM pragma_table_info('tickets');
.backup '<scratchpad>/db-backup.sqlite'
-- last step
UPDATE tickets SET lane_id='in-pr', pull_request_url='<pr>', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Isolated copy only (`scripts/test-app.mjs --ticket 386`, deleted afterwards). The script's own queries: the live backup and ticket counts, the ticket's origin space, and pointing the scan at scratch. Mine:
```sql
INSERT INTO user_paths (user_id, kind, path) SELECT id, 'scan', '<scratch>/link' FROM users;
SELECT name FROM sqlite_master WHERE type='table' AND name LIKE '%project%';
SELECT path,status,priority FROM projects WHERE path LIKE '%t386%';
CREATE TRIGGER t386_u BEFORE UPDATE OF status ON projects WHEN NEW.status='ongoing' BEGIN SELECT RAISE(ABORT,'t386 save refused'); END;
DROP TRIGGER t386_u;
CREATE TRIGGER t386_i BEFORE INSERT ON projects WHEN NEW.path LIKE '%t386-scanfail' BEGIN SELECT RAISE(ABORT,'t386 insert refused'); END;
DROP TRIGGER t386_i;
SELECT path,status,priority FROM projects WHERE path LIKE '%t386-web';
```

## 2026-12-29 — ticket #386 Merge Request Review lane (session 3731f7b3)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `d41faaf2-261d-4b38-9d72-bdbc39be3613`, `<backlog>` = `af61e99e-30c1-407c-a215-d9b479ab84f9`. No SQL in the app changed.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=386;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%notice%' OR title LIKE '%banner%' OR title LIKE '%error message%' OR title LIKE '%gate side effects%');
SELECT max(number) FROM tickets WHERE project_path='<repo>';
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number IN (311,350,398,397,396) OR (project_path='<repo>' AND description LIKE '%store.error%' AND lane_id NOT IN ('in-production','in-dev'));
.backup '<scratchpad>/db-backup.sqlite'
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at) SELECT '9bb3d9fc-186d-4449-9687-314dea2a4d71', '<repo>', '<backlog>', COALESCE(MAX(number), 0) + 1, 'One action''s message wipes another''s error or notice', CAST(readfile('<scratchpad>/ticket.md') AS TEXT), strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM tickets WHERE project_path='<repo>' RETURNING number, lane_id, typeof(description);
PRAGMA integrity_check;
-- just before the merge
SELECT lane_id, agent_run_json, pull_request_url FROM tickets WHERE id='<ticket>';
-- last step, after the merge
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Isolated copy only (`scripts/test-app.mjs --ticket 386`, deleted afterwards). The script's own queries: the live backup and ticket counts, the ticket's origin space, and pointing the scan at scratch. Mine:
```sql
UPDATE user_paths SET path='<scratch>/link' WHERE kind='scan';
SELECT kind, path FROM user_paths WHERE kind='scan';
SELECT path, status, priority FROM projects WHERE path LIKE '%t386%';
SELECT path, status, priority FROM projects WHERE path LIKE '%t386-web';
CREATE TRIGGER t386_u BEFORE UPDATE OF status ON projects WHEN NEW.status='paused' BEGIN SELECT RAISE(ABORT,'t386 save refused'); END;
DROP TRIGGER t386_u;
CREATE TRIGGER t386_i BEFORE INSERT ON projects WHEN NEW.path LIKE '%t386-scanfail' BEGIN SELECT RAISE(ABORT,'t386 insert refused'); END;
DROP TRIGGER t386_i;
```

## 2026-12-29 — ticket #396 Idea lane (session f96fe661)
Same database and `<repo>` as the sections above, `<ticket>` = ticket #396's id. No app queries changed. Ticket writes go through `bun run pt`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.schema swim_lanes
SELECT number,lane_id,full_auto,title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%full%auto%' OR title LIKE '%auto run%');
SELECT number, title, lane_id, description FROM tickets WHERE project_path='<repo>' AND number IN (346,347,382,389);
SELECT id,name,full_auto,next_lane_id,length(agent_prompt) FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt ticket update 396 --description-file <scratchpad>/description.md --branch t396-relationship-between-swimlane --worktree <repo>/.worktrees/t396
pt ticket get 396 --fields laneId,branchName,worktreePath,description
pt ticket move 396 --to prd --from idea
```

## 2026-12-29 — ticket #396 Product Requirements Document lane (session dfff4996)
Same database, `<repo>` and `<ticket>` as the section above. No app queries changed. Ticket writes go through `bun run pt`.
```sql
SELECT number, lane_id, move_to_lane_id, full_auto, length(description), description FROM tickets WHERE id='<ticket>';
SELECT id,name,full_auto FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT t.lane_id, COUNT(*), GROUP_CONCAT(t.number) FROM tickets t JOIN swim_lanes l ON l.project_path=t.project_path AND l.id=t.lane_id WHERE t.project_path='<repo>' AND t.full_auto=1 AND l.full_auto=0 AND l.closes_ticket=0 GROUP BY t.lane_id;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND number IN (346,347,389);
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt ticket update 396 --append-description-file <scratchpad>/append.md --next-lane 85cbe823-60ff-4ab2-9268-6e025800da00
pt ticket get 396 --fields laneId,moveToLaneId,branchName,worktreePath,description
pt ticket move 396 --to 85cbe823-60ff-4ab2-9268-6e025800da00 --from prd
```

## 2026-12-29 — ticket #396 Design lane (session a08973a3)
Same database, `<repo>` and `<ticket>` as the sections above. No app queries changed. Ticket writes go through `bun run pt`.
```sql
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt ticket get 396 --fields laneId,moveToLaneId,nextLaneRules,images
pt lanes list
pt ticket update 396 --append-description-file <scratchpad>/append.md --images-file <scratchpad>/images.json
pt ticket get 396 --fields laneId,images,description
pt ticket move 396 --to in-development --from 85cbe823-60ff-4ab2-9268-6e025800da00
```

## 2026-12-29 — ticket #396 In Development lane (session 55121dbf)
Same database, `<repo>` and `<ticket>` as the sections above. No app queries changed. Ticket writes go through `bun run pt`.
```sql
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt ticket get 396 --fields laneId,version,fullAuto
pt lanes list
pt ticket pr 396 <pr-url>
pt ticket move 396 --to in-pr --from in-development
```
Isolated test-app copy only (`bun run test-app --ticket <ticket>`, deleted afterwards), `<board>` = its throwaway `test-board`:
```sql
SELECT project_path, lane_id, COUNT(*) FROM tickets WHERE project_path LIKE '%test-board%' GROUP BY 1,2;
SELECT id,name,full_auto,next_lane_id FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,full_auto,title FROM tickets WHERE project_path='<repo>' AND full_auto=1 AND lane_id IN ('in-pr','in-dev') LIMIT 5;
SELECT path FROM projects LIMIT 20;
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT sql FROM sqlite_master WHERE name IN ('swim_lanes','tickets');
DELETE FROM swim_lanes WHERE project_path='<board>';
INSERT INTO swim_lanes (id,project_path,name,agent_prompt,agent_file_path,position,full_auto,next_lane_id) VALUES <three t396 lanes>;
INSERT INTO tickets (id,project_path,lane_id,number,title,description,created_at,full_auto,checklist_json) VALUES <four t396 tickets>;
UPDATE tickets SET checklist_json='<all done>', updated_at='<now>' WHERE id='t396-b';
UPDATE tickets SET lane_id='t396-off', updated_at='<now>' WHERE id='t396-a';
SELECT id,name,full_auto FROM swim_lanes WHERE project_path='<board>';
SELECT id,lane_id,full_auto,agent_run_json,ready_lane_id FROM tickets WHERE project_path='<board>';
SELECT id,lane_id,full_auto FROM tickets WHERE id='t396-b';
SELECT id,full_auto FROM swim_lanes WHERE project_path='<board>';
```

## 2026-12-29 — ticket #396 Merge Request Review lane (session 0bb389a4)
Same database and `<repo>` as the sections above. No app queries changed.
```sql
SELECT agent_run_json, lane_id, pull_request_url FROM tickets WHERE project_path='<repo>' AND number=396;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%hidden%' OR title LIKE '%off-view%' OR title LIKE '%workflow%lane%' OR description LIKE '%currentLaneOf%');
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
SELECT number FROM tickets WHERE project_path='<repo>' AND title='<new ticket title>';
SELECT agent_run_json FROM tickets WHERE project_path='<repo>' AND number=396;
```
```
pt ticket create --title "Lanes hidden by the active workflow are treated as No status" --labels bug --description-file <scratchpad>/ticket.md
pt ticket move 396 --to in-dev --from in-pr
```
Isolated test-app copy only (`bun run test-app --ticket 396`, deleted afterwards), `<board>` = its throwaway `test-board`:
```sql
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT id,name,full_auto FROM swim_lanes WHERE project_path LIKE '%test-board%';
SELECT sql FROM sqlite_master WHERE name IN ('swim_lanes','tickets');
DELETE FROM swim_lanes WHERE project_path='<board>';
INSERT INTO swim_lanes(id,project_path,name,agent_prompt,agent_file_path,position,full_auto,next_lane_id) VALUES <three t396 lanes>;
INSERT INTO tickets(id,project_path,lane_id,number,title,description,created_at,full_auto,checklist_json) VALUES <five t396 tickets>;
SELECT id,lane_id,full_auto FROM tickets WHERE project_path='<board>';
SELECT checklist_json FROM tickets WHERE checklist_json LIKE '[{%' LIMIT 1;
SELECT checklist_json FROM tickets WHERE length(checklist_json)>5 AND id NOT LIKE 't396%' LIMIT 1;
UPDATE tickets SET checklist_json='<all done>', updated_at='<now>' WHERE id IN ('t396-a','t396-c');
UPDATE tickets SET lane_id='t396-off', updated_at='<now>' WHERE id='t396-e';
SELECT id,lane_id,full_auto,ready_lane_id,agent_run_json FROM tickets WHERE id LIKE 't396-%' ORDER BY id;
SELECT id,full_auto FROM swim_lanes WHERE id LIKE 't396-%';
SELECT 'ticket',full_auto FROM tickets WHERE id='t396-c' UNION ALL SELECT 'lane',full_auto FROM swim_lanes WHERE id='t396-off';
```

## 2026-12-29 — ticket #389 Idea lane (session 150781be)
Same database, `<repo>` and `<ticket>` as the sections above. No app queries changed. Writes go through `bun run pt`.
```sql
.schema tickets
.schema swim_lanes
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number IN (346,347,367,380,381,383,386,389);
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, full_auto, worktree_path, branch_name, substr(agent_run_json,1,700), description FROM tickets WHERE project_path='<repo>' AND number IN (346,347,381,383,389);
SELECT number, lane_id, full_auto, substr(agent_run_json,1,900) FROM tickets WHERE project_path='<repo>' AND number IN (367,380,386);
SELECT t.number, v.lane_id, v.entered_at, v.left_at FROM ticket_lane_visits v JOIN tickets t ON t.id=v.ticket_id WHERE t.project_path='<repo>' AND t.number IN (367,380,383,386,389) ORDER BY t.number, v.entered_at;
SELECT id, full_auto, length(trim(agent_prompt))>0, agent_file_path<>'' FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT t.number, t.lane_id, json_extract(t.agent_run_json,'$.laneId'), json_extract(t.agent_run_json,'$.status') FROM tickets t WHERE t.project_path='<repo>' AND t.full_auto=1 AND t.closed_at IS NULL;
SELECT number, lane_id, pull_request_url, pull_request_state, description FROM tickets WHERE project_path='<repo>' AND number=382;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number<>389 AND (title LIKE '%retry%' OR title LIKE '%launch%' OR title LIKE '%hand-off%' OR title LIKE '%handoff%' OR title LIKE '%missed%');
SELECT lane_id, branch_name, worktree_path, updated_at, length(description) FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt ticket update 389 --description-file <scratchpad>/t389.md --branch t389-retry-a-failed --worktree <repo>/.worktrees/t389
pt ticket get 389 --fields laneId,branchName,worktreePath,fullAuto
pt ticket move 389 --to prd --from idea
```

## 2026-12-29 — ticket #389 Product Requirements Document lane (session 258ba7ed)
Same database, `<repo>` and `<ticket>` as the sections above. No app queries changed. Writes go through `bun run pt`.
```sql
SELECT number, lane_id, move_to_lane_id, updated_at, title, length(description) FROM tickets WHERE project_path='<repo>' AND number IN (346,347,381,383,389);
.schema tickets
SELECT number, branch_name, worktree_path, description FROM tickets WHERE project_path='<repo>' AND number IN (381,383);
SELECT id, name, full_auto, closes_ticket, auto_run_worktrees, length(agent_prompt), agent_file_path FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT group_concat(name) FROM pragma_table_info('swim_lanes');
SELECT group_concat(name) FROM pragma_table_info('projects');
SELECT name FROM sqlite_master WHERE type='table';
SELECT id, instr(orchestrator_prompt,'start')>0, orchestrator_prompt FROM swim_lanes WHERE project_path='<repo>' AND orchestrator_prompt LIKE '%from the app%';
SELECT t.number, t.lane_id, v.entered_at, json_extract(t.agent_run_json,'$.laneId'), json_extract(t.agent_run_json,'$.startedAt'), json_extract(t.agent_run_json,'$.status') FROM tickets t LEFT JOIN ticket_lane_visits v ON v.ticket_id=t.id AND v.left_at IS NULL WHERE t.project_path='<repo>' AND t.full_auto=1 AND t.closed_at IS NULL;
SELECT lead_orchestrator_prompt, global_orchestrator_rules_json, standing_answers_json FROM projects WHERE path='<repo>';
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
SELECT lane_id, move_to_lane_id, typeof(description), length(description), instr(description,'## Design')>0, instr(description,'# PRD')>0, branch_name, worktree_path FROM tickets WHERE id='<ticket>';
```
```
pt ticket update 389 --append-description-file <scratchpad>/t389-prd.md --next-lane 85cbe823-60ff-4ab2-9268-6e025800da00
pt ticket move 389 --to 85cbe823-60ff-4ab2-9268-6e025800da00 --from prd
```

## 2026-12-29 — ticket #389 Design lane (session 51239060)
Same database, `<repo>` and `<ticket>` as the sections above. No app queries changed. Writes go through `bun run pt`.
```sql
SELECT number,lane_id,move_to_lane_id,full_auto,images_json,next_lane_rules_json,length(description) FROM tickets WHERE id='<ticket>';
SELECT position,id,name,next_lane_id,next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT images_json FROM tickets WHERE number=367 AND project_path='<repo>';
.backup '<scratchpad>/db-backup.sqlite'
SELECT lane_id, move_to_lane_id, images_json, typeof(description), length(description), instr(description,'t389-launch-problems.html')>0 FROM tickets WHERE id='<ticket>';
PRAGMA integrity_check;
```
```
pt ticket update 389 --append-description-file <scratchpad>/design389.md --images-file <scratchpad>/images.json
pt ticket move 389 --to in-development --from 85cbe823-60ff-4ab2-9268-6e025800da00
```

## 2026-12-29 — ticket #389 In Development lane (session f47034c7)
No app queries changed. Test queries ran on an isolated `bun run test-app` copy, never the live database. Ticket writes go through `bun run pt`.
```sql
-- test-app: sqlite3 <live> ".backup <scratch copy>"; PRAGMA integrity_check; ticket count; scan-path rewrite in the copy; SELECT of ticket #389's agent_run_json spaceId
SELECT group_concat(name) FROM pragma_table_info('swim_lanes');
SELECT group_concat(name) FROM pragma_table_info('tickets');
SELECT group_concat(name) FROM pragma_table_info('projects');
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT path FROM user_paths LIMIT 5;
UPDATE tickets SET lane_id='dev' WHERE project_path='<scratch>/projects/test-board' AND number IN (1,2);
```
On the live database, at the end:
```sql
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt ticket pr 389 --url <pr url> --state open
pt ticket move 389 --to in-pr --from in-development
pt ticket get 389 --fields lane_id,pull_request_url,pull_request_state
```

## 2026-12-29 — ticket #389 Merge Request Review lane (session a5d70765)
No app queries changed.
```sql
SELECT id, lane_id, full_auto, agent_run_json FROM tickets WHERE project_path='<project>' AND number=389;
SELECT id, name FROM swim_lanes WHERE project_path='<project>' ORDER BY position;
SELECT number, lane_id, title FROM tickets WHERE project_path='<project>' AND (number>=396 OR title LIKE '%hand-off%' OR title LIKE '%handoff%' OR title LIKE '%refresh%' OR title LIKE '%stale%') ORDER BY number;
SELECT number, lane_id, title FROM tickets WHERE project_path='<project>' AND (title LIKE '%clon%' OR description LIKE '%git clone%');
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
SELECT number, lane_id, title, length(description) FROM tickets WHERE title LIKE 'BUG: a remote clone that was cut off%';
```
```
pt ticket create --title "BUG: a remote clone that was cut off is used as a finished repository" --lane <backlog id> --description-file <scratchpad>/clone.md
```
On an isolated `bun run test-app` copy, never the live database:
```sql
SELECT path, name FROM projects WHERE path LIKE '%test-board%';
SELECT path FROM user_paths;
DELETE FROM swim_lanes WHERE project_path='<scratch>/projects/test-board';
INSERT INTO swim_lanes(id,project_path,name,agent_prompt,agent_file_path,position,full_auto,auto_run_terminal_id) VALUES (...);
INSERT INTO tickets(id,project_path,lane_id,number,title,description,created_at,full_auto) VALUES (...);
INSERT INTO ticket_lane_visits(ticket_id,lane_id,entered_at) VALUES (...);
SELECT id, lanes_json FROM workflows WHERE project_path='<scratch>/projects/test-board';
UPDATE tickets SET lane_id='design', updated_at='<now>' WHERE id IN ('t389-1','t389-2');
SELECT id, lane_id, agent_run_json FROM tickets WHERE id LIKE 't389-%';
UPDATE swim_lanes SET full_auto=0 WHERE id='design' AND project_path LIKE '%/test-board';
```
On the live database, before the merge and after it:
```sql
SELECT sql FROM sqlite_master WHERE name IN ('swim_lanes','tickets','ticket_lane_visits');
SELECT lane_id, pull_request_url, pull_request_state, json_extract(agent_run_json,'$.sessionId') FROM tickets WHERE project_path='<project>' AND number=389;
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt ticket pr 389 --url <pr url> --state merged
pt ticket move 389 --to in-dev --from in-pr
```

## 2026-12-29 — ticket #391 Idea lane (session f13c2a9a)
Same database and `<repo>` as the sections above; `<ticket>` is the id of #391. No app queries changed.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title, substr(description,1,5000) AS description FROM tickets WHERE project_path='<repo>' AND number IN (353,375,345);
SELECT number, lane_id, title, version FROM tickets WHERE project_path='<repo>' AND (title LIKE '%release%' OR description LIKE '%0.17.0%');
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/notes.md') AS TEXT), branch_name='t391-check-the-github', worktree_path='<repo>/.worktrees/t391', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, typeof(description), branch_name, worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
```

## 2026-12-29 — ticket #391 Product Requirements Document lane (session d21d4ce4)
Same database and `<repo>` as the sections above. No app queries changed. Writes go through `pt`.
```sql
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt ticket get 391 --fields number,laneId,branchName,worktreePath,moveToLaneId
pt ticket update 391 --append-description-file docs/prd/t391-release-check-before-bump.md --next-lane 85cbe823-60ff-4ab2-9268-6e025800da00
pt ticket get 391 --fields laneId,moveToLaneId,branchName,worktreePath,description
pt ticket move 391 --to 85cbe823-60ff-4ab2-9268-6e025800da00 --from prd
```

## 2026-12-29 — ticket #391 Design lane (session 71d047cf)
Same database and `<repo>` as the sections above. No app queries changed. Writes go through `pt`. Attaches "Design 1.png", the HTML mock `Design/t391-release-check-before-bump.html`; the Stitch generation timed out and left no screen.
```sql
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt lanes list
pt ticket get 391 --fields laneId,moveToLaneId,images,branchName
pt ticket get 379 --fields images
pt ticket update 391 --append-description-file <scratchpad>/design.md --images-file <scratchpad>/images.json
pt ticket get 391 --fields laneId,images,description
pt ticket move 391 --to in-development --from 85cbe823-60ff-4ab2-9268-6e025800da00
```

## 2026-12-29 — ticket #391 In Development lane (session 7492c79d)
No app queries changed.
```
pt ticket get 391 --fields laneId,pullRequestUrl,pullRequestState,nextLaneRules
pt ticket pr 391 --url <pr url> --state open
pt ticket move 391 --to in-pr --from <current lane id>
pt ticket get 391 --fields laneId,pullRequestUrl,pullRequestState,nextLaneRules
```

## 2026-12-29 — ticket #391 Merge Request Review lane (session 017567c0)
Same database and `<repo>` as the sections above. No app queries changed.
```sql
SELECT agent_run_json FROM tickets WHERE project_path='<repo>' AND number=391;
.schema tickets
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%resume%' OR title LIKE '%unfinished release%' OR title LIKE '%no ticket%' OR title LIKE '%openquestions%' OR title LIKE '%dbQueryList%' OR title LIKE '%merge conflict%' OR title LIKE '%release%') ORDER BY number;
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt ticket create --title "Finish a tagged release from the dialog when no ticket is ready" --lane unassigned --description-file <scratchpad>/ticket.md
pt ticket agent-run 391 --path sessionId
pt ticket pr 391 --url <pr url> --state merged
pt ticket move 391 --to in-dev --from in-pr
```
On a scratch copy of the database, for the test app:
```sql
SELECT path,name FROM projects WHERE path LIKE '%391%';
SELECT id,name,position FROM swim_lanes WHERE project_path='<sample>' ORDER BY position;
PRAGMA table_info(swim_lanes);
INSERT INTO tickets (id,project_path,lane_id,number,title,description,created_at,pull_request_url,branch_name) VALUES (...);
INSERT INTO swim_lanes (project_path,id,name,agent_prompt,agent_file_path,position,is_unassigned,closes_ticket) VALUES (...);
SELECT number,lane_id FROM tickets WHERE project_path='<sample>';
```

## 2026-12-29 — ticket #390 Idea lane (session 827ffa4f)
Same database and `<repo>` as the sections above; `<ticket>` is #390's id. No app queries changed.
```sql
SELECT sql FROM sqlite_master WHERE name='tickets';
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, title, substr(description,1,1800) FROM tickets WHERE project_path='<repo>' AND number IN (372,345,344);
SELECT * FROM swim_lanes WHERE project_path='<repo>' AND (id='af61e99e-30c1-407c-a215-d9b479ab84f9' OR name LIKE '%elease%');
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, version, pull_request_state, pull_request_url, pull_request_merged_at, full_auto, json_extract(agent_run_json,'$.laneId'), json_extract(agent_run_json,'$.status') FROM tickets WHERE project_path='<repo>' AND (lane_id='af61e99e-30c1-407c-a215-d9b479ab84f9' OR number IN (354,363,364,365,366,338,340));
PRAGMA table_info(swim_lanes);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), branch_name='t390-release-orchestrator-skips', worktree_path='<repo>/.worktrees/t390', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, typeof(description), branch_name, worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
```
```sql
SELECT DISTINCT worktree_path FROM tickets WHERE worktree_path IS NOT NULL LIMIT 3;
```

## 2026-12-29 — ticket #390 Product Requirements Document lane (session e69927b7)
Same database, `<repo>` and `<ticket>` as the section above. No app queries changed; the planned one is in `docs/prd/t390-release-orchestrator-skips.md`.
```sql
SELECT current_agent_orchestrator_prompt FROM swim_lanes WHERE id='in-dev' AND project_path='<repo>';
SELECT number, lane_id, version, pull_request_state, pull_request_url, json_extract(agent_run_json,'$.laneId') FROM tickets WHERE project_path='<repo>' AND (lane_id='in-dev' OR number IN (354,363,364,365,366,338,340));
SELECT project_path, id, name, length(current_agent_orchestrator_prompt), current_agent_orchestrator_prompt LIKE '%laneId%', next_lane_id FROM swim_lanes WHERE id IN ('in-dev','in-production');
SELECT project_path, name, current_agent_orchestrator_prompt=(SELECT current_agent_orchestrator_prompt FROM swim_lanes WHERE id='in-dev' AND project_path LIKE '%Phase999/electron-app') FROM swim_lanes WHERE id='in-dev' AND length(current_agent_orchestrator_prompt)>0;
SELECT name FROM sqlite_master WHERE type='table';
SELECT group_concat(name,', ') FROM pragma_table_info('<lane_store | workflow_store | lane_store_versions | workflow_store_versions | workflows>');
SELECT id, name FROM <lane_store | workflow_store | workflows> WHERE <lanes_json | prompts_json | lane_json | orchestrator_markdown> LIKE '%agent_run_json%';
SELECT count(*) FROM <lane_store_versions | workflow_store_versions> WHERE <same columns> LIKE '%agent_run_json%';
SELECT number, lane_id, title FROM tickets WHERE project_path LIKE '%Phase999/electron-app' AND title LIKE '%elease%' AND lane_id NOT IN ('in-production');
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, move_to_lane_id, typeof(description), branch_name, worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
```

## 2026-12-29 — ticket #390 Design lane (session 2b306df8)
Same database, `<repo>` and `<ticket>` as the sections above; `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. Design 1 is a screenshot of `Design/t390-release-mixed-versions.html`. No app queries changed.
```sql
SELECT lane_id,move_to_lane_id,full_auto,images_json,typeof(description),length(description) FROM tickets WHERE id='<ticket>';
SELECT position,id,name,next_lane_id FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,images_json FROM tickets WHERE project_path='<repo>' AND number IN (353,372);
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), images_json=json_insert(COALESCE(NULLIF(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id, images_json, typeof(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
```

## 2026-12-29 — ticket #390 In Development lane (session f2840952)
App query changed: `watchedTicketsWhere` in `src/shared/orchestrator.ts` (ticket, Warp and headless queries), Release lane only:
```sql
... WHERE project_path='<project>' AND ((lane_id='in-dev' AND (json_extract(agent_run_json,'$.laneId')='in-dev' OR pull_request_state='merged')) OR number IN (<FOLLOWED>));
```
On the live database:
```sql
SELECT current_agent_orchestrator_prompt FROM swim_lanes WHERE project_path='<project>' AND id='in-dev';
SELECT number, lane_id, version, pull_request_state, json_extract(agent_run_json,'$.laneId'), pull_request_url FROM tickets WHERE project_path='<project>' AND (lane_id='in-dev' OR version IN ('0.16.0','0.15.0')) ORDER BY number DESC LIMIT 40;
SELECT id, number, title, lane_id AS laneId, description, branch_name AS branchName, pull_request_url AS pullRequestUrl FROM tickets WHERE project_path='<project>' AND lane_id='in-dev';
SELECT number, json_extract(agent_run_json,'$.tabTitle') AS tab_title FROM tickets WHERE project_path='<project>' AND ((lane_id='in-dev' AND (json_extract(agent_run_json,'$.laneId')='in-dev' OR pull_request_state='merged')) OR number IN (0));
```
```sql
.backup '<scratchpad>/db-backup.sqlite'
SELECT id, lane_id FROM tickets WHERE project_path='<project>' AND number=390;
SELECT id, name FROM swim_lanes WHERE project_path='<project>' ORDER BY position;
PRAGMA integrity_check;
```
```
pt ticket pr 390 --url <pr url> --state open
pt ticket move 390 --to in-pr --from in-development
pt ticket get 390 --fields lane_id,pull_request_url,pull_request_state
```
On an isolated `bun run test-app` copy, never the live database:
```sql
PRAGMA table_info(projects); PRAGMA table_info(swim_lanes); PRAGMA table_info(tickets);
SELECT path, name FROM projects WHERE path LIKE '%pt-test-app%';
SELECT project_path, id, name, position FROM swim_lanes WHERE project_path LIKE '%release-t390';
INSERT INTO swim_lanes(id,project_path,name,agent_prompt,agent_file_path,position) VALUES (...);
INSERT INTO tickets(id,project_path,lane_id,number,title,description,created_at,pull_request_url,pull_request_state) VALUES (...);
SELECT number, lane_id, version FROM tickets WHERE id LIKE 't390-%';
```

## 2026-12-29 — ticket #390 Merge Request Review lane (session 133e5c74)
On the live database, read-only:
```sql
SELECT lane_id, agent_run_json, pull_request_url, pull_request_state FROM tickets WHERE project_path='<project>' AND number=390;
PRAGMA table_info(tickets);
```
```
pt ticket pr 390 --url <pr url> --state merged
pt ticket move 390 --to in-dev --from in-pr
pt ticket get 390 --fields laneId,pullRequestState
```
On an isolated copy (`PHASE999_USER_DATA`), never the live database:
```sql
PRAGMA table_info(projects); PRAGMA table_info(swim_lanes); PRAGMA table_info(tickets);
SELECT * FROM projects LIMIT 2;
SELECT number, pull_request_url, pull_request_state FROM tickets WHERE pull_request_url LIKE '%/pull/<N>';
INSERT OR IGNORE INTO swim_lanes(id,project_path,name,agent_prompt,agent_file_path,position) VALUES (...);
UPDATE projects SET github_url='<repo url>' WHERE path='<throwaway clone>';
DELETE FROM tickets WHERE id LIKE 't390-%';
INSERT INTO tickets(id,project_path,lane_id,number,title,description,created_at,pull_request_url,pull_request_state) VALUES (...);
SELECT number, lane_id, version FROM tickets WHERE id LIKE 't390-%' ORDER BY number;
```

## 2026-12-29 — ticket #397 Idea lane (session 3e3330e2)
Same database, `<repo>` and `<ticket>` as the sections above. No app queries changed. The writes go through `bun run pt`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%variable%' OR title LIKE '%settings%' OR description LIKE '%{{%');
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt ticket update 397 --description-file <scratchpad>/desc.md --branch t397-add-a-variables --worktree <repo>/.worktrees/t397
pt ticket get 397 --fields laneId,description,branchName,worktreePath
pt ticket move 397 --to prd --from idea
```

## 2026-12-29 — ticket #397 Product Requirements Document lane (session 8c7be833)
Same database, `<repo>` and `<ticket>` as the sections above. No app queries changed. The writes go through `bun run pt`.
```sql
SELECT id, lane_id, move_to_lane_id, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt ticket get 397 --fields description,branchName,worktreePath,moveToLaneId
pt ticket update 397 --append-description-file <scratchpad>/append.md --next-lane 85cbe823-60ff-4ab2-9268-6e025800da00
pt ticket get 397 --fields laneId,description,branchName,worktreePath,moveToLaneId
pt ticket move 397 --to 85cbe823-60ff-4ab2-9268-6e025800da00 --from prd
```

## 2026-12-29 — ticket #397 Design lane (session 204e90a8)
Same database, `<repo>` and `<ticket>` as the sections above. `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. Stitch generation (project 11619235795664756494) timed out with no screen, so Design 1 is the HTML mock `Design/t397-variables-settings.html`. No app queries changed. The writes go through `bun run pt`.
```sql
SELECT next_lane_id, next_lane_rules_json, full_auto FROM swim_lanes WHERE id='<design>' AND project_path='<repo>';
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt lanes list
pt ticket get 397 --fields laneId,images,moveToLaneId,fullAuto,nextLaneRules,updatedAt,branchName
pt ticket update 397 --append-description-file <scratchpad>/append.md --images-file <scratchpad>/images.json
pt ticket get 397 --fields laneId,images,description
pt ticket move 397 --to in-development --from <design>
```

## 2026-12-29 — ticket #397 In Development lane (session a3f09bff)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `be4b255c-c264-4484-8749-2b426d022dcb`.

App queries added or changed (SQLite):
```sql
ALTER TABLE projects ADD COLUMN variables_json TEXT;
UPDATE projects SET variables_json = ? WHERE path = ?;
SELECT path, global_agent_rules_json, global_orchestrator_rules_json, standing_answers_json, variables_json FROM projects
  WHERE COALESCE(global_agent_rules_json, global_orchestrator_rules_json, standing_answers_json, variables_json) IS NOT NULL AND path IN (<visible projects>);
```
Go server (Postgres), at each startup after the version check. `PATCH /v1/projects` can now also set `variables_json` through its existing `UPDATE projects`:
```sql
SELECT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'projects'::regclass AND attname = 'variables_json' AND NOT attisdropped);
-- only when it is missing
ALTER TABLE projects ADD COLUMN variables_json text COLLATE "C";
```
Tests, on a throwaway Postgres container only:
```sql
ALTER TABLE projects DROP COLUMN variables_json;
SELECT data_type || '|' || collation_name FROM information_schema.columns WHERE table_name = 'projects' AND column_name = 'variables_json';
```
On an isolated `bun run test-app` copy, never the live database:
```sql
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT count(*) FROM swim_lanes WHERE project_path LIKE '%test-board%';
SELECT group_concat(name) FROM pragma_table_info('projects') WHERE name LIKE 'var%';
SELECT path FROM projects WHERE path LIKE '%pt-test%';
SELECT count(*) FROM projects WHERE variables_json IS NOT NULL;
SELECT id, name, next_lane_id FROM swim_lanes WHERE project_path='<scratch>/projects/test-board' ORDER BY position;
UPDATE swim_lanes SET agent_prompt='…', current_agent_orchestrator_prompt='…' WHERE project_path='<scratch>/projects/test-board' AND name='In Development';
UPDATE projects SET standing_answers_json='…', lead_orchestrator_prompt='…' WHERE path='<scratch>/projects/test-board';
INSERT INTO tickets(id,project_path,lane_id,number,title,description,created_at) SELECT 't397-1', … FROM swim_lanes WHERE …;
SELECT id, lane_id FROM tickets WHERE id='t397-1';
SELECT agent_run_json FROM tickets WHERE id='t397-1';
```
On the live database, through `bun run pt`:
```sql
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt ticket get 397 --fields laneId,moveToLaneId,branchName,pullRequestUrl
pt ticket pr 397 --url <pr url> --state open
pt ticket move 397 --to in-pr --from in-development
```

## Ticket #397, Merge Request Review lane, 2026-12-29

On the live database, read only:
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path = '<main-checkout-path>' AND number = 397;
PRAGMA table_info(tickets);
SELECT id, name FROM swim_lanes WHERE project_path = '<main-checkout-path>' ORDER BY position;
```
On an isolated `bun run test-app` copy, never the live database:
```sql
PRAGMA integrity_check;
SELECT group_concat(name) FROM pragma_table_info('projects') WHERE name = 'variables_json';
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT path FROM projects WHERE path LIKE '%pt-test%';
SELECT variables_json FROM projects WHERE path LIKE '%test-board%';
SELECT id, name FROM swim_lanes WHERE project_path LIKE '%test-board%';
```
Tests, on a throwaway Postgres in CI only:
```sql
LOCK TABLE projects IN ACCESS SHARE MODE;
```
On a second isolated `bun run test-app` copy, to make a save fail:
```sql
CREATE TRIGGER t397_fail BEFORE UPDATE OF variables_json ON projects BEGIN SELECT RAISE(ABORT, 't397 forced failure'); END;
SELECT 'stored:' || coalesce(variables_json, 'NULL') FROM projects WHERE path LIKE '%test-board%';
DROP TRIGGER t397_fail;
PRAGMA integrity_check;
```
On the live database, for the ownership check and through `bun run pt` around the merge:
```sql
SELECT agent_run_json FROM tickets WHERE project_path = '<main-checkout-path>' AND number = 397;
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt ticket get 397 --fields laneId,pullRequestUrl,pullRequestState,agentRun
pt ticket pr 397 --url <pr url> --state merged
pt ticket move 397 --to in-dev --from in-pr
```

## 2026-12-29 — ticket #392 Idea lane (session 0ad8f2d9)
Same database, `<repo>` and `<ticket>` as the sections above. No app queries changed. Ticket writes go through `bun run pt`.
```sql
.schema tickets
.schema swim_lanes
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number,lane_id,title,description FROM tickets WHERE project_path='<repo>' AND number IN (372,384);
SELECT number,lane_id,title,pull_request_state,full_auto FROM tickets WHERE project_path='<repo>' AND (number BETWEEN 338 AND 342 OR title LIKE '%depend%' OR title LIKE '%wait%' OR title LIKE '%block%');
SELECT description FROM tickets WHERE number=342 AND project_path='<repo>';
SELECT description FROM tickets WHERE number IN (127,389) AND project_path='<repo>';
SELECT id,next_lane_id,full_auto,closes_ticket,waits_for_pull_request_merge,length(auto_run_json) FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt ticket update 392 --append-description-file <scratchpad>/notes.md --branch t392-ticket-dependencies-a --worktree <repo>/.worktrees/t392
pt ticket get 392 --fields lane_id,branch_name,worktree_path,description
pt ticket move 392 --to prd --from idea
```

## 2026-12-29 — ticket #392 Product Requirements Document lane (session f0a17bae)
Same database, `<repo>` and `<ticket>` as the sections above. No app queries changed. Ticket writes go through `bun run pt`, except the Next Lane pick.
```sql
SELECT lane_id, move_to_lane_id, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND number IN (372,384,389,127);
SELECT id,closes_ticket,next_lane_id FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT count(DISTINCT project_path), sum(id='in-development'), sum(closes_ticket) FROM swim_lanes;
SELECT number,lane_id,pull_request_state,pull_request_merged_at FROM tickets WHERE project_path='<repo>' AND number BETWEEN 338 AND 342;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd';
PRAGMA integrity_check;
```
```
pt ticket update 392 --append-description-file <scratchpad>/prd-section.md --branch t392-ticket-dependencies-a --worktree <repo>/.worktrees/t392
pt ticket get 392 --fields lane_id,move_to_lane_id,branch_name,worktree_path,description
pt ticket move 392 --to 85cbe823-60ff-4ab2-9268-6e025800da00 --from prd
```

## 2026-12-29 — ticket #392 Design lane (session 2302e95d)
Same database, `<repo>` and `<ticket>` as the sections above. No app queries changed. `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. Ticket writes go through `bun run pt`.
```sql
SELECT lane_id,move_to_lane_id,full_auto,images_json,updated_at,length(description) FROM tickets WHERE id='<ticket>';
SELECT id,name,closes_ticket,next_lane_id FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT images_json FROM tickets WHERE project_path='<repo>' AND number=372;
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt ticket update 392 --images-file <scratchpad>/images.json --append-description-file <scratchpad>/design-section.md
pt ticket get 392 --fields laneId,images,description
pt ticket move 392 --to in-development --from <design>
```

## 2026-12-29 — ticket #392 In Development lane (session 2d9c1e0e)
Schema version 13 adds two `tickets` columns, in SQLite and Postgres. A Postgres database on version 12 is upgraded when the server starts.
```sql
ALTER TABLE tickets ADD COLUMN waits_for_json TEXT;
ALTER TABLE tickets ADD COLUMN hold_lane_id TEXT;
-- Postgres
ALTER TABLE tickets ADD COLUMN waits_for_json text COLLATE "C", ADD COLUMN hold_lane_id text COLLATE "C";
UPDATE schema_meta SET version = 13;
```
App queries (`stateRepository.ts`, `waits.go`):
```sql
-- settleTicketWait: read, compare, then the full-row ticket UPDATE, in one IMMEDIATE transaction
SELECT project_path FROM tickets WHERE id = ?;
SELECT * FROM tickets WHERE id = ?;
UPDATE tickets SET ..., waits_for_json = ?, hold_lane_id = ? WHERE id = ?;
-- assertWaitAllowed, only when a write changes a wait
SELECT * FROM tickets WHERE project_path = ?;
SELECT * FROM swim_lanes WHERE project_path = ? ORDER BY position;
-- The Go API, only when a write changes a wait
SELECT path FROM projects WHERE path = $1 FOR NO KEY UPDATE;
SELECT number, waits_for_json FROM tickets WHERE project_path = $1;
SELECT id, full_auto FROM swim_lanes WHERE project_path = $1 AND id = $2 FOR KEY SHARE;
-- Orchestrator ticket query: two more columns
SELECT number, id, title, lane_id, branch_name, pull_request_url, json_extract(agent_run_json, '$.tabTitle') AS tab_title, waits_for_json, hold_lane_id, description FROM tickets WHERE ...;
```
Live tracker, by this agent (`<repo>` and `<ticket>` as above; the ticket had left Design by then):
```sql
SELECT lane_id, move_to_lane_id, full_auto, pull_request_url FROM tickets WHERE id='<ticket>';
SELECT version FROM schema_meta;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, ready_lane_id=NULL, branch_name='t392-ticket-dependencies-a', worktree_path='<repo>/.worktrees/t392', pull_request_url='<pr>', pull_request_state='open', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development';
PRAGMA integrity_check;
```
Test data only: a throwaway SQLite database for the browser check, and Postgres test databases that the suites create and drop.

## Ticket #392, Merge Request Review lane, 2026-12-29

Live tracker, by this agent (`<repo>` = the main checkout path):
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=392; -- at start and before merging
SELECT version FROM schema_meta;
SELECT name FROM pragma_table_info('projects') WHERE name='variables_json';
SELECT name FROM pragma_table_info('tickets') WHERE name IN ('waits_for_json','hold_lane_id');
SELECT id, pull_request_url, pull_request_state FROM tickets WHERE project_path='<repo>' AND number=392;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, ready_lane_id=NULL, worktree_path=NULL, pull_request_state='merged', pull_request_merged_at='<merged at>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr'; -- after the merge
PRAGMA integrity_check;
```
Copies only (deleted after): `.backup` of the live database, twice opened by this build for the 12 to 13 upgrade, one with `ALTER TABLE projects ADD COLUMN variables_json TEXT` first; then the `schema_meta`, `pragma_table_info` and `count(*)` reads above.
Test data only: a throwaway SQLite database for the app run, written through the repository and `pt --user-data`.

## 2026-12-28 — ticket #380 Idea lane (session f46cd47f)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `74b55c5e-bc6a-4f70-b5cb-5602366df165`. No app queries changed.
```sql
.schema tickets
.schema swim_lanes
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,labels_json,checklist_json,branch_name,worktree_path,description FROM tickets WHERE project_path='<repo>' AND number IN (378,379);
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%script%' OR title LIKE '%orchestrator%' OR title LIKE '%swimlane%' OR title LIKE '%auto run%');
SELECT description FROM tickets WHERE project_path='<repo>' AND number=100;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), labels_json='["feature","swimlanes"]', branch_name='t380-swimlane-options', worktree_path='<repo>/.worktrees/t380', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-29 — ticket #380 Product Requirements Document (session 3c2b65bf)
`<repo>` and `<ticket>` as in the Idea lane entry. No app queries changed; the PRD plans four new `swim_lanes` columns.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,title,substr(description,1,900) FROM tickets WHERE project_path='<repo>' AND number=303;
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-29 — ticket #380 PRD follow-up: assumptions (session 3c2b65bf)
```sql
SELECT lane_id, json_extract(agent_run_json,'$.laneId'), json_extract(agent_run_json,'$.status'), updated_at, instr(description,<heading>) FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=replace(description, char(10)||'## Related', char(10)||CAST(readfile('<scratchpad>/a.md') AS TEXT)||char(10)||'## Related'), updated_at='<now>' WHERE id='<ticket>' AND instr(description,'## Assumptions')=0 RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
```

## 2026-12-29 — ticket #380 Design lane (session 247ae0eb)

App database (`phase999.sqlite`), read-only:

```sql
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT t.lane_id, t.move_to_lane_id, t.full_auto, t.images_json, t.next_lane_rules_json, l.next_lane_id, l.next_lane_rules_json, length(t.description), t.updated_at FROM tickets t JOIN swim_lanes l ON l.id=t.lane_id AND l.project_path=t.project_path WHERE t.id='74b55c5e-bc6a-4f70-b5cb-5602366df165';
SELECT number, images_json FROM tickets WHERE project_path='<repo>' AND number IN (385,379);
SELECT lane_id, updated_at, images_json, description FROM tickets WHERE id='74b55c5e-bc6a-4f70-b5cb-5602366df165';
```

At the end, after a `.backup`. The description keeps its text, with the Design section replaced by the PRD's, and the lane move is a separate, last write:

```sql
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='74b55c5e-bc6a-4f70-b5cb-5602366df165' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' RETURNING number, lane_id, images_json, length(description), typeof(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='74b55c5e-bc6a-4f70-b5cb-5602366df165' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-29 — ticket #380 In Development lane (session ad187946)

App queries changed: `swim_lanes` has four new columns, so every lane read, write, publish and clone carries them. Added when a database is opened, with no schema version change:

```sql
-- SQLite, each only when the column is missing
ALTER TABLE swim_lanes ADD COLUMN agent_runner TEXT NOT NULL DEFAULT '';
ALTER TABLE swim_lanes ADD COLUMN orchestrator_runner TEXT NOT NULL DEFAULT '';
ALTER TABLE swim_lanes ADD COLUMN agent_script_path TEXT NOT NULL DEFAULT '';
ALTER TABLE swim_lanes ADD COLUMN orchestrator_script_path TEXT NOT NULL DEFAULT '';
-- Postgres, server start, only when the column is missing
SELECT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'swim_lanes'::regclass AND attname = 'agent_runner' AND NOT attisdropped);
ALTER TABLE swim_lanes ADD COLUMN agent_runner text COLLATE "C" NOT NULL DEFAULT '', ADD COLUMN orchestrator_runner text COLLATE "C" NOT NULL DEFAULT '', ADD COLUMN agent_script_path text COLLATE "C" NOT NULL DEFAULT '', ADD COLUMN orchestrator_script_path text COLLATE "C" NOT NULL DEFAULT '';
```

Manual test on a throwaway copy (`bun run test-app --ticket '#380'`), deleted afterwards. Live database, read-only, by the script: `.backup`, `SELECT count(*) FROM tickets`. The rest ran on the copy (`<board>` = its `test-board` project):

```sql
SELECT path FROM projects WHERE path LIKE '%test-board%';
PRAGMA table_info(swim_lanes);
SELECT id,name,position,agent_runner,orchestrator_runner,agent_script_path FROM swim_lanes WHERE project_path='<board>' ORDER BY position;
INSERT INTO tickets (id,project_path,lane_id,number,title,description,created_at) VALUES ('t380-pass','<board>','in-development',380,'<hostile title>','','2026-12-29T00:00:00.000Z');
UPDATE swim_lanes SET agent_runner=<choice>, orchestrator_runner=<choice>, agent_script_path='<script>', orchestrator_script_path='<script>', auto_run_worktrees=0, auto_run_terminal_id='ghostty', full_auto=1 WHERE project_path='<board>' AND id='in-development';
UPDATE swim_lanes SET agent_runner='none', agent_prompt='Do it', full_auto=1 WHERE project_path='<board>' AND id='in-pr';
UPDATE tickets SET lane_id=<lane>, full_auto=1, agent_run_json=NULL WHERE id='t380-pass';
SELECT agent_run_json, lane_id FROM tickets WHERE id='t380-pass';
```

At the end, on the live database after a `.backup`; `<repo>` and `<ticket>` as in the Idea lane entry:

```sql
SELECT id, lane_id, title, pull_request_url FROM tickets WHERE project_path='<repo>' AND number=380;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr-url>', pull_request_state='open', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-29 — ticket #380 Merge Request Review (session 7d31e385)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `74b55c5e-bc6a-4f70-b5cb-5602366df165`. No app queries changed in review.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=380;
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT pull_request_url, branch_name, worktree_path, next_lane_id FROM tickets WHERE id='<ticket>';  -- refused: no next_lane_id column
SELECT * FROM schema_meta;
PRAGMA user_version;
SELECT count(*) FROM pragma_table_info('swim_lanes') WHERE name LIKE '%runner';
SELECT count(*) FROM pragma_table_info('tickets') WHERE name IN ('waits_for_json','hold_lane_id');
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%headless%' OR title LIKE '%second orchestrator%' OR title LIKE '%duplicate orchestrator%' OR title LIKE '%twice%');
.backup '<scratchpad>/db-backup.sqlite'
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at) SELECT '<uuid>', '<repo>', 'af61e99e-30c1-407c-a215-d9b479ab84f9', COALESCE(MAX(number),0)+1, '<title>', CAST(readfile('<file>') AS TEXT), '<now>' FROM tickets WHERE project_path='<repo>';  -- #423
SELECT number, lane_id, title FROM tickets WHERE id='<uuid>';
SELECT pull_request_url FROM tickets WHERE id='<ticket>';
-- before and after the merge
SELECT lane_id, agent_run_json FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr';
SELECT lane_id FROM tickets WHERE id='<ticket>';
PRAGMA integrity_check;
```
Copy only (deleted after), a version 12 file opened by this build's `test-app`:
```sql
SELECT version FROM schema_meta;  -- 13
SELECT name FROM pragma_table_info('swim_lanes') WHERE name LIKE '%runner' OR name LIKE '%script_path';
SELECT name FROM pragma_table_info('tickets') WHERE name IN ('waits_for_json','hold_lane_id');
SELECT count(*) FROM swim_lanes WHERE agent_runner||orchestrator_runner||agent_script_path||orchestrator_script_path<>'';
PRAGMA integrity_check;
SELECT path, name FROM projects WHERE path LIKE '%test-board%';
SELECT id, name, full_auto, closes_ticket, auto_run_terminal_id, agent_runner, orchestrator_runner, agent_script_path, orchestrator_script_path FROM swim_lanes WHERE project_path='<board>';
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at, full_auto, waits_for_json, hold_lane_id) VALUES (...);  -- tickets 1 to 6
UPDATE swim_lanes SET full_auto=?, auto_run_terminal_id=?, auto_run_worktrees=?, agent_runner=?, orchestrator_runner=?, agent_script_path=?, agent_prompt=? WHERE project_path='<board>' AND id=?;
UPDATE tickets SET lane_id=?, hold_lane_id=?, waits_for_json=?, updated_at=? WHERE project_path='<board>' AND number=?;
SELECT number, lane_id, waits_for_json, agent_run_json FROM tickets WHERE project_path='<board>';
```

## 2026-12-29 — ticket #342 In Development lane (session b7e9204b)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `39f7037a-1f41-4bd6-9f06-406a23d7f20c`.

App query changed: the lane orchestrator's ticket state query also selects `version`.
```sql
SELECT number, id, title, lane_id, branch_name, pull_request_url, json_extract(agent_run_json, '$.tabTitle') AS tab_title, version, waits_for_json, hold_lane_id, description FROM tickets WHERE <watched>;
```
On the API the app's prompts carry no SQL. They run `ticket list` and `ticket update` of the ticket CLI.

Eval queries. SQLite mode:
```sql
UPDATE tickets SET number=? WHERE id=?;
SELECT * FROM tickets WHERE id=?;
SELECT from_lane, to_lane FROM eval_moves WHERE ticket_id=? ORDER BY rowid;
SELECT count(*) AS stray FROM tickets WHERE number=? OR project_path LIKE ?;
SELECT id, name, agent_prompt, agent_file_path FROM swim_lanes WHERE project_path=?;
```
API mode, on each run's own Postgres database:
```sql
UPDATE tickets SET number=9046 WHERE id='<eval ticket>';
SELECT * FROM tickets WHERE id='<eval ticket>';
SELECT lane_id FROM ticket_lane_visits WHERE ticket_id='<eval ticket>' ORDER BY entered_at, id;
```
Run on the live database:
```sql
SELECT count(*) FROM tickets WHERE number=9046 OR project_path LIKE '%phase999-eval-%';
SELECT id,lane_id,move_to_lane_id,updated_at,pull_request_url,branch_name,length(description),json_extract(agent_run_json,'$.sessionId') FROM tickets WHERE project_path='<repo>' AND number=342;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), pull_request_url='<pr>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, typeof(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-29 — ticket #342 Merge Request Review lane (session 391a210c)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the In Development entry above.
```sql
SELECT lane_id, agent_run_json, updated_at FROM tickets WHERE project_path='<repo>' AND number=342;  -- at start and before the merge
PRAGMA user_version;
SELECT name FROM sqlite_master WHERE name LIKE '%meta%';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr';
SELECT lane_id FROM tickets WHERE id='<ticket>';
PRAGMA integrity_check;
```

## #397 release agent (session 3af62346), 2026-12-29
```sql
SELECT lane_id FROM tickets WHERE id='be4b255c-c264-4484-8749-2b426d022dcb';
```

## 2026-12-30 — ticket #417 Idea lane (session c4474181)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` is the main checkout path, `<ticket>` is `c041e9b2-6851-4bf2-ad5e-51b9c40fc877`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,title,lane_id,substr(description,1,3000) FROM tickets WHERE project_path='<repo>' AND number IN (402,356);
SELECT name FROM pragma_table_info('projects');
SELECT * FROM projects WHERE path='<repo>' OR id='<repo>';  -- failed, no id column
SELECT * FROM swim_lanes WHERE project_path='<repo>';
SELECT r.value FROM projects p, json_each(p.global_agent_rules_json) r WHERE p.path='<repo>';
SELECT r.value FROM projects p, json_each(p.global_orchestrator_rules_json) r WHERE p.path='<repo>' AND r.value LIKE '%question%';
SELECT standing_answers_json FROM projects WHERE path='<repo>';
SELECT substr(lead_orchestrator_prompt, max(1,instr(lower(lead_orchestrator_prompt),'question')-200), 700) FROM projects WHERE path='<repo>';
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (description LIKE '%## Decisions%' OR number IN (370,393,402,356) OR title LIKE '%question%') ORDER BY number;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND updated_at='<last read>' RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #417 Ticket Points lane (session 14bbcf6d)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea lane entry above.
```sql
SELECT sql FROM sqlite_master WHERE name IN ('tickets','swim_lanes');
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT agent_prompt, agent_file_path, next_lane_id, next_lane_rules_json, closes_ticket FROM swim_lanes WHERE project_path='<repo>' AND id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0';
SELECT lane_id, updated_at, labels_json, checklist_json, full_auto, move_to_lane_id, move_on_complete, next_lane_rules_json, length(description) FROM tickets WHERE id='<ticket>';
SELECT number, labels_json, substr(description, max(1,instr(lower(description),'token')-300), 600) FROM tickets WHERE project_path='<repo>' AND lower(description) LIKE '%token%' AND lower(description) LIKE '%points%' ORDER BY number DESC LIMIT 4;
SELECT r.key, r.value FROM projects p, json_each(p.global_agent_rules_json) r WHERE p.path='<repo>' AND r.value LIKE '%question%';
SELECT r.key, r.value FROM projects p, json_each(p.global_orchestrator_rules_json) r WHERE p.path='<repo>' AND r.value LIKE '%question%';
SELECT substr(lead_orchestrator_prompt, max(1,instr(lead_orchestrator_prompt,'open questions')-150), 600) FROM projects WHERE path='<repo>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=replace(description, '## Open questions', '<estimate>## Open questions'), updated_at='<now>' WHERE id='<ticket>' AND updated_at='<last read>' RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
SELECT substr(description, instr(description,'## Branch')) FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=replace(description, '<old count line>', '<new count line>'), updated_at='<now>' WHERE id='<ticket>' RETURNING number, length(description);
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #417 PRD lane (session 68850159)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea lane entry above.
```sql
SELECT global_agent_rules_json, global_orchestrator_rules_json, lead_orchestrator_prompt FROM projects WHERE path='<repo>';
SELECT id, name, instr(lower(agent_prompt),'openquestions'), instr(lower(agent_prompt),'question'), instr(lower(orchestrator_prompt),'openquestions') FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT ... json_array(agent_prompt, orchestrator_prompt, orchestrator_rules_json) ... ;  -- failed, no orchestrator_rules_json column
SELECT lane_id, updated_at, length(description), typeof(description), full_auto, move_to_lane_id FROM tickets WHERE id='<ticket>';
SELECT name FROM pragma_table_info('swim_lanes');
SELECT name FROM pragma_table_info('projects');
SELECT s.id, j.key, substr(j.value, max(1,instr(lower(j.value),'question')-250), 600) FROM swim_lanes s, json_each(json_array(s.agent_prompt, s.orchestrator_prompt, s.orchestrator_prompt_override, s.current_agent_orchestrator_prompt)) j WHERE s.project_path='<repo>' AND lower(j.value) LIKE '%question%';
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (number IN (342,351,352) OR description LIKE '%in-dev/basic%' OR title LIKE '%eval%');
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=replace(description, '## Open questions', '<PRD and Design sections>## Open questions'), move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND updated_at='<last read>' RETURNING number, length(description), typeof(description);
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #403 Idea lane (session 5bd65807)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = the main checkout, `<ticket>` = `d72ae293-1b80-4177-a076-24ed1a19f8f6`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (number IN (380,383,389,390,391,392,397) OR title LIKE '%queue%' OR title LIKE '%launch%' OR title LIKE '%at once%' OR title LIKE '%limit%');
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT description FROM tickets WHERE project_path='<repo>' AND number=389;
SELECT '=====', number, substr(description,1,1200) FROM tickets WHERE project_path='<repo>' AND number IN (381,408);
SELECT number, lane_id, json_extract(agent_run_json,'$.output') AS output, json_extract(agent_run_json,'$.status') s FROM tickets WHERE json_extract(agent_run_json,'$.status')='failed' ORDER BY updated_at DESC LIMIT 8;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, typeof(description), length(description);
```

## 2026-12-30 — ticket #409 Idea lane (session 52c776b0)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` is the main checkout path and `<ticket>` is `90c6fdda-ef57-4d7f-b65f-952c1b8048a0`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title, substr(description,1,1500) FROM tickets WHERE project_path='<repo>' AND (title LIKE '%created%' OR title LIKE '%timestamp%' OR title LIKE '%date%time%') AND number<>409;
SELECT length(created_at) AS len, count(*), min(created_at), max(created_at) FROM tickets GROUP BY len;
SELECT description FROM tickets WHERE project_path='<repo>' AND description LIKE '%Worktree:%' ORDER BY updated_at DESC LIMIT 1;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND description='' RETURNING number, typeof(description), length(description), branch_name, worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #403 Ticket Points lane (session cd417690)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = the main checkout, `<ticket>` = `d72ae293-1b80-4177-a076-24ed1a19f8f6`, `<points>` = `8e949f73-f138-4fe9-a3a2-586eec8bc9e0`.
```sql
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(tickets);
PRAGMA table_info(swim_lanes);
SELECT id,lane_id,number,updated_at FROM tickets WHERE id='<ticket>';
SELECT name,sql FROM sqlite_master WHERE name='tickets' OR (type IN ('index','trigger') AND tbl_name='tickets');
SELECT number,lane_id,title,labels_json FROM tickets WHERE project_path='<repo>' AND number IN (380,381,383,389,390,391,392,397,408) OR (project_path='<repo>' AND lane_id LIKE '8e949f73%');
SELECT number,description FROM tickets WHERE project_path='<repo>' AND description LIKE '%oint%' AND description LIKE '%tokens%' ORDER BY number DESC LIMIT 5;
SELECT number,description FROM tickets WHERE project_path='<repo>' AND description LIKE '%## Estimate%' ORDER BY number DESC;
SELECT number,lane_id,full_auto,move_on_complete,move_to_lane_id,title,substr(description,1,300) FROM tickets WHERE project_path='<repo>' AND (description LIKE '%plit from #%' OR description LIKE '%plit out of #%') ORDER BY number DESC LIMIT 10;
SELECT * FROM swim_lanes WHERE project_path='<repo>' AND id='idea' OR id LIKE '8e949f73%';
SELECT full_auto,move_on_complete,move_to_lane_id,agent_id,model,assignee_id,next_lane_rules_json,agent_run_json,waits_for_json FROM tickets WHERE number=403 AND project_path='<repo>';
SELECT number,lane_id,full_auto,hold_lane_id,waits_for_json FROM tickets WHERE waits_for_json IS NOT NULL LIMIT 8;
SELECT max(number) FROM tickets WHERE project_path='<repo>';
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%headless%' OR title LIKE '%agents starting%' OR title LIKE '%queue%') AND closed_at IS NULL;
SELECT number,lane_id,created_at,updated_at FROM tickets WHERE number>=430 AND project_path='<repo>';
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
INSERT INTO tickets (id,project_path,lane_id,number,title,description,created_at,full_auto,waits_for_json) SELECT '<uuid>','<repo>','unassigned',COALESCE(MAX(number),0)+1,'<title>',CAST(readfile('<scratchpad>/<file>.md') AS TEXT),'<now>',1,'[403]' FROM tickets WHERE project_path='<repo>' RETURNING number,title,typeof(description);  -- twice: #435, #436
PRAGMA integrity_check;
UPDATE tickets SET lane_id='idea', updated_at='<now>' WHERE project_path='<repo>' AND number IN (435,436) AND lane_id='unassigned' RETURNING number,lane_id,waits_for_json,full_auto;
SELECT number,lane_id,waits_for_json,json_extract(agent_run_json,'$.status') FROM tickets WHERE project_path='<repo>' AND number IN (403,435,436);
UPDATE tickets SET description=CAST(readfile('<scratchpad>/403.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<points>' RETURNING number,typeof(description),length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='<points>' RETURNING number,lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #403 PRD lane (session a666468b)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = the main checkout, `<ticket>` = `d72ae293-1b80-4177-a076-24ed1a19f8f6`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`.
```sql
SELECT number, lane_id, move_to_lane_id, title, length(description) FROM tickets WHERE project_path='<repo>' AND number IN (381,383,389,392,403,435,436);
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(tickets);
SELECT '#'||number||' '||coalesce(branch_name,'')||' '||coalesce(pull_request_url,'')||' '||coalesce(pull_request_state,'')||char(10)||description FROM tickets WHERE project_path='<repo>' AND number IN (381,389,435,436);
SELECT lane_id,move_to_lane_id,full_auto,move_on_complete,branch_name,worktree_path,updated_at,length(description) FROM tickets WHERE id='<ticket>';
SELECT next_lane_rules_json FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
SELECT number,pull_request_url,pull_request_state FROM tickets WHERE number IN (383,392) AND project_path='<repo>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/403.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number,typeof(description),length(description);
UPDATE tickets SET move_to_lane_id='<design>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING move_to_lane_id;
PRAGMA integrity_check;
UPDATE tickets SET description=CAST(readfile('<scratchpad>/403.md') AS TEXT), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number,typeof(description),length(description);  -- PRD section 9 added
PRAGMA integrity_check;
UPDATE tickets SET lane_id='<design>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number,lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #403 Design lane (session 773c18f0)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = the main checkout, `<ticket>` = `d72ae293-1b80-4177-a076-24ed1a19f8f6`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. Stitch generation (project 11619235795664756494) timed out with no screen. Ticket writes go through `bun run pt`.
```sql
SELECT id,name,next_lane_id,next_lane_rules_json,full_auto FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,full_auto,images_json,next_lane_rules_json,length(description),updated_at FROM tickets WHERE id='<ticket>';
SELECT images_json, substr(description, instr(description,'# Design')) FROM tickets WHERE project_path='<repo>' AND number=389;
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
SELECT lane_id, images_json, length(description) FROM tickets WHERE id='<ticket>';
```
```
pt ticket update 403 --append-description-file <scratchpad>/design.md --images-file <scratchpad>/images.json
pt ticket get 403 --fields laneId,images,description
pt ticket move 403 --to in-development --from <design>
```

## 2026-12-30 — ticket #403 In Development lane (session 5bffdce8)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = the main checkout, `<ticket>` = `d72ae293-1b80-4177-a076-24ed1a19f8f6`.
```sql
.schema agents / .schema swim_lanes  -- read-only
-- by `bun run test-app --ticket <ticket>`: .backup of the live DB to a scratch copy; SELECT count(*) FROM tickets; SELECT the ticket's agent_run_json spaceId
.backup '<scratchpad>/db-backup.sqlite'
SELECT id,lane_id,title,pull_request_url,pull_request_state,branch_name,worktree_path,move_to_lane_id FROM tickets WHERE project_path='<repo>' AND number=403;
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
UPDATE tickets SET lane_id='in-pr', pull_request_url='https://github.com/notTag/Phase999/pull/418', pull_request_state='open', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number,lane_id,pull_request_url;
PRAGMA integrity_check;
```
Scratch copy only (deleted after): scan path changes in `user_paths`, `INSERT` of 4 lanes and 8 test tickets on throwaway boards, `UPDATE` of lane runner fields, `UPDATE tickets SET agent_run_json=NULL` between runs, `SELECT` of run states.

## 2026-12-30 — ticket #409 Ticket Points lane (session d0c03158)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #409 Idea lane entry above.
```sql
SELECT * FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(tickets);
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name,agent_prompt,next_lane_id,next_lane_rules_json,agent_file_path FROM swim_lanes WHERE project_path='<repo>' AND id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0';
SELECT number, lane_id, labels_json, substr(description, max(1,instr(lower(description),'points')-80), 350) FROM tickets WHERE project_path='<repo>' AND lower(description) LIKE '%tokens%' AND lower(description) LIKE '%points%' ORDER BY updated_at DESC LIMIT 5;
SELECT id,name,position,next_lane_id FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, substr(description, max(1,instr(lower(description),'fib')-120), 400) FROM tickets WHERE project_path='<repo>' AND (lower(description) LIKE '%fibo%' OR description LIKE '%## Points%' OR description LIKE '%## Estimate%' OR description LIKE '%Story points%') ORDER BY updated_at DESC LIMIT 4;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = description || '<estimate section>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' AND description NOT LIKE '%## Estimate%' RETURNING number, typeof(description), substr(description,-520);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #409 Product Requirements Document lane (session 52b75938)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #409 Idea lane entry above.
```sql
SELECT id, lane_id, move_to_lane_id, title, description FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = description || CAST(readfile('<scratchpad>/prd-section.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND description NOT LIKE '%## Design%' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd';
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, move_to_lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #409 Design lane (session 7a9e672c)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #409 Idea lane entry above. `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`.
```sql
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id, lane_id, title FROM tickets WHERE id='<ticket>';
SELECT sql FROM sqlite_master WHERE name IN ('tickets','swim_lanes');
SELECT number, substr(images_json,1,250) FROM tickets WHERE project_path='<repo>' AND images_json LIKE '%Design%' ORDER BY number DESC LIMIT 4;
SELECT move_to_lane_id, move_on_complete, images_json, checklist_json, next_lane_rules_json, updated_at FROM tickets WHERE id='<ticket>';
SELECT next_lane_id, next_lane_rules_json FROM swim_lanes WHERE id='<design>' AND project_path='<repo>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), description=replace(description,'<design line>','<design line>' || CAST(readfile('<scratchpad>/design-section.md') AS TEXT)), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' AND images_json IS NULL RETURNING number, images_json, typeof(description), instr(description,'Design 1');
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #409 In Development lane (session e78d2708)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #409 Idea lane entry above.
```sql
-- isolated test-app copy (its own .backup and scan-path rewrite, deleted after)
SELECT created_at, updated_at FROM tickets WHERE id='<ticket>';
-- live
SELECT id, lane_id, move_to_lane_id, title FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #409 Merge Request Review lane (session 97e76c2e)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #409 Idea lane entry above.
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=409;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(tickets);
-- isolated test-app copy (its own .backup and scan-path rewrite, one scratch ticket, deleted after)
SELECT created_at, updated_at FROM tickets WHERE id='<ticket>';
-- live, before the merge
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/Phase999/pull/415', updated_at='<now>' WHERE id='<ticket>' RETURNING number, lane_id, pull_request_url;
PRAGMA integrity_check;
SELECT lane_id, agent_run_json FROM tickets WHERE id='<ticket>';
-- live, after the merge
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #434 Idea lane (session 4c405c5d)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = the main checkout path, `<ticket>` = `b310178b-a858-46ba-a71a-e6e6a9990d95`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%eval%' OR description LIKE '%bun run eval%') ORDER BY number;
SELECT number, id, lane_id, description, branch_name, worktree_path, created_at, updated_at FROM tickets WHERE project_path='<repo>' AND number=432;
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(swim_lanes);
SELECT name, agent_prompt, agent_file_path FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name, store_entry_id, synced_at, agent_runner FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND description='' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```
`bun run eval` also ran its own queries: the sync check's lane prompt read and the stray row count on the live database, the rest on throwaway databases.

## 2026-12-30 — ticket #434 Ticket Points lane (session 13052fdc)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea lane entry above.
```sql
.schema tickets
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, labels_json, substr(description, max(1,instr(lower(description),'points')-80), 300) FROM tickets WHERE project_path='<repo>' AND description LIKE '%token%' AND description LIKE '%points%' ORDER BY number DESC LIMIT 6;
SELECT lane_id, move_to_lane_id, move_on_complete, full_auto, labels_json, ready_lane_id, next_lane_rules_json, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0';
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number=432;
SELECT description FROM tickets WHERE project_path='<repo>' AND number=433;
SELECT description FROM tickets WHERE project_path='<repo>' AND number=432;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/estimate.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' AND description NOT LIKE '%## Estimate%' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #434 Product Requirements Document lane (session 5e1427fe)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea lane entry above.
```sql
SELECT id, name, length(agent_prompt), agent_file_path FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, move_to_lane_id, branch_name, worktree_path, length(description), updated_at FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number=432;
SELECT '=== '||id||char(10)||agent_prompt||char(10)||'next='||coalesce(next_lane_id,'')||' rules='||coalesce(next_lane_rules_json,'')||' full='||full_auto FROM swim_lanes WHERE project_path='<repo>' AND id IN ('idea','prd','in-development','in-pr','in-dev','in-production') ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/prd.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND description NOT LIKE '%## PRD%' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, move_to_lane_id;
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #434 In Development lane (session 7494ce08)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea lane entry above. `<ticket-432>` = `3b60a3f0-5383-44a6-b61c-54c254a84fab`.
```sql
SELECT id, name, length(agent_prompt), agent_file_path FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT '=== '||id||char(10)||agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id IN ('idea','prd','in-development','in-pr','in-dev','in-production') ORDER BY position;
SELECT id, lane_id, title, description FROM tickets WHERE project_path='<repo>' AND number=432;
.backup '<scratchpad>/db-backup.sqlite'
SELECT lane_id, move_to_lane_id, branch_name, worktree_path, pull_request_url, updated_at FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/432.md') AS TEXT), updated_at='<now>' WHERE id='<ticket-432>' AND description NOT LIKE '%## Added by #434%' RETURNING number, typeof(description), length(description);
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='https://github.com/notTag/Phase999/pull/417', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id, pull_request_url;
PRAGMA integrity_check;
```
`bun run eval` also ran its own queries: `SELECT id, name, agent_prompt, agent_file_path FROM swim_lanes WHERE project_path=?` and the stray row count on the live database, the rest on throwaway databases.

## 2026-12-30 — ticket #434 Merge Request Review lane (session b56a47f4)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea lane entry above.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=434;
SELECT id, name, agent_file_path, length(agent_prompt), instr(agent_prompt,'phase999.sqlite'), instr(agent_prompt,'{{') FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, agent_run_json, pull_request_url FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
`bun run eval` also ran its own queries: `SELECT id, name, agent_prompt, agent_file_path FROM swim_lanes WHERE project_path=?` and the stray row count on the live database, the rest on throwaway databases. `bun run test-app` backed up the live database and wrote only to its copy.

## 2026-12-30 — ticket #403 Merge Request Review lane (session 0b9867ce)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = the main checkout, `<ticket>` = `d72ae293-1b80-4177-a076-24ed1a19f8f6`.
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=403;
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.schema swim_lanes
.schema tickets
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%reconnect%' OR title LIKE '%queue%' OR title LIKE '%browser%' OR title LIKE '%in memory%' OR number IN (381,435,436));
SELECT pull_request_url FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%Auto Run%' OR title LIKE '%launching%' OR title LIKE '%busy%');
.backup '<scratchpad>/db-backup.sqlite'
-- bug pattern ticket, through `bun run pt ticket create`
INSERT INTO tickets (...) lane 'backlog';
PRAGMA integrity_check;
-- isolated test-app copy (its own .backup and scan-path rewrite, deleted after)
SELECT path FROM projects WHERE path='<scratch>/projects/test-board';
INSERT OR IGNORE INTO swim_lanes (id, project_path, name, agent_prompt, agent_file_path, position) VALUES ('t403-lane', ...);
UPDATE swim_lanes SET agent_runner='script', orchestrator_runner='none', agent_script_path='<scratch>/hold.sh', auto_run_worktrees=0, auto_run_terminal_id='ghostty' WHERE id='t403-lane';
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at) VALUES (...); -- 8 test tickets
SELECT number, agent_run_json, description FROM tickets WHERE project_path='<scratch>/projects/test-board';
-- live, before and after the merge
SELECT lane_id, agent_run_json FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #435 Idea lane (session 20dcea83)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `7c15c89f-88e1-461f-9fd0-c1696de1f18d`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id,number,lane_id,title FROM tickets WHERE project_path='<repo>' AND number=403;
SELECT description, branch_name FROM tickets WHERE id='d72ae293-1b80-4177-a076-24ed1a19f8f6';
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #435 Ticket Points lane (session 089bbc65)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `7c15c89f-88e1-461f-9fd0-c1696de1f18d`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, branch_name, pull_request_state, description FROM tickets WHERE project_path='<repo>' AND number=403;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #435 Product Requirements Document lane (session 85c1286e)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `7c15c89f-88e1-461f-9fd0-c1696de1f18d`.
```sql
SELECT id, number, lane_id, move_to_lane_id, title, length(description) AS description_length, updated_at FROM tickets WHERE project_path='<repo>' AND number IN (403, 435);
SELECT description FROM tickets WHERE id='d72ae293-1b80-4177-a076-24ed1a19f8f6';
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/prd-section.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, typeof(description), length(description);
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd';
PRAGMA integrity_check;
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #435 Design lane (session a5b6d49c)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `7c15c89f-88e1-461f-9fd0-c1696de1f18d`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`.
```sql
SELECT lane_id, updated_at, move_to_lane_id, images_json, length(description) FROM tickets WHERE id='<ticket>';
SELECT id, name, position, next_lane_id, next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, substr(images_json,1,300) FROM tickets WHERE project_path='<repo>' AND images_json LIKE '%Design%' ORDER BY number DESC LIMIT 3;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), description=description || CAST(readfile('<scratchpad>/design.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' AND updated_at='<last read>' RETURNING number, images_json, typeof(description), length(description);
PRAGMA integrity_check;
-- last step of the lane
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #435 In Development lane (session 591adf1e)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #435 Idea lane entry above.
```sql
SELECT lane_id, move_to_lane_id, pull_request_url, branch_name, worktree_path FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr-url>', pull_request_state='open', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id, pull_request_url;
PRAGMA integrity_check;
```
`bun run test-app --ticket 435` also backed up the live database and wrote only to its copy (deleted after). The other app checks used an empty throwaway database.

## 2026-12-30 — ticket #435 Merge Request Review lane (session fa7f275d)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #435 Idea lane entry above.
```sql
SELECT id, lane_id, number, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=435;
-- just before the merge
SELECT lane_id, agent_run_json, pull_request_url FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
-- after the merge
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, pull_request_state='merged', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
`bun run test-app --ticket 435` ran twice. Each run backed up the live database and wrote only to its copy (deleted after).

## 2026-12-30 — ticket #433 Idea lane (session 674bb32b)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `3c95918e-b00d-4ecf-acfb-2a5d31bd2412`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%metric%' OR title LIKE '%settings modal%');
SELECT number, description FROM tickets WHERE project_path='<repo>' AND number IN (27,77,176);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND description='' RETURNING number, typeof(description), length(description), branch_name, worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #438 Idea lane (session 0cb50b62)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `00eb6318-8f3f-4103-ab45-2d3f59f40dd5`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%point%' OR title LIKE '%estimat%' OR description LIKE '%story point%');
SELECT description FROM tickets WHERE project_path='<repo>' AND number=435;
SELECT number, substr(description, instr(description,'Points:'), 60) FROM tickets WHERE project_path='<repo>' AND description LIKE '%Points:%' ORDER BY number DESC LIMIT 25;
SELECT sql FROM sqlite_master WHERE name='swim_lanes';
SELECT * FROM swim_lanes WHERE id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t438-description.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND description='' RETURNING number, lane_id, typeof(description), length(description), branch_name, worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #433 Ticket Points lane (session f0ee1976)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `3c95918e-b00d-4ecf-acfb-2a5d31bd2412`.
```sql
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id, lane_id, number, title FROM tickets WHERE id='<ticket>';
SELECT name, type FROM pragma_table_info('tickets');
SELECT number, lane_id, labels_json, substr(description, max(1, instr(lower(description),'fibo')-60), 260) AS around_points FROM tickets WHERE project_path='<repo>' AND (description LIKE '%fibo%' OR description LIKE '%points%' OR labels_json LIKE '%point%') ORDER BY number DESC LIMIT 8;
SELECT labels_json FROM tickets WHERE id='<ticket>';
SELECT number, substr(description, max(1, instr(lower(description),'tokens')-200), 420) || char(10) || '-----' FROM tickets WHERE project_path='<repo>' AND description LIKE '%tokens%' AND (description LIKE '%estimate%' OR description LIKE '%points%') ORDER BY number DESC LIMIT 5;
SELECT substr(description, instr(description,'## Estimate')) FROM tickets WHERE project_path='<repo>' AND number=409;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/estimate.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND description NOT LIKE '%## Estimate%' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #433 Product Requirements Document lane (session e04f239c)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `3c95918e-b00d-4ecf-acfb-2a5d31bd2412`.
```sql
SELECT lane_id, move_to_lane_id, length(description), updated_at FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(tickets);
SELECT branch_name, worktree_path, next_lane_rules_json, move_on_complete FROM tickets WHERE id='<ticket>';
SELECT number, substr(description, instr(description,'## Design'), 300) FROM tickets WHERE project_path='<repo>' AND description LIKE '%## Design%' ORDER BY number DESC LIMIT 3;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/add.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND description NOT LIKE '%## PRD%' RETURNING number, typeof(description), length(description);
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd';
PRAGMA integrity_check;
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #433 Design lane (session 7af4f4ba)
Same database, `<repo>` and `<ticket>` as the section above. `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. No app queries changed.
```sql
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, move_to_lane_id, next_lane_rules_json, move_on_complete FROM tickets WHERE id='<ticket>';
SELECT name FROM pragma_table_info('tickets');
SELECT name FROM sqlite_master WHERE type='table';
SELECT number, images_json, substr(description, instr(description,'## Design'), 1800) FROM tickets WHERE project_path='<repo>' AND number IN (397,392);
SELECT images_json, full_auto, labels_json FROM tickets WHERE number=433 AND id='<ticket>';
SELECT id, next_lane_id, next_lane_rules_json FROM swim_lanes WHERE id='<design>' AND project_path='<repo>';
SELECT lane_id, move_to_lane_id, images_json, move_rules, next_lane_rules_json FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/append.md') AS TEXT), images_json=json_array('<attachments>/<ticket>/<uuid>/Design 1.png'), updated_at='<now>' WHERE id='<ticket>' AND description NOT LIKE '%# Design lane notes%' AND (images_json IS NULL OR images_json IN ('','[]')) RETURNING number, typeof(description), length(description), images_json;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #433 In Development lane (session 957653a4)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `3c95918e-b00d-4ecf-acfb-2a5d31bd2412`.
```sql
SELECT lane_id, move_to_lane_id, pull_request_url, branch_name FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr-url>', pull_request_state='open', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id, pull_request_url;
PRAGMA integrity_check;
```
The app checks ran on empty throwaway databases (deleted after), where only the scan folder was set:
```sql
DELETE FROM user_paths WHERE kind = 'scan';
INSERT INTO user_paths (user_id, kind, path) SELECT id, 'scan', '<scratch>/projects' FROM users;
```

## 2026-12-30 — ticket #433 Merge Request Review lane (session a0b472d4)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `3c95918e-b00d-4ecf-acfb-2a5d31bd2412`.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=433;
SELECT lane_id, pull_request_url, json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, pull_request_state='merged', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
`bun run test-app --ticket 433` ran once. It backed up the live database and wrote only to its copy (deleted after).

## 2026-12-30 — ticket #410 Idea lane (session 7a76cc10)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `f32b2f7c-57ec-4ebc-960c-d8240df94565`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%tab%' OR description LIKE '%go to tab%') ORDER BY number;
SELECT number, description FROM tickets WHERE project_path='<repo>' AND number IN (378,387);
SELECT number, labels_json FROM tickets WHERE project_path='<repo>' AND number IN (273,314,326,378,385);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t410-description.md') AS TEXT), labels_json='["ui","feature","agents"]', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #410 Ticket Points lane (session bcbfd55b)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #410 Idea lane entry above.
```sql
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM pragma_table_info('tickets');
SELECT * FROM tickets WHERE id='<ticket>';
SELECT * FROM swim_lanes WHERE project_path='<repo>' AND id IN ('8e949f73-f138-4fe9-a3a2-586eec8bc9e0','prd');
SELECT number,lane_id,labels_json,substr(description,max(1,instr(lower(description),'story point')-150),400) FROM tickets WHERE project_path='<repo>' AND (description LIKE '%story point%' OR description LIKE '%fibonacci%' OR description LIKE '%Points:%' OR description LIKE '%## Estimate%' OR labels_json LIKE '%point%') ORDER BY updated_at DESC LIMIT 6;
SELECT number, lane_id, description FROM tickets WHERE project_path='<repo>' AND number=409;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/estimate.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' AND description NOT LIKE '%## Estimate%' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #410 Product Requirements Document lane (session deb684b3)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #410 Idea lane entry above.
```sql
.schema tickets
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id,lane_id,move_to_lane_id,length(description),updated_at FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/prd-append.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND description NOT LIKE '%# PRD — Ticket #410%' RETURNING number, typeof(description), length(description), branch_name, worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd';
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #410 Design lane (session 26981ac1)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #410 Idea lane entry above, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. Design 1 is a screenshot of `Design/t410-go-to-tab-check.html`. No app queries changed.
```sql
SELECT id,lane_id,move_to_lane_id,length(description),substr(images_json,1,300),updated_at FROM tickets WHERE id='<ticket>';
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,images_json FROM tickets WHERE images_json LIKE '%Design%' ORDER BY updated_at DESC LIMIT 2;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/design.md') AS TEXT), images_json=json_insert(COALESCE(NULLIF(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' AND instr(description,'# Design — Ticket #410')=0 RETURNING number, lane_id, typeof(description), length(description), images_json;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #410 In Development lane (session 95a68b7c)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #410 Idea lane entry above.
```sql
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,pull_request_url,pull_request_state FROM tickets WHERE pull_request_url IS NOT NULL ORDER BY updated_at DESC LIMIT 3;
SELECT lane_id,move_to_lane_id,pull_request_url,worktree_path,branch_name FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr-url>', pull_request_state='open', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id, pull_request_url;
PRAGMA integrity_check;
```
`bun run test-app --ticket 410` backed up the live database and wrote only to its copy (deleted after). On the copy:
```sql
.schema tickets
.schema projects
.tables
SELECT path,name FROM projects WHERE path LIKE '%test-board%';
SELECT path FROM projects WHERE name='test-board';
SELECT DISTINCT source,status FROM projects;
SELECT project_path,count(*) FROM swim_lanes WHERE project_path LIKE '%test-board%';
SELECT count(*) FROM swim_lanes WHERE project_path LIKE '%test-board';
SELECT id,name FROM swim_lanes WHERE project_path LIKE '%test-board';
SELECT project_path,count(*) FROM swim_lanes GROUP BY 1;
SELECT agent_run_json FROM tickets WHERE number=410 AND project_path LIKE '%electron-app';
SELECT agent_run_json FROM tickets WHERE id='<ticket>';
SELECT id,project_path,lane_id,number FROM tickets WHERE id LIKE 't410-%';
SELECT id,lane_id FROM tickets WHERE id LIKE 't410-%';
SELECT number,lane_id FROM tickets WHERE id LIKE 't410-%';
SELECT id,lane_id FROM tickets WHERE lane_id='unassigned' LIMIT 3;
SELECT max(number) FROM tickets WHERE project_path='<test-project>';
SELECT w.project_path,w.name,w.locked,(SELECT count(*) FROM tickets t WHERE t.project_path=w.project_path),substr(w.lanes_json,1,150) FROM workflows w ORDER BY 4 LIMIT 8;
PRAGMA foreign_keys;
PRAGMA table_info(swim_lanes);
PRAGMA table_info(workflows);
INSERT INTO projects(path,name,status,priority,notes,source,has_git,has_package_json,has_readme,last_scanned_at) VALUES('<test-board>','test-board','active','high','','first-party',1,1,1,'<now>');
INSERT INTO tickets(id,project_path,lane_id,number,title,description,created_at,agent_run_json) VALUES('t410-<n>','<test-board>','unassigned',<n>,'#410 test: <title>','','<now>','<run>');
INSERT INTO swim_lanes(agent_prompt,agent_file_path,id,project_path,name,position) VALUES('','','idea','<test-board>','Idea',0);
UPDATE tickets SET lane_id='idea' WHERE id LIKE 't410-%';
UPDATE tickets SET project_path='<test-project>', number=number+900, lane_id=(SELECT id FROM swim_lanes WHERE project_path='<test-project>' ORDER BY position LIMIT 1) WHERE id LIKE 't410-%';
```

## 2026-12-30 — ticket #410 Merge Request Review lane (session 516d054a)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #410 Idea lane entry above.
```sql
SELECT agent_run_json, lane_id FROM tickets WHERE project_path='<repo>' AND number=410;
SELECT id,lane_id,move_to_lane_id,pull_request_url,pull_request_state FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, pull_request_state='merged', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
`bun run test-app --ticket 410` ran twice. Each run backed up the live database and wrote only to its copy (deleted after). On the copy:
```sql
SELECT path,name,status FROM projects WHERE name='test-board';
SELECT number,lane_id,agent_run_json FROM tickets WHERE number IN (410,411,433) AND project_path LIKE '%Phase999/electron-app';
SELECT id,name FROM swim_lanes WHERE project_path='<test-project>' ORDER BY position LIMIT 3;
SELECT count(*) FROM tickets WHERE project_path='<test-project>';
SELECT s.project_path, count(DISTINCT s.id), (SELECT count(*) FROM tickets t WHERE t.project_path=s.project_path) c FROM swim_lanes s GROUP BY 1 ORDER BY c LIMIT 8;
SELECT count(*) FROM tickets WHERE id LIKE 't410-%';
SELECT id,lane_id,number,project_path FROM tickets WHERE id LIKE 't410-%';
INSERT INTO tickets(id,project_path,lane_id,number,title,description,created_at,agent_run_json) SELECT 't410-<n>','<test-project>',id,<n>,'#410 test: <title>','','<now>','<run>' FROM swim_lanes WHERE project_path='<test-project>' ORDER BY position LIMIT 1;
UPDATE tickets SET project_path='<test-project>', lane_id=(SELECT id FROM swim_lanes WHERE project_path='<test-project>' ORDER BY position LIMIT 1) WHERE id LIKE 't410-%';
UPDATE tickets SET agent_run_json=json_remove(agent_run_json,'$.launchedAt') WHERE id='t410-<n>';
```

## 2026-12-30 — ticket #411 Idea lane (session f03b3ce2)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` is the main checkout path, `<ticket>` is `02ed8f3d-472c-4b17-a0cc-95cc696d66c9`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%resiz%' OR title LIKE '%stack%' OR title LIKE '%vertical%' OR title LIKE '%lane height%' OR title LIKE '%lane width%');
SELECT number, description FROM tickets WHERE project_path='<repo>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' AND length(description)>200 ORDER BY updated_at DESC LIMIT 1;
SELECT number, lane_id, description FROM tickets WHERE project_path='<repo>' AND length(description) BETWEEN 600 AND 3500 ORDER BY number DESC LIMIT 2;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND coalesce(description,'')='' RETURNING number, typeof(description), length(description), branch_name, worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #411 Ticket Points lane (session dc41d4ad)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea entry for #411 above, `<points>` is `8e949f73-f138-4fe9-a3a2-586eec8bc9e0`.
```sql
PRAGMA table_info(tickets);
SELECT position,id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number,lane_id,labels_json,substr(description,-350) FROM tickets WHERE project_path='<repo>' AND (labels_json LIKE '%point%' OR description LIKE '%token%') ORDER BY number DESC LIMIT 6;
SELECT number,lane_id,substr(description,max(1,instr(lower(description),'fibo')-200),600) FROM tickets WHERE project_path='<repo>' AND lower(description) LIKE '%fibo%' ORDER BY number DESC LIMIT 4;
SELECT number,lane_id,substr(description,instr(description,'## Estimate'),500) FROM tickets WHERE project_path='<repo>' AND description LIKE '%## Estimate%' ORDER BY number DESC LIMIT 4;
SELECT name FROM sqlite_master WHERE type='table';
SELECT * FROM swim_lanes WHERE project_path='<repo>' AND id='<points>';
SELECT number,lane_id,substr(description,max(1,instr(lower(description),'points')-150),450) FROM tickets WHERE project_path='<repo>' AND (description LIKE '%points:%' OR description LIKE '%## Points%' OR description LIKE '%story point%') ORDER BY number DESC LIMIT 4;
SELECT t.number, v.* FROM ticket_lane_visits v JOIN tickets t ON t.id=v.ticket_id WHERE t.project_path='<repo>' ORDER BY v.rowid DESC LIMIT 12;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/estimate.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<points>' AND description NOT LIKE '%## Estimate%' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='<points>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #411 Product Requirements Document lane (session a8024ff5)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea entry for #411 above, `<design>` is `85cbe823-60ff-4ab2-9268-6e025800da00`.
```sql
SELECT id, lane_id, move_to_lane_id, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/prd.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND description NOT LIKE '%## Design%' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET move_to_lane_id='<design>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, move_to_lane_id;
UPDATE tickets SET lane_id='<design>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #411 Design lane (session 45fd98d9)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea entry for #411 above, `<design>` is `85cbe823-60ff-4ab2-9268-6e025800da00`. No app queries changed. Ticket writes go through `bun run pt`.
```sql
SELECT position,id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id,move_to_lane_id,updated_at,length(description) FROM tickets WHERE id='<ticket>';
SELECT number, substr(images_json,1,250), length(images_json) FROM tickets WHERE project_path='<repo>' AND images_json LIKE '%Design%' ORDER BY number DESC LIMIT 5;
SELECT * FROM swim_lanes WHERE project_path='<repo>' AND id='<design>';
SELECT images_json, next_lane_rules_json, move_rules FROM tickets WHERE id='<ticket>';
SELECT id,number FROM tickets WHERE project_path='<repo>' AND number IN (396,397);
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
SELECT images_json, length(description), typeof(description), lane_id FROM tickets WHERE id='<ticket>';
SELECT next_lane_id FROM swim_lanes WHERE project_path='<repo>' AND id='<design>';
```
```
pt ticket update 411 --images-file <scratchpad>/images.json --append-description-file <scratchpad>/design-section.md
pt ticket move 411 --to in-development --from <design>
pt ticket get 411 --fields laneId
```

## 2026-12-30 — ticket #411 In Development lane (session 86515c05)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea entry for #411 above. No app queries changed: `laneHeightWeights` is saved inside the existing board preferences. Ticket writes go through `bun run pt`.
```
.backup '<scratchpad>/db-backup.sqlite'
pt ticket pr 411 --url <pr-url> --state open
pt ticket move 411 --to in-pr --from in-development
pt ticket get 411 --fields laneId,pullRequestUrl
PRAGMA integrity_check;
```
`bun run test-app --ticket 411` backed up the live database and wrote only to its copy (deleted after):
```sql
SELECT id, position, stacks_below_previous FROM swim_lanes WHERE project_path='<test-board>' ORDER BY position;
SELECT name FROM sqlite_master WHERE sql LIKE '%laneWidths%' OR name LIKE '%pref%';
SELECT name FROM sqlite_master WHERE type='table';
SELECT count(*) FROM tickets WHERE project_path='<test-board>';
SELECT path FROM projects WHERE path='<test-board>';
INSERT INTO tickets (id,project_path,lane_id,number,title,description,created_at) VALUES ('t411-<n>','<test-board>','<lane>',<n>,'t411 card <n>','','<now>');
DELETE FROM tickets WHERE id LIKE 't411-%';
SELECT * FROM user_settings;
SELECT group_concat(number||':'||lane_id) FROM tickets WHERE id LIKE 't411-%';
```

## 2026-12-30 — ticket #411 Merge Request Review lane (session bd4eac6e)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea entry for #411 above. No app queries changed. Ticket writes go through `bun run pt`.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=411;
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title, substr(description,1,1200) FROM tickets WHERE project_path='<repo>' AND number=377;
.backup '<scratchpad>/db-backup.sqlite'
SELECT agent_run_json FROM tickets WHERE project_path='<repo>' AND number=411;
PRAGMA integrity_check;
```
```
pt ticket pr 411 --url <pr-url> --state merged
pt ticket move 411 --to in-dev --from in-pr
pt ticket get 411 --fields laneId,pullRequestUrl,pullRequestState
```
`bun run test-app --ticket 411` backed up the live database and wrote only to its copy (deleted after):
```sql
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT id, position, stacks_below_previous FROM swim_lanes WHERE project_path='<test-board>' ORDER BY position;
UPDATE swim_lanes SET stacks_below_previous=1 WHERE project_path='<test-board>' AND id IN ('in-pr','in-dev','in-production');
PRAGMA table_info(swim_lanes);
INSERT INTO swim_lanes (<required columns>) VALUES (<lane>);
INSERT INTO tickets (id,project_path,lane_id,number,title,description,created_at) VALUES ('t411-<n>','<test-board>','<lane>',<n>,'t411 card <n>','','<now>');
DELETE FROM tickets WHERE id LIKE 't411-%';
SELECT count(*) FROM tickets WHERE id LIKE 't411-%';
SELECT group_concat(number||':'||lane_id) FROM tickets WHERE id LIKE 't411-%';
```

## 2026-12-30 — ticket #401 Idea lane (session cc08dd4d)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` is the main checkout path, `<ticket>` is `2004fdd2-0ad1-46e6-afba-ffad35f255f2`.
```sql
PRAGMA table_info(tickets);
SELECT id,lane_id,branch_name,worktree_path,labels_json,checklist_json,description,updated_at FROM tickets WHERE id='<ticket>';
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(swim_lanes);
SELECT name, agent_file_path, orchestrator_file_path FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND number<>401 AND (title LIKE '%prompt folder%' OR title LIKE '%dirty%' OR title LIKE '%prompt file%' OR description LIKE '%ensure-markdown%' OR description LIKE '%ensureDefaultLaneMarkdown%') ORDER BY number;
SELECT lane_id, updated_at, description FROM tickets WHERE project_path='<repo>' AND number=424;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, typeof(description), length(description), branch_name, worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #401 Ticket Points lane (session da9ccd4d)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea lane entry above.
```sql
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(tickets);
SELECT number, lane_id, labels_json, substr(description,1,500) FROM tickets WHERE project_path='<repo>' AND description LIKE '%token%' AND description LIKE '%points%' ORDER BY number DESC LIMIT 5;
SELECT lane_id, updated_at, labels_json, checklist_json FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, substr(description, max(1,instr(lower(description),'fibo')-200),500) FROM tickets WHERE project_path='<repo>' AND (description LIKE '%fibo%' OR description LIKE '%Points:%') ORDER BY updated_at DESC LIMIT 6;
SELECT move_to_lane_id, move_on_complete, move_rules, ready_lane_id, next_lane_rules_json, hold_lane_id, full_auto, waits_for_json FROM tickets WHERE id='<ticket>';
SELECT * FROM swim_lanes WHERE project_path='<repo>' AND id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0';
SELECT number, lane_id, substr(description, instr(description,'## Estimate'), 700) FROM tickets WHERE project_path='<repo>' AND description LIKE '%## Estimate%' ORDER BY updated_at DESC LIMIT 4;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #401 Product Requirements Document lane (session 5551a01b)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea lane entry above.
```sql
SELECT sql FROM sqlite_master WHERE name='tickets';
SELECT id, lane_id, move_to_lane_id, number, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT description FROM tickets WHERE id='<ticket>';
SELECT branch_name, worktree_path, next_lane_rules_json, move_on_complete, waits_for_json, hold_lane_id FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/prd-section.md') AS TEXT), move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, typeof(description), length(description), move_to_lane_id;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #401 In Development lane (session 16f9f88d)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea lane entry above.
```sql
SELECT id, lane_id, move_to_lane_id, number, title FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets') WHERE name LIKE '%pr%' OR name LIKE '%status%' OR name LIKE '%branch%' OR name LIKE '%checklist%';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #401 Merge Request Review lane (session b47c09c0)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea lane entry above.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE id='<ticket>';
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
.backup '<scratchpad>/db-backup.sqlite'
SELECT 'before', pull_request_url, pull_request_state FROM tickets WHERE id='<ticket>';
UPDATE tickets SET pull_request_url='https://github.com/notTag/Phase999/pull/416', updated_at='<now>' WHERE id='<ticket>' RETURNING number, lane_id, pull_request_url;
PRAGMA integrity_check;
-- after the running-app check (`bun run test-app` makes and scans its own copy)
SELECT lane_id, agent_run_json FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #436 Idea lane (session 85118eb5)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `d2d9f5c1-b5b0-4775-81f7-fb553ed70631`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title, branch_name, worktree_path, pull_request_url, closed_at, description FROM tickets WHERE project_path='<repo>' AND number=403;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number IN (381,389,392,403,435,436);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #436 Ticket Points lane (session f700e22e)
Live database, `<repo>` and `<ticket>` as in the Idea entry above.
```sql
PRAGMA table_info(tickets);
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, labels_json, checklist_json, full_auto, move_to_lane_id, move_on_complete, move_rules, next_lane_rules_json, waits_for_json, hold_lane_id, updated_at, length(description) FROM tickets WHERE project_path='<repo>' AND number=436;
SELECT number, lane_id, title, labels_json, description FROM tickets WHERE project_path='<repo>' AND number=403;
SELECT number, lane_id, title, labels_json FROM tickets WHERE project_path='<repo>' AND number IN (389,392,435);
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=rtrim(CAST(readfile('<scratchpad>/desc.md') AS TEXT), char(10)), updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #436 PRD lane (session accb0f3b)
Live database, `<repo>` and `<ticket>` as in the Idea entry above. `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`.
```sql
SELECT number, lane_id, title, move_to_lane_id, length(description), updated_at FROM tickets WHERE project_path='<repo>' AND number IN (403,435,436,389,392);
SELECT description FROM tickets WHERE project_path='<repo>' AND number=403;
SELECT number, lane_id, updated_at, instr(description, 'no tab') FROM tickets WHERE project_path='<repo>' AND number IN (403,435,436);
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=rtrim(CAST(readfile('<scratchpad>/desc.md') AS TEXT), char(10)), move_to_lane_id='<design>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, typeof(description), length(description), move_to_lane_id, branch_name, worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='<design>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #436 Design lane (session aa625bd4)
Live database, `<repo>` and `<ticket>` as in the Idea entry above. `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`. Ticket writes go through `bun run pt`.
```sql
SELECT id, number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number IN (403,435,436);
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(tickets);
SELECT number, pull_request_url, pull_request_state, branch_name, substr(images_json,1,600) FROM tickets WHERE project_path='<repo>' AND number IN (403,435,436);
SELECT lane_id, move_to_lane_id, full_auto, images_json, next_lane_rules_json, length(description), updated_at FROM tickets WHERE id='<ticket>';
SELECT next_lane_id, next_lane_rules_json, full_auto FROM swim_lanes WHERE project_path='<repo>' AND id='<design>';
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
SELECT lane_id, move_to_lane_id, images_json, length(description) FROM tickets WHERE id='<ticket>';
```
```
pt ticket update 436 --append-description-file <scratchpad>/design.md --images-file <scratchpad>/images.json
pt ticket move 436 --to in-development --from <design>
```

## 2026-12-30 — ticket #436 In Development lane (session 57113b46)
Isolated test app, on a backup copy of the live database. `<board>` = the throwaway `test-board` path. The app and its test agents ran their usual board reads and writes on that copy.
```sql
SELECT path, name FROM projects WHERE path LIKE '%test-board%';
SELECT count(*) FROM swim_lanes WHERE project_path LIKE '%test-board%';
PRAGMA table_info(projects);
PRAGMA table_info(swim_lanes);
SELECT number, id, lane_id, json_extract(agent_run_json, '$.laneId'), json_extract(agent_run_json, '$.status'), json_extract(agent_run_json, '$.startedAt') FROM tickets WHERE project_path='<board>' AND ((lane_id='<lane>' AND json_extract(agent_run_json, '$.laneId')='<lane>') OR number IN (1,2,3,4,5,6,7,8));
```
Live database, `<repo>` and `<ticket>` as in the Idea entry above. Ticket writes go through `bun run pt`.
```sql
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
SELECT lane_id, pull_request_url, pull_request_state FROM tickets WHERE id='<ticket>';
```
```
pt ticket pr 436 --url <pull request url> --state open
pt ticket move 436 --to in-pr --from in-development
```

## 2026-12-30 — ticket #436 Merge Request Review lane (session 2773c42b)
Live database, `<repo>` and `<ticket>` as in the Idea entry for #436 above. No app queries changed. Ticket writes go through `bun run pt`.
```sql
SELECT id, lane_id, title, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=436;
SELECT pull_request_url, pull_request_state FROM tickets WHERE project_path='<repo>' AND number=436;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%ticket:run-agent%' OR title LIKE '%browser build%' OR title LIKE '%open request%');
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
```
pt ticket create --title 'Browser build: headless runs should not keep a request open until they end' --lane unassigned --description-file <scratchpad>/desc.md
pt ticket pr 436 --url <pull request url> --state merged
pt ticket move 436 --to in-dev --from in-pr
```
Isolated test app, on a backup copy of the live database. `<board>` = the throwaway `test-board` path. Tickets were made with `pt ticket create`.
```sql
SELECT path, name FROM projects WHERE path LIKE '%test-board%';
SELECT id, name, agent_runner FROM swim_lanes WHERE project_path='<board>';
SELECT number, lane_id FROM tickets WHERE project_path='<board>';
UPDATE swim_lanes SET agent_runner='script', orchestrator_runner='none', agent_script_path='<scratch>/lane.sh', auto_run_worktrees=1 WHERE project_path='<board>' AND id='in-pr';
UPDATE swim_lanes SET agent_prompt='<test prompt>', orchestrator_runner='none', auto_run_worktrees=1 WHERE project_path='<board>' AND id='in-development';
SELECT number, lane_id, json_extract(agent_run_json,'$.status'), json_extract(agent_run_json,'$.startedAt'), json_extract(agent_run_json,'$.at'), substr(json_extract(agent_run_json,'$.output'),1,60) FROM tickets WHERE project_path='<board>' ORDER BY number;
```

## 2026-12-30 — ticket #418 Idea lane (session 452a3161)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `1c465b6e-ccf9-4098-abee-3a2ed1d3980a`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, title, substr(description,1,1800) FROM tickets WHERE project_path='<repo>' AND number IN (345,380,389,403);
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, version, closed_at, pull_request_state, description FROM tickets WHERE project_path='<repo>' AND number=389;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%orchestrator%' OR title LIKE '%Auto Run%' OR title LIKE '%launch%') ORDER BY number;
SELECT name, sql FROM sqlite_master WHERE type='table' AND name IN ('swim_lanes','tickets');
SELECT description FROM tickets WHERE project_path='<repo>' AND number=381;
SELECT id, name, json_extract(auto_run_json,'$.fullAuto'), agent_runner, orchestrator_runner FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA user_version;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, typeof(description), length(description);
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #418 Ticket Points lane (session 77fe16cb)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = the main checkout, `<ticket>` = `1c465b6e-ccf9-4098-abee-3a2ed1d3980a`, `<points>` = `8e949f73-f138-4fe9-a3a2-586eec8bc9e0`.
```sql
PRAGMA table_info(tickets);
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,lane_id,labels_json,full_auto,move_to_lane_id,waits_for_json,substr(description,…) FROM tickets WHERE project_path='<repo>' AND lower(description) LIKE '%fibonacci%' ORDER BY number DESC LIMIT 4;
SELECT number,lane_id,labels_json,title FROM tickets WHERE project_path='<repo>' AND number>=376 ORDER BY number;
SELECT lane_id,version,length(description),labels_json,full_auto,move_to_lane_id,move_on_complete,waits_for_json,next_lane_rules_json FROM tickets WHERE id='<ticket>';
SELECT number,lane_id,length(description),substr(description,…) FROM tickets WHERE project_path='<repo>' AND lower(description) LIKE '%token%' AND lower(description) LIKE '%points%' ORDER BY number DESC LIMIT 5;
SELECT number,substr(description,instr(description,'## Estimate'),1700) FROM tickets WHERE project_path='<repo>' AND number IN (392,389,403,339,401,410) AND instr(description,'## Estimate')>0;
SELECT id,project_path,lane_id,number,created_at,updated_at,branch_name,worktree_path,full_auto,model,machine,waits_for_json,hold_lane_id,next_lane_rules_json,substr(description,1,500) FROM tickets WHERE number IN (435,436) AND project_path LIKE '%electron-app';
SELECT name,type FROM sqlite_master WHERE tbl_name='tickets';
.backup '<scratchpad>/db-backup.sqlite'
SELECT number,lane_id,title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%request%' OR title LIKE '%orchestrator prompt%' OR title LIKE '%start%agent%') ORDER BY number;
SELECT id,json_extract(auto_run_json,'$.fullAuto'),agent_runner,orchestrator_runner FROM swim_lanes WHERE project_path='<repo>' AND id='idea';
SELECT description FROM tickets WHERE id='<ticket>';
BEGIN IMMEDIATE;
INSERT INTO tickets (id,project_path,lane_id,number,title,description,created_at,full_auto) SELECT '<uuid-a>','<repo>','unassigned',MAX(number)+1,'Store an agent start request and its refusal on a ticket',CAST(readfile('<scratchpad>/store.md') AS TEXT),'<now>',1 FROM tickets WHERE project_path='<repo>';  -- #441
INSERT INTO tickets (id,project_path,lane_id,number,title,description,created_at,full_auto,waits_for_json) SELECT '<uuid-b>','<repo>','unassigned',MAX(number)+1,'Tell orchestrators how to request an agent start',CAST(readfile('<scratchpad>/prompt.md') AS TEXT),'<now>',1,'[418]' FROM tickets WHERE project_path='<repo>';  -- #442
UPDATE tickets SET description=description||CAST(readfile('<scratchpad>/estimate.md') AS TEXT), waits_for_json=(SELECT '['||number||']' FROM tickets WHERE id='<uuid-a>'), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<points>';
UPDATE tickets SET description=replace(replace(description,'{{STORE}}',(SELECT number FROM tickets WHERE id='<uuid-a>')),'{{PROMPT}}',(SELECT number FROM tickets WHERE id='<uuid-b>')) WHERE id IN ('<uuid-a>','<uuid-b>','<ticket>');
COMMIT;
SELECT number,lane_id,full_auto,waits_for_json,typeof(description),length(description),instr(description,'{{') FROM tickets WHERE id IN ('<uuid-a>','<uuid-b>','<ticket>');
PRAGMA integrity_check;
UPDATE tickets SET lane_id='idea', updated_at='<now>' WHERE project_path='<repo>' AND number IN (441,442) AND lane_id='unassigned' RETURNING number,lane_id;
PRAGMA integrity_check;
SELECT number,lane_id,waits_for_json,branch_name,json_extract(agent_run_json,'$.status'),json_extract(agent_run_json,'$.tabTitle') FROM tickets WHERE project_path='<repo>' AND number IN (418,441,442);
```

## 2026-12-30 — ticket #418 Product Requirements Document lane (session a5b1099e)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = the main checkout, `<ticket>` = `1c465b6e-ccf9-4098-abee-3a2ed1d3980a`.
```sql
SELECT number, lane_id, title, length(description), updated_at, description FROM tickets WHERE project_path='<repo>' AND number IN (441,442);
SELECT lane_id, version, length(description), updated_at, waits_for_json, move_to_lane_id, branch_name, worktree_path FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND updated_at='<last read>' RETURNING number, lane_id, move_to_lane_id, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
```

## 2026-12-30 — ticket #438 Ticket Points lane (session d1dd7375)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #438 Idea lane entry above, `<points>` = `8e949f73-f138-4fe9-a3a2-586eec8bc9e0`.
```sql
SELECT id, lane_id, title, length(description), updated_at FROM tickets WHERE project_path='<repo>' AND number=438;
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title, substr(description, max(instr(description,'Points:')-60,1), 400) FROM tickets WHERE project_path='<repo>' AND description LIKE '%Points:%' ORDER BY number DESC LIMIT 5;
SELECT * FROM swim_lanes WHERE id='<points>';
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%story point%' OR description LIKE '%story point%' OR description LIKE '%#438%');
SELECT number, lane_id, substr(description, instr(description,'## Estimate'), 700) FROM tickets WHERE project_path='<repo>' AND number IN (435,425,441);
SELECT name FROM pragma_table_info('swim_lanes');
SELECT next_lane_id, next_lane_rules_json, agent_sets_version, full_auto, closes_ticket FROM swim_lanes WHERE id='<points>' AND project_path='<repo>';
SELECT lane_id, move_on_complete, move_to_lane_id, full_auto, hold_lane_id, waits_for_json, next_lane_rules_json FROM tickets WHERE id='<ticket>';
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<points>' AND length(description)=2947 RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='<points>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #438 Product Requirements Document lane (session 47bef5e4)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #438 Idea lane entry above, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`.
```sql
SELECT id, lane_id, move_to_lane_id, number, title, length(description) AS description_length, updated_at FROM tickets WHERE id='<ticket>';
SELECT description FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t438-description.md') AS TEXT), branch_name='t438-add-a-story', worktree_path='<repo>/.worktrees/t438', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND length(description)=3692 RETURNING number, lane_id, typeof(description), length(description), branch_name, worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET move_to_lane_id='<design>', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, move_to_lane_id;
UPDATE tickets SET lane_id='<design>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #438 Design lane (session c6aaacd5)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #438 Idea lane entry above, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`.
```sql
SELECT lane_id, updated_at, move_to_lane_id, move_on_complete, images_json, length(description) FROM tickets WHERE id='<ticket>';
SELECT id, name, position, next_lane_id, next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, substr(images_json,1,300) FROM tickets WHERE project_path='<repo>' AND images_json LIKE '%Design%' ORDER BY number DESC LIMIT 3;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), description=description || CAST(readfile('<scratchpad>/design.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' AND updated_at='<last read>' RETURNING number, images_json, typeof(description), length(description);
PRAGMA integrity_check;
-- last step of the lane
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #438 In Development lane (session b070f033)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #438 Idea lane entry above.
```sql
SELECT id,name,position,next_lane_id FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, move_to_lane_id, updated_at, branch_name, pull_request_url, labels_json FROM tickets WHERE id='<ticket>';
SELECT agent_prompt, agent_file_path, substr(next_lane_rules_json,1,500) FROM swim_lanes WHERE project_path='<repo>' AND id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0';
SELECT count(*) FROM pragma_table_info('tickets') WHERE name='story_points';
-- last step of the lane
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr>', pull_request_state='open', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Isolated copy (`bun run test-app --ticket 438`, deleted afterwards):
```sql
SELECT count(*), count(story_points) FROM tickets;
SELECT version FROM schema_meta;
SELECT path FROM projects WHERE path LIKE '%test-board' OR path LIKE '%Phase999/electron-app';
SELECT lane_id FROM tickets WHERE id='<ticket>';
SELECT coalesce(story_points,'NULL') FROM tickets WHERE id='<ticket>';
UPDATE tickets SET story_points=<4, 8 or 13> WHERE id='<ticket>';
UPDATE tickets SET title='T438 outside' WHERE id='<ticket>';
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #417 In Development lane (session d87a66a6)
Live database, `<repo>` = this project's path. The three saved rules were only read, not changed.
```sql
.backup '<scratchpad>/db-backup.sqlite'
SELECT json_valid(global_agent_rules_json), json_array_length(global_agent_rules_json), global_agent_rules_json, json_array_length(global_orchestrator_rules_json), global_orchestrator_rules_json FROM projects WHERE path='<repo>';
SELECT substr(lead_orchestrator_prompt, instr(lead_orchestrator_prompt,'- Record all open')-100) FROM projects WHERE path='<repo>';
SELECT lead_orchestrator_prompt FROM projects WHERE path='<repo>';
SELECT id, name, orchestrator_prompt, orchestrator_runner FROM swim_lanes WHERE project_path='<repo>';
SELECT id, lane_id FROM tickets WHERE id='c041e9b2-6851-4bf2-ad5e-51b9c40fc877';
SELECT number, lane_id, title, pull_request_url, description FROM tickets WHERE project_path='<repo>' AND number IN (351,352,354,390,391,432);
SELECT description, updated_at FROM tickets WHERE id='c041e9b2-6851-4bf2-ad5e-51b9c40fc877';
UPDATE tickets SET description=<old text with the hold note, new decisions and open question>, updated_at='<now>' WHERE id='c041e9b2-6851-4bf2-ad5e-51b9c40fc877' AND description=<old text>;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' AND id='in-pr';
PRAGMA integrity_check;
```
```
pt ticket pr 417 --url <pull request url> --state open
pt ticket move 417 --to in-pr --from in-development
```

## 2026-12-30 — ticket #441 Idea lane (session fcaa7b24)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = the main checkout path, `<ticket>` = `6310446e-c0a6-45cd-8c6e-2cd507c728d0`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, title, description FROM tickets WHERE project_path='<repo>' AND number IN (418,442);
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/head.md') AS TEXT) || description || CAST(readfile('<scratchpad>/tail.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND updated_at='<last read>' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
-- last step of the lane
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #441 Ticket Points lane (session c70cc32f)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea lane entry above.
```sql
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT sql FROM sqlite_master WHERE name IN ('tickets','swim_lanes');
SELECT next_lane_id, next_lane_rules_json, full_auto, agent_prompt, agent_file_path, orchestrator_prompt, current_agent_orchestrator_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0';
SELECT lane_id, updated_at, full_auto, move_to_lane_id, move_on_complete, move_rules, next_lane_rules_json, waits_for_json, hold_lane_id, labels_json, length(description) FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, title, substr(description, instr(description,'## Estimate'), 600) FROM tickets WHERE project_path='<repo>' AND number IN (392,403,418,435,442);
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/new.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' AND updated_at='<last read>' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
-- last step of the lane
UPDATE tickets SET lane_id='prd', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #441 Product Requirements Document lane (session 9d747eee)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #441 Idea lane entry above.
```sql
SELECT number, lane_id, updated_at, move_to_lane_id, branch_name, worktree_path, length(description) FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, description FROM tickets WHERE project_path='<repo>' AND number IN (418,442);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description='<branch line>' || description || CAST(readfile('<scratchpad>/prd-section.md') AS TEXT), move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND updated_at='<last read>' RETURNING number, typeof(description), length(description), move_to_lane_id;
PRAGMA integrity_check;
-- last step of the lane
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```
The request statement in the PRD was tried on a throwaway database (`CREATE TABLE`, `INSERT`, `UPDATE`, `SELECT`), deleted after.

## 2026-12-30 — ticket #441 In Development lane (session 396fcee4)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #441 Idea lane entry above.
```sql
SELECT id, lane_id, move_to_lane_id, updated_at, pull_request_url, branch_name, full_auto FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
-- last step of the lane
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr>', pull_request_state='open', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Queries added to the app and server:
```sql
-- SQLite, schema 14
ALTER TABLE tickets ADD COLUMN start_request_json TEXT;
ALTER TABLE tickets ADD COLUMN start_refusal_json TEXT;
-- claimStartRequest, saveStartRefusal: read, compare, then the full-row ticket UPDATE, in one IMMEDIATE transaction
SELECT project_path FROM tickets WHERE id = ?;
UPDATE tickets SET …, start_request_json = ?, start_refusal_json = ? WHERE id = ?;
-- Postgres, version 13 to 14
ALTER TABLE tickets ADD COLUMN start_request_json text COLLATE "C", ADD COLUMN start_refusal_json text COLLATE "C";
UPDATE schema_meta SET version = 14;
-- Postgres claim and refusal: PATCH /v1/tickets/{id} with fromStartRequest
SELECT * FROM tickets WHERE id = $1 FOR UPDATE;
UPDATE tickets SET start_request_json = $1, start_refusal_json = $2, updated_at = $3 WHERE id = $4;
-- an orchestrator's request on SQLite
UPDATE tickets
SET start_request_json = json_object('id', lower(hex(randomblob(16))), 'laneId', lane_id),
    start_refusal_json = NULL,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE id = '<ticket id>' AND lane_id = '<lane id>'
RETURNING number, start_request_json;
```
The tests ran these on throwaway databases only.

## 2026-12-30 — ticket #441 Merge Request Review lane (session ab5482ea)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #441 Idea lane entry above.
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=441;
SELECT name FROM pragma_table_info('tickets') WHERE name LIKE 'pull%' OR name LIKE '%move%' OR name LIKE 'start_%';
SELECT pull_request_url, pull_request_state, move_to_lane_id FROM tickets WHERE id='<ticket>';
SELECT version FROM schema_meta;
-- ownership check before the merge
SELECT lane_id, json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE id='<ticket>';
-- after the merge, last step of the lane
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, pull_request_state='merged', pull_request_merged_at='<now>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
On the test app's copy of the database, deleted after:
```sql
SELECT version FROM schema_meta;
SELECT id, lane_id FROM tickets WHERE project_path='<repo>' AND number=418;
UPDATE tickets SET start_request_json = json_object('id', lower(hex(randomblob(16))), 'laneId', lane_id), start_refusal_json = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = '<#418 id>' AND lane_id = '<lane id>' RETURNING number, start_request_json;
UPDATE tickets SET start_request_json='{bad', start_refusal_json='[]' WHERE id='<#418 id>';
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #416 Idea lane (session f3e51317)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `abb0416a-04f6-40a0-ad0f-691fbb76ef06`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title, description FROM tickets WHERE project_path='<repo>' AND number IN (354,370);
SELECT * FROM swim_lanes WHERE project_path='<repo>' AND id='prd';
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%PRD%' OR title LIKE '%open question%' OR title LIKE '%standing answer%' OR number IN (355,356,361,365));
SELECT number, title, substr(description, …) FROM tickets WHERE project_path='<repo>' AND (description LIKE '%PRD required: no%' OR …) ORDER BY number DESC LIMIT 25;
SELECT description FROM tickets WHERE project_path='<repo>' AND number=432;
SELECT number, lane_id, length(description) FROM tickets WHERE project_path='<repo>' AND description LIKE '%## PRD%' ORDER BY number DESC LIMIT 15;
SELECT standing_answers_json FROM projects WHERE path='<repo>';
SELECT description FROM tickets WHERE project_path='<repo>' AND number=356;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, typeof(description);
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #416 Ticket Points lane (session 15a1e23c)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `abb0416a-04f6-40a0-ad0f-691fbb76ef06`.
```sql
PRAGMA table_info(tickets);
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id, agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id IN ('prd','ticket-points');
SELECT * FROM swim_lanes WHERE project_path='<repo>' AND id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0';
SELECT lane_id, labels_json, checklist_json, move_rules, next_lane_rules_json, move_to_lane_id, full_auto, branch_name, worktree_path, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, substr(description, instr(description,'## Ticket Points')-2, 900) FROM tickets WHERE project_path='<repo>' AND description LIKE '%## %Points%' ORDER BY number DESC LIMIT 4;
SELECT number, substr(description, max(1,instr(lower(description),'token')-350), 700) FROM tickets WHERE project_path='<repo>' AND number IN (354,432,434,435,436);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = rtrim(description, char(10)) || CAST(readfile('<scratchpad>/estimate.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND instr(description,'## Estimate')=0 RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
SELECT substr(description, instr(description,'## Open questions')) FROM tickets WHERE id='<ticket>';
```

## 2026-12-30 — ticket #416 PRD lane (session 3a84a179)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `abb0416a-04f6-40a0-ad0f-691fbb76ef06`.
```sql
SELECT agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='prd';
SELECT number, id, lane_id, move_to_lane_id, updated_at, length(description), title FROM tickets WHERE project_path='<repo>' AND number IN (354,416,432);
SELECT description FROM tickets WHERE id='3b60a3f0-5383-44a6-b61c-54c254a84fab';
SELECT description FROM tickets WHERE id='1cf56f17-e94c-4eb2-912a-6025eb1e4bf6';
SELECT id, name, agent_file_path, length(agent_prompt) FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd';
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, move_to_lane_id;
```

## 2026-12-30 — ticket #416 In Development lane (session 51ee8ae5)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `abb0416a-04f6-40a0-ad0f-691fbb76ef06`.
```sql
SELECT agent_file_path, agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='prd';
SELECT substr(description, instr(description,'### 1. Prompt file'), 700) FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = replace(description, '### 3. Live lane prompt, a database write after the merge' || char(10), CAST(readfile('<scratchpad>/hold.md') AS TEXT)), updated_at='<now>' WHERE id='<ticket>' AND instr(description,'until the user approves the wording')=0 RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
SELECT substr(description, instr(description,'### 3. Live'), 520) FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
```
Eval sandboxes (throwaway databases, read-only):
```sql
SELECT agent_prompt FROM swim_lanes WHERE id='prd';
SELECT id, lane_id, description FROM tickets;
```

## 2026-12-30 — ticket #438 Merge Request Review lane (session f9a966cf)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #438 Idea lane entry above.
```sql
SELECT lane_id, github_pr_url, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=438; -- failed: no such column
SELECT * FROM tickets WHERE project_path='<repo>' AND number=438;
-- ownership check before the merge
SELECT lane_id, json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE id='<ticket>';
-- after the merge, last step of the lane
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, pull_request_state='merged', pull_request_merged_at='<merged at>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
On the test app's copy of the database, deleted after:
```sql
SELECT version FROM schema_meta;
SELECT count(*), count(story_points) FROM tickets;
SELECT coalesce(story_points,'NULL') FROM tickets WHERE id='<ticket>';
UPDATE tickets SET story_points=<4 or 13> WHERE id='<ticket>';
```

## 2026-12-30 — ticket #417 Merge Request Review lane (session 679d56d6)
Live database, `<repo>` = this project's path. The three saved rules were only read, not changed.
```sql
SELECT lane_id, updated_at, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=417;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT global_agent_rules_json, global_orchestrator_rules_json, lead_orchestrator_prompt FROM projects WHERE path='<repo>';
```

## 2026-12-30 — ticket #417 Merge Request Review lane, saving the approved rules (session 679d56d6)
Live database, `<repo>` = this project's path. Old and new text are in PR #426.
```sql
SELECT lane_id, json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt'), pull_request_url FROM tickets WHERE number=417 AND project_path='<repo>';
.backup '<scratchpad>/db-backup.sqlite'
BEGIN IMMEDIATE;
SELECT * FROM projects;
UPDATE projects SET global_agent_rules_json='<new>', global_orchestrator_rules_json='<new>', lead_orchestrator_prompt='<new>' WHERE path='<repo>' AND global_agent_rules_json='<old>' AND global_orchestrator_rules_json='<old>' AND lead_orchestrator_prompt='<old>';
SELECT * FROM projects;
COMMIT;
PRAGMA integrity_check;
SELECT * FROM swim_lanes WHERE project_path='<repo>' AND id='idea';
```

Finishing the ticket. The throwaway-ticket check was not done; its ticket existed only in two deleted test copies.
```sql
SELECT global_agent_rules_json LIKE '%only when the user has to answer it%', global_orchestrator_rules_json LIKE '%Keep questions the user has to answer%', lead_orchestrator_prompt LIKE '%Record questions the user has to answer%' FROM projects WHERE path='<repo>';
SELECT count(*) FROM tickets WHERE number=99417;
SELECT description, lane_id, agent_run_json FROM tickets WHERE id='c041e9b2-6851-4bf2-ad5e-51b9c40fc877';
UPDATE tickets SET description='<old text with the outcome>', lane_id='in-dev', updated_at='<now>' WHERE id='c041e9b2-6851-4bf2-ad5e-51b9c40fc877' AND lane_id='in-pr' AND description='<old text>';
PRAGMA integrity_check;
```
On the test copies only: `UPDATE swim_lanes SET full_auto=...`, `UPDATE tickets SET full_auto=0`, `INSERT INTO tickets ... 99417` and read-back `SELECT`s.

## 2026-12-30 — ticket #418 In Development lane (session cd4f058e)
Live database. `<repo>` = this project's path, `<ticket>` = 1c465b6e-ccf9-4098-abee-3a2ed1d3980a.
```sql
SELECT version FROM schema_meta;
SELECT group_concat(name) FROM pragma_table_info('projects') WHERE "notnull"=1 AND dflt_value IS NULL;
SELECT id FROM users;
SELECT key FROM user_settings;
SELECT lane_id, full_auto, json_extract(agent_run_json,'$.sessionId') FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
-- the live check's copy, made twice
.backup '<scratch>/userdata/phase999.sqlite'
SELECT count(*) FROM tickets;
-- last step of the lane
SELECT lane_id, move_to_lane_id, branch_name, pull_request_url, pull_request_state, updated_at FROM tickets WHERE id='<ticket>';
-- run twice; integrity_check on the second backup and, after the move, on the live database
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr>', pull_request_state='open', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```
On the copies only, deleted after:
```sql
PRAGMA integrity_check;
SELECT count(*) FROM tickets;
DELETE FROM tickets; DELETE FROM swim_lanes; DELETE FROM projects; DELETE FROM user_paths;
DELETE FROM user_settings WHERE key='board_preferences';
INSERT INTO user_paths (user_id, kind, path) SELECT id, 'scan', '<projects dir>' FROM users;
INSERT INTO projects (path, name, status, priority, notes, source, has_git, has_package_json, has_readme, last_scanned_at) VALUES (...);
INSERT INTO project_members (project_path, user_id, joined_at) SELECT '<test board>', id, '<now>' FROM users;
INSERT INTO swim_lanes (id, project_path, name, agent_prompt, agent_file_path, position, auto_run_terminal_id, auto_run_worktrees, auto_run_model, orchestrator_runner, agent_runner) VALUES (...);
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at) VALUES (...);
UPDATE tickets SET start_request_json=json_object('id', lower(hex(randomblob(16))), 'laneId', '<lane>'), start_refusal_json=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<id>';
SELECT start_request_json, start_refusal_json, agent_run_json FROM tickets WHERE id='<id>';
SELECT version FROM schema_meta;
SELECT sql FROM sqlite_master WHERE name='project_members';
SELECT count(*) FROM project_members; SELECT path, status, archived FROM projects; SELECT count(*) FROM swim_lanes;
```

## 2026-12-30 — ticket #416 Merge Request Review lane (session 418f3cba)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `abb0416a-04f6-40a0-ad0f-691fbb76ef06`.
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=416;
.schema tickets
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, pull_request_url, pull_request_state, branch_name FROM tickets WHERE project_path='<repo>' AND number IN (416,432);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/Phase999/pull/427', updated_at='<now>' WHERE id='<ticket>' RETURNING number, lane_id, pull_request_url;
PRAGMA integrity_check;
```
Also read, live and in the test app's throwaway copy:
```sql
SELECT description FROM tickets WHERE project_path='<repo>' AND number=432;
-- 15 eval sandboxes, read-only
SELECT lane_id, description FROM tickets;
-- test copy
SELECT project_path, agent_file_path, substr(agent_prompt,1,300) FROM swim_lanes WHERE id='prd' AND project_path LIKE '%electron-app';
SELECT path, name FROM projects;
```
Before the merge, and planned for after it (the lane prompt write waits until #417's agent has finished its own):
```sql
PRAGMA table_info(tickets);
SELECT number, lane_id, move_to_lane_id, branch_name, json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt'), pull_request_url FROM tickets WHERE id='<ticket>';
-- after the merge
SELECT agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='prd';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE swim_lanes SET agent_prompt=replace(agent_prompt, '<old line>', '<new line>') WHERE project_path='<repo>' AND id='prd' AND <old line is there exactly once>;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
```

## 2026-12-30 — ticket #425 Idea lane (session 307b1d07)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `ca5115b6-1c66-4e44-8531-56cd5603805e`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number,title,lane_id,description FROM tickets WHERE project_path='<repo>' AND number IN (355,368,390,402);
.schema swim_lanes
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id,length(agent_prompt),agent_file_path,length(orchestrator_prompt),length(current_agent_orchestrator_prompt),orchestrator_file_path,store_entry_id,synced_at FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number,title,lane_id FROM tickets WHERE project_path='<repo>' AND (number IN (402,342,390,355) OR title LIKE '%prompt%' OR title LIKE '%propos%' OR title LIKE '%diff%');
SELECT substr(description,1,5000) FROM tickets WHERE project_path='<repo>' AND number=402;
SELECT current_agent_orchestrator_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='in-dev';
SELECT agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='in-pr';
.tables
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #425 Ticket Points lane (session 846a32dc)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `ca5115b6-1c66-4e44-8531-56cd5603805e`, `<split>` = `e33ac325-89d1-4a77-917a-c66b3d130084` (#440).
```sql
.schema tickets
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, labels_json, checklist_json, agent_run_json, full_auto, move_to_lane_id, move_on_complete, move_rules, next_lane_rules_json, waits_for_json FROM tickets WHERE id='<ticket>';
SELECT agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0';
SELECT number, title, lane_id, labels_json, substr(description, instr(lower(description),'token')-300, 600) FROM tickets WHERE project_path='<repo>' AND lower(description) LIKE '%tokens%' AND lower(description) LIKE '%point%' ORDER BY number DESC LIMIT 5;
SELECT number, lane_id, waits_for_json, branch_name, worktree_path, agent_run_json IS NOT NULL, description FROM tickets WHERE project_path='<repo>' AND number=403;
SELECT number, lane_id, waits_for_json, substr(description,1,900) FROM tickets WHERE project_path='<repo>' AND number IN (435,436);
SELECT number, title, lane_id FROM tickets WHERE project_path='<repo>' AND number>436;
SELECT t.number, substr(t.title,1,50), v.lane_id, round((julianday(v.left_at)-julianday(v.entered_at))*1440), substr(t.description, instr(t.description,'- Points:'),24) FROM ticket_lane_visits v JOIN tickets t ON t.id=v.ticket_id WHERE t.project_path='<repo>' AND v.lane_id IN ('in-development','in-pr') AND instr(t.description,'- Points:')>0 AND v.left_at IS NOT NULL ORDER BY t.number DESC LIMIT 40;
SELECT number, title, lane_id FROM tickets WHERE project_path='<repo>' AND (title LIKE '%propos%' OR title LIKE '%marker%' OR title LIKE '%badge%');
SELECT max(number) FROM tickets WHERE project_path='<repo>';
SELECT length(description), updated_at FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
-- First try, for number 439 only. Another agent had taken 439, so neither statement changed a row
BEGIN IMMEDIATE;
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at) SELECT '<split>','<repo>','idea',439,'Mark lanes on the board that have a prompt change waiting',CAST(readfile('<scratchpad>/child.md') AS TEXT),'<now>' WHERE (SELECT MAX(number) FROM tickets WHERE project_path='<repo>')=438;
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc-new.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND updated_at='2026-12-30T06:02:40.000Z' AND EXISTS (SELECT 1 FROM tickets WHERE id='<split>');
COMMIT;
SELECT number, lane_id, typeof(description), length(description), updated_at FROM tickets WHERE project_path='<repo>' AND number IN (425,439);
SELECT id, number, title, created_at, lane_id, length(description), quote(updated_at) FROM tickets WHERE project_path='<repo>' AND number>=438 OR id='<ticket>';
SELECT description FROM tickets WHERE number=439 AND project_path='<repo>';
-- Second try, applied
BEGIN IMMEDIATE;
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at) SELECT '<split>','<repo>','idea',MAX(number)+1,'Mark lanes on the board that have a prompt change waiting',CAST(readfile('<scratchpad>/child.md') AS TEXT),'<now>' FROM tickets WHERE project_path='<repo>';
UPDATE tickets SET description=replace(CAST(readfile('<scratchpad>/desc-new.md') AS TEXT),'#439','#'||(SELECT number FROM tickets WHERE id='<split>')), updated_at='<now>' WHERE id='<ticket>' AND updated_at='2026-12-30T06:02:40.000Z';
COMMIT;
SELECT id, number, title, lane_id, typeof(description), length(description), updated_at, instr(description,'#439') FROM tickets WHERE id IN ('<split>','<ticket>');
SELECT substr(description, instr(description,'- Split: yes'),70) FROM tickets WHERE id='<ticket>';
PRAGMA integrity_check;  -- after each try
```

## 2026-12-30 — ticket #425 Product Requirements Document lane (session d10d7abd)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `ca5115b6-1c66-4e44-8531-56cd5603805e`.
```sql
SELECT id, lane_id, move_to_lane_id, updated_at, length(description) AS len FROM tickets WHERE id='<ticket>';
SELECT id, name, position, length(agent_prompt) a, length(current_agent_orchestrator_prompt) o FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='in-dev';  -- and id='in-pr'
SELECT current_agent_orchestrator_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='in-dev';  -- and id='in-pr'
.schema swim_lanes
.schema projects
SELECT number, lane_id, title, description FROM tickets WHERE project_path='<repo>' AND number=440;
SELECT description FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, title, pull_request_url FROM tickets WHERE project_path='<repo>' AND number IN (342,390,402);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc-new.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND updated_at='2026-12-30T17:05:37.000Z' RETURNING number, typeof(description), length(description);
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd';
PRAGMA integrity_check;
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #425 Design lane (session 5d1f1e17)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `ca5115b6-1c66-4e44-8531-56cd5603805e`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`.
```sql
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id, lane_id, number, title FROM tickets WHERE project_path='<repo>' AND number IN (425,440);
PRAGMA table_info(tickets);
SELECT number, lane_id, length(images_json), substr(images_json,1,260), branch_name FROM tickets WHERE project_path='<repo>' AND images_json LIKE '%Design%' ORDER BY number DESC LIMIT 6;
SELECT agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='<design>';  -- and id='in-pr'
SELECT move_to_lane_id, move_on_complete, next_lane_rules_json, move_rules FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
PRAGMA integrity_check;
```
Through the ticket tool, which runs its own SELECT and UPDATE:
```sh
bun run pt ticket get 425 --fields laneId,updatedAt,images,moveToLaneId,nextLaneRules
bun run pt ticket get 425 --fields description
bun run pt ticket update 425 --description-file <scratchpad>/desc-new.md --images-file <scratchpad>/images.json
bun run pt ticket get 425 --fields laneId,images,description
bun run pt ticket move 425 --to in-development --from <design>
```

## 2026-12-30 — ticket #425 In Development lane (session 198a941e)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path. The live saved prompts were only read.
```sql
SELECT '=====AGENT', agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='in-pr';
SELECT '=====ORCH', current_agent_orchestrator_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='in-dev';
SELECT id, agent_prompt, current_agent_orchestrator_prompt FROM swim_lanes WHERE project_path='<repo>' AND id IN ('in-pr','in-dev');
.backup '<scratch>/userdata/phase999.sqlite'
SELECT count(*) FROM tickets;
```
On the copy only (`<scratch>`), for the test app. `<test>` = throwaway project path:
```sql
PRAGMA integrity_check;
DELETE FROM user_paths WHERE kind = 'scan';
INSERT INTO user_paths (user_id, kind, path) SELECT id, 'scan', '<scratch>/projects' FROM users;
SELECT m.name || '.' || c.name FROM sqlite_master m JOIN pragma_table_info(m.name) c WHERE m.type='table' AND c.name='project_path';
DELETE FROM tickets;
UPDATE <table> SET project_path='<test>' WHERE project_path='<repo>';  -- project_members, swim_lanes, tickets, workflows
UPDATE projects SET path='<test>' WHERE path='<repo>';
SELECT agent_prompt FROM swim_lanes WHERE project_path='<test>' AND id='in-pr';  -- and current_agent_orchestrator_prompt, id='in-dev'
SELECT value FROM user_settings WHERE key='board_preferences';
UPDATE user_settings SET value='<release prompt>' WHERE key='default_agent_orchestrator_prompt';
UPDATE swim_lanes SET current_agent_orchestrator_prompt='' WHERE project_path='<test>' AND id='in-dev';
SELECT length(current_agent_orchestrator_prompt)>0 FROM swim_lanes WHERE project_path='<test>' AND id='in-dev';
SELECT value='<release prompt>' FROM user_settings WHERE key='default_agent_orchestrator_prompt';
UPDATE workflows SET locked=1 WHERE project_path='<test>';  -- and locked=0
UPDATE user_settings SET value='solarized-light' WHERE key='theme_id';  -- no such key, 0 rows
SELECT key, substr(value,1,40) FROM user_settings WHERE key LIKE '%theme%';
UPDATE user_settings SET value='solarized-light' WHERE key='theme';
```
Moving the ticket when done (live database):
```sql
SELECT id, lane_id, title FROM tickets WHERE project_path='<repo>' AND number=425;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='<pr>', lane_id='in-pr', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development';
PRAGMA integrity_check;
```




## 2026-12-30 — ticket #424 Idea lane (session e4855353)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` is the main checkout path, `<ticket>` is `584e38c4-d0ae-4329-85c8-cc4f6b041953`.
```sql
SELECT sql FROM sqlite_master WHERE name IN ('tickets','swim_lanes');
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title, branch_name, worktree_path, labels_json, checklist_json, length(description), updated_at FROM tickets WHERE project_path='<repo>' AND number IN (424,370,401,375,397);
SELECT description FROM tickets WHERE project_path='<repo>' AND number=370;
SELECT m.name, p.name FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type='table' AND p.name LIKE '%rules%';
SELECT name, instr(agent_prompt,'dbQueryList')>0, instr(agent_prompt,'openquestions')>0, auto_run_worktrees, agent_file_path FROM swim_lanes WHERE project_path='<repo>';
SELECT agent_run_json, worktree_path, pull_request_state FROM tickets WHERE id='be4b255c-c264-4484-8749-2b426d022dcb';
SELECT global_agent_rules_json, global_orchestrator_rules_json FROM projects WHERE path='<repo>';
SELECT agent_prompt, current_agent_orchestrator_prompt FROM swim_lanes WHERE id='in-dev' AND project_path='<repo>';
.backup '<scratchpad>/db-backup.sqlite'
SELECT lane_id, updated_at, description FROM tickets WHERE project_path='<repo>' AND number=401;
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), labels_json='["bug"]', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND updated_at='<last read>' RETURNING number, typeof(description), length(description), labels_json, updated_at;
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND description=CAST(readfile('<scratchpad>/desc.md') AS TEXT) RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #424 Ticket Points lane (session de6e8739)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` is the main checkout path, `<ticket>` is `584e38c4-d0ae-4329-85c8-cc4f6b041953`.
```sql
.schema tickets
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0';
SELECT number, lane_id, labels_json, updated_at FROM tickets WHERE project_path='<repo>' AND (number=424 OR labels_json LIKE '%oint%') ORDER BY number DESC LIMIT 15;
SELECT number, substr(description, max(1,instr(lower(description),'token')-300), 500) FROM tickets WHERE project_path='<repo>' AND description LIKE '%stimated tokens%' ORDER BY number DESC LIMIT 4;
SELECT move_rules, move_to_lane_id, full_auto, next_lane_rules_json FROM tickets WHERE project_path='<repo>' AND number=424;
SELECT number, lane_id, description FROM tickets WHERE project_path='<repo>' AND (description LIKE '%fibo%' OR description LIKE '%points%' OR description LIKE '%tokens%') ORDER BY updated_at DESC LIMIT 40;
SELECT global_agent_rules_json, global_orchestrator_rules_json FROM projects WHERE path='<repo>';
SELECT substr(description, instr(description,'## Estimate'), 1500) FROM tickets WHERE project_path='<repo>' AND number=403;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%dirty%' OR title LIKE '%uncommitted%' OR title LIKE '%release dialog%' OR title LIKE '%query log%' OR title LIKE '%notes%') ORDER BY number;
SELECT substr(description,1,2500) FROM tickets WHERE project_path='<repo>' AND number=435;
SELECT labels_json, branch_name, worktree_path, assignee_id, machine, full_auto FROM tickets WHERE project_path='<repo>' AND number=435;
SELECT MAX(number) FROM tickets WHERE project_path='<repo>';
SELECT agent_run_json FROM tickets WHERE project_path='<repo>' AND number=397;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
SELECT updated_at, lane_id FROM tickets WHERE id='<ticket>';
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at) SELECT '<uuid>','<repo>','idea',COALESCE(MAX(number),0)+1,'Release dialog names the agent run that left main dirty',CAST(readfile('<scratchpad>/new.md') AS TEXT),'<now>' FROM tickets WHERE project_path='<repo>' RETURNING number, id, lane_id;  -- #439
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND updated_at='<last read>' RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #424 Product Requirements Document lane (session b47425fb)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` is the main checkout path, `<ticket>` is `584e38c4-d0ae-4329-85c8-cc4f6b041953`.
```sql
SELECT id, lane_id, move_to_lane_id, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT global_agent_rules_json FROM projects WHERE path='<repo>';
SELECT number, lane_id, description FROM tickets WHERE project_path='<repo>' AND number IN (370,439);
SELECT id, instr(agent_prompt,'dbQueryList')>0, instr(agent_prompt,'openquestions')>0, instr(current_agent_orchestrator_prompt,'orchestrator-notes')>0 FROM swim_lanes WHERE project_path='<repo>';
SELECT global_orchestrator_rules_json FROM projects WHERE path='<repo>';
SELECT id, agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND instr(agent_prompt,'dbQueryList')>0;
SELECT path, machine_id FROM projects;  -- failed: no such column
SELECT p.path FROM projects p WHERE p.global_agent_rules_json LIKE '%dbQueryList%';
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND updated_at='<last read>' RETURNING number, lane_id, typeof(description), length(description);
UPDATE tickets SET move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, move_to_lane_id;
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #424 Design lane (session 2b0dab64)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` is the main checkout path, `<ticket>` is `584e38c4-d0ae-4329-85c8-cc4f6b041953`.
```sql
SELECT id, lane_id, title FROM tickets WHERE project_path='<repo>' AND number=424;
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name, type FROM pragma_table_info('tickets');
SELECT number, substr(images_json,1,400) FROM tickets WHERE images_json LIKE '%Design %' ORDER BY updated_at DESC LIMIT 4;
SELECT images_json, next_lane_rules_json, move_to_lane_id, hold_lane_id, move_rules FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%tooltip%' OR title LIKE '% tip%' OR title LIKE '%ⓘ%' OR description LIKE '%tooltip-bubble%') ORDER BY number;
SELECT updated_at, lane_id, images_json, move_to_lane_id, length(description), full_auto FROM tickets WHERE id='<ticket>';
SELECT id, next_lane_id FROM swim_lanes WHERE id='85cbe823-60ff-4ab2-9268-6e025800da00' AND project_path='<repo>';
SELECT substr(description,1,1200) FROM tickets WHERE project_path='<repo>' AND number=138;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), images_json=json_array('<attachments>/Design 1.png'), updated_at='<now>' WHERE id='<ticket>' AND updated_at='<last read>' AND images_json IS NULL RETURNING number, lane_id, typeof(description), length(description), images_json;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' RETURNING number, lane_id;
```

## 2026-12-30 — ticket #424 In Development lane (session a4ee41a3)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` is the main checkout path, `<ticket>` is `584e38c4-d0ae-4329-85c8-cc4f6b041953`. No saved rule or lane prompt was changed.
```sql
SELECT global_agent_rules_json FROM projects WHERE path='<repo>';
SELECT id, next_lane_id, agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND (agent_prompt LIKE '%dbQueryList%' OR id IN ('in-development','in-pr'));
SELECT variables_json FROM projects WHERE path='<repo>';
SELECT lane_id, updated_at, pull_request_url FROM tickets WHERE id='<ticket>';
SELECT lane_id, description FROM tickets WHERE project_path='<repo>' AND number=439;
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), pull_request_url='<pr url>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' AND updated_at='<last read>' RETURNING number, lane_id, typeof(description), length(description);
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Test app (`bun run test-app`, a copy of the database in a temporary folder, deleted afterwards), through the app's own store: added one ticket, two global rules and two lane prompts to the throwaway `test-board`.
```sql
SELECT key, substr(value,1,80) FROM user_settings;
SELECT path, name FROM projects;
SELECT kind, path FROM user_paths;
SELECT id, name, agent_runner, auto_run_terminal_id, auto_run_agent_id FROM swim_lanes WHERE project_path LIKE '%test-board';
SELECT sql FROM sqlite_master WHERE name IN ('user_settings','users','tickets');
SELECT name FROM pragma_table_info('swim_lanes');
SELECT name FROM pragma_table_info('projects');
```

## 2026-12-30 — ticket #424 Merge Request Review lane (session 37303678)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` is the main checkout path, `<ticket>` is `584e38c4-d0ae-4329-85c8-cc4f6b041953`. No saved rule or lane prompt was changed. The last three run around the merge.
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=424;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT global_agent_rules_json FROM projects WHERE path='<repo>';
SELECT id, agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND (instr(agent_prompt,'dbQueryList')>0 OR instr(agent_prompt,'openquestions')>0 OR id='in-pr');
SELECT count(*), sum(variables_json IS NOT NULL AND variables_json <> '[]'), sum(lower(variables_json) LIKE '%notes_folder%') FROM projects;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
SELECT updated_at, lane_id, pull_request_url FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' AND updated_at='<last read>' RETURNING number, lane_id, typeof(description), length(description);
SELECT agent_run_json FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Test app (`bun run test-app`, a copy of the database in a temporary folder, deleted afterwards): one refused variable save, nothing written.

## 2026-12-30 — ticket #425 Merge Request Review lane (session 43e9ca90)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `ca5115b6-1c66-4e44-8531-56cd5603805e`.
```sql
SELECT agent_run_json, lane_id FROM tickets WHERE project_path='<repo>' AND number=425;  -- at the start and right before merging
SELECT id, lane_id, title, pull_request_url FROM tickets WHERE project_path='<repo>' AND number=425;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr';
PRAGMA integrity_check;
```
On a copy only, made by `bun run test-app` (`<scratch>`, `<test>` = its throwaway project):
```sql
SELECT count(*) FROM tickets;
DELETE FROM user_paths WHERE kind = 'scan';
INSERT INTO user_paths (user_id, kind, path) SELECT id, 'scan', '<scratch>/projects' FROM users;
SELECT agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='in-pr';  -- and current_agent_orchestrator_prompt, id='in-dev'
SELECT agent_prompt FROM swim_lanes WHERE project_path='<test>' AND id='in-pr';  -- and current_agent_orchestrator_prompt, id='in-dev'
```

## 2026-12-30 — ticket #418 Merge Request Review lane (session 2bae504a)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `1c465b6e-ccf9-4098-abee-3a2ed1d3980a`.
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=418;  -- at the start and right before merging
SELECT count(*) FROM pragma_table_info('tickets') WHERE name IN ('start_request_json','start_refusal_json');
SELECT status, priority, source FROM projects LIMIT 1;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%pattern%' OR title LIKE '%window%' OR title LIKE '%race%' OR description LIKE '%Found Patterns%') ORDER BY number DESC LIMIT 25;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT pull_request_url, pull_request_state FROM tickets WHERE id='<ticket>';
SELECT count(*) FROM tickets;  -- the test copy's check, twice
.backup '<scratch>/userdata/phase999.sqlite'
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', pull_request_state='merged', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
On two copies only, deleted after:
```sql
PRAGMA integrity_check;
SELECT count(*) FROM tickets;
DELETE FROM tickets; DELETE FROM swim_lanes; DELETE FROM project_members; DELETE FROM projects; DELETE FROM user_paths;
DELETE FROM user_settings WHERE key='board_preferences';
INSERT INTO user_paths (user_id, kind, path) SELECT id, 'scan', '<projects dir>' FROM users;
INSERT INTO projects (...) VALUES (...);  -- likewise project_members, 2 swim_lanes, 4 tickets
UPDATE tickets SET start_request_json=json_object('id', lower(hex(randomblob(16))), 'laneId', '<lane>'), start_refusal_json=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE number=<N>;
SELECT number, lane_id, start_request_json, start_refusal_json, agent_run_json FROM tickets ORDER BY number;
```

## 2026-12-30 — ticket #432 Idea lane (session 909d7b7a)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `3b60a3f0-5383-44a6-b61c-54c254a84fab`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT * FROM swim_lanes WHERE project_path='<repo>' AND (id IN ('in-dev','prd','in-development') OR name IN ('PRD','Ticket Points','In Development'));
SELECT id, name, agent_file_path, full_auto, next_lane_id, agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND (id IN ('in-dev','prd','in-development') OR name IN ('PRD','In Development','Release'));
SELECT number, lane_id, title, pull_request_url, pull_request_state, branch_name FROM tickets WHERE project_path='<repo>' AND number IN (342,401,416,434);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t432.md') AS TEXT), lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND updated_at='<last read>' RETURNING number, lane_id, typeof(description), length(description), updated_at;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #432 Ticket Points lane (session 5041af26)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `3b60a3f0-5383-44a6-b61c-54c254a84fab`.
```sql
.schema tickets
SELECT * FROM tickets WHERE id = '<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path = '<repo>' ORDER BY position;
SELECT number, labels_json, substr(description, max(1, instr(lower(description), 'token') - 250), 500) FROM tickets WHERE project_path = '<repo>' AND lower(description) LIKE '%token%' AND lower(description) LIKE '%point%' ORDER BY number DESC LIMIT 6;
SELECT * FROM swim_lanes WHERE project_path = '<repo>' AND id = '8e949f73-f138-4fe9-a3a2-586eec8bc9e0';
SELECT number, lane_id, substr(description, instr(description, '## Estimate'), 900) FROM tickets WHERE project_path = '<repo>' AND number IN (342,401,416,434);
SELECT l.name, v.entered_at, v.left_at FROM ticket_lane_visits v JOIN tickets t ON t.id = v.ticket_id LEFT JOIN swim_lanes l ON l.id = v.lane_id AND l.project_path = t.project_path WHERE t.project_path = '<repo>' AND t.number = 434 ORDER BY v.entered_at;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = rtrim(description, char(10)) || CAST(readfile('<scratchpad>/estimate.md') AS TEXT), updated_at = '<now>' WHERE id = '<ticket>' AND instr(description, '## Estimate') = 0 RETURNING number, lane_id, typeof(description), length(description), updated_at;
PRAGMA integrity_check;
```

## 2026-12-31 — ticket #432 PRD lane (session d4da7003)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `3b60a3f0-5383-44a6-b61c-54c254a84fab`.
```sql
SELECT id, lane_id, move_to_lane_id, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = rtrim(description, char(10)) || CAST(readfile('<scratchpad>/decisions.md') AS TEXT), move_to_lane_id = 'in-development', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = '<ticket>' AND lane_id = 'prd' AND instr(description, '## PRD' || char(10)) = 0 RETURNING number, lane_id, move_to_lane_id, typeof(description), substr(description, -420);
PRAGMA integrity_check;
UPDATE tickets SET lane_id = 'in-development', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = '<ticket>' AND lane_id = 'prd' RETURNING number, lane_id;
```

## 2026-12-30 — ticket #442 Idea lane (session a12617d0)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = `/Users/nicktag/Code/Projects/Phase999/electron-app`, `<ticket>` = `17a01bdf-3710-48a3-9afb-44d9ec7f1cde`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number IN (418,441,442);
SELECT number, description FROM tickets WHERE project_path='<repo>' AND number IN (418,441);
.schema swim_lanes
.schema projects
SELECT id, name, orchestrator_file_path, orchestrator_script_path, orchestrator_runner, orchestrator_host, orchestrator_prompt, length(orchestrator_prompt_override), substr(orchestrator_prompt_override,1,300), substr(current_agent_orchestrator_prompt,1,300) FROM swim_lanes WHERE project_path='<repo>' AND (orchestrator_prompt<>'' OR orchestrator_prompt_override<>'' OR orchestrator_file_path<>'') ORDER BY position;
SELECT lead_orchestrator_file_path, lead_orchestrator_prompt, global_orchestrator_rules_json FROM projects WHERE path='<repo>';
SELECT id, name, orchestrator_file_path, current_agent_orchestrator_prompt AS saved FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, waits_for_json, updated_at FROM tickets WHERE id IN ('<ticket>') OR (project_path='<repo>' AND number IN (418,441));
SELECT lane_id, full_auto, waits_for_json IS NOT NULL AS waits, count(*) FROM tickets WHERE project_path='<repo>' AND lane_id NOT IN ('in-production') AND json_extract(agent_run_json,'$.laneId') IS NOT lane_id GROUP BY 1,2,3;
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/description.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
-- the description UPDATE above ran a second time, to add a note from #441's agent
-- last step of the lane
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #442 Ticket Points lane (session 52d2e2c7)
Live database, `<repo>` and `<ticket>` as in the #442 Idea lane entry above.
```sql
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM tickets WHERE id='<ticket>';
.schema swim_lanes
SELECT number, lane_id, title, waits_for_json, branch_name, pull_request_url FROM tickets WHERE project_path='<repo>' AND number IN (418,441,442);
SELECT id, name, next_lane_id, next_lane_rules_json, agent_file_path, agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id IN ('8e949f73-f138-4fe9-a3a2-586eec8bc9e0','prd');
SELECT number, description FROM tickets WHERE project_path='<repo>' AND number IN (418,441);
SELECT id, name, full_auto, agent_runner, orchestrator_runner FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT full_auto, count(*) FROM tickets WHERE project_path='<repo>' AND lane_id<>'in-production' GROUP BY 1;
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/description.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
-- last step of the lane
UPDATE tickets SET lane_id='prd', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #442 Product Requirements Document lane (session 12355417)
Live database, `<repo>` and `<ticket>` as in the #442 Idea lane entry above.
```sql
SELECT number, lane_id, title, updated_at FROM tickets WHERE project_path='<repo>' AND number IN (418,441,442);
SELECT name FROM pragma_table_info('tickets');
SELECT '=== #'||number||char(10)||description FROM tickets WHERE project_path='<repo>' AND number IN (418,441);
SELECT id, name, orchestrator_file_path, length(current_agent_orchestrator_prompt), instr(current_agent_orchestrator_prompt,'{{ticket_state}}')>0, instr(lower(current_agent_orchestrator_prompt),'never write')>0 FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT '=== '||name||char(10)||current_agent_orchestrator_prompt FROM swim_lanes WHERE project_path='<repo>' AND id IN ('idea','in-dev','in-development');
SELECT id, full_auto, auto_run_terminal_id, orchestrator_runner, agent_runner FROM swim_lanes WHERE project_path='<repo>';
SELECT lane_id, full_auto, closed_at IS NOT NULL AS closed, waits_for_json IS NOT NULL AS waits, COUNT(*), group_concat(number) FROM tickets WHERE project_path='<repo>' AND lane_id IN ('idea','8e949f73-f138-4fe9-a3a2-586eec8bc9e0','prd','85cbe823-60ff-4ab2-9268-6e025800da00','in-development','in-pr','in-dev') AND json_extract(agent_run_json,'$.laneId') IS NOT lane_id GROUP BY 1,2,3,4;
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/description.md') AS TEXT), branch_name='t442-tell-orchestrators-how', worktree_path='<repo>/.worktrees/t442', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND updated_at='2026-12-30T14:25:29.000Z' RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
-- last steps of the lane
UPDATE tickets SET move_to_lane_id='in-development', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd';
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #442 In Development lane (session abf757e4)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the #442 Idea lane entry above.
```sql
SELECT id, auto_run_agent_id, auto_run_terminal_id, auto_run_model, auto_run_worktrees, full_auto FROM swim_lanes WHERE project_path='<repo>';
SELECT sql FROM sqlite_master WHERE name IN ('projects','project_members','swim_lanes');
SELECT name FROM pragma_table_info('tickets');
SELECT count(*) FROM tickets;
.backup '<scratch>/userdata/phase999.sqlite'  -- three times, for the test copies
```
On the copies only, deleted after:
```sql
PRAGMA integrity_check;
SELECT count(*) FROM tickets;
DELETE FROM tickets; DELETE FROM swim_lanes; DELETE FROM project_members; DELETE FROM projects;
DELETE FROM user_settings WHERE key='board_preferences';
DELETE FROM user_paths WHERE kind='scan';
INSERT INTO user_paths (user_id, kind, path) SELECT id, 'scan', '<test folder>' FROM users;
INSERT INTO projects (...) VALUES (...);  -- likewise project_members, 2 swim_lanes, 6 tickets
SELECT count(*) FROM pragma_table_info('tickets') WHERE name='start_request_json';
UPDATE tickets SET start_request_json=json_object('id','t442-seed','laneId',lane_id), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='t442-test-1' RETURNING number;
UPDATE tickets SET lane_id='t442-work', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='t442-test-6';
SELECT number, json_extract(agent_run_json,'$.status'), start_request_json, start_refusal_json FROM tickets ORDER BY number;
SELECT agent_run_json, branch_name, worktree_path FROM tickets WHERE number=1;
SELECT key, value FROM user_settings;
SELECT id, orchestrator_runner, agent_runner FROM swim_lanes;
-- run by the test orchestrator, from its prompt
SELECT number, id, title, full_auto, json_extract(agent_run_json, '$.laneId') AS run_lane_id, waits_for_json, hold_lane_id, start_request_json, start_refusal_json FROM tickets WHERE project_path='<test board>' AND lane_id='t442-work' AND ((json_extract(agent_run_json, '$.laneId') IS NOT 't442-work' AND closed_at IS NULL) OR start_request_json IS NOT NULL OR start_refusal_json IS NOT NULL);
SELECT number, lane_id, full_auto, closed_at, agent_run_json FROM tickets WHERE project_path='<test board>' AND number IN (5, 6);
SELECT number, agent_run_json FROM tickets WHERE project_path='<test board>' AND number=2;
UPDATE tickets SET start_request_json=json_object('id', lower(hex(randomblob(16))), 'laneId', lane_id), start_refusal_json=NULL, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<t442-test-2, then -5>' AND lane_id='t442-work' RETURNING number, start_request_json;
```
Handoff, on the live database:
```sql
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, move_to_lane_id, pull_request_url FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, branch_name='t442-tell-orchestrators-how', worktree_path='<repo>/.worktrees/t442', pull_request_url='<pr url>', pull_request_state='open', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #442 Merge Request Review lane (session cea8ba2b)
Live database, `<repo>` and `<ticket>` as in the #442 Idea lane entry above.
```sql
SELECT lane_id, agent_run_json, pull_request_url FROM tickets WHERE project_path='<repo>' AND number=442;  -- again before the merge
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT sql FROM sqlite_master WHERE type='table' AND name IN ('projects','project_members','swim_lanes','tickets','users','user_paths','user_settings','workflows');
SELECT name FROM sqlite_master WHERE type='table';
SELECT key, substr(value,1,200) FROM user_settings;
SELECT DISTINCT status, priority, source FROM projects LIMIT 5;
SELECT number, lane_id, title, substr(description,1,1500) FROM tickets WHERE project_path='<repo>' AND number=387;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND closed_at IS NULL AND (title LIKE '%orchestrator%' OR title LIKE '%queue%' OR title LIKE '%tab%') ORDER BY number DESC LIMIT 45;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (description LIKE '%taken out of the%queue%' OR description LIKE '%couldn''t check for an open one%' OR description LIKE '%missingTitleMeansGone%') ORDER BY number DESC;
.backup '<scratch>/userdata/phase999.sqlite'  -- three times, for the test copies
.backup '<scratchpad>/db-backup.sqlite'  -- before each write
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at) SELECT '<uuid>', project_path, 'af61e99e-30c1-407c-a215-d9b479ab84f9', MAX(number)+1, '<title>', CAST(readfile('<file>') AS TEXT), '<now>' FROM tickets WHERE project_path='<repo>' RETURNING number, title;  -- #457 and #458
PRAGMA integrity_check;
```
On the test copies only (SQLite, and once a throwaway Postgres made from one), deleted after:
```sql
SELECT count(*) FROM tickets;
DELETE FROM tickets; DELETE FROM workflows; DELETE FROM swim_lanes; DELETE FROM project_members; DELETE FROM projects;
DELETE FROM user_settings WHERE key='board_preferences';
DELETE FROM user_paths WHERE kind='scan';
INSERT INTO user_paths (...) SELECT id, 'scan', '<test folder>' FROM users;
INSERT INTO projects (...) VALUES (...);  -- likewise project_members, 1 or 2 swim_lanes, 5 to 12 tickets
SELECT count(*) FROM pragma_table_info('tickets') WHERE name='start_request_json';
UPDATE tickets SET start_request_json=json_object('id','t442-seed','laneId',lane_id), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='t442-ghostty-1' RETURNING number;
UPDATE tickets SET agent_run_json=NULL, start_refusal_json=NULL, start_request_json=NULL, branch_name=NULL, worktree_path=NULL;
SELECT number, json_extract(agent_run_json,'$.status'), json_extract(agent_run_json,'$.tabTitle'), json_extract(agent_run_json,'$.terminalId'), start_request_json, start_refusal_json FROM tickets ORDER BY number;
-- the test orchestrators also ran the list query and the request UPDATE from their prompt, and SELECTs on their own tickets
```
Handoff, on the live database:
```sql
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, pull_request_state='merged', pull_request_merged_at='<merged at>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;

## 2026-12-30 — ticket #447 Idea lane (session 794a4289)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `29df15bf-a94f-4a81-9ca5-721258d9ef57`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%lane rule%' OR title LIKE '%collaps%' OR title LIKE '%section%') ORDER BY number;
SELECT number, description, labels_json, checklist_json FROM tickets WHERE project_path='<repo>' AND number IN (180,184,443,444,445,446);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), labels_json='["ui","ticket-modal"]', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, typeof(description), length(description), labels_json, branch_name, worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
```

## 2026-12-30 — ticket #447 Ticket Points lane (session b0d8562d)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `29df15bf-a94f-4a81-9ca5-721258d9ef57`, `<points>` = `8e949f73-f138-4fe9-a3a2-586eec8bc9e0`.
```sql
.schema tickets
.schema swim_lanes
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, labels_json, checklist_json, move_to_lane_id, move_on_complete, move_rules, next_lane_rules_json, waits_for_json, hold_lane_id, full_auto, branch_name, worktree_path, length(description) FROM tickets WHERE id='<ticket>';
SELECT next_lane_id, next_lane_rules_json, full_auto, agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='<points>';
SELECT number, lane_id, labels_json, substr(description, max(1, instr(lower(description),'fibo')-300), 900) FROM tickets WHERE project_path='<repo>' AND number>400 AND (lower(description) LIKE '%fibo%' OR lower(description) LIKE '%tokens%') ORDER BY number DESC LIMIT 5;
SELECT number, substr(description, instr(description,'Points:')-60, 700) FROM tickets WHERE project_path='<repo>' AND number>395 AND description LIKE '%Points:%' ORDER BY number DESC LIMIT 6;
SELECT t.number, substr(t.title,1,50), v.lane_id, round((julianday(v.left_at)-julianday(v.entered_at))*1440) AS minutes, substr(t.description, instr(t.description,'Points:'), 9) FROM ticket_lane_visits v JOIN tickets t ON t.id=v.ticket_id WHERE t.project_path='<repo>' AND v.lane_id IN ('in-development','in-pr') AND v.left_at IS NOT NULL AND t.labels_json LIKE '%ui%' ORDER BY t.number DESC LIMIT 24;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<points>' AND length(description)=3754 RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='<points>' RETURNING number, lane_id;
```

## 2026-12-30 — ticket #447 Product Requirements Document lane (session 0898d846)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `29df15bf-a94f-4a81-9ca5-721258d9ef57`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`.
```sql
SELECT id, lane_id, move_to_lane_id, updated_at, length(description), typeof(description), instr(description,'## PRD'), instr(description,'## Design') FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=rtrim(description, char(10)) || '<PRD and Design sections>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND length(description)=4531 RETURNING number, lane_id, typeof(description), length(description);
UPDATE tickets SET move_to_lane_id='<design>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd';
PRAGMA integrity_check;
UPDATE tickets SET lane_id='<design>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, move_to_lane_id;
```

## 2026-12-30 — ticket #447 Design lane (session da1566ed)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `29df15bf-a94f-4a81-9ca5-721258d9ef57`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`.
```sql
SELECT substr(description, instr(description,'## Design'), 1500), images_json FROM tickets WHERE project_path='<repo>' AND number IN (438,435);
SELECT id, name, position, next_lane_id, full_auto, next_lane_rules_json FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, move_to_lane_id, next_lane_rules_json, images_json, length(description), full_auto FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=rtrim(description, char(10)) || CAST(readfile('<scratchpad>/spec.md') AS TEXT), images_json=CAST(readfile('<scratchpad>/images.json') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' AND length(description)=4889 AND images_json IS NULL RETURNING number, lane_id, typeof(description), length(description), images_json;
PRAGMA integrity_check;
SELECT quote(images_json) FROM tickets WHERE id='<ticket>';
SELECT substr(description, instr(description,'## Design spec')) FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id;
```

## 2026-12-30 — ticket #447 In Development lane (session 5800e884)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `29df15bf-a94f-4a81-9ca5-721258d9ef57`.
```sql
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, move_to_lane_id, next_lane_rules_json, length(description), worktree_path, branch_name, pull_request_url FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr-url>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id, pull_request_url;
PRAGMA integrity_check;
```
Throwaway copy made by `scripts/test-app.mjs` (deleted after the check), `<test-ticket>` = a ticket made in the test app:
```sql
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT sql FROM sqlite_master WHERE name='tickets';
SELECT id, name, full_auto, position, next_lane_id FROM swim_lanes WHERE project_path LIKE '%test-board%';
SELECT id, number, lane_id FROM tickets WHERE project_path LIKE '%test-board%';
UPDATE tickets SET full_auto=1, agent_run_json='<finished run>' WHERE id='<test-ticket>';
UPDATE swim_lanes SET full_auto=1 WHERE id='idea' AND project_path LIKE '%/projects/test-board';
SELECT coalesce(next_lane_rules_json,'null') FROM tickets WHERE id='<test-ticket>';
```

## 2026-12-30 — ticket #447 Merge Request Review lane (session f8ebe503)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `29df15bf-a94f-4a81-9ca5-721258d9ef57`.
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=447;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT lane_id, pull_request_url, json_extract(agent_run_json,'$.sessionId'), json_extract(agent_run_json,'$.startedAt') FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Throwaway copy made by `scripts/test-app.mjs` (deleted after the check):
```sql
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT number, title, next_lane_rules_json FROM tickets WHERE project_path LIKE '%/test-board';
SELECT coalesce(next_lane_rules_json,'null') FROM tickets WHERE project_path LIKE '%/test-board' AND number=2;
```

## Ticket #440, Idea lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `e33ac325-89d1-4a77-917a-c66b3d130084`.
```sql
SELECT id, number, lane_id, title, updated_at FROM tickets WHERE project_path='<repo>' AND number IN (425, 440);
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
SELECT number, branch_name, worktree_path, pull_request_url, pull_request_state, pull_request_merged_at, waits_for_json, updated_at FROM tickets WHERE project_path='<repo>' AND number IN (425, 440);
SELECT number, lane_id, title, updated_at FROM tickets WHERE project_path='<repo>' AND number <> 440 AND (description LIKE '%#440%' OR title LIKE '%prompt change%' OR title LIKE '%proposal%');
SELECT labels_json, checklist_json, external_links_json, length(description) FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, typeof(description), length(description);
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #440, Ticket Points lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `e33ac325-89d1-4a77-917a-c66b3d130084`.
```sql
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM tickets WHERE id='<ticket>';
SELECT * FROM swim_lanes WHERE id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' AND project_path='<repo>';
SELECT number, title, lane_id, substr(description, instr(description, '## Estimate'), 700) FROM tickets WHERE project_path='<repo>' AND instr(description, '## Estimate') > 0 AND number <> 440 ORDER BY updated_at DESC LIMIT 8;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';  -- on the backup copy, twice
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id, typeof(description), length(description);
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #440, Product Requirements Document lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `e33ac325-89d1-4a77-917a-c66b3d130084`.
```sql
SELECT lane_id, move_to_lane_id, updated_at, length(description), title FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, description FROM tickets WHERE project_path='<repo>' AND number=425;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND CAST(description AS TEXT)=rtrim(CAST(readfile('<scratchpad>/old.md') AS TEXT), char(10)) RETURNING number, lane_id, move_to_lane_id, typeof(description), length(description);  -- matched no row
SELECT lane_id, updated_at, typeof(description), length(description), length(CAST(description AS BLOB)) FROM tickets WHERE id='<ticket>';
SELECT description FROM tickets WHERE id='<ticket>';
SELECT length(CAST(readfile('<scratchpad>/old.md') AS TEXT)), hex(substr(description,-4)) FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), move_to_lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND updated_at='<last read>' RETURNING number, lane_id, move_to_lane_id, typeof(description), length(description);
UPDATE tickets SET lane_id='85cbe823-60ff-4ab2-9268-6e025800da00', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #440, Design lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `e33ac325-89d1-4a77-917a-c66b3d130084`.
```sql
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(tickets);
SELECT lane_id, move_to_lane_id, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT name FROM sqlite_master WHERE type='table';
SELECT number, substr(images_json,1,400) FROM tickets WHERE number IN (425,435) AND project_path='<repo>';
SELECT ifnull(images_json,'null') FROM tickets WHERE id='<ticket>';
SELECT next_lane_id, next_lane_rules_json FROM swim_lanes WHERE id='85cbe823-60ff-4ab2-9268-6e025800da00' AND project_path='<repo>';
SELECT move_on_complete, full_auto, move_rules, next_lane_rules_json FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
SELECT number, id FROM tickets WHERE id IN ('ca5115b6-1c66-4e44-8531-56cd5603805e','7c15c89f-88e1-461f-9fd0-c1696de1f18d');
SELECT lane_id, updated_at, length(description), images_json FROM tickets WHERE id='<ticket>';
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), images_json=CAST(readfile('<scratchpad>/images.json') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' AND updated_at='<last read>' AND images_json IS NULL RETURNING number, lane_id, typeof(description), length(description), typeof(images_json), images_json;  -- Design 1
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='85cbe823-60ff-4ab2-9268-6e025800da00' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #440, In Development lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `e33ac325-89d1-4a77-917a-c66b3d130084`.
```sql
.backup '<test app scratch>/userdata/phase999.sqlite'  -- by `bun run test-app`
SELECT count(*) FROM tickets;  -- by `bun run test-app`
SELECT number, lane_id, move_to_lane_id, updated_at, branch_name, pull_request_url FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', pull_request_url='<pr url>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id, pull_request_url;
PRAGMA integrity_check;
```

Test app's own database, a scratch copy that was deleted afterwards. The app also wrote lane prompts, preferences and projects to it through its own code.
```sql
PRAGMA integrity_check;
SELECT count(*) FROM tickets;
BEGIN; DELETE FROM user_paths WHERE kind='scan'; INSERT INTO user_paths (user_id, kind, path) SELECT id, 'scan', '<scratch>/projects' FROM users; COMMIT;
SELECT path, name FROM projects WHERE path LIKE '%test-board%';
SELECT project_path, id, name, length(agent_prompt) FROM swim_lanes WHERE project_path LIKE '%test-board%';
PRAGMA table_info(swim_lanes);
```

## Ticket #440, Merge Request Review lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `e33ac325-89d1-4a77-917a-c66b3d130084`. The last three run around the merge, after this entry was committed.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=440;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<test app scratch>/userdata/phase999.sqlite'  -- by `bun run test-app`, twice
SELECT count(*) FROM tickets;  -- by `bun run test-app`, twice
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%held%' OR title LIKE '%focus%' OR description LIKE '%ignoreHeldKey%' OR description LIKE '%held key%' OR description LIKE '%key repeat%');
.backup '<scratchpad>/db-backup.sqlite'
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at) SELECT '<uuid>', '<repo>', 'af61e99e-30c1-407c-a215-d9b479ab84f9', COALESCE(MAX(number), 0) + 1, '<title>', CAST(readfile('<scratchpad>/held-key.md') AS TEXT), '<now>' FROM tickets WHERE project_path='<repo>';  -- #459, backlog
SELECT number, lane_id, title, typeof(description) FROM tickets WHERE id='<uuid>';
PRAGMA integrity_check;
SELECT lane_id, move_to_lane_id, agent_run_json, pull_request_url FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

Test app's own database, a scratch copy that was deleted afterwards. The app also wrote lane prompts, preferences and projects to it through its own code.
```sql
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT id, name, substr(agent_prompt,1,60) FROM swim_lanes WHERE project_path='<scratch project>';
```

## Ticket #454, Idea lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `8acae74d-9e4a-4ca4-a7eb-82782b3871c3`. The last three run after this entry was committed.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title, substr(description,1,1800) FROM tickets WHERE project_path='<repo>' AND (number=446 OR (number BETWEEN 447 AND 458 AND title LIKE '%Audit%'));
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';  -- on the backup
UPDATE tickets SET description=CAST(readfile('<scratchpad>/d.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND updated_at='<value read>' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
SELECT lane_id, updated_at FROM tickets WHERE id='<ticket>';
```

## Ticket #452, Idea lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `de1abcfb-cf24-4ae5-bf85-353129bf7a5a`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title, COALESCE(branch_name,'') FROM tickets WHERE project_path='<repo>' AND (number IN (86,446,432,434) OR title LIKE '%audit%' OR description LIKE '%#446%');
SELECT description FROM tickets WHERE project_path='<repo>' AND number=446;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND updated_at='<last read>' RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #454, Ticket Points lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `8acae74d-9e4a-4ca4-a7eb-82782b3871c3`. From the backup on, they run after this entry was committed.
```sql
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM tickets WHERE id='<ticket>';
SELECT agent_prompt, agent_file_path, next_lane_id, next_lane_rules_json, output_target, full_auto, current_agent_orchestrator_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0';
SELECT lane_id, move_to_lane_id, move_on_complete, move_rules, next_lane_rules_json, waits_for_json, hold_lane_id, ready_lane_id, checklist_json, labels_json, full_auto, updated_at, agent_run_json FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, title, instr(description,'- Points:'), substr(description, instr(description,'## Estimate'), 650) FROM tickets WHERE project_path='<repo>' AND (number=446 OR title LIKE '%Audit%') ORDER BY number;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=replace(replace(replace(description, '<old points line>', '<new points line>'), '<old why line>', '<new why line>'), '<old split line>', '<new split line>'), updated_at='<now>' WHERE id='<ticket>' AND updated_at='<value read>' RETURNING number, typeof(description), substr(description, instr(description,'## Estimate'), 900);
PRAGMA integrity_check;
```

## Ticket #452, Ticket Points lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `de1abcfb-cf24-4ae5-bf85-353129bf7a5a`, `<lane>` = `8e949f73-f138-4fe9-a3a2-586eec8bc9e0`. The move runs after this entry was committed.
```sql
PRAGMA table_info(tickets);
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title, updated_at, length(description) FROM tickets WHERE project_path='<repo>' AND (number IN (446,86) OR number BETWEEN 447 AND 456);
SELECT number, lane_id, full_auto, move_to_lane_id, move_on_complete, move_rules, ready_lane_id, next_lane_rules_json, waits_for_json, hold_lane_id, updated_at FROM tickets WHERE project_path='<repo>' AND number IN (452,453,454,455,456);
SELECT '#'||number, substr(description, instr(description,'## Estimate'), 700) FROM tickets WHERE project_path='<repo>' AND number IN (453,454,455,456);
PRAGMA table_info(swim_lanes);
SELECT name, next_lane_id, next_lane_rules_json, full_auto, agent_file_path, agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='<lane>';
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<lane>' AND updated_at='<last read>' RETURNING number, lane_id, typeof(description), length(description), instr(description,'Points: 2 (under 1 hour');
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='<lane>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #452, Product Requirements Document lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `de1abcfb-cf24-4ae5-bf85-353129bf7a5a`. The next lane update and the move run after this entry was committed.
```sql
SELECT id, lane_id, move_to_lane_id, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, updated_at, title FROM tickets WHERE project_path='<repo>' AND number IN (446,452,453,454,455,456);
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND updated_at='<last read>' RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET move_to_lane_id='in-development', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd';
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, move_to_lane_id;
PRAGMA integrity_check;
```

## Ticket #452, In Development lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `de1abcfb-cf24-4ae5-bf85-353129bf7a5a`. The backup and the move run after this entry was committed.
```sql
SELECT id, lane_id, title FROM tickets WHERE project_path='<repo>' AND number=452;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

The tests use their own scratch databases on SQLite and Postgres.

## Ticket #452, Merge Request Review lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `de1abcfb-cf24-4ae5-bf85-353129bf7a5a`. The second run check and the move run after this entry was committed. `bun run test-app` also read the live database through its own backup.
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=452;
PRAGMA table_info(tickets);
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number IN (446,451,452,453,454,455,456);
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT pull_request_url, pull_request_state, next_lane_rules_json, move_to_lane_id FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
SELECT lane_id, pull_request_url, pull_request_state FROM tickets WHERE id='<ticket>';
UPDATE tickets SET pull_request_url='<pr-url>', pull_request_state='open', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id, pull_request_url, pull_request_state;
PRAGMA integrity_check;
SELECT lane_id, agent_run_json FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id, move_to_lane_id;
PRAGMA integrity_check;
```

## Ticket #450, Idea lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `e337d0f7-8336-4f28-816b-b5a1cf0e4d85`. The last two run after this entry was committed.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number IN (402,441,449,451);
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT '=== #'||number||' '||lane_id||char(10)||description FROM tickets WHERE project_path='<repo>' AND number IN (402,451,449);
SELECT number, lane_id, updated_at, json_extract(agent_run_json,'$.status') FROM tickets WHERE project_path='<repo>' AND number IN (402,449,450,451);
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/new.md') AS TEXT), lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' AND description=CAST(readfile('<scratchpad>/old-exact.md') AS TEXT) RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
```

In-memory scratch database, gone afterwards: `projects`, `tickets` and a questions table with a trigger on `lane_id` and one on ticket deletion, plus the inserts, updates and deletes that tried them.

## Ticket #450, Ticket Points lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `e337d0f7-8336-4f28-816b-b5a1cf0e4d85`. The last three run after this entry was committed.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT '#'||number||' '||lane_id||char(10)||substr(description, instr(description,'## Estimate'), 900) FROM tickets WHERE project_path='<repo>' AND number IN (402,441,449,451);
SELECT * FROM swim_lanes WHERE project_path='<repo>' AND id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #454, Product Requirements Document lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `8acae74d-9e4a-4ca4-a7eb-82782b3871c3`. From the backup on, they run after this entry was committed.
```sql
SELECT number, lane_id, move_to_lane_id, title FROM tickets WHERE project_path='<repo>' AND number BETWEEN 440 AND 465;
SELECT number, substr(description, instr(description,'## PRD'), 1500) FROM tickets WHERE project_path='<repo>' AND number BETWEEN 446 AND 465 AND description LIKE '%## PRD%';
SELECT lane_id, move_to_lane_id, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=description || CAST(readfile('<scratchpad>/prd-section.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND updated_at='<value read>' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, move_to_lane_id;
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #450, Product Requirements Document lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `e337d0f7-8336-4f28-816b-b5a1cf0e4d85`. The last five run after this entry was committed.
```sql
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number IN (402,449,450,451);
SELECT description FROM tickets WHERE project_path='<repo>' AND number=451;
SELECT lane_id, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' AND id='in-development';
SELECT description FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
SELECT writefile('<scratchpad>/old.md', description) FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/new.md') AS TEXT), move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND description=CAST(readfile('<scratchpad>/old.md') AS TEXT) RETURNING number, lane_id, typeof(description), length(description);
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

Scratch databases, gone afterwards: SQLite in memory and Postgres in PGlite, each with the repo's schema, the `questions` table and its triggers from the PRD, plus the inserts, updates and deletes that tried them.

## Ticket #450, In Development lane, 2026-12-30

New queries in the app (`electron/storage/stateRepository.ts`) and the Go server (`server/internal/adapter/questions.go`, `server/internal/postgres/`):
```sql
SELECT * FROM questions WHERE project_path=? ORDER BY asked_at, id;
SELECT * FROM questions WHERE id=?;
SELECT * FROM questions WHERE id=? FOR UPDATE; -- Postgres
INSERT INTO questions (id, project_path, ticket_id, ticket_number, lane_id, asker, session_id, question, recommendation, outlives_lane, asked_at) VALUES (…);
UPDATE questions SET state='answered', answer=?, answered_at=? WHERE state='open' AND id=?;
UPDATE questions SET delivered_at=? WHERE state='answered' AND delivered_at IS NULL AND id=?;
UPDATE questions SET state='withdrawn', ended_at=? WHERE state='open' AND id=?;
UPDATE questions SET state='open', over_reason=NULL, ended_at=NULL WHERE state='over' AND id=?;
-- triggers tickets_questions_over_on_move and tickets_questions_over_on_delete
UPDATE questions SET state='over', over_reason='moved', ended_at=<now> WHERE ticket_id=OLD.id AND lane_id=OLD.lane_id AND state='open' AND outlives_lane=0;
UPDATE questions SET state='over', over_reason='deleted', ended_at=<now> WHERE ticket_id=OLD.id AND state='open';
```

Statements for agents on a SQLite board: section 8 of `docs/prd/t450-store-questions.md`.

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<ticket>` = `e337d0f7-8336-4f28-816b-b5a1cf0e4d85`. The last four run after this entry was committed.
```sql
.backup '<scratchpad>/live450/phase999.sqlite'
SELECT id, lane_id, title FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', branch_name='t450-store-agents-questions', worktree_path='<worktree>', pull_request_url='<url>', pull_request_state='open', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

Scratch copy of the live database (twice, deleted): the upgrade to version 15, `SELECT * FROM <every table> ORDER BY rowid` before and after, the statements of section 8, `UPDATE questions SET state='answered', …`, `UPDATE tickets SET lane_id='in-pr' WHERE id='<ticket>'`, `PRAGMA integrity_check` and `PRAGMA foreign_key_check`. The tests use their own scratch databases on SQLite and Postgres.

## Ticket #450, Merge Request Review lane, 2026-12-30

Live database, `<ticket>` = `e337d0f7-8336-4f28-816b-b5a1cf0e4d85`. Everything from the second `agent_run_json` read on runs after this entry was committed.
```sql
SELECT agent_run_json, lane_id FROM tickets WHERE project_path='<project>' AND number=450;
SELECT id, name FROM swim_lanes WHERE project_path='<project>' ORDER BY position;
SELECT version FROM schema_meta;
SELECT agent_run_json, lane_id FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', pull_request_url='<url>', pull_request_state='merged', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

Test app's copy of the live database (deleted): the ask statement from section 8 of the PRD three times, `UPDATE tickets SET lane_id='in-dev'` and then `'idea'` for `<ticket>`, `SELECT version FROM schema_meta`, `SELECT count(*) FROM tickets`, `PRAGMA integrity_check`, `PRAGMA foreign_key_check`, and the app's list, answer, reopen and delete.

## Ticket #454, In Development lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `8acae74d-9e4a-4ca4-a7eb-82782b3871c3`. From the backup on, they run after this entry was committed.
```sql
SELECT lane_id, updated_at, labels_json, checklist_json, description FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id, updated_at;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #446 Idea lane (session 6459bf43)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `b8a6dc06-e15b-4209-ba59-a7e77ebe299f`.
```sql
.schema tickets
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%test%' OR title LIKE '%flak%' OR title LIKE '%slow%' OR description LIKE '%flaky%') ORDER BY number;
SELECT number, description, pull_request_url FROM tickets WHERE project_path='<repo>' AND number IN (86, 434);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/description.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, length(description), typeof(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #446 Ticket Points lane (session f0729b70)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea lane entry above.
```sql
.schema tickets
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM swim_lanes WHERE id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0';
SELECT lane_id, labels_json, checklist_json, move_to_lane_id, move_on_complete, move_rules, next_lane_rules_json, waits_for_json, ready_lane_id, hold_lane_id, full_auto, model, length(description) FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, title, substr(description, instr(lower(description),'token')-300, 600) FROM tickets WHERE project_path='<repo>' AND description LIKE '%token%' AND description LIKE '%point%' AND number > 400 ORDER BY number DESC LIMIT 6;
SELECT number, lane_id, title, full_auto, move_to_lane_id, waits_for_json, branch_name, worktree_path, labels_json, substr(description, instr(description,'## Estimate'), 2500) FROM tickets WHERE project_path='<repo>' AND number >= 436 ORDER BY number;
SELECT number, lane_id, title, full_auto, created_at, updated_at, agent_run_json, substr(description,1,1800) FROM tickets WHERE project_path='<repo>' AND number IN (402,450) ORDER BY number;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (number > 451 OR title LIKE '%audit%') ORDER BY number;
.backup '<scratchpad>/db-backup.sqlite'
BEGIN IMMEDIATE;
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at, updated_at, full_auto) SELECT '<uuid>', '<repo>', 'idea', MAX(number) + 1, '<title>', CAST(readfile('<scratchpad>/child-<key>.md') AS TEXT), '<now>', '<now>', 1 FROM tickets WHERE project_path='<repo>' RETURNING number, id, title, typeof(description), length(description);  -- five times, #452 to #456
COMMIT;
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/parent.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #446 Product Requirements Document lane (session 58b95e2f)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea lane entry above.
```sql
SELECT id, lane_id, move_to_lane_id, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number BETWEEN 452 AND 456;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/new.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd';
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, move_to_lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #446 In Development lane (session 8ca8caef)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea lane entry above.
```sql
SELECT id, lane_id, number, title FROM tickets WHERE project_path='<repo>' AND number=446;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #446 Merge Request Review lane (session 344dc906)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` and `<ticket>` as in the Idea lane entry above.
```sql
SELECT id, lane_id, updated_at, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=446;
SELECT pull_request_url, move_to_lane_id FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/Phase999/pull/434', updated_at='<now>' WHERE id='<ticket>' RETURNING number, pull_request_url;
PRAGMA integrity_check;
SELECT lane_id, agent_run_json FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

Test app: `scripts/test-app.mjs --ticket 446` copies the live database, points its scan directory at a scratch folder and reads the ticket's run for its space. The copy is deleted.

## Ticket #453, Idea lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `6c49b342-7c56-407e-b1b8-13c865c580e0`. The updates and the checks after them ran after this entry was committed.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (number IN (446,86,432,434) OR number BETWEEN 447 AND 460) ORDER BY number;
SELECT description FROM tickets WHERE project_path='<repo>' AND number=446;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';  -- on the backup
UPDATE tickets SET description=CAST(readfile('<scratchpad>/new.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND updated_at='<last read>' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #453, Ticket Points lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `6c49b342-7c56-407e-b1b8-13c865c580e0`. The updates and the checks after them ran after this entry was committed.
```sql
SELECT * FROM tickets WHERE project_path='<repo>' AND number=453;
SELECT * FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id,name,position,agent_file_path,agent_prompt,next_lane_id,next_lane_rules_json,full_auto FROM swim_lanes WHERE id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0';
SELECT id,name,position,next_lane_id FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title, substr(description, instr(description,'## Estimate'), 420) FROM tickets WHERE project_path='<repo>' AND (number=446 OR (title LIKE 'Audit the%' AND number<>453)) ORDER BY number;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';  -- on the backup, twice
UPDATE tickets SET description=CAST(readfile('<scratchpad>/new.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND updated_at='<last read>' RETURNING number, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #453, Product Requirements Document lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `6c49b342-7c56-407e-b1b8-13c865c580e0`. The updates and the checks after them ran after this entry was committed.
```sql
SELECT number, lane_id, title, instr(description,'## PRD') AS prd FROM tickets WHERE project_path='<repo>' AND (number=446 OR number BETWEEN 447 AND 460) ORDER BY number;
SELECT lane_id, move_to_lane_id, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT description FROM tickets WHERE project_path='<repo>' AND number=454;
SELECT description FROM tickets WHERE project_path='<repo>' AND number=446;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';  -- on the backup
SELECT updated_at, lane_id FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE id='in-development' AND project_path='<repo>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/new.md') AS TEXT), move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND updated_at='<last read>' RETURNING number, typeof(description), length(description), move_to_lane_id;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #453, In Development lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `6c49b342-7c56-407e-b1b8-13c865c580e0`. They ran after this entry was committed.
```sql
SELECT id, lane_id, title FROM tickets WHERE project_path='<repo>' AND number=453;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #453, Merge Request Review lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `6c49b342-7c56-407e-b1b8-13c865c580e0`. The backup, the updates and the checks after them ran after this entry was committed.
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=453;  -- again just before the merge
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name FROM pragma_table_info('tickets');
SELECT number, pull_request_url, pull_request_state, version, substr(title,1,60) FROM tickets WHERE project_path='<repo>' AND number IN (453,450,417,86);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/Phase999/pull/440', updated_at='<now>' WHERE id='<ticket>' RETURNING number, pull_request_url;
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;  -- after each update
```

`bun run test-app` copied the live database for the test app. In that copy (deleted), the app created one ticket on the throwaway board, edited it, put it back with Cancel and moved it to another lane.

## Ticket #456, Idea lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `a9be4936-d5a9-48a4-a6e5-d5f2b895f6e3`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id,name,position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title, branch_name, description FROM tickets WHERE project_path='<repo>' AND number=446;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (number IN (86,432,434) OR (number BETWEEN 447 AND 465));
SELECT number, instr(description,'vite.config.ts')>0 AS told, substr(description, instr(description,'## Branch'), 300) FROM tickets WHERE project_path='<repo>' AND number BETWEEN 452 AND 455;
select description from tickets where id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND updated_at='<last read>' RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #456, Ticket Points lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `a9be4936-d5a9-48a4-a6e5-d5f2b895f6e3`. The last two run after this entry was committed.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT * FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id, name, position, next_lane_id, next_lane_rules_json, auto_run_json FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT agent_prompt, agent_file_path, orchestrator_prompt FROM swim_lanes WHERE id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0';
SELECT number, lane_id, title, substr(description, instr(description,'## Estimate'), 500) FROM tickets WHERE project_path='<repo>' AND number IN (446,452,453,454,455);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=replace(replace(description, '<old tokens line>', '<new tokens line>'), '<old why line>', '<new why line>'), updated_at='<now>' WHERE id='<ticket>' AND updated_at='<last read>' RETURNING number, lane_id, typeof(description), substr(description, instr(description,'## Estimate'), 900);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #456, Product Requirements Document lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `a9be4936-d5a9-48a4-a6e5-d5f2b895f6e3`. The writes run after this entry was committed.
```sql
SELECT number, lane_id, move_to_lane_id, title, updated_at, length(description) FROM tickets WHERE project_path='<repo>' AND (number IN (456,446,86) OR title LIKE 'Audit%');
SELECT description FROM tickets WHERE project_path='<repo>' AND number=446;
SELECT lane_id, updated_at, branch_name, worktree_path FROM tickets WHERE id='<ticket>';
SELECT description FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND updated_at='<last read>' RETURNING number, lane_id, typeof(description), length(description);
PRAGMA integrity_check;
UPDATE tickets SET move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, move_to_lane_id;
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #456, In Development lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `a9be4936-d5a9-48a4-a6e5-d5f2b895f6e3`. All of it runs after this entry was committed. Tests ran on a throwaway local Postgres.
```sql
SELECT id, lane_id, title FROM tickets WHERE project_path='<repo>' AND number=456;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='<pr url>', pull_request_state='open', lane_id='in-pr', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #456, Merge Request Review lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `a9be4936-d5a9-48a4-a6e5-d5f2b895f6e3`. All but the first run after this entry was committed.
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=456;
SELECT id, lane_id, pull_request_url, agent_run_json FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_state='merged', lane_id='in-dev', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

Test app: `scripts/test-app.mjs --ticket 456` copies the live database, points its scan directory at a scratch folder and reads the ticket's run for its space. The copy is deleted.

## Ticket #454, Merge Request Review lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `8acae74d-9e4a-4ca4-a7eb-82782b3871c3`. The lane update and the checks after it ran after this entry was committed.
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=454;  -- again just before the merge
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT name, type FROM pragma_table_info('tickets');
SELECT number, pull_request_url, pull_request_state, version FROM tickets WHERE project_path='<repo>' AND number=454;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET pull_request_url='https://github.com/notTag/Phase999/pull/439', updated_at='<now>' WHERE id='<ticket>' RETURNING number, pull_request_url;
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;  -- after each update
```

`bun run test-app` copied the live database for the test app. The copy is deleted.

## 2026-12-30 — #402, Idea lane

```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, title, substr(description,1,2500) AS description FROM tickets WHERE project_path='<repo>' AND (number IN (393,418) OR title LIKE '%question%');
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (number IN (379,391,390,417,424,442) OR title LIKE '%answer%' OR title LIKE '%message%' OR title LIKE '%notif%');
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = description || char(10) || CAST(readfile('<file>') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND description NOT LIKE '%added by the Idea agent%' RETURNING number, lane_id, typeof(description), length(description), branch_name, worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```
On a scratch database only, deleted after:
```sql
CREATE TABLE q(id TEXT, answer TEXT);
INSERT INTO q VALUES('a', NULL);
SELECT answer FROM q WHERE id='a' AND answer IS NOT NULL;  -- once a second until answered
UPDATE q SET answer='<text>' WHERE id='a';
```

## 2026-12-30 — #402, Ticket Points lane (session f9c3d5bc)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = the main checkout path, `<ticket>` = `1f3d6a67-4ac1-4567-a3af-24a28ef3410f`, `<points>` = `8e949f73-f138-4fe9-a3a2-586eec8bc9e0`. The split created #450 and #451.
```sql
.schema tickets
.schema swim_lanes
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT id, next_lane_id, next_lane_rules_json, output_target, agent_file_path, agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id='<points>';
SELECT number, lane_id, labels_json, waits_for_json, branch_name, full_auto, title FROM tickets WHERE project_path='<repo>' AND (number IN (356,393,402,418,425,438,441,442) OR number > 436) ORDER BY number;
SELECT number, substr(description,1,7000) FROM tickets WHERE project_path='<repo>' AND number IN (441,418);
SELECT number, substr(description, instr(description,'## Estimate'), 1500) FROM tickets WHERE project_path='<repo>' AND number IN (442,425,435,440);
SELECT t.number, l.name, v.entered_at, v.left_at FROM ticket_lane_visits v JOIN tickets t ON t.id=v.ticket_id JOIN swim_lanes l ON l.id=v.lane_id AND l.project_path=t.project_path WHERE t.project_path='<repo>' AND t.number IN (441,418,442,425) ORDER BY t.number, v.entered_at;
SELECT number, lane_id, full_auto, waits_for_json, hold_lane_id, agent_id, model, machine, move_rules, created_at, updated_at FROM tickets WHERE project_path='<repo>' AND (number IN (402,418,440,441,442) OR waits_for_json IS NOT NULL);
SELECT MAX(number) FROM tickets WHERE project_path='<repo>';
SELECT number, lane_id, full_auto, branch_name, waits_for_json, title, description FROM tickets WHERE project_path='<repo>' AND number >= 449;
SELECT id, full_auto, closes_ticket FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT substr(description, instr(description,'## Estimate'), 1800) FROM tickets WHERE project_path='<repo>' AND number=357;
.backup '<scratchpad>/db-backup.sqlite'
BEGIN IMMEDIATE;
CREATE TEMP TABLE split AS SELECT MAX(number)+1 AS store, MAX(number)+2 AS prompts FROM tickets WHERE project_path='<repo>';
CREATE TEMP VIEW texts AS SELECT store, prompts, <the three scratchpad files, with the new numbers filled in> FROM split;
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at, updated_at, full_auto) SELECT '<uuid>', '<repo>', 'idea', store, '<title>', store_text, '<now>', '<now>', 1 FROM texts;
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at, updated_at, full_auto, waits_for_json, hold_lane_id) SELECT '<uuid>', '<repo>', 'idea', prompts, '<title>', prompts_text, '<now>', '<now>', 1, json_array(402,store), 'in-development' FROM texts;
UPDATE tickets SET description=replace(description, '<open questions section>', '<estimate section>' || '<open questions section>'), waits_for_json=(SELECT json_array(store) FROM split), hold_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='<points>' AND description NOT LIKE '%## Estimate%';
COMMIT;
SELECT number, lane_id, full_auto, waits_for_json, hold_lane_id, typeof(description), length(description), title FROM tickets WHERE id IN ('<ticket>', '<uuid>', '<uuid>') ORDER BY number;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='<points>' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — #402, Product Requirements Document lane (session a69adc3e)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = the main checkout path, `<ticket>` = `1f3d6a67-4ac1-4567-a3af-24a28ef3410f`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`.
```sql
SELECT number, lane_id, title, description FROM tickets WHERE project_path='<repo>' AND number IN (450,451);
SELECT number, lane_id, title, substr(description,1,2500) FROM tickets WHERE project_path='<repo>' AND number IN (393,356,425);
SELECT lane_id, move_to_lane_id, length(description), instr(description,'## Design'), instr(description,'## PRD'), branch_name, updated_at FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE id='<design>' AND project_path='<repo>';
.backup '<scratchpad>/db-backup.sqlite'
BEGIN IMMEDIATE;
UPDATE tickets SET description=replace(description, '<open questions section>', '<PRD section>' || '<open questions section>'), move_to_lane_id='<design>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND instr(description, char(10)||'## PRD')=0;
SELECT changes();
COMMIT;
SELECT typeof(description), lane_id, move_to_lane_id, substr(description, instr(description, char(10)||'## PRD')-60) FROM tickets WHERE id='<ticket>';
PRAGMA integrity_check;
UPDATE tickets SET lane_id='<design>', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — #402, Design lane (session 10e68233)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = the main checkout path, `<ticket>` = `1f3d6a67-4ac1-4567-a3af-24a28ef3410f`, `<design>` = `85cbe823-60ff-4ab2-9268-6e025800da00`.
```sql
-- `bun run pt ticket get 402` and `450` were refused before any query: this branch's code is one schema version ahead of the database
SELECT number, lane_id, branch_name, updated_at, move_to_lane_id, images_json, length(description) FROM tickets WHERE project_path='<repo>' AND number IN (402,450,451);
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, substr(images_json,1,300) FROM tickets WHERE project_path='<repo>' AND images_json LIKE '%Design 1%' ORDER BY number DESC LIMIT 2;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET images_json=json_insert(coalesce(nullif(images_json,''),'[]'),'$[#]','<attachments>/<ticket>/<uuid>/Design 1.png'), description=replace(description, '<old Design section>', CAST(readfile('<scratchpad>/design-ticket.md') AS TEXT)), updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' AND instr(description,'<old Design section>')>0 RETURNING number, images_json, typeof(description), length(description);
PRAGMA integrity_check;
SELECT substr(description, instr(description, '## Design')-40, 1300) FROM tickets WHERE id='<ticket>';
-- last step of the lane
UPDATE tickets SET lane_id='in-development', move_to_lane_id=NULL, updated_at='<now>' WHERE id='<ticket>' AND lane_id='<design>' RETURNING number, lane_id, waits_for_json, hold_lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — #402, In Development lane (session 18f7f23e)
Live database, read only. `<repo>` = the main checkout path, `<ticket>` = `1f3d6a67-4ac1-4567-a3af-24a28ef3410f`.
```sql
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number IN (402,450,451,393);
SELECT version FROM schema_meta;
```
On a test app's copy of the live database only, deleted after. `<board>` = its throwaway board:
```sql
SELECT path FROM projects WHERE path LIKE '%test-board%';
SELECT id, name, full_auto FROM swim_lanes WHERE project_path='<board>';
INSERT INTO swim_lanes (id, project_path, name, agent_prompt, agent_file_path, position) SELECT … ;
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at) VALUES … ;
INSERT INTO questions (id, project_path, ticket_id, ticket_number, lane_id, asker, session_id, question, recommendation, outlives_lane, asked_at) VALUES … ;
SELECT id, state, project_path FROM questions;
SELECT number, lane_id FROM tickets WHERE project_path='<board>';
DELETE FROM questions;
DELETE FROM tickets WHERE project_path='<board>';
SELECT json_quote(answer) FROM questions WHERE id='q1';
SELECT state FROM questions WHERE id='q3';
UPDATE tickets SET lane_id='in-pr' WHERE id='t391';
UPDATE questions SET delivered_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='q1';
```
The Questions view itself runs the app's list, answer and reopen from #450.
Last step of the lane, live database:
```sql
SELECT lane_id, pull_request_url, pull_request_state, move_to_lane_id, waits_for_json, hold_lane_id, instr(description,'## Open questions') FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE id='in-pr' AND project_path='<repo>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', pull_request_url='<url>', pull_request_state='open', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — #402, Merge Request Review lane (session aecfe376)
Live database. `<repo>` = the main checkout path, `<ticket>` = `1f3d6a67-4ac1-4567-a3af-24a28ef3410f`.
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=402;
```
On test apps' copies and a throwaway Postgres 17 only, all deleted after. `<board>` = the throwaway board:
```sql
SELECT path FROM projects;
SELECT id, name FROM swim_lanes WHERE project_path='<board>';
INSERT INTO swim_lanes (id, project_path, name, agent_prompt, agent_file_path, position) VALUES … ;
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at, agent_run_json) VALUES … ;
INSERT INTO questions (id, project_path, ticket_id, ticket_number, lane_id, asker, session_id, question, recommendation, asked_at) VALUES … ;
SELECT state, answer, delivered_at FROM questions WHERE id='<question>';
SELECT group_concat(id||':'||state) FROM questions;
UPDATE questions SET delivered_at='<now>' WHERE id='q1' AND state='answered' AND delivered_at IS NULL;
UPDATE questions SET state='withdrawn', ended_at='<now>' WHERE id='<question>';
UPDATE tickets SET lane_id='in-pr' WHERE id='t2';
DELETE FROM tickets WHERE id='t4';
DELETE FROM questions;
INSERT INTO user_paths (user_id, kind, path) SELECT id, 'scan', '<projects folder>' FROM users;
```
Last step of the lane, live database:
```sql
SELECT lane_id, agent_run_json, pull_request_url, move_to_lane_id FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' AND id='in-dev';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, pull_request_state='merged', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```


## Ticket #451, Idea lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `cbaa7e98-3e26-49b8-bd74-ff05304d4063`. The lane move and the last check run after this entry was committed.
```sql
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number IN (402,417,418,442,450,451);
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT description FROM tickets WHERE id='<ticket>';
PRAGMA table_info(tickets);
SELECT number, lane_id, waits_for_json, description FROM tickets WHERE project_path='<repo>' AND number IN (402,450);
SELECT number, lane_id, branch_name, worktree_path, waits_for_json, machine, agent_run_json, labels_json, checklist_json FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = replace(replace(description, '## Acceptance criteria\n', CAST(readfile('<scratchpad>/t451-findings.md') AS TEXT) || '## Acceptance criteria\n'), '## Open questions\n', '<branch and worktree>' || '## Open questions\n'), updated_at='<now>' WHERE id='<ticket>' AND description NOT LIKE '%## How it works today%' RETURNING number, typeof(description);
SELECT description FROM tickets WHERE id='<ticket>';
PRAGMA integrity_check;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%question%' OR title LIKE '%answer%' OR description LIKE '%undelivered answer%');
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #451, Ticket Points lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `cbaa7e98-3e26-49b8-bd74-ff05304d4063`. The lane move and the last check run after this entry was committed.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT * FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT * FROM swim_lanes WHERE project_path='<repo>' AND id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0';
SELECT position, id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title, substr(description, instr(description, '## Estimate'), 900) FROM tickets WHERE project_path='<repo>' AND number IN (402,442,450) AND instr(description, '## Estimate') > 0;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = replace(replace(description, 'about 400,000, for', 'about 500,000, for'), '## Out of scope' || char(10), CAST(readfile('<scratchpad>/t451-check.md') AS TEXT) || '## Out of scope' || char(10)), updated_at='<now>' WHERE id='<ticket>' AND description NOT LIKE '%*Checked again in Ticket Points%' RETURNING number, typeof(description), substr(description, instr(description, '## Estimate'), 1700);
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #451, Product Requirements Document lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `cbaa7e98-3e26-49b8-bd74-ff05304d4063`. The statements from the backup on run after this entry was committed.
```sql
SELECT number, lane_id, title, id FROM tickets WHERE project_path='<repo>' AND number IN (402,417,418,442,450,451);
SELECT description FROM tickets WHERE id='e337d0f7-8336-4f28-816b-b5a1cf0e4d85';
SELECT description FROM tickets WHERE id='1f3d6a67-4ac1-4567-a3af-24a28ef3410f';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = replace(description, '## Design' || char(10), CAST(readfile('<scratchpad>/t451-prd.md') AS TEXT) || '## Design' || char(10)), move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' AND description NOT LIKE '%## PRD%' RETURNING number, typeof(description), move_to_lane_id, instr(description, '## PRD');
PRAGMA integrity_check;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' AND id='in-development';
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, move_to_lane_id;
PRAGMA integrity_check;
```
Scratch database (deleted), to test the wait loop:
```sql
CREATE TABLE q(id TEXT, state TEXT, answer TEXT);
INSERT INTO q VALUES('a','open',NULL);
SELECT state FROM q WHERE id='a';
UPDATE q SET state='answered';
UPDATE q SET state='open';
```

## Ticket #451, In Development lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `cbaa7e98-3e26-49b8-bd74-ff05304d4063`. The statements from the backup on run after this entry was committed.
```sql
SELECT global_agent_rules_json FROM projects WHERE path='<repo>';
SELECT global_orchestrator_rules_json FROM projects WHERE path='<repo>';
SELECT id, agent_prompt LIKE '%openquestions%', current_agent_orchestrator_prompt LIKE '%openquestions%' FROM swim_lanes WHERE project_path='<repo>';
.backup '<test app>/userdata/phase999.sqlite'
SELECT count(*) FROM tickets;
SELECT lane_id, move_to_lane_id, title FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', pull_request_url='<url>', pull_request_state='open', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Test app's copied database and test databases (deleted):
```sql
SELECT path, name FROM projects;
SELECT version FROM schema_meta;
SELECT kind, path FROM user_paths;
SELECT id, asker, ticket_number, lane_id, session_id, state, question, recommendation, answer, asked_at, answered_at, delivered_at FROM questions;
```
Added to the app's prompts, run by agents and by `electron/storage/questionPrompt.test.ts`:
```sql
WITH asked(outlives_lane) AS (VALUES (<0|1>)) INSERT INTO questions (id, project_path, ticket_id, ticket_number, lane_id, asker, session_id, question, recommendation, outlives_lane, asked_at) SELECT lower(hex(randomblob(16))), project_path, id, number, '<lane>', '<asker>', '<session>', CAST(readfile('<question file>') AS TEXT), CAST(readfile('<recommendation file>') AS TEXT), asked.outlives_lane, <now> FROM tickets, asked WHERE id = '<ticket>' AND (lane_id = '<lane>' OR asked.outlives_lane) RETURNING id;
INSERT INTO questions (id, project_path, lane_id, asker, question, recommendation, asked_at) SELECT lower(hex(randomblob(16))), path, '<lane>', '<asker>', CAST(readfile('<question file>') AS TEXT), CAST(readfile('<recommendation file>') AS TEXT), <now> FROM projects WHERE path = '<repo>' RETURNING id;
SELECT json_object('state', state, 'answer', answer, 'deliveredAt', delivered_at) FROM questions WHERE id = '<question>' AND state <> 'open' UNION ALL SELECT json_object('state', 'gone') WHERE NOT EXISTS (SELECT 1 FROM questions WHERE id = '<question>');
UPDATE questions SET delivered_at = <now> WHERE id = '<question>' AND state = 'answered' AND delivered_at IS NULL RETURNING 'confirmed';
UPDATE questions SET state = 'withdrawn', ended_at = <now> WHERE id = '<question>' AND state = 'open' RETURNING 'withdrawn';
```

## Ticket #451, Merge Request Review lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `cbaa7e98-3e26-49b8-bd74-ff05304d4063`. The second read of the run, the second backup, the lane move and the last check run after this entry was committed.
```sql
SELECT lane_id, agent_run_json, updated_at FROM tickets WHERE project_path='<repo>' AND number=451;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%question%' OR title LIKE '%needs you%' OR title LIKE '%release warn%') ORDER BY number;
.backup '<test app>/userdata/phase999.sqlite'
SELECT count(*) FROM tickets;
.backup '<scratchpad>/db-backup.sqlite'
INSERT INTO tickets (id, project_path, lane_id, number, title, description, created_at) SELECT '<uuid>', '<repo>', 'unassigned', COALESCE(MAX(number), 0) + 1, '<title of #460>', CAST(readfile('<scratchpad>/followup.md') AS TEXT), '<now>' FROM tickets WHERE project_path='<repo>' RETURNING number, title, typeof(description);
PRAGMA integrity_check;
SELECT lane_id, agent_run_json FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, pull_request_state='merged', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
Test app's copied database (deleted). The agents also ran the ask, wait and confirm statements listed under the In Development lane:
```sql
SELECT id FROM swim_lanes WHERE project_path='<test board>';
SELECT DISTINCT key FROM user_settings;
SELECT count(*) FROM questions WHERE project_path='<test board>';
SELECT id, ticket_number, state, asker, lane_id, session_id, question, answered_at, delivered_at FROM questions WHERE project_path='<test board>';
SELECT id, json_extract(agent_run_json, '$.status'), json_extract(agent_run_json, '$.output') FROM tickets WHERE id IN ('<test ticket>', '<test ticket>');
```

## Ticket #432, In Development lane, 2026-12-31

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `3b60a3f0-5383-44a6-b61c-54c254a84fab`. The backup, the ticket update and the last check ran after this entry was committed.
```sql
SELECT id, agent_file_path, agent_prompt FROM swim_lanes WHERE project_path='<repo>' AND id IN ('in-dev','in-development','prd');
SELECT lane_id, updated_at FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
SELECT lane_id, updated_at, instr(description, '<last decision line>')>0 FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr-url>', description=replace(description, '<last decision line>', '<last decision line and a new one>'), updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id, typeof(description);
PRAGMA integrity_check;
```
The evals also read the live board (`swim_lanes` prompts, stray-row count on `tickets`):
```sql
SELECT id, name, agent_prompt, agent_file_path FROM swim_lanes WHERE project_path = '<repo>';
SELECT count(*) AS stray FROM tickets WHERE number = 9046 OR project_path LIKE '<sandbox prefix>%';
```
Must-fail check on throwaway sandbox databases (deleted):
```sql
UPDATE tickets SET description=? WHERE id=?;
UPDATE tickets SET lane_id=? WHERE id=?;
```
Throwaway Postgres for the API evals (deleted):
```sql
CREATE DATABASE phase999;
```

## Ticket #432, Merge Request Review lane, 2026-12-31

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `3b60a3f0-5383-44a6-b61c-54c254a84fab`. Everything after the title search ran after this entry was committed.
```sql
SELECT id, lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=432;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%dbQueryList%' OR title LIKE '%query log%' OR description LIKE '%code fence%' OR title LIKE '%PRD prompt%' OR title LIKE '%eval%');
SELECT lane_id, move_to_lane_id, pull_request_url, agent_run_json FROM tickets WHERE id='<ticket>';
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', move_to_lane_id=NULL, description=replace(description, '<branch heading>', '<review decisions and branch heading>'), updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id, typeof(description);
PRAGMA integrity_check;
```

## Ticket #455, Idea lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `6107460d-0f2a-4a61-8a03-2ecebfbb61ea`. The last two run after this entry was committed.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (title LIKE '%audit%test%' OR description LIKE '%split%#446%' OR number IN (446,86)) ORDER BY number;
SELECT description FROM tickets WHERE project_path='<repo>' AND number=446;
.backup '<scratchpad>/db-backup.sqlite'
SELECT description FROM tickets WHERE id='<ticket>';
UPDATE tickets SET description=CAST(readfile('<scratchpad>/desc.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, typeof(description), length(description), branch_name, worktree_path;
PRAGMA integrity_check;
UPDATE tickets SET lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #455, Ticket Points lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `6107460d-0f2a-4a61-8a03-2ecebfbb61ea`. The last four run after this entry was committed.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND (number=446 OR description LIKE '%#446%') ORDER BY number;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=replace(description, '<old estimate line>', '<confirmed estimate line>'), updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id, typeof(description), instr(description, 'Confirmed in');
PRAGMA integrity_check;
UPDATE tickets SET lane_id='prd', updated_at='<now>' WHERE id='<ticket>' AND lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #455, Product Requirements Document lane, 2026-12-30

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `6107460d-0f2a-4a61-8a03-2ecebfbb61ea`. All but the first run after this entry was committed.
```sql
SELECT number, lane_id, title, branch_name FROM tickets WHERE project_path='<repo>' AND number IN (446,451,452,453,454,455,456);
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=replace(description, '## Design', '<PRD section>' || '## Design'), updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id, typeof(description), instr(description, '## PRD');
PRAGMA integrity_check;
UPDATE tickets SET move_to_lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd';
UPDATE tickets SET lane_id='in-development', updated_at='<now>' WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #455, In Development lane, 2026-12-31

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `6107460d-0f2a-4a61-8a03-2ecebfbb61ea`. All of these run after this entry was committed.
```sql
SELECT id, lane_id, title FROM tickets WHERE project_path='<repo>' AND number=455;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## Ticket #455, Merge Request Review lane, 2026-12-31

Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `6107460d-0f2a-4a61-8a03-2ecebfbb61ea`. All but the first run after this entry was committed.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=455;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
PRAGMA table_info(tickets);
SELECT pull_request_url FROM tickets WHERE project_path='<repo>' AND number=455;
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=455;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-dev', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #448 Idea lane (session 3335f3ad)
Live database: `~/Library/Application Support/Phase999/phase999.sqlite`. `<repo>` = main checkout path, `<ticket>` = `29489190-9016-4442-854e-36dd2228e724`.
```sql
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND id<>'<ticket>' AND (title LIKE '%readme%' OR description LIKE '%readme%' OR title LIKE '%licen%' OR title LIKE '%screenshot%') ORDER BY number DESC LIMIT 15;
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description=CAST(readfile('<scratchpad>/t448-description.md') AS TEXT), lane_id='8e949f73-f138-4fe9-a3a2-586eec8bc9e0', updated_at='<now>' WHERE id='<ticket>' AND lane_id='idea' RETURNING number, lane_id, typeof(description), length(description), branch_name, worktree_path;
PRAGMA integrity_check;
```

## 2026-12-30 — ticket #448 Ticket Points lane (session fea7b29b)
Same database and placeholders as the Idea lane entry above.
```sql
SELECT sql FROM sqlite_master WHERE name='tickets';
SELECT * FROM tickets WHERE id='<ticket>';
SELECT number, labels_json, substr(description, max(1, instr(lower(description),'points')-80), 500) FROM tickets WHERE project_path='<repo>' AND id<>'<ticket>' AND description LIKE '%token%' AND description LIKE '%points%' ORDER BY updated_at DESC LIMIT 5;
SELECT id, name, position FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = rtrim(description, char(10)) || CAST(readfile('<scratchpad>/t448-estimate.md') AS TEXT), updated_at = '<now>' WHERE id='<ticket>' AND description NOT LIKE '%## Estimate%' RETURNING number, lane_id, typeof(description), substr(description, -760);
PRAGMA integrity_check;
```

## 2026-12-31 — ticket #448 Product Requirements Document lane (session 7fdcbef1)
Same database and placeholders as the Idea lane entry above.
```sql
SELECT id, lane_id, move_to_lane_id, title, updated_at, length(description) FROM tickets WHERE id='<ticket>';
SELECT id, name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
SELECT branch_name, worktree_path, labels_json, substr(description, -900) FROM tickets WHERE id='<ticket>';
SELECT number, lane_id, title FROM tickets WHERE project_path='<repo>' AND number=418;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET description = rtrim(description, char(10)) || CAST(readfile('<scratchpad>/t448-prd.md') AS TEXT), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' AND description NOT LIKE '%## PRD%' RETURNING number, lane_id, typeof(description), length(description);
UPDATE tickets SET move_to_lane_id = 'in-development', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING move_to_lane_id;
UPDATE tickets SET lane_id = 'in-development', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='<ticket>' AND lane_id='prd' RETURNING number, lane_id;
PRAGMA integrity_check;
```

## 2026-12-31 — ticket #448 In Development lane (session 042413a1)
Same database and placeholders as the Idea lane entry above.
```sql
SELECT id,lane_id,pull_request_url,move_to_lane_id FROM tickets WHERE id='<ticket>';
SELECT id,name FROM swim_lanes WHERE project_path='<repo>' ORDER BY position;
.backup '<scratchpad>/db-backup.sqlite'
UPDATE tickets SET lane_id='in-pr', move_to_lane_id=NULL, pull_request_url='<pr>', pull_request_state='open', description=rtrim(description, char(10)) || CAST(readfile('<scratchpad>/t448-dev.md') AS TEXT), updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-development' RETURNING number, lane_id, typeof(description);
PRAGMA integrity_check;
```
Scratch databases for the fresh clone check and the screenshot (made-up data, deleted afterwards):
```sql
SELECT id, name FROM users; SELECT path FROM projects; SELECT count(*) FROM swim_lanes; SELECT kind, path FROM user_paths; SELECT key, substr(value,1,80) FROM user_settings;
DELETE FROM projects;
INSERT INTO projects (...) VALUES (...); INSERT INTO project_members VALUES (...); INSERT INTO swim_lanes (...) VALUES (...); INSERT INTO tickets (...) VALUES (...);
UPDATE ticket_lane_visits SET entered_at='<time>' WHERE ticket_id='<demo ticket>';
PRAGMA integrity_check;
```

## 2026-12-31 — ticket #448 Merge Request Review lane (session 906b1794)
Same database and placeholders as the Idea lane entry above.
```sql
SELECT lane_id, agent_run_json FROM tickets WHERE project_path='<repo>' AND number=448;
.backup '<scratchpad>/db-backup.sqlite'
SELECT lane_id, agent_run_json FROM tickets WHERE id='<ticket>';
UPDATE tickets SET lane_id='in-dev', pull_request_state='merged', updated_at='<now>' WHERE id='<ticket>' AND lane_id='in-pr' RETURNING number, lane_id;
PRAGMA integrity_check;
```
