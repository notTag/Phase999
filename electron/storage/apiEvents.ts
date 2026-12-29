import type { ApiClient } from './apiClient.js'

const FIRST_RETRY_MS = 1_000
const LONGEST_RETRY_MS = 30_000
const SILENCE_LIMIT_MS = 45_000
const CONNECT_LIMIT_MS = 5_000

export interface ApiEventListeners {
  onConnected: () => void
  onChange: (clientId: string | undefined) => void
}

interface ServerEvent {
  name: string
  data: string
}

const eventFrom = (frame: string): ServerEvent => {
  const lines = frame.split('\n')
  const fieldOf = (field: string) => lines.find((line) => line.startsWith(`${field}: `))?.slice(field.length + 2) ?? ''
  return { name: fieldOf('event'), data: fieldOf('data') }
}

export class ApiEvents {
  readonly firstAttempt: Promise<void>
  private connected = false
  private closed = false
  private retryDelayMs = FIRST_RETRY_MS
  private retryTimer?: ReturnType<typeof setTimeout>
  private stream?: AbortController
  private endFirstAttempt: () => void = () => undefined

  constructor(
    private readonly client: ApiClient,
    private readonly listeners: ApiEventListeners
  ) {
    this.firstAttempt = new Promise((resolve) => {
      this.endFirstAttempt = resolve
    })
    void this.listen()
  }

  get isConnected() {
    return this.connected
  }

  close() {
    this.closed = true
    this.connected = false
    clearTimeout(this.retryTimer)
    this.stream?.abort()
  }

  private async listen() {
    const stream = new AbortController()
    this.stream = stream
    try {
      await this.read(stream)
    } catch {
      stream.abort()
    }
    this.connected = false
    this.endFirstAttempt()
    if (!this.closed) this.retryLater()
  }

  private retryLater() {
    this.retryTimer = setTimeout(() => void this.listen(), this.retryDelayMs)
    this.retryTimer.unref()
    this.retryDelayMs = Math.min(this.retryDelayMs * 2, LONGEST_RETRY_MS)
  }

  private async read(stream: AbortController) {
    let silence = setTimeout(() => stream.abort(), CONNECT_LIMIT_MS)
    const waitForMore = () => {
      clearTimeout(silence)
      silence = setTimeout(() => stream.abort(), SILENCE_LIMIT_MS)
      silence.unref()
    }
    try {
      const response = await this.client.openStream('/v1/events', stream.signal)
      if (!response.ok || !response.body) throw new Error(`No event stream (HTTP ${response.status}).`)
      const decoder = new TextDecoder()
      let unread = ''
      for await (const chunk of response.body) {
        waitForMore()
        unread += decoder.decode(chunk as Uint8Array, { stream: true })
        const frames = unread.split('\n\n')
        unread = frames.pop() ?? ''
        for (const frame of frames) this.receive(eventFrom(frame))
      }
    } finally {
      clearTimeout(silence)
    }
  }

  private receive({ name, data }: ServerEvent) {
    if (this.closed) return
    if (name === 'ready') {
      this.connected = true
      this.retryDelayMs = FIRST_RETRY_MS
      this.listeners.onConnected()
      this.endFirstAttempt()
    }
    if (name === 'change') {
      const { clientId } = JSON.parse(data) as { clientId?: string }
      this.listeners.onChange(clientId)
    }
  }
}
