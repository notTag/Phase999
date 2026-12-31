import { execFile } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, renameSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { SCHEMA_VERSION } from '../electron/storage/schema'
import { runTicketCommand } from './lib/ticket-cli.mjs'
import { describeTicketCli, newSeededFolder, PROJECT, removeFolder } from './ticket-cli-suite.mjs'

const PT_SCRIPT = fileURLToPath(new URL('./pt.mjs', import.meta.url))
const execFileAsync = promisify(execFile)

const databasePathIn = (userDataPath) => path.join(userDataPath, 'phase999.sqlite')

const queryFile = (databasePath, sql) => {
  const db = new DatabaseSync(databasePath)
  try {
    return db.prepare(sql).all()
  } finally {
    db.close()
  }
}

let seededFolder

beforeAll(() => {
  seededFolder = newSeededFolder()
})

afterAll(() => removeFolder(seededFolder))

const copyOfSeededFolder = () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'pt-test-'))
  cpSync(seededFolder, folder, { recursive: true })
  return folder
}

describeTicketCli('pt on SQLite', () => {
  const userDataPath = copyOfSeededFolder()
  return {
    userDataPath,
    run: async (commandArguments) => runTicketCommand(commandArguments),
    spawn: (commandArguments, env) =>
      execFileAsync('node', [PT_SCRIPT, ...commandArguments], { env: { ...process.env, ...env } }),
    query: async (sql) => queryFile(databasePathIn(userDataPath), sql),
    close: () => removeFolder(userDataPath)
  }
})

describe('pt on a SQLite file', () => {
  let userDataPath
  let databasePath

  beforeEach(() => {
    userDataPath = copyOfSeededFolder()
    databasePath = databasePathIn(userDataPath)
  })

  afterEach(() => removeFolder(userDataPath))

  const pt = (...commandArguments) =>
    runTicketCommand([...commandArguments, '--project', PROJECT, '--user-data', userDataPath])

  const query = (sql) => queryFile(databasePath, sql)
  const allTickets = () => query('SELECT * FROM tickets ORDER BY id')

  const expectRefusal = (commandArguments, message) => {
    const before = allTickets()
    expect(() => pt(...commandArguments)).toThrow(message)
    expect(allTickets()).toEqual(before)
  }

  const setSchemaVersion = (version) => {
    const db = new DatabaseSync(databasePath)
    db.prepare('UPDATE schema_meta SET version = ?').run(version)
    db.close()
  }

  describe('options only the Go CLI takes', () => {
    it('are refused', () => {
      expectRefusal(['ticket', 'update', '1', '--branch', 'b', '--from', 'prd'], '--from needs --to')
      expectRefusal(['ticket', 'update', '1', '--title', 'x'], "Unknown option '--title'")
    })
  })

  describe('database safety', () => {
    it('refuses an older schema and leaves it as it was', () => {
      setSchemaVersion(SCHEMA_VERSION - 1)
      expectRefusal(['ticket', 'get', '1'], 'older than')
      expect(query('SELECT version FROM schema_meta')).toEqual([{ version: SCHEMA_VERSION - 1 }])
    })

    it('#438: refuses a current schema version that lacks a column and leaves it as it was', () => {
      query('ALTER TABLE tickets DROP COLUMN story_points')
      expectRefusal(['ticket', 'get', '1'], 'older than this code: it has no tickets.story_points')
      expectRefusal(['ticket', 'move', '1', '--to', 'dev'], 'older than this code: it has no tickets.story_points')
      expect(query("SELECT count(*) AS count FROM pragma_table_info('tickets') WHERE name = 'story_points'")).toEqual([{ count: 0 }])
    })

    it('reads a newer schema but refuses to write to it', () => {
      setSchemaVersion(SCHEMA_VERSION + 1)
      expect(pt('ticket', 'get', '1').id).toBe('a1')
      expectRefusal(['ticket', 'move', '1', '--to', 'dev'], "main checkout's script")
    })

    it('creates nothing where there is no database', () => {
      const missingFolder = path.join(userDataPath, 'missing')
      const missingArguments = ['lanes', 'list', '--project', PROJECT, '--user-data', missingFolder]
      expect(() => runTicketCommand(missingArguments)).toThrow('No tracker database')
      expect(existsSync(missingFolder)).toBe(false)
    })

    it('opens a database that still has its old name', () => {
      renameSync(databasePath, path.join(userDataPath, 'project999.sqlite'))
      expect(pt('ticket', 'get', '1').id).toBe('a1')
      expect(existsSync(databasePath)).toBe(false)
    })

    it('stores text as text', () => {
      pt('ticket', 'update', '1', '--append-description-file', PT_SCRIPT)
      expect(query("SELECT typeof(description) AS type FROM tickets WHERE id = 'a1'")).toEqual([{ type: 'text' }])
    })
  })
})
