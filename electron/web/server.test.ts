import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { request as httpRequest, type ClientRequest } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createSeedState, UNASSIGNED_LANE_ID, type Phase999State } from '../../src/shared/projectTypes.js'
import { EXTERNAL_CHANGE_POLL_MS } from '../ipcHandlers.js'
import { prepareUserData, usesApi } from '../storage/testing/backends.js'
import { startWebServer, type RunningWebServer } from './server.js'

interface Reply {
  status: number
  body: string
  headers: Record<string, string | string[] | undefined>
}

// node:http rather than fetch: the guard tests need to forge Host and Origin,
// which fetch won't send as given.
const send = (url: string, options: { method?: string; path: string; headers?: Record<string, string>; body?: string }) =>
  new Promise<Reply>((resolve, reject) => {
    const { port } = new URL(url)
    const outgoing = httpRequest(
      { host: '127.0.0.1', port, method: options.method ?? 'GET', path: options.path, headers: options.headers },
      (response) => {
        let body = ''
        response.on('data', (chunk) => (body += chunk))
        response.on('end', () => resolve({ status: response.statusCode ?? 0, body, headers: response.headers }))
      }
    )
    outgoing.on('error', reject)
    outgoing.end(options.body)
  })

const MAX_BODY_BYTES = 256 * 1024

