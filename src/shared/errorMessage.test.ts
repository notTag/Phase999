import { expect, it } from 'vitest'

import { errorMessage } from './errorMessage'

it('reads the message of an Error', () => {
  expect(errorMessage(new TypeError('Bad id'))).toBe('Bad id')
})

it('reads a thrown value that is not an Error as text', () => {
  expect(errorMessage('boom')).toBe('boom')
})
