import { describe, expect, it } from 'vitest'

import { DEFAULT_AGENT } from '../../src/shared/projectTypes.js'
import { evalExtraArgs } from '../extraArgs.js'

const CLI_PATH = '/sandbox/ticket-cli'
const SHARED_ARGS = [
  'Bash(git:*)',
  'Bash(gh:*)',
  'Bash(osascript:*)',
  'Bash(mise:*)',
  'Bash(rtk git:*)',
  'Bash(rtk gh:*)',
  'Bash(rtk ls:*)',
  'Bash(rtk read:*)',
  'Bash(rtk grep:*)',
  'Bash(rtk wc:*)'
]

describe('eval agent extra args (#434)', () => {
  it('allows the SQLite tracker and the stubs when unset', () => {
    const trackerArgs = ['Bash(sqlite3:*)', 'Bash(/usr/bin/sqlite3:*)']
    expect(evalExtraArgs(undefined, DEFAULT_AGENT.id)).toEqual(['--allowedTools', ...trackerArgs, ...SHARED_ARGS])
  })

  it('allows the run CLI instead of sqlite3 on the API', () => {
    const trackerArgs = [`Bash(${CLI_PATH}:*)`, `Bash('${CLI_PATH}':*)`]
    expect(evalExtraArgs(undefined, DEFAULT_AGENT.id, CLI_PATH)).toEqual(['--allowedTools', ...trackerArgs, ...SHARED_ARGS])
  })

  it('adds nothing when set to empty', () => {
    expect(evalExtraArgs('', DEFAULT_AGENT.id)).toEqual([])
    expect(evalExtraArgs('', DEFAULT_AGENT.id, CLI_PATH)).toEqual([])
  })

  it('replaces the default when set, and fills in the CLI path', () => {
    expect(evalExtraArgs('--allowedTools Bash({cli}:*)', DEFAULT_AGENT.id, CLI_PATH)).toEqual(['--allowedTools', `Bash(${CLI_PATH}:*)`])
  })

  it('gives an agent other than Claude no default', () => {
    expect(evalExtraArgs(undefined, 'codex')).toEqual([])
    expect(evalExtraArgs('--yolo', 'codex')).toEqual(['--yolo'])
  })
})
