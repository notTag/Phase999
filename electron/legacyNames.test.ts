import { describe, expect, it } from 'vitest'

import { appVariable } from './legacyNames'

describe('appVariable', () => {
  it('reads the old name, and prefers the new one when both are set', () => {
    expect(appVariable({ PROJECT999_USER_DATA: '/old' }, 'USER_DATA')).toBe('/old')
    expect(appVariable({ PROJECT999_USER_DATA: '/old', PHASE999_USER_DATA: '/new' }, 'USER_DATA')).toBe('/new')
    expect(appVariable({}, 'USER_DATA')).toBeUndefined()
  })
})
