import path from 'node:path'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const PROMISE_HANDLERS = new Set(['then', 'catch'])

const isPromise = (checker: ts.TypeChecker, expression: ts.Expression) => {
  const type = checker.getNonNullableType(checker.getTypeAtLocation(expression))
  const members = type.isUnion() ? type.types : [type]
  return members.some((member) => member.symbol?.name === 'Promise')
}

const hasRejectionHandler = (expression: ts.Expression) => {
  if (!ts.isCallExpression(expression) || !ts.isPropertyAccessExpression(expression.expression)) return false
  const method = expression.expression.name.text
  if (!PROMISE_HANDLERS.has(method)) return false
  return method === 'catch' || expression.arguments.length === 2
}

const isAssignment = (expression: ts.Expression) =>
  ts.isBinaryExpression(expression) && expression.operatorToken.kind === ts.SyntaxKind.EqualsToken

const isUnhandledPromise = (checker: ts.TypeChecker, expression: ts.Expression) =>
  isPromise(checker, expression) && !isAssignment(expression) && !hasRejectionHandler(expression)

const floatingPromises = (program: ts.Program) => {
  const checker = program.getTypeChecker()
  const found: string[] = []
  const visit = (source: ts.SourceFile, node: ts.Node) => {
    const isFloating = ts.isExpressionStatement(node) && isUnhandledPromise(checker, node.expression)
    if (isFloating) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart(source))
      found.push(`${path.relative(process.cwd(), source.fileName)}:${line + 1} ${node.getText(source)}`)
    }
    ts.forEachChild(node, (child) => visit(source, child))
  }
  const ownSources = program.getSourceFiles().filter(({ fileName }) => !fileName.includes('/node_modules/'))
  for (const source of ownSources) visit(source, source)
  return found
}

const compile = (fileNames: string[], options: ts.CompilerOptions) => ts.createProgram(fileNames, { ...options, noEmit: true })

describe('promises in the main process and web server (#341)', () => {
  it('finds a path check that nothing waits for', () => {
    const fileName = '/virtual/example.ts'
    const code = 'declare const check: () => Promise<string>\nasync () => { check() }\nasync () => { await check() }\nvoid check()\n'
    const options: ts.CompilerOptions = { target: ts.ScriptTarget.ES2022, strict: true, types: [] }
    const host = ts.createCompilerHost(options)
    const readSource = host.getSourceFile
    host.getSourceFile = (name, target) => (name === fileName ? ts.createSourceFile(name, code, target, true) : readSource(name, target))
    expect(floatingPromises(ts.createProgram([fileName], options, host))).toHaveLength(1)
  })

  it('are always awaited, returned or marked with void', () => {
    const config = ts.getParsedCommandLineOfConfigFile('tsconfig.electron.json', {}, {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: () => undefined
    })
    if (!config) throw new Error('tsconfig.electron.json could not be read.')
    expect(floatingPromises(compile(config.fileNames, config.options))).toEqual([])
  }, 30_000)
})
