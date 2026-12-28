import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { fingerprintInputs, fingerprintOutputs } from './build.mjs'

let root
const write = (relativePath, text) => {
  const filePath = path.join(root, relativePath)
  mkdirSync(path.dirname(filePath), { recursive: true })
  writeFileSync(filePath, text)
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'build-fingerprint-'))
  write('package.json', '{}')
  write('src/shared/a.ts', 'one')
  write('out/main/electron/main.js', 'one')
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('fingerprintInputs', () => {
  const changes = {
    'a nested source edit': () => write('src/shared/a.ts', 'longer'),
    'a same-size edit': () => utimesSync(path.join(root, 'src/shared/a.ts'), 1, 1),
    'a new file': () => write('electron/b.ts', ''),
    'a deleted file': () => rmSync(path.join(root, 'src/shared/a.ts')),
    'a root config edit': () => write('package.json', '{ "a": 1 }'),
    'a new .env file': () => write('.env', 'VITE_X=1')
  }
  it.each(Object.entries(changes))('changes on %s', (_name, change) => {
    const before = fingerprintInputs(root, {})
    change()
    expect(fingerprintInputs(root, {})).not.toBe(before)
  })

  it('tracks VITE_ variables but not unrelated ones', () => {
    const before = fingerprintInputs(root, {})
    expect(fingerprintInputs(root, { HOME: '/h' })).toBe(before)
    expect(fingerprintInputs(root, { VITE_X: '1' })).not.toBe(before)
  })

  it('ignores build output', () => {
    const before = fingerprintInputs(root, {})
    write('out/main/electron/main.js', 'rebuilt')
    expect(fingerprintInputs(root, {})).toBe(before)
  })
})

describe('fingerprintOutputs', () => {
  it('changes when output is rewritten or deleted', () => {
    const built = fingerprintOutputs(root)
    write('out/main/electron/main.js', 'from dev watch')
    const rewritten = fingerprintOutputs(root)
    rmSync(path.join(root, 'out'), { recursive: true })
    expect(new Set([built, rewritten, fingerprintOutputs(root)]).size).toBe(3)
  })
})
