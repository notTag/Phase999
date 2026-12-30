import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ticketTrackerOf } from './ticketTracker.js'

const LIVE_USER_DATA = path.join(homedir(), 'Library', 'Application Support', 'Phase999')

describe('ticket tracker for prompts (#342)', () => {
  let folder: string

  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), "phase999-342-user's data-"))
  })

  afterEach(() => rmSync(folder, { recursive: true, force: true }))

  const apiAt = (url: string, cliPath = '/bin/echo') => ({ backend: 'api' as const, url, cliPath })

  it('is the database file on SQLite', () => {
    expect(ticketTrackerOf({ backend: 'sqlite' }, folder)).toEqual({
      databasePath: path.join(folder, 'phase999.sqlite'),
      notesRoot: path.join(folder, 'orchestrator-notes')
    })
  })

  it('is the configured CLI, and no database, when the CLI finds the server by itself', () => {
    expect(ticketTrackerOf(apiAt('http://127.0.0.1:7338'), LIVE_USER_DATA)).toEqual({
      cliPath: '/bin/echo',
      notesRoot: path.join(LIVE_USER_DATA, 'orchestrator-notes')
    })
  })

  it('is a launcher that carries the port and data folder when they are not the defaults', () => {
    const fakeCli = path.join(folder, 'fake cli')
    writeFileSync(fakeCli, '#!/bin/sh\necho "$PHASE999_API_PORT|$PHASE999_USER_DATA|$2"\nexit 3\n')
    chmodSync(fakeCli, 0o755)
    const { cliPath, databasePath } = ticketTrackerOf(apiAt('http://localhost:7555', fakeCli), folder)
    expect(databasePath).toBeUndefined()
    expect(cliPath).toBe(path.join(folder, 'ticket-cli'))
    const run = () => execFileSync(cliPath ?? '', ['ticket', 'a "b" c'], { encoding: 'utf8' })
    expect(run).toThrow(expect.objectContaining({ status: 3, stdout: `7555|${folder}|a "b" c\n` }))
  })

  it('refuses a CLI that is not there', () => {
    const missingCli = path.join(folder, 'gone')
    expect(() => ticketTrackerOf(apiAt('http://127.0.0.1:7338', missingCli), LIVE_USER_DATA)).toThrow(`The CLI at ${missingCli} is missing or can't be run.`)
  })

  it.each(['https://api.example.com', 'http://[::1]:7338'])('refuses %s, which the CLI cannot reach', (url) => {
    expect(() => ticketTrackerOf(apiAt(url), folder)).toThrow(`The CLI can only use a server on this Mac over http, not ${url}.`)
    expect(existsSync(path.join(folder, 'ticket-cli'))).toBe(false)
  })
})
