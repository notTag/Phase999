import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { SCHEMA_VERSION } from './schema'
import { StateRepository } from './stateRepository'

const FIXTURE_PATH = '../../server/testdata/sqlite-schema.sql'

let userDataPath: string

beforeEach(() => {
  userDataPath = mkdtempSync(path.join(tmpdir(), 't338-schema-'))
})

afterEach(() => {
  rmSync(userDataPath, { recursive: true, force: true })
})

function schemaOfNewDatabase(): string {
  new StateRepository(userDataPath).close()
  const database = new DatabaseSync(path.join(userDataPath, 'phase999.sqlite'))
  const definitions = database
    .prepare("SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY type = 'trigger', type = 'index', rowid")
    .all()
    .map((definition) => `${String(definition.sql)};`)
  database.close()
  const versionRow = `INSERT INTO schema_meta (version) VALUES (${SCHEMA_VERSION});`
  return [...definitions, versionRow].join('\n\n') + '\n'
}

it('#338: the SQLite schema the Go server tests against matches schema.ts (refresh with bun run test -u)', async () => {
  await expect(schemaOfNewDatabase()).toMatchFileSnapshot(FIXTURE_PATH)
})

it('#368: stays readable by sqlite3 before 3.38, which cannot parse ->>', () => {
  expect(schemaOfNewDatabase()).not.toContain('->>')
})
