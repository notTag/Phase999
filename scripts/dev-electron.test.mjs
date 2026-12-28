import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { compileSucceeded, hasNewOutput, hashOutput, nextAction } from './dev-electron.mjs'

describe('compileSucceeded', () => {
  it('is true for a clean watch compile', () => {
    expect(compileSucceeded('10:02:11 PM - Found 0 errors. Watching for file changes.')).toBe(true)
  })

  it.each([
    '10:02:11 PM - Found 1 error. Watching for file changes.',
    '10:02:11 PM - Found 12 errors. Watching for file changes.'
  ])('is false when tsc reports errors: %s', (tscLine) => {
    expect(compileSucceeded(tscLine)).toBe(false)
  })

  it.each([
    '10:02:09 PM - File change detected. Starting incremental compilation...',
    "electron/main.ts(3,1): error TS2304: Cannot find name 'x'."
  ])('is null for lines that are not a compile summary: %s', (tscLine) => {
    expect(compileSucceeded(tscLine)).toBe(null)
  })
})

describe('nextAction', () => {
  const cleanCompile = { event: 'clean-compile', releaseStatus: null, isOutputComplete: true }
  const releaseSucceeded = {
    event: 'release-ended',
    releaseStatus: 'released',
    hasCompileErrors: false,
    isOutputComplete: true,
    hasOutputChanged: true
  }

  it.each([
    ['clean compile outside a release', cleanCompile, 'restart-electron'],
    ['clean compile during a release', { ...cleanCompile, releaseStatus: 'running' }, 'hold'],
    ['wiped output during a release', { ...cleanCompile, releaseStatus: 'running', isOutputComplete: false }, 'hold'],
    ['release succeeded with changed output', releaseSucceeded, 'restart-electron'],
    ['release succeeded with the same output', { ...releaseSucceeded, hasOutputChanged: false }, 'none'],
    ['release succeeded while the last compile had errors', { ...releaseSucceeded, hasCompileErrors: true }, 'none'],
    ['release succeeded without output', { ...releaseSucceeded, isOutputComplete: false }, 'restart-watcher'],
    ['release failed', { ...releaseSucceeded, releaseStatus: 'failed' }, 'none'],
    ['release failed and wiped output', { ...releaseSucceeded, releaseStatus: 'failed', isOutputComplete: false }, 'restore-output'],
    ['release compile finishing after the release failed', { ...cleanCompile, releaseStatus: 'failed', isReleaseCompile: true }, 'none'],
    ['clean compile after a failed release', { ...cleanCompile, releaseStatus: 'failed' }, 'restart-electron'],
    ['clean compile with wiped output', { ...cleanCompile, isOutputComplete: false }, 'restart-watcher']
  ])('%s', (_situation, input, expected) => {
    expect(nextAction(input)).toBe(expected)
  })
})

describe('hasNewOutput', () => {
  let outputDir

  const writeOutput = (relativePath, content) => {
    const filePath = path.join(outputDir, relativePath)
    mkdirSync(path.dirname(filePath), { recursive: true })
    writeFileSync(filePath, content)
  }

  beforeEach(() => {
    outputDir = mkdtempSync(path.join(tmpdir(), 'phase999-352-'))
    writeOutput('electron/main.js', 'main')
    writeOutput('electron/preload.cjs', 'preload')
  })

  afterEach(() => rmSync(outputDir, { recursive: true, force: true }))

  it.each([
    ['a file rewritten with the same content', () => writeOutput('electron/main.js', 'main'), false],
    ['a removed file', () => rmSync(path.join(outputDir, 'electron/preload.cjs')), false],
    ['a changed source map', () => writeOutput('electron/main.js.map', 'map'), false],
    ['a changed file', () => writeOutput('electron/preload.cjs', 'edited'), true],
    ['a new file', () => writeOutput('electron/added.js', 'added'), true]
  ])('%s', (_situation, changeOutput, expected) => {
    const launchedHashes = hashOutput(outputDir)
    changeOutput()
    expect(hasNewOutput(launchedHashes, hashOutput(outputDir))).toBe(expected)
  })
  it('skips a file that disappears before it is read', () => {
    symlinkSync(path.join(outputDir, 'deleted.js'), path.join(outputDir, 'electron/vanished.js'))
    expect(hashOutput(outputDir).size).toBe(2)
  })
})
