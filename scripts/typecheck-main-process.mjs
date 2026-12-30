import { realpathSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import ts from 'typescript'

const CONFIG_FILE = 'tsconfig.electron.json'
const PROMISE_HANDLERS = new Set(['then', 'catch'])

const isPromise = (checker, expression) => {
  const type = checker.getNonNullableType(checker.getTypeAtLocation(expression))
  const members = type.isUnion() ? type.types : [type]
  return members.some((member) => member.symbol?.name === 'Promise')
}

const hasRejectionHandler = (expression) => {
  if (!ts.isCallExpression(expression) || !ts.isPropertyAccessExpression(expression.expression)) return false
  const method = expression.expression.name.text
  if (!PROMISE_HANDLERS.has(method)) return false
  return method === 'catch' || expression.arguments.length === 2
}

const isAssignment = (expression) =>
  ts.isBinaryExpression(expression) && expression.operatorToken.kind === ts.SyntaxKind.EqualsToken

const isUnhandledPromise = (checker, expression) =>
  isPromise(checker, expression) && !isAssignment(expression) && !hasRejectionHandler(expression)

export const floatingPromises = (program) => {
  const checker = program.getTypeChecker()
  const found = []
  const visit = (source, node) => {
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

const diagnosticHost = {
  getCurrentDirectory: ts.sys.getCurrentDirectory,
  getCanonicalFileName: (fileName) => fileName,
  getNewLine: () => '\n'
}

const readConfig = () => {
  const host = {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
      throw new Error(ts.formatDiagnostic(diagnostic, diagnosticHost))
    }
  }
  return ts.getParsedCommandLineOfConfigFile(CONFIG_FILE, { noEmit: true }, host)
}

const typecheckMainProcess = () => {
  const { fileNames, options, errors } = readConfig()
  const program = ts.createProgram({ rootNames: fileNames, options, configFileParsingDiagnostics: errors })
  const typeErrors = ts.getPreEmitDiagnostics(program)
  const floating = floatingPromises(program)
  if (typeErrors.length > 0) console.error(ts.formatDiagnostics(typeErrors, diagnosticHost))
  for (const place of floating) console.error(`${place}\n  error: nothing waits for this promise. Add await, void or .catch.`)
  return typeErrors.length === 0 && floating.length === 0
}

const entryScriptPath = process.argv[1]
const entryScriptUrl = entryScriptPath ? pathToFileURL(realpathSync(entryScriptPath)).href : null
const isRunDirectly = import.meta.url === entryScriptUrl
if (isRunDirectly && !typecheckMainProcess()) process.exitCode = 1
