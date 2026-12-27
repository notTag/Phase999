# Persona workflows

Workflow Store templates whose lanes are roles, each with an agent prompt in that role's voice.

- [Development Company](development-company.md): Founder / CEO → … → Release Manager → Done
- [Influencer Content Team](influencer-content-team.md): Creator → … → Analyst → Done

The fenced prompt under each lane is the source of truth. It is published into the lane's agent prompt field; the lane's markdown files stay empty. Done has no prompt and closes the ticket. Each lane's Next Lane is the following lane. Send-backs (QA → In Development, Review → Script / Production) live in the prompts.

## Publish or republish

`publish.mjs` drives a running app over CDP and uses only the app's own IPC (create workflow, create lanes, set Next Lane, publish). It refuses to run unless the app's database matches `--db`.

1. Launch the app with a CDP port on a scratch board, never on a real board (it activates the new workflows there). Isolated copy: `bun run test-app`, then **Scan** so its `test-board` is on the dashboard.
2. Publish:
	`node docs/persona-workflows/publish.mjs --port <port> --db <db-path> --board <scratch-board-path>`
3. Verify on a second, fresh board (Add from store, then diff names, order, prompts, Next Lane and Done against these files):
	`node docs/persona-workflows/publish.mjs --port <port> --db <db-path> --verify <fresh-board-path>`
4. Delete the scratch boards. The store entries stay.

Republishing after a prompt edit: delete the old store entry first (the script refuses, publishing nothing, while either name is in the store or on the board), or edit the lane on a board linked to it and publish from there.
