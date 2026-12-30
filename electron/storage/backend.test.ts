import { once } from 'node:events'
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type RequestListener, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  CURRENT_ORCHESTRATOR_DEFAULT_PROMPT,
  ORCHESTRATOR_DEFAULT_PROMPT_VERSIONS
} from '../../src/shared/projectTypes.js'
import { readBackendConfig, StartupError } from '../backendConfig.js'
import { startWebServer } from '../web/server.js'
import { connectToApi } from './backend.js'
import { SCHEMA_VERSION } from './schema.js'

const TOKEN = 'secret-token-341'

describe('starting on the API (#341)', () => {
  let folder: string
  let tokenPath: string
  let server: Server | undefined

  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'phase999-341-start-'))
    tokenPath = path.join(folder, 'api-token')
    writeFileSync(tokenPath, `${TOKEN}\n`)
  })

  afterEach(() => {
    server?.closeAllConnections()
    server?.close()
    server = undefined
    rmSync(folder, { recursive: true, force: true })
  })

  const serve = async (answer: RequestListener) => {
    server = createServer(answer).listen(0, '127.0.0.1')
    await once(server, 'listening')
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  }

  const answering = (status: number, body: unknown, headers = {}) =>
    serve((_request, response) => {
      response.writeHead(status, headers).end(typeof body === 'string' ? body : JSON.stringify(body))
    })

  const connect = (url: string, timeoutMs?: number) =>
    connectToApi({ backend: 'api', url, cliPath: '/cli' }, folder, timeoutMs)

  const startupErrorAt = async (url: string, timeoutMs?: number) => {
    const error = await connect(url, timeoutMs).then(() => undefined, (failure: unknown) => failure)
    if (!(error instanceof StartupError)) throw new Error('The connection was accepted.')
    expect(error.title).toBe('Phase999 could not connect to its API')
    expect(error.text).not.toContain(TOKEN)
    const [where, reason, fix] = error.body.split('\n\n')
    expect(where).toBe(new URL(url).origin)
    expect(existsSync(path.join(folder, 'phase999.sqlite'))).toBe(false)
    return `${reason} | ${fix.replace(' The SQLite file was not opened.', '')}`
  }

  it('explains a server that is down', async () => {
    const url = await answering(200, {})
    server!.close()
    expect(await startupErrorAt(url)).toBe(
      'The server could not be reached (ECONNREFUSED). | Start the server, then reopen Phase999.'
    )
  })

  it('explains a server that does not answer', async () => {
    const url = await serve(() => undefined)
    expect(await startupErrorAt(url, 300)).toBe(
      'The server did not answer within 0.3 seconds. | Check the server, then reopen Phase999.'
    )
  })

  it('does not follow a redirect, so the token stays put', async () => {
    let sawToken = false
    const elsewhere = createServer((request, response) => {
      sawToken = request.headers.authorization !== undefined
      response.end('{}')
    }).listen(0, '127.0.0.1')
    await once(elsewhere, 'listening')
    const location = `http://127.0.0.1:${(elsewhere.address() as AddressInfo).port}/`
    const url = await answering(302, '', { Location: location })
    expect(await startupErrorAt(url)).toBe(
      'The address answered, but not as the Phase999 API (HTTP 302). | Check "url" in backend.json, then reopen Phase999.'
    )
    expect(sawToken).toBe(false)
    elsewhere.close()
  })

  it.each([
    [200, '<html>', 'The address answered, but not as the Phase999 API (HTTP 200). | Check "url" in backend.json, then reopen Phase999.'],
    [200, 'null', 'The address answered, but not as the Phase999 API (HTTP 200). | Check "url" in backend.json, then reopen Phase999.'],
    [404, 'Not found', 'The address answered, but not as the Phase999 API (HTTP 404). | Check "url" in backend.json, then reopen Phase999.'],
    [500, '{"error":{"code":"internal","message":"boom"}}', 'The server returned an error (HTTP 500). | Check the server, then reopen Phase999.'],
    [503, '{"error":{"code":"database_unavailable","message":"x"}}', "The server can't reach its Postgres database. | Start Postgres, then reopen Phase999."],
    [200, `{"status":"ok","schemaVersion":${SCHEMA_VERSION + 1}}`, `The server has schema version ${SCHEMA_VERSION + 1}. This app needs version ${SCHEMA_VERSION}. | Update whichever is older, then reopen Phase999.`]
  ])('explains HTTP %s %s', async (status, body, expected) => {
    expect(await startupErrorAt(await answering(status, body))).toBe(expected)
  })

  it('names the token file, never the token', async () => {
    const url = await answering(401, { error: { code: 'unauthorized', message: 'no' } })
    expect(await startupErrorAt(url)).toBe(
      `The server rejected the API token in ${tokenPath}. | Start the server with this data folder, then reopen Phase999.`
    )
  })

  it.each([['missing', undefined], ['empty', ' \n'], ['two lines', `${TOKEN}\nmore`]])('refuses a token file that is %s', async (_case, text) => {
    rmSync(tokenPath)
    if (text !== undefined) writeFileSync(tokenPath, text)
    expect(await startupErrorAt(await answering(200, {}))).toBe(
      `The API token could not be read from ${tokenPath}. | Start the server with this data folder to create it, then reopen Phase999.`
    )
  })

  const servePrompt = async (stored: string | undefined) => {
    const writes: string[] = []
    const url = await serve((request, response) => {
      const isHealth = request.url === '/v1/health'
      if (isHealth) return response.end(JSON.stringify({ status: 'ok', schemaVersion: SCHEMA_VERSION }))
      if (request.method === 'GET') {
        const isMissing = stored === undefined
        const answer = isMissing ? { error: { code: 'not_found', message: 'none' } } : { value: stored }
        return response.writeHead(isMissing ? 404 : 200).end(JSON.stringify(answer))
      }
      let body = ''
      request.on('data', (chunk) => (body += chunk))
      request.on('end', () => {
        writes.push((JSON.parse(body) as { value: string }).value)
        response.end('{}')
      })
    })
    await connect(url)
    return writes
  }

  it.each([
    ['saves the default orchestrator prompt when none is stored', undefined, [CURRENT_ORCHESTRATOR_DEFAULT_PROMPT]],
    ['leaves the current default orchestrator prompt alone', CURRENT_ORCHESTRATOR_DEFAULT_PROMPT, []],
    ['leaves an edited orchestrator prompt alone', 'My own prompt', []],
    ['replaces an untouched older default orchestrator prompt', ORCHESTRATOR_DEFAULT_PROMPT_VERSIONS[0], [CURRENT_ORCHESTRATOR_DEFAULT_PROMPT]]
  ])('%s', async (_case, stored, expectedWrites) => {
    expect(await servePrompt(stored)).toEqual(expectedWrites)
  })

  it('stops the web server with the same text and opens no SQLite file', async () => {
    const url = await answering(200, {})
    server!.close()
    writeFileSync(path.join(folder, 'backend.json'), JSON.stringify({ backend: 'api', url, cliPath: '/cli' }))
    const failure = await startWebServer({ userDataPath: folder, staticDirectory: folder, port: 0 }).catch((error: unknown) => error)
    expect((failure as StartupError).text).toBe(
      `Phase999 could not connect to its API\n\n${url}\n\nThe server could not be reached (ECONNREFUSED).\n\nStart the server, then reopen Phase999. The SQLite file was not opened.`
    )
    expect(readBackendConfig(folder).backend).toBe('api')
    expect(readdirSync(folder).sort()).toEqual(['api-token', 'backend.json'])
  })
})
