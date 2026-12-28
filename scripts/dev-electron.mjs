import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'

import electronBinary from 'electron'

import { filesUnder } from './build.mjs'

const TSC_ARGS = ['-p', 'tsconfig.electron.json', '--watch', '--preserveWatchOutput']
const COMPILE_SUMMARY = /Found (\d+) errors?\. Watching for file changes/
const COMPILE_TRIGGERED = /File change detected\. Starting incremental compilation/
const MAIN_OUTPUT_DIR = 'out/main'
const MAIN_ENTRY_FILE = 'out/main/electron/main.js'
const EXECUTABLE_FILE = /\.c?js$/

export const compileSucceeded = (tscLine) => {
  const summary = COMPILE_SUMMARY.exec(tscLine)
  if (!summary) return null
  const errorCount = Number(summary[1])
  return errorCount === 0
}

const actionAfterRelease = ({ releaseStatus, hasCompileErrors, isOutputComplete, hasOutputChanged }) => {
  if (releaseStatus === 'failed') return isOutputComplete ? 'none' : 'restore-output'
  if (hasCompileErrors) return 'none'
  if (!isOutputComplete) return 'restart-watcher'
  return hasOutputChanged ? 'restart-electron' : 'none'
}

const actionAfterCleanCompile = ({ releaseStatus, isReleaseCompile, isOutputComplete }) => {
  if (releaseStatus === 'failed' && isReleaseCompile) return 'none'
  return isOutputComplete ? 'restart-electron' : 'restart-watcher'
}

export const nextAction = ({ event, ...situation }) => {
  if (situation.releaseStatus === 'running') return 'hold'
  return event === 'release-ended' ? actionAfterRelease(situation) : actionAfterCleanCompile(situation)
}

const readIfPresent = (filePath) => {
  try {
    return readFileSync(filePath)
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

export const hashOutput = (outputDir) => {
  const executableFiles = filesUnder(outputDir).filter((filePath) => EXECUTABLE_FILE.test(filePath))
  const hashes = new Map()
  for (const filePath of executableFiles) {
    const content = readIfPresent(filePath)
    if (content === null) continue
    const contentHash = createHash('sha256').update(content).digest('hex')
    hashes.set(filePath, contentHash)
  }
  return hashes
}

export const hasNewOutput = (launchedHashes, currentHashes) =>
  [...currentHashes].some(([filePath, contentHash]) => launchedHashes.get(filePath) !== contentHash)

const runElectronWithMainReload = () => {
  let tsc = null
  let electronApp = null
  let launchedHashes = new Map()
  let releaseStatus = null
  let hasCompileErrors = false
  let isReleaseCompile = false
  let isPartialCompile = false
  let hasLoggedHold = false
  let isRestarting = false
  let isShuttingDown = false

  const shutDown = (exitCode) => {
    if (isShuttingDown) return
    isShuttingDown = true
    process.exitCode = exitCode
    tsc.kill()
    electronApp?.kill()
  }

  const failToSpawn = (commandName) => (spawnError) => {
    console.error(`Could not start ${commandName}: ${spawnError.message}`)
    shutDown(1)
  }

  const launchElectron = () => {
    releaseStatus = null
    launchedHashes = hashOutput(MAIN_OUTPUT_DIR)
    if (!existsSync(MAIN_ENTRY_FILE)) {
      electronApp = null
      restartWatcher()
      return
    }

    const launchedApp = spawn(electronBinary, ['.'], { stdio: ['inherit', 'inherit', 'inherit', 'ipc'] })
    electronApp = launchedApp
    launchedApp.on('error', failToSpawn('Electron'))
    launchedApp.on('message', (message) => {
      if (launchedApp === electronApp) onReleaseStatus(message?.releaseStatus)
    })
    launchedApp.on('exit', (exitCode, signal) => {
      if (isRestarting && !isShuttingDown) {
        isRestarting = false
        launchElectron()
        return
      }
      const crashedBySignal = signal !== null
      shutDown(crashedBySignal ? 1 : exitCode)
    })
  }

  const restartElectron = () => {
    if (!electronApp) {
      launchElectron()
      return
    }
    if (isRestarting) return
    console.log('Main process recompiled, restarting Electron')
    isRestarting = true
    electronApp.kill()
  }

  const startWatcher = () => {
    const watcher = spawn('tsc', TSC_ARGS, { stdio: ['ignore', 'pipe', 'inherit'] })
    tsc = watcher
    createInterface({ input: watcher.stdout }).on('line', (tscLine) => {
      if (watcher === tsc) onTscLine(tscLine)
    })
    watcher.on('error', failToSpawn('tsc'))
    watcher.on('exit', (exitCode) => {
      if (watcher === tsc) shutDown(exitCode || 1)
    })
  }

  const restartWatcher = () => {
    console.log(`${MAIN_OUTPUT_DIR} is incomplete, compiling it again`)
    const previousWatcher = tsc
    isPartialCompile = false
    startWatcher()
    previousWatcher.kill()
  }

  const restoreOutput = () => {
    isReleaseCompile = true
    restartWatcher()
  }

  const logHold = () => {
    if (hasLoggedHold) return
    hasLoggedHold = true
    console.log('Main process recompiled, holding the Electron restart until the release ends')
  }

  const actions = {
    hold: logHold,
    none: () => {},
    'restore-output': restoreOutput,
    'restart-watcher': restartWatcher,
    'restart-electron': restartElectron
  }

  const onReleaseEnded = () => {
    const action = nextAction({
      event: 'release-ended',
      releaseStatus,
      hasCompileErrors,
      isOutputComplete: existsSync(MAIN_ENTRY_FILE),
      hasOutputChanged: hasNewOutput(launchedHashes, hashOutput(MAIN_OUTPUT_DIR))
    })
    actions[action]()
  }

  const onReleaseStatus = (reportedStatus) => {
    if (isShuttingDown || !reportedStatus || reportedStatus === releaseStatus) return
    releaseStatus = reportedStatus
    hasLoggedHold = false
    if (releaseStatus !== 'running') onReleaseEnded()
  }

  const onCompileTriggered = () => {
    isReleaseCompile = releaseStatus === 'running'
    isPartialCompile = !existsSync(MAIN_ENTRY_FILE)
  }

  const onTscLine = (tscLine) => {
    console.log(tscLine)
    if (COMPILE_TRIGGERED.test(tscLine)) onCompileTriggered()
    const succeeded = compileSucceeded(tscLine)
    if (succeeded === null || isShuttingDown) return
    hasCompileErrors = !succeeded
    if (hasCompileErrors) return
    const action = nextAction({
      event: 'clean-compile',
      releaseStatus,
      isReleaseCompile,
      isOutputComplete: !isPartialCompile && existsSync(MAIN_ENTRY_FILE)
    })
    actions[action]()
  }

  startWatcher()
}

const entryScriptUrl = () => {
  const entryScriptPath = process.argv[1]
  if (!entryScriptPath) return null
  try {
    const resolvedEntryPath = realpathSync(entryScriptPath)
    return pathToFileURL(resolvedEntryPath).href
  } catch {
    return null
  }
}
const isRunDirectly = import.meta.url === entryScriptUrl()

if (isRunDirectly) runElectronWithMainReload()
