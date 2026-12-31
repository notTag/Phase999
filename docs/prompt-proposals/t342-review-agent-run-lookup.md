---
ticket: 342
lane: in-pr
prompt: agent
---
The lane now works on the API backend, which has no SQL.

```diff
@@
-   - `SELECT agent_run_json FROM tickets WHERE project_path = '<main-checkout-path>' AND number = <N>;` → note `sessionId` + `startedAt`
+   - Read the ticket's agent run from the ticket tracker → note its `sessionId` + `startedAt`
```
