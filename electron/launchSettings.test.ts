import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { LAUNCH_SETTINGS_FILE_NAME, readLaunchSettings, writeLaunchSettings } from './launchSettings'

describe('launch settings', () => {
  let userDataPath: string
  let settingsPath: string

  beforeEach(() => {
    userDataPath = mkdtempSync(path.join(os.tmpdir(), 'launch-settings-'))
    settingsPath = path.join(userDataPath, LAUNCH_SETTINGS_FILE_NAME)
  })

  afterEach(() => rmSync(userDataPath, { recursive: true, force: true }))

  const allOn = { hardwareAcceleration: true, savedHardwareAcceleration: true, forcedOff: false }

  it('is on when there is no file', () => {
    expect(readLaunchSettings(userDataPath, {}, [])).toEqual(allOn)
  })

  it('reads back a saved value and leaves no partial file', () => {
    writeLaunchSettings(userDataPath, { hardwareAcceleration: false })
    expect(readLaunchSettings(userDataPath, {}, [])).toEqual({
      hardwareAcceleration: false,
      savedHardwareAcceleration: false,
      forcedOff: false
    })
    expect(existsSync(`${settingsPath}.partial`)).toBe(false)

    writeLaunchSettings(userDataPath, { hardwareAcceleration: true })
    expect(readLaunchSettings(userDataPath, {}, [])).toEqual(allOn)
  })

  it.each(['', '{ "hardwareAcceleration": fal', 'null', '[]', '{}', '{"hardwareAcceleration":"false"}', '{"hardwareAcceleration":0}'])(
    'falls back to on for %j',
    (fileText) => {
      writeFileSync(settingsPath, fileText)
      expect(readLaunchSettings(userDataPath, {}, [])).toEqual(allOn)
    }
  )

  it('falls back to on when the file cannot be read', () => {
    mkdirSync(settingsPath)
    expect(readLaunchSettings(userDataPath, {}, [])).toEqual(allOn)
  })

  it.each([
    ['PHASE999_DISABLE_GPU', { PHASE999_DISABLE_GPU: '1' }, []],
    ['--disable-gpu', {}, ['Phase999', '--disable-gpu']]
  ])('%s forces it off and leaves the file alone', (_override, env, argv) => {
    writeLaunchSettings(userDataPath, { hardwareAcceleration: true })
    const fileBefore = readFileSync(settingsPath, 'utf8')
    expect(readLaunchSettings(userDataPath, env, argv)).toEqual({
      hardwareAcceleration: false,
      savedHardwareAcceleration: true,
      forcedOff: true
    })
    expect(readFileSync(settingsPath, 'utf8')).toBe(fileBefore)
  })

  it.each(['0', 'false'])('ignores an override variable set to %s', (value) => {
    expect(readLaunchSettings(userDataPath, { PHASE999_DISABLE_GPU: value }, [])).toEqual(allOn)
  })

  it('throws when the value cannot be saved', () => {
    const missingFolder = path.join(userDataPath, 'missing')
    expect(() => writeLaunchSettings(missingFolder, { hardwareAcceleration: false })).toThrow('ENOENT')
  })
})
