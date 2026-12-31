import { describe, expect, it } from 'vitest'

import { ipcErrorMessage } from './ipcError'

describe('ipcErrorMessage', () => {
  it.each([
    ['with "Error:"', "Error invoking remote method 'ticket:save': Error: Disk full", 'Disk full'],
    ['without "Error:"', "Error invoking remote method 'ticket:save': Disk full", 'Disk full'],
    ['of another error type', "Error invoking remote method 'ticket:save': TypeError: Bad id", 'TypeError: Bad id']
  ])('strips the wrapper %s', (_name, wrapped, message) => {
    expect(ipcErrorMessage(new Error(wrapped))).toBe(message)
  })

  it('keeps a message that only mentions the wrapper later', () => {
    const message = "Agent log: Error invoking remote method 'ticket:save': Error: Disk full"
    expect(ipcErrorMessage(new Error(message))).toBe(message)
  })

  it('reads a thrown value that is not an Error as text', () => {
    expect(ipcErrorMessage('boom')).toBe('boom')
  })
})
