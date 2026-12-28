import { describe, expect, it } from 'vitest'

import { chooseAction } from './dist-local.mjs'

describe('chooseAction', () => {
  const current = { shell: 's', app: 'a', outputs: 'o' }
  it.each([
    ['nothing changed', 's a o', current, 'skip'],
    ['app code changed', 's a old', current, 'swap'],
    ['dependencies or packaging config changed', 'old a o', current, 'package'],
    ['dist replaced the app', 's old o', current, 'package'],
    ['no stamp', null, current, 'package'],
    ['the app was deleted', 's missing o', { ...current, app: 'missing' }, 'package']
  ])('%s', (_name, stamp, state, expected) => {
    expect(chooseAction(stamp, state)).toBe(expected)
  })
})
