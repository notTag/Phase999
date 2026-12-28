// `bun run dist:local`: a signed .app for testing on this Mac. Not notarized or
// timestamped, so never ship it; `dist` and `release` do not use this script.
// Repackaging Electron takes seconds, so when only app code changed this swaps
// out/ inside the existing app.asar and re-signs the outer bundle.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { build, describeFile, digest, filesUnder, fingerprintOutputs, readStamp } from './build.mjs'

const APP = `dist/mac-${process.arch}/Phase999.app`
const ASAR = `${APP}/Contents/Resources/app.asar`
const NEXT_ASAR = 'dist/next-app.asar'
const INFO_PLIST = `${APP}/Contents/Info.plist`
const CODE_RESOURCES = `${APP}/Contents/_CodeSignature/CodeResources`
const STAMP_FILE = 'node_modules/.tmp/dist-local-stamp'
const PACKAGE_ARGS = ['--mac', '--dir', '--publish', 'never', '-c.mac.notarize=false', '-c.mac.timestamp=none']

// Everything in the .app that does not come from out/.
const fingerprintShell = () => {
  const shellFiles = ['package.json', 'bun.lock', 'scripts/dist-local.mjs', ...filesUnder('assets'), ...filesUnder('build')]
  const signingVariables = Object.entries(process.env).filter(([name]) => name.startsWith('CSC_'))
  const variableLines = signingVariables.map(([name, value]) => `${name}=${value}`)
  return digest([...shellFiles.map(describeFile), ...variableLines])
}

// Changes when `dist` or `release` replaces the app, which forces a repackage.
const fingerprintApp = () => {
  const appFiles = [ASAR, INFO_PLIST, CODE_RESOURCES]
  return appFiles.every(existsSync) ? digest(appFiles.map(describeFile)) : 'missing'
}

export const chooseAction = (stamp, current) => {
  const [stampedShell, stampedApp, stampedOutputs] = (stamp ?? '').split(' ')
  const isAppReusable = stampedShell === current.shell && stampedApp === current.app && current.app !== 'missing'
  if (!isAppReusable) return 'package'
  return stampedOutputs === current.outputs ? 'skip' : 'swap'
}

const swapAppCode = async () => {
  const { default: asar } = await import('@electron/asar')
  const contents = mkdtempSync(path.join(tmpdir(), 'phase999-asar-'))
  try {
    asar.extractAll(ASAR, contents)
    const packedOut = path.join(contents, 'out')
    rmSync(packedOut, { recursive: true, force: true })
    cpSync('out', packedOut, { recursive: true })
    // Its own process: createPackage resolves before the file is fully flushed.
    execFileSync('node_modules/.bin/asar', ['pack', contents, NEXT_ASAR])
  } finally {
    rmSync(contents, { recursive: true, force: true })
  }

  // A rename leaves an app that is running right now on its old file.
  renameSync(NEXT_ASAR, ASAR)

  // Electron checks this hash only if the asar integrity fuse is on (it is off
  // today); keep it correct so turning the fuse on does not break this build.
  asar.uncache(ASAR)
  const { headerString } = asar.getRawHeader(ASAR)
  const headerHash = createHash('sha256').update(headerString).digest('hex')
  const integrityKey = 'ElectronAsarIntegrity.Resources/app\\.asar.hash'
  execFileSync('plutil', ['-replace', integrityKey, '-string', headerHash, INFO_PLIST])
}

// The frameworks inside keep their signature, so the outer app must reuse the
// same identity. Undefined when the app is not Developer ID signed.
const currentIdentity = () => {
  const { stderr } = spawnSync('codesign', ['--display', '--verbose=2', APP], { encoding: 'utf8' })
  return /^Authority=(Developer ID Application: .+)$/m.exec(stderr)?.[1]
}

const resignApp = (identity) => {
  const preserved = '--preserve-metadata=entitlements,requirements,flags,runtime'
  execFileSync('codesign', ['--force', '--sign', identity, '--timestamp=none', preserved, APP], { stdio: 'pipe' })
  execFileSync('codesign', ['--verify', '--deep', '--strict', APP])
}

const distLocal = async () => {
  await build({ force: false })
  if (process.exitCode) return

  const shell = fingerprintShell()
  const outputs = fingerprintOutputs('.')
  const action = chooseAction(readStamp(STAMP_FILE), { shell, app: fingerprintApp(), outputs })
  if (action === 'skip') {
    console.log(`${APP} is up to date.`)
    return
  }

  // A run that dies halfway must not leave a stamp vouching for a broken app.
  rmSync(STAMP_FILE, { force: true })
  const identity = action === 'swap' ? currentIdentity() : undefined
  if (identity) {
    await swapAppCode()
    resignApp(identity)
    console.log(`Updated app code in ${APP}`)
  } else {
    // `bun run web` leaves a browser bundle in out/; it does not belong in the app.
    rmSync('out/web', { recursive: true, force: true })
    execFileSync('node_modules/.bin/electron-builder', PACKAGE_ARGS, { stdio: 'inherit' })
  }
  writeFileSync(STAMP_FILE, `${shell} ${fingerprintApp()} ${outputs}`)
}

const isRunDirectly = process.argv[1]?.endsWith('dist-local.mjs')

if (isRunDirectly) await distLocal()