describe('web server', () => {
  let userDataPath: string
  let staticDirectory: string
  let running: RunningWebServer
  let pickedDirectory: string | null

  const invoke = async (channel: string, payload?: unknown, clientId = defaultClient) => {
    const reply = await send(running.url, {
      method: 'POST',
      path: `/api/invoke/${channel}`,
      headers: { 'Content-Type': 'application/json', Origin: running.url, 'X-Client-Id': clientId },
      body: payload === undefined ? '' : JSON.stringify(payload)
    })
    const parsed = JSON.parse(reply.body) as { result?: unknown; error?: string }
    if (reply.status !== 200) throw new Error(parsed.error)
    return parsed.result
  }
  const defaultClient = randomUUID()

  const projectPath = createSeedState().snapshot.projects[0].path
  const seededState = (): Phase999State => ({
    ...createSeedState(),
    scanDirectories: [path.dirname(projectPath)],
    boards: { [projectPath]: { lanes: [{ id: 'idea', name: 'Idea', agentPrompt: '', agentFilePath: '' }], tickets: [] } }
  })

  const startServer = () =>
    startWebServer({
      userDataPath,
      staticDirectory,
      port: 0,
      pickDirectory: async () => pickedDirectory,
      maxBodyBytes: MAX_BODY_BYTES
    })

  beforeEach(async () => {
    userDataPath = mkdtempSync(path.join(tmpdir(), 'phase999-web-test-'))
    staticDirectory = mkdtempSync(path.join(tmpdir(), 'phase999-web-static-'))
    writeFileSync(path.join(staticDirectory, 'index.html'), '<!doctype html><title>Phase999</title>')
    pickedDirectory = '/Users/example/Code'
    prepareUserData(userDataPath)
    running = await startServer()
    await invoke('project-state:get')
    await invoke('project-state:save', seededState())
  })

  afterEach(async () => {
    await running.close()
    rmSync(userDataPath, { recursive: true, force: true })
    rmSync(staticDirectory, { recursive: true, force: true })
  })

  it('reports the ticket tracker it opened under its user data folder', async () => {
    const notesRoot = path.join(userDataPath, 'orchestrator-notes')
    const expectedTracker = usesApi
      ? { cliPath: path.join(userDataPath, 'ticket-cli'), notesRoot }
      : { databasePath: path.join(userDataPath, 'phase999.sqlite'), notesRoot }
    expect(await invoke('app:ticket-tracker')).toEqual(expectedTracker)
  })

  it('serves the built renderer with anti-framing headers', async () => {
    const reply = await send(running.url, { path: '/', headers: { Host: new URL(running.url).host } })
    expect(reply.status).toBe(200)
    expect(reply.body).toContain('Phase999')
    expect(reply.headers['x-frame-options']).toBe('DENY')
  })

  it('refuses paths that climb out of the static directory', async () => {
    writeFileSync(path.join(userDataPath, 'secret.txt'), 'secret')
    const secretFromStaticDirectory = path.relative(staticDirectory, path.join(userDataPath, 'secret.txt'))
    const climbingPath = `/${encodeURIComponent(secretFromStaticDirectory)}`
    const reply = await send(running.url, { path: climbingPath, headers: { Host: new URL(running.url).host } })
    expect(reply.status).toBe(404)
  })

  describe('the event stream (#446)', () => {
    const openStreams: ClientRequest[] = []

    afterEach(() => {
      for (const stream of openStreams.splice(0)) stream.destroy()
      vi.useRealTimers()
    })

    const listenAs = (clientId: string) =>
      new Promise<{ received: () => string }>((resolve, reject) => {
        const { host, port } = new URL(running.url)
        const stream = httpRequest({ host: '127.0.0.1', port, path: `/api/events?client=${clientId}`, headers: { Host: host } }, (response) => {
          let text = ''
          response.on('error', () => undefined)
          response.on('data', (chunk) => {
            text += chunk
            resolve({ received: () => text })
          })
        })
        stream.on('error', reject)
        openStreams.push(stream)
        stream.end()
      })

    it.each(['/api/events', '/api/events?client=not-an-id'])('refuses %s, which names no client', async (eventsPath) => {
      const reply = await send(running.url, { path: eventsPath, headers: { Host: new URL(running.url).host } })
      expect(reply.status).toBe(400)
    })

    it('tells the other tab about a change, and not the tab that made it', async () => {
      await running.close()
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
      running = await startServer()
      const otherTab = randomUUID()
      const ownStream = await listenAs(defaultClient)
      const otherStream = await listenAs(otherTab)
      for (const tab of [defaultClient, otherTab]) await invoke('project-state:get', undefined, tab)

      await invoke('lane:update', { projectPath, laneId: 'idea', patch: { name: 'Renamed' } })
      vi.advanceTimersByTime(EXTERNAL_CHANGE_POLL_MS)
      await vi.waitFor(() => expect(otherStream.received()).toContain('event: external-change'), { timeout: 4_000 })
      expect(ownStream.received()).not.toContain('external-change')
    })
  })

  it('answers a malformed path without going down', async () => {
    const host = { Host: new URL(running.url).host }
    expect((await send(running.url, { path: '/%E0%A4%A', headers: host })).status).toBe(400)
    expect((await send(running.url, { path: '/', headers: host })).status).toBe(200)
  })

  describe('state', () => {
    it('returns null on refresh until another tab writes, then the new state', async () => {
      const otherTab = randomUUID()
      expect(await invoke('project-state:get')).toMatchObject({ scanDirectories: [path.dirname(projectPath)] })
      expect(await invoke('project-state:refresh')).toBeNull()

      await invoke('ticket:create', {
        projectPath,
        ticket: { id: 'from-other-tab', laneId: 'idea', title: 'Other tab', description: '', createdAt: '2026-11-16T00:00:00.000Z' }
      }, otherTab)

      const refreshed = (await vi.waitUntil(() => invoke('project-state:refresh'))) as Phase999State
      expect(refreshed.boards?.[projectPath].tickets.map((ticket) => ticket.id)).toEqual(['from-other-tab'])
    })

    it('refuses a save from a tab whose repository has never read, e.g. after a server restart', async () => {
      await expect(invoke('project-state:save', seededState(), randomUUID())).rejects.toThrow('Reload the page')
    })

    it('still refuses the save after that tab ran a path check (#361)', async () => {
      const staleTab = randomUUID()
      const pathCheck = { projectPath, laneId: 'idea' }
      expect(await invoke('lane:prompt-folder-status', pathCheck, staleTab)).toMatchObject({ exists: false })
      await expect(invoke('project-state:save', seededState(), staleTab)).rejects.toThrow('Reload the page')
    })

    it('accepts a body at the size limit and answers one byte more with its message', async () => {
      const payloadOfBytes = (byteCount: number) => 'x'.repeat(byteCount - JSON.stringify('').length)
      expect(await invoke('app:ticket-tracker', payloadOfBytes(MAX_BODY_BYTES))).toHaveProperty('notesRoot')
      await expect(invoke('app:ticket-tracker', payloadOfBytes(MAX_BODY_BYTES + 1))).rejects.toThrow('Request body too large.')
    })

    it('normalizes the picked folder', async () => {
      pickedDirectory = '/Users/example/Code/'
      expect(await invoke('dialog:pick-scan-directory')).toBe('/Users/example/Code')
      pickedDirectory = null
      expect(await invoke('dialog:pick-scan-directory')).toBeNull()
    })
  })

  describe('tickets', () => {
    it('creates, updates and deletes', async () => {
      const created = await invoke('ticket:create', {
        projectPath,
        ticket: { id: 't1', laneId: 'idea', title: 'First', description: '', createdAt: '2026-11-16T00:00:00.000Z' }
      })
      expect(created).toMatchObject({ id: 't1', number: 1 })

      expect(await invoke('ticket:update', { id: 't1', patch: { title: 'Renamed' } })).toMatchObject({ title: 'Renamed' })
      await expect(invoke('ticket:update', { id: 't1', patch: { number: 9 } })).rejects.toThrow('Invalid ticket update payload')

      expect(await invoke('ticket:delete', { id: 't1' })).toBeUndefined()
      const state = (await invoke('project-state:get')) as Phase999State
      expect(state.boards?.[projectPath].tickets).toEqual([])
    })
  })

  describe('#449 trash', () => {
    const attach = async (ticketId: string) =>
      (await invoke('ticket-images:save-bytes', {
        ticketId,
        bytes: Buffer.from('x').toString('base64'),
        fileName: 'note.txt',
        mimeType: 'text/plain'
      })) as string

    it('keeps attachments in the trash and removes them only with a ticket it deletes forever', async () => {
      const ticketIds = ['t1', 't2', 't3']
      const [firstFile, secondFile, thirdFile] = await Promise.all(ticketIds.map(attach))
      for (const id of ticketIds) {
        const ticket = { id, laneId: 'idea', title: id, description: '', createdAt: '2026-11-16T00:00:00.000Z' }
        await invoke('ticket:create', { projectPath, ticket })
        await invoke('ticket:delete', { id })
      }
      expect([firstFile, secondFile, thirdFile].map(existsSync)).toEqual([true, true, true])
      expect(await invoke('trash:list', { projectPath })).toHaveLength(3)

      expect(await invoke('trash:restore', { projectPath, id: 't1' })).toMatchObject({ ticket: { id: 't1', number: 1 } })
      expect(await invoke('trash:restore', { projectPath, id: 't1' })).toBeNull()
      expect(await invoke('trash:delete', { ids: ['t1', 't2', '../escape'] })).toEqual(['t2'])
      expect([firstFile, secondFile, thirdFile].map(existsSync)).toEqual([true, false, true])
      expect(await invoke('trash:list', { projectPath })).toMatchObject([{ id: 't3' }])
    })

    it('refuses malformed payloads', async () => {
      await expect(invoke('trash:list', {})).rejects.toThrow('Invalid trash list payload')
      await expect(invoke('trash:restore', { projectPath })).rejects.toThrow('Invalid trash restore payload')
      await expect(invoke('trash:delete', { ids: 't1' })).rejects.toThrow('Invalid trash delete payload')
    })
  })

  describe('ticket images', () => {
    it('saves base64 bytes, serves them back, and serves nothing outside the attachments folder', async () => {
      const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47])
      const imagePath = (await invoke('ticket-images:save-bytes', {
        ticketId: 't1',
        bytes: pngBytes.toString('base64'),
        fileName: 'image.png',
        mimeType: 'image/png'
      })) as string
      expect(imagePath.startsWith(path.join(userDataPath, 'attachments', 't1'))).toBe(true)

      const host = { Host: new URL(running.url).host }
      const served = await send(running.url, { path: `/api/ticket-image/${encodeURIComponent(imagePath)}`, headers: host })
      expect(served.status).toBe(200)
      expect(served.headers['content-type']).toBe('image/png')
      expect(served.headers['cross-origin-resource-policy']).toBe('same-origin')

      const pdfPath = (await invoke('ticket-images:save-bytes', {
        ticketId: 't1',
        bytes: Buffer.from('%PDF').toString('base64'),
        fileName: 'spec.pdf',
        mimeType: ''
      })) as string
      const servedPdf = await send(running.url, { path: `/api/ticket-image/${encodeURIComponent(pdfPath)}`, headers: host })
      expect(servedPdf.headers['content-type']).toBe('application/pdf')

      const outside = await send(running.url, { path: `/api/ticket-image/${encodeURIComponent('/etc/hosts')}`, headers: host })
      expect(outside.status).toBe(404)

      await invoke('ticket-images:remove', { ticketId: 't1', imagePath })
      const removed = await send(running.url, { path: `/api/ticket-image/${encodeURIComponent(imagePath)}`, headers: host })
      expect(removed.status).toBe(404)
    })
  })

  describe('lanes', () => {
    it('creates, updates, reorders and deletes', async () => {
      await invoke('lane:create', { projectPath, lane: { id: 'qa', name: 'QA', agentPrompt: '', agentFilePath: '' } })
      expect(await invoke('lane:update', { projectPath, laneId: 'qa', patch: { name: 'In QA' } })).toMatchObject({ name: 'In QA' })
      await invoke('lane:reorder', { projectPath, laneIds: ['qa', 'idea'] })

      const reordered = (await invoke('project-state:get')) as Phase999State
      expect(reordered.boards?.[projectPath].lanes.map((lane) => lane.id)).toEqual(['qa', 'idea'])

      await invoke('lane:delete', { projectPath, laneId: 'qa' })
      const afterDelete = (await invoke('project-state:get')) as Phase999State
      expect(afterDelete.boards?.[projectPath].lanes.map((lane) => lane.id)).toEqual(['idea'])
    })

    it.each([
      ['a normal lane', 'idea'],
      ['the unassigned lane', UNASSIGNED_LANE_ID]
    ])('saves and clears graphPosition on %s', async (_label, laneId) => {
      const readLane = async () => {
        const state = (await invoke('project-state:get')) as Phase999State
        const board = state.boards?.[projectPath]
        if (laneId === UNASSIGNED_LANE_ID) return board?.unassignedLane
        return board?.lanes.find((lane) => lane.id === laneId)
      }

      const graphPosition = { x: 310, y: 140 }
      expect(await invoke('lane:update', { projectPath, laneId, patch: { graphPosition } })).toMatchObject({ graphPosition })
      expect((await readLane())?.graphPosition).toEqual(graphPosition)

      await invoke('lane:update', { projectPath, laneId, patch: { graphPosition: null } })
      expect((await readLane())?.graphPosition).toBeUndefined()
    })

    it('names the rejected key', async () => {
      const badPosition = { graphPosition: { x: 'a', y: 1 } }
      await expect(invoke('lane:update', { projectPath, laneId: 'idea', patch: badPosition }))
        .rejects.toThrow('Invalid lane update payload: rejected key "graphPosition".')
      await expect(invoke('lane:update', { projectPath, laneId: 'idea', patch: { bogus: 1 } }))
        .rejects.toThrow('rejected key "bogus"')
      await expect(invoke('lane:update', { projectPath, laneId: 'idea' }))
        .rejects.toThrow('Invalid lane update payload: patch must be an object.')
      await expect(invoke('ticket:update', { id: 't1', patch: { number: 9 } }))
        .rejects.toThrow('Invalid ticket update payload: rejected key "number".')
    })
  })

  describe('projects', () => {
    it('updates a project and keeps reads inside the scan directories', async () => {
      expect(await invoke('project:update', { path: projectPath, patch: { notes: 'web notes' } })).toMatchObject({ notes: 'web notes' })
      await expect(invoke('project:read-readme', '/etc')).rejects.toThrow('outside configured scan directories')
    })
  })

  describe('orchestrator context', () => {
    it("reads the lane's file inside the scan directories and skips one that is missing, not markdown or outside", async () => {
      const scanDirectory = mkdtempSync(path.join(tmpdir(), 'phase999-web-context-'))
      const contextProjectPath = path.join(scanDirectory, 'app')
      const defaultContextPath = path.join(contextProjectPath, 'SwimlaneAgentPrompt', 'Idea', 'AgentOrchestratorPrompt.md')
      mkdirSync(path.dirname(defaultContextPath), { recursive: true })
      writeFileSync(defaultContextPath, 'Ping me on Slack.')
      writeFileSync(path.join(contextProjectPath, 'blank.md'), '  \n')
      const outsideDirectory = mkdtempSync(path.join(tmpdir(), 'phase999-web-outside-'))
      writeFileSync(path.join(outsideDirectory, 'secret.md'), 'outside')
      symlinkSync(path.join(outsideDirectory, 'secret.md'), path.join(contextProjectPath, 'linked.md'))
      await invoke('project-state:save', { ...seededState(), scanDirectories: [scanDirectory] })
      const readContext = (filePath: string) =>
        invoke('lane:read-markdown-context', { kind: 'orchestrator', projectPath: contextProjectPath, laneName: 'Idea', filePath })

      try {
        const defaultContext = (await readContext('')) as { filePath: string; content: string }
        expect(defaultContext.content).toBe('Ping me on Slack.')
        expect(defaultContext.filePath.endsWith('/app/SwimlaneAgentPrompt/Idea/AgentOrchestratorPrompt.md')).toBe(true)
        for (const skippedPath of ['missing.md', 'blank.md', 'notes.rtf', '/etc/outside.md', 'linked.md']) {
          expect(await readContext(skippedPath)).toBeNull()
        }
      } finally {
        rmSync(scanDirectory, { recursive: true, force: true })
        rmSync(outsideDirectory, { recursive: true, force: true })
      }
    })

    it('no longer writes the agent file from the prompt box', async () => {
      const save = { kind: 'agent', projectPath, laneName: 'Idea', filePath: '', content: 'prompt', previousContent: '' }
      await expect(invoke('lane:save-agent-markdown', save)).rejects.toThrow()
    })
  })

  describe('agents', () => {
    it('rejects an agent id that is not in the known list', async () => {
      await expect(invoke('ticket:run-agent', { projectPath, agentId: 'rm -rf', prompt: 'hi' })).rejects.toThrow('Unknown agent: rm -rf')
    })

    it('rejects an Open In target that is not in the allowlist', async () => {
      await expect(invoke('project:open-in', { projectPath, targetId: 'calculator' })).rejects.toThrow('Unknown open-in target')
    })
  })

  describe('request guard', () => {
    const post = (headers: Record<string, string>) =>
      send(running.url, { method: 'POST', path: '/api/invoke/project-state:get', headers: { 'X-Client-Id': defaultClient, ...headers }, body: '' })

    it('rejects another site as Origin', async () => {
      const reply = await post({ 'Content-Type': 'application/json', Origin: 'https://evil.example' })
      expect(reply.status).toBe(403)
      expect(reply.headers['access-control-allow-origin']).toBeUndefined()
    })

    it('rejects a rebinding Host', async () => {
      const reply = await post({ 'Content-Type': 'application/json', Origin: running.url, Host: 'evil.example:80' })
      expect(reply.status).toBe(403)
    })

    it('rejects a POST without a JSON content type', async () => {
      expect((await post({ 'Content-Type': 'text/plain', Origin: running.url })).status).toBe(403)
    })

    it('rejects a POST with no Origin', async () => {
      expect((await post({ 'Content-Type': 'application/json' })).status).toBe(403)
    })

    it('rejects an unknown channel and a missing client id', async () => {
      await expect(invoke('page-find:search', 'x')).rejects.toThrow('Unknown channel')
      await expect(invoke('project-state:get', undefined, 'not-a-uuid')).rejects.toThrow('X-Client-Id')
    })
  })
})
