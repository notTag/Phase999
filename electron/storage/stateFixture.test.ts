import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { DATABASE_FILE_NAME, StateRepository } from './stateRepository'

const FIXTURES_DIRECTORY = path.join(__dirname, '../../server/testdata')

let userDataPath: string

beforeEach(() => {
  userDataPath = mkdtempSync(path.join(tmpdir(), 't340-state-'))
})

afterEach(() => {
  rmSync(userDataPath, { recursive: true, force: true })
})

const readFixture = (fileName: string) => readFileSync(path.join(FIXTURES_DIRECTORY, fileName), 'utf8')

function stateOfSeededDatabase(): string {
  const database = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
  database.exec(readFixture('sqlite-schema.sql'))
  database.exec(readFixture('state-seed.sql'))
  database.close()
  const repository = new StateRepository(userDataPath, 'local', { runsMigrations: false })
  const state = repository.peekState()
  repository.close()
  return JSON.stringify(state, null, 2) + '\n'
}

it('#340: the state the Go server tests against matches peekState (refresh with bun run test -u)', async () => {
  await expect(stateOfSeededDatabase()).toMatchFileSnapshot(path.join(FIXTURES_DIRECTORY, 'state.json'))
})
