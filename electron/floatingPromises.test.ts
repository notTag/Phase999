import ts from 'typescript'
import { describe, expect, it } from 'vitest'

import { floatingPromises } from '../scripts/typecheck-main-process.mjs'

const EXAMPLE_FILE = '/virtual/example.ts'
const DECLARATIONS = `
interface Promise<T> { then(onDone?: unknown, onFailed?: unknown): Promise<T>; catch(onFailed: unknown): Promise<T> }
declare const check: () => Promise<string>
declare const maybeCheck: undefined | (() => Promise<string>)
declare const readNow: () => string
declare const handle: () => void
declare let lastCheck: Promise<string>
`

const compileExample = (statement: string) => {
  const code = `${DECLARATIONS}async () => { ${statement} }\n`
  const options: ts.CompilerOptions = { target: ts.ScriptTarget.ES2022, strict: true, noLib: true, types: [] }
  const host = ts.createCompilerHost(options)
  host.getSourceFile = (name, target) => (name === EXAMPLE_FILE ? ts.createSourceFile(name, code, target, true) : undefined)
  return ts.createProgram([EXAMPLE_FILE], options, host)
}

describe('promises in the main process and web server (#341)', () => {
  it.each(['check()', 'check().then(handle)', 'maybeCheck?.()'])('finds %s, which nothing waits for', (statement) => {
    expect(floatingPromises(compileExample(statement))).toEqual([expect.stringContaining(`example.ts:8 ${statement}`)])
  })

  it.each([
    'await check()',
    'void check()',
    'lastCheck = check()',
    'check().catch(handle)',
    'check().then(handle, handle)',
    'readNow()'
  ])('accepts %s', (statement) => {
    expect(floatingPromises(compileExample(statement))).toEqual([])
  })
})
