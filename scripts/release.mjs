import { spawnSync } from 'node:child_process'

import {
  abortMessage,
  buildProblems,
  findReleaseToken,
  hasLocalTag,
  readReleasePackage,
  resumeLine,
  withReleaseToken
} from './check-release-env.mjs'

const STEPS = [
  [process.execPath, 'scripts/build.mjs', '--force'],
  [process.execPath, 'scripts/ensure-release-draft.mjs'],
  ['node_modules/.bin/electron-builder', '--mac', '--publish', 'always']
]

const runStep = ([command, ...args], env) => {
  const { status, error } = spawnSync(command, args, { stdio: 'inherit', env })
  if (error) console.error(error.message)
  return status === 0
}

const release = async (target) => {
  const { env } = process
  const credentials = findReleaseToken(env)
  const problems = await buildProblems({ credentials, target, env })
  if (problems.length > 0) {
    console.error(abortMessage('Release', problems))
    return false
  }
  const stepEnv = withReleaseToken(env, credentials)
  return STEPS.every((step) => runStep(step, stepEnv))
}

const { version, target } = readReleasePackage()
const succeeded = await release(target)
if (!succeeded) {
  if (hasLocalTag(`v${version}`)) console.error(resumeLine(version))
  process.exitCode = 1
}
