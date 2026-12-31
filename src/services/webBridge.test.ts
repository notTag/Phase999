import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

class FakeEventSource {
  static opened: FakeEventSource[] = []
  listeners = new Map<string, (message: { data: string }) => void>()

  constructor() {
    FakeEventSource.opened.push(this)
  }

  addEventListener(name: string, listener: (message: { data: string }) => void) {
    this.listeners.set(name, listener)
  }

  emit(name: string, data: unknown = null) {
    this.listeners.get(name)?.({ data: JSON.stringify(data) })
  }
}

const serverReply = vi.fn<(url: string, request: RequestInit) => Promise<Response>>()

const loadBridge = async () => {
  vi.resetModules()
  const { webBridge } = await import('./webBridge')
  return webBridge
}

const sentPayload = () => JSON.parse(String(serverReply.mock.calls[0][1].body))

beforeEach(() => {
  FakeEventSource.opened = []
  serverReply.mockReset()
  vi.stubGlobal('fetch', serverReply)
  vi.stubGlobal('EventSource', FakeEventSource)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('webBridge requests', () => {
  it('returns the result of the channel it posts to', async () => {
    serverReply.mockResolvedValue(Response.json({ result: ['q1'] }))
    const bridge = await loadBridge()
    await expect(bridge.listQuestions('/repo')).resolves.toEqual(['q1'])
    expect(serverReply.mock.calls[0][0]).toBe('/api/invoke/question:list')
    expect(sentPayload()).toEqual({ projectPath: '/repo' })
  })

  it("throws the server's own error message", async () => {
    serverReply.mockResolvedValue(Response.json({ error: 'Offline Mode' }, { status: 500 }))
    const bridge = await loadBridge()
    await expect(bridge.getProjectState()).rejects.toThrow('Offline Mode')
  })

  it('throws the status when the reply is not JSON', async () => {
    serverReply.mockResolvedValue(new Response('<h1>Bad gateway</h1>', { status: 502 }))
    const bridge = await loadBridge()
    await expect(bridge.getProjectState()).rejects.toThrow('Request failed: 502')
  })

  it('sends an attachment larger than one chunk unchanged', async () => {
    serverReply.mockResolvedValue(Response.json({ result: '/saved.png' }))
    const bridge = await loadBridge()
    const bytes = Uint8Array.from({ length: 0x8000 + 3 }, (_, index) => index % 256)
    await bridge.saveTicketImageBytes('t1', bytes, 'shot.png', 'image/png')
    const sentBytes = Buffer.from(sentPayload().bytes, 'base64')
    expect(sentBytes.equals(bytes)).toBe(true)
  })
})

describe('webBridge events', () => {
  it('shares one connection and stops calling a listener that unsubscribed', async () => {
    const bridge = await loadBridge()
    const onProgress = vi.fn()
    const onChange = vi.fn()
    const stopProgress = bridge.onScanProgress(onProgress)
    bridge.onExternalChange(onChange)
    expect(FakeEventSource.opened).toHaveLength(1)

    const [events] = FakeEventSource.opened
    const progress = { directoriesSeen: 3, currentPath: '/code' }
    events.emit('scan-progress', progress)
    expect(onProgress).toHaveBeenCalledWith(progress)
    expect(onChange).not.toHaveBeenCalled()

    stopProgress()
    events.emit('scan-progress', progress)
    expect(onProgress).toHaveBeenCalledTimes(1)
  })

  it('reports a reconnect, not the first connection', async () => {
    const bridge = await loadBridge()
    const onReconnect = vi.fn()
    bridge.onReconnect(onReconnect)
    bridge.onExternalChange(vi.fn())
    const [events] = FakeEventSource.opened
    events.emit('open')
    expect(onReconnect).not.toHaveBeenCalled()
    events.emit('open')
    expect(onReconnect).toHaveBeenCalledTimes(1)
  })
})
