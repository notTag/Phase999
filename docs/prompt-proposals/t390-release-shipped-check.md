---
ticket: 390
lane: in-dev
prompt: orchestrator
---
Merged tickets with no Release run were skipped. The orchestrator now follows every ticket in the lane, checks which ones already shipped, and reads the ticket state from the app instead of a pasted query with an old path.

```diff
@@
-Ticket state:
-sqlite3 -readonly "$HOME/Library/Application Support/Project Tracker/project-tracker.sqlite" 'SELECT number, title, lane_id, branch_name, pull_request_url, version, description FROM tickets WHERE project_path = '\''/Users/nicktag/Code/Projects/Phase999/electron-app'\'' AND ((lane_id = '\''{{lane_id}}'\'' AND json_extract(agent_run_json, '\''$.laneId'\'') = '\''{{lane_id}}'\'') OR number IN (<FOLLOWED>));'
+{{ticket_state}}
@@
-   or its tab is gone while it is still in the in-dev lane.
-4. Ready = still in the in-dev lane and its PR is merged. A ticket that leaves the in-dev lane on its own is dropped from the batch; say so.
-5. When every remaining ticket is ready, run Release once for the whole batch.
+   or its tab is gone while it is still in the in-dev lane and its PR is not merged. A merged ticket may never have had a tab.
+4. Ready = still in the in-dev lane and GitHub says its PR is merged. The saved PR state can be stale, so confirm it and note the merge commit:
+   gh pr view <pr url> --json state,mergeCommit --jq '.state + " " + (.mergeCommit.oid // "")'
+   A ticket that leaves the in-dev lane on its own is dropped from the batch; say so.
+5. When every remaining ticket is ready, run the Shipped check, then run Release once for the batch it leaves. Batch empty: skip Release, nothing is built.
@@
 6. Print a final summary (each ticket: version, final lane, PR url and state), then stay on watch: keep running the ticket query on the same schedule, printing nothing until a ticket enters this lane again, then carry on from step 2. Never exit, kill your own process or close your own tab.
+Shipped check (before every release; a version has shipped only when its GitHub release is published, a tag alone is not enough):
+1. cd {{project_path}} && git fetch --tags origin
+2. For each ready ticket, list the version tags that hold its merge commit, oldest version first:
+   git tag --list 'v*' --contains <merge commit> --sort=v:refname
+3. Its shipped version is the first of those tags for which this prints false (true is a draft, "release not found" means no release):
+   gh release view <tag> --json isDraft --jq .isDraft
+   Any other error: stop the check and try again on the next pass. Never guess a version.
+4. Shipped version found: run the UPDATE of Release step 5 for that ticket's number only, with VERSION set to the tag without its "v". Then close its tab as in Release step 6. It is not part of the batch.
+   Not found: it stays in the batch only when its code is on main, so this succeeds:
+   git merge-base --is-ancestor <merge commit> origin/main
+   Otherwise its PR was merged into another branch: report it as needs you and leave it out of the batch.
+5. If the batch is not empty, check the version on local main and on origin/main before running Release (<ref> is main, then origin/main):
+   git show <ref>:package.json | node -p "JSON.parse(require('fs').readFileSync(0, 'utf8')).version"
+   If git tag --list "v<that version>" prints a tag and the command of step 3 does not print false for it, that release is unfinished. Do not run Release: mise run release:minor would bump past it. Report it as needs you: resume v<that version> with the Release button.
@@
-2. Add each ticket's feature to feature-map.md, in the section where it lives on screen, with its source file references.
+2. Add each batch ticket's feature to feature-map.md, in the section where it lives on screen, with its source file references.
@@
-5. Tag every ready ticket with the version and move it to Done (lane id in-production), in one write:
-   sqlite3 "$HOME/Library/Application Support/Project Tracker/project-tracker.sqlite" "UPDATE tickets SET version = '$VERSION', lane_id = 'in-production', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE project_path = '/Users/nicktag/Code/Projects/Phase999/electron-app' AND lane_id = 'in-dev' AND number IN (<ready ticket numbers>);"
-6. Close each ticket's session tab and say so. Close only ticket tabs, never your own: no AUTORUN-ORCHESTRATOR- tab is yours to close.
-Release step 5 is the only database write allowed. Never edit other tickets or other fields, and never message the ticket agents.
+5. Tag every batch ticket with the version and move it to Done (lane id in-production), in one write:
+   sqlite3 {{database_path}} "UPDATE tickets SET version = '$VERSION', lane_id = 'in-production', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE project_path = '{{project_path}}' AND lane_id = 'in-dev' AND number IN (<batch ticket numbers>);"
+6. Close each batch ticket's session tab and say so. Close only ticket tabs, never your own: no AUTORUN-ORCHESTRATOR- tab is yours to close.
+Release step 5 and Shipped check step 4 are the only database writes allowed. Never edit other tickets or other fields, and never message the ticket agents.
```
