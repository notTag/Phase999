import { execFileSync } from 'node:child_process'
import { dirname } from 'node:path'

// The tracker keys projects by main checkout, so worktrees resolve to it too.
export const mainCheckoutPath = () => {
  const gitArgs = ['rev-parse', '--path-format=absolute', '--git-common-dir']
  let gitCommonDir
  try {
    gitCommonDir = execFileSync('git', gitArgs, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    throw new Error('Not inside a git repo; pass --project <path>.')
  }
  return dirname(gitCommonDir)
}
