import { chmodSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { readBackendConfig, StartupError } from './backendConfig.js'

const URL_REASON =
  '"url" must start with https://, or with http:// for a server on this Mac (127.0.0.1 or localhost). Requests to it carry your API token.'
const CLI_REASON = '"cliPath" must be the full path to the CLI, starting with "/".'
const cliPath = '/opt/phase999/server'

describe('backend.json (#341)', () => {
  let folder: string
  let configPath: string

  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'phase999-341-config-'))
    configPath = path.join(folder, 'backend.json')
  })

  afterEach(() => rmSync(folder, { recursive: true, force: true }))

  const save = (config: unknown) => writeFileSync(configPath, JSON.stringify(config))

  const startupError = () => {
    try {
      readBackendConfig(folder)
    } catch (error) {
      if (error instanceof StartupError) return error
      throw error
    }
    throw new Error('The config was accepted.')
  }

  it('means SQLite when the file is missing or says so', () => {
    expect(readBackendConfig(folder)).toEqual({ backend: 'sqlite' })
    save({ backend: 'sqlite', url: 7, cliPath: 'relative' })
    expect(readBackendConfig(folder)).toEqual({ backend: 'sqlite' })
  })

  it.each([
    ['http://127.0.0.1:7338', 'http://127.0.0.1:7338'],
    ['http://localhost:7338/', 'http://localhost:7338'],
    ['http://[::1]:7338', 'http://[::1]:7338'],
    ['https://api.example.com/phase999/', 'https://api.example.com/phase999'],
    ['https://me:secret@api.example.com?key=1', 'https://api.example.com']
  ])('accepts %s', (url, expectedUrl) => {
    save({ backend: 'api', url, cliPath })
    expect(readBackendConfig(folder)).toEqual({ backend: 'api', url: expectedUrl, cliPath })
  })

  it.each([
    [null, '"backend" must be "sqlite" or "api".'],
    [[], '"backend" must be "sqlite" or "api".'],
    [{}, '"backend" must be "sqlite" or "api".'],
    [{ backend: 'postgres' }, '"backend" must be "sqlite" or "api".'],
    [{ backend: 'api', cliPath }, '"url" is required when "backend" is "api".'],
    [{ backend: 'api', url: ' ', cliPath }, '"url" is required when "backend" is "api".'],
    [{ backend: 'api', url: 'http://api.example.com', cliPath }, URL_REASON],
    [{ backend: 'api', url: 'http://localhost.example.com', cliPath }, URL_REASON],
    [{ backend: 'api', url: 'http://127.0.0.1@example.com', cliPath }, URL_REASON],
    [{ backend: 'api', url: 'file:///etc/hosts', cliPath }, URL_REASON],
    [{ backend: 'api', url: '127.0.0.1:7338', cliPath }, URL_REASON],
    [{ backend: 'api', url: 'http://127.0.0.1:7338' }, CLI_REASON],
    [{ backend: 'api', url: 'http://127.0.0.1:7338', cliPath: 'bin/server' }, CLI_REASON]
  ])('refuses %j', (config, reason) => {
    save(config)
    const error = startupError()
    expect(error.title).toBe('Phase999 could not read its backend setting')
    expect(error.body).toBe(
      [configPath, reason, 'Fix the file, then reopen Phase999. The SQLite file was not opened.'].join('\n\n')
    )
  })

  it('refuses invalid JSON without quoting the file', () => {
    writeFileSync(configPath, '{"backend":"api","url":"https://me:hunter2@h"')
    const error = startupError()
    expect(error.body).toContain('The file is not valid JSON.')
    expect(error.text).not.toContain('hunter2')
  })

  it('refuses a file it cannot read instead of using SQLite', () => {
    save({ backend: 'api' })
    chmodSync(configPath, 0o000)
    expect(startupError().body).toContain('The file could not be read (EACCES).')
    rmSync(configPath)
    symlinkSync(path.join(folder, 'gone.json'), configPath)
    expect(startupError().body).toContain('The file could not be read (ENOENT).')
  })
})
