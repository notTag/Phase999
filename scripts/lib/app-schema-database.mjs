import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

const SCHEMA = readFileSync(new URL('../../server/testdata/sqlite-schema.sql', import.meta.url), 'utf8')

export const createAppDatabase = (databasePath, projectPaths) => {
  const db = new DatabaseSync(databasePath)
  db.exec(SCHEMA)
  const insertProject = db.prepare(`INSERT INTO projects
    (path, name, status, priority, notes, source, has_git, has_package_json, has_readme, last_scanned_at)
    VALUES (?, 'p', 'active', 'none', '', 'scan', 1, 1, 1, 'now')`)
  for (const projectPath of projectPaths) insertProject.run(projectPath)
  return db
}
