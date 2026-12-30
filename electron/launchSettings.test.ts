import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { LAUNCH_SETTINGS_FILE_NAME, readAgentStartLimit, readLaunchSettings, saveAgentStartLimit, writeLaunchSettings } from './launchSettings'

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

  describe('agent start limit (#435)', () => {
    it('is 3 when there is no file', () => {
      expect(readAgentStartLimit(userDataPath)).toBe(3)
    })

    it.each([1, 10])('saves %i', (limit) => {
      expect(saveAgentStartLimit(userDataPath, limit)).toBe(limit)
      expect(readAgentStartLimit(userDataPath)).toBe(limit)
    })

    it.each([0, 11, 2.5, '3', null, undefined, NaN])('refuses to save %j', (limit) => {
      saveAgentStartLimit(userDataPath, 5)
      expect(() => saveAgentStartLimit(userDataPath, limit)).toThrow('Invalid agent start limit.')
      expect(readAgentStartLimit(userDataPath)).toBe(5)
    })

    it.each(['0', '11', '2.5', '"3"', 'null'])('reads a stored %s as 3 and keeps the rendering setting', (storedLimit) => {
      writeFileSync(settingsPath, `{"hardwareAcceleration":false,"agentStartLimit":${storedLimit}}`)
      expect(readAgentStartLimit(userDataPath)).toBe(3)
      expect(readLaunchSettings(userDataPath, {}, []).hardwareAcceleration).toBe(false)
    })

    it.each(['', '{ "agentStartLimit": ', 'null', '[]', '"text"'])('reads 3 from the broken file %j and can still save', (fileText) => {
      writeFileSync(settingsPath, fileText)
      expect(readAgentStartLimit(userDataPath)).toBe(3)
      saveAgentStartLimit(userDataPath, 7)
      expect(JSON.parse(readFileSync(settingsPath, 'utf8'))).toEqual({ agentStartLimit: 7 })
    })

    it('reads the limit beside a bad rendering value', () => {
      writeFileSync(settingsPath, '{"hardwareAcceleration":"no","agentStartLimit":8}')
      expect(readAgentStartLimit(userDataPath)).toBe(8)
      expect(readLaunchSettings(userDataPath, {}, [])).toEqual(allOn)
    })

    it('keeps each setting when the other one changes', () => {
      writeLaunchSettings(userDataPath, { hardwareAcceleration: false })
      saveAgentStartLimit(userDataPath, 6)
      expect(readLaunchSettings(userDataPath, {}, []).savedHardwareAcceleration).toBe(false)
      writeLaunchSettings(userDataPath, { hardwareAcceleration: true })
      expect(readAgentStartLimit(userDataPath)).toBe(6)
    })

    it('leaves saved rendering on when the limit changes while it is forced off', () => {
      writeLaunchSettings(userDataPath, { hardwareAcceleration: true })
      expect(readLaunchSettings(userDataPath, {}, ['--disable-gpu']).hardwareAcceleration).toBe(false)
      saveAgentStartLimit(userDataPath, 2)
      expect(readLaunchSettings(userDataPath, {}, [])).toEqual(allOn)
    })
  })
})
