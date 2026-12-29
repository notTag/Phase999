import { execFileSync } from 'node:child_process'
import { readFileSync, realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

import macTargetHelperModule from 'app-builder-lib/out/mac/MacTargetHelper.js'

const { MacTargetHelper } = macTargetHelperModule

// Same precedence electron-builder's GitHubPublisher uses.
export const GITHUB_TOKEN_NAMES = ['GITHUB_RELEASE_TOKEN', 'GH_TOKEN', 'GITHUB_TOKEN']

// Delegates to electron-builder's own resolver so precedence and messages can't
// drift. With no credentials it returns undefined and the build only warns and
// ships un-notarized — which macOS then refuses to install as an update.
export const notarizeProblem = (env) => {
  // ponytail: getNotarizeOptions reads process.env directly, so swap it in for the call
  const realEnv = process.env
  process.env = env
  try {
    const notarizeOptions = MacTargetHelper.getNotarizeOptions('')
    if (notarizeOptions) return null
    return 'No notarization credentials. Set APPLE_ID + APPLE_APP_SPECIFIC_PASSWORD + APPLE_TEAM_ID, APPLE_API_KEY + APPLE_API_KEY_ID + APPLE_API_ISSUER, or APPLE_KEYCHAIN_PROFILE'
  } catch (error) {
    return `Notarization credentials are incomplete: ${error.message}`
  } finally {
    process.env = realEnv
  }
}

// `dist` builds locally and never uploads, so it needs notarize creds but no GitHub token.
export const distEnvProblems = (env) => {
  const notarizeIssue = notarizeProblem(env)
  return notarizeIssue ? [notarizeIssue] : []
}

const GH_TOKEN_SOURCE = 'The token from gh auth token'
const COMMAND_TIMEOUT_MS = 120_000
const REQUEST_TIMEOUT_MS = 30_000
const NO_TOKEN = 'No GitHub token. Run gh auth login, or set GITHUB_TOKEN.'
const ORIGIN_UNREACHABLE = 'Could not reach origin, so main was not checked. Check the connection and try again.'
const GITHUB_UNREACHABLE = 'Could not reach GitHub, so the token was not checked. Check the connection and try again.'

const runCommand = (command, args) => {
  const options = { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: COMMAND_TIMEOUT_MS }
  return execFileSync(command, args, options).trim()
}

const runGit = (args) => runCommand('git', args)

const readGhToken = () => {
  try {
    return runCommand('gh', ['auth', 'token'])
  } catch {
    return ''
  }
}

export const findReleaseToken = (env, readFallbackToken = readGhToken) => {
  const variableName = GITHUB_TOKEN_NAMES.find((name) => env[name])
  if (variableName) return { source: variableName, token: env[variableName].trim() }
  const fallbackToken = readFallbackToken()
  return fallbackToken ? { source: GH_TOKEN_SOURCE, token: fallbackToken } : null
}

export const withReleaseToken = (env, credentials) => {
  const isAlreadyInEnv = GITHUB_TOKEN_NAMES.includes(credentials.source)
  return isAlreadyInEnv ? env : { ...env, GH_TOKEN: credentials.token }
}

const requestStatus = async (request, url, authorization) => {
  try {
    const headers = authorization ? { Authorization: authorization } : {}
    const response = await request(url, { headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
    await response.body?.cancel()
    return response.status
  } catch {
    return null
  }
}

export const tokenProblem = async (credentials, { owner, repo }, request = fetch) => {
  if (!credentials) return NO_TOKEN
  const { source, token } = credentials
  const pushCheckUrl = `https://github.com/${owner}/${repo}.git/info/refs?service=git-receive-pack`
  const encodedLogin = Buffer.from(`x-access-token:${token}`).toString('base64')
  const status = await requestStatus(request, pushCheckUrl, `Basic ${encodedLogin}`)
  if (status === 200) return null
  if (status === 401) return `${source} was rejected by GitHub. Replace it. For a gh login, run gh auth login.`
  const cannotWrite = status === 403 || status === 404
  if (!cannotWrite) return GITHUB_UNREACHABLE
  return `${source} can't write to ${owner}/${repo}. It needs the repo scope, or Contents: read and write if it is fine-grained. For a gh login, run gh auth refresh -s repo.`
}

export const buildProblems = async ({ credentials, target, env, request }) => {
  const problems = [await tokenProblem(credentials, target, request), ...distEnvProblems(env)]
  return problems.filter(Boolean)
}

export const resumeLine = (version) =>
  `v${version} is tagged but not published. To finish it, open Release… on the Release lane in the app.`

export const hasLocalTag = (tag, git = runGit) => {
  try {
    return Boolean(git(['rev-parse', '--verify', '--quiet', `refs/tags/${tag}`]))
  } catch {
    return false
  }
}

const isTagged = (tag, git) => hasLocalTag(tag, git) || Boolean(git(['ls-remote', 'origin', `refs/tags/${tag}`]))

const publicationOf = async (tag, credentials, { owner, repo }, request) => {
  const repoUrl = `https://api.github.com/repos/${owner}/${repo}`
  const authorization = credentials && `Bearer ${credentials.token}`
  const releaseStatus = await requestStatus(request, `${repoUrl}/releases/tags/${tag}`, authorization)
  if (releaseStatus === 200) return 'published'
  if (releaseStatus !== 404) return 'unknown'
  const repoStatus = await requestStatus(request, repoUrl, authorization)
  return repoStatus === 200 ? 'unpublished' : 'unknown'
}

const commitCount = (count) => `${count} ${count === 1 ? 'commit' : 'commits'}`

const mainProblem = (git) => {
  const branch = git(['branch', '--show-current'])
  const currentPlace = branch ? `branch ${branch}` : 'a detached HEAD'
  if (branch !== 'main') return `On ${currentPlace}, not main. Run git switch main.`

  git(['fetch', '--quiet', '--no-tags', 'origin', 'main'])
  const counts = git(['rev-list', '--left-right', '--count', 'origin/main...HEAD'])
  const [behind, ahead] = counts.split(/\s+/).map(Number)
  if (ahead === 0 && behind === 0) return null
  if (ahead === 0) return `Local main is ${commitCount(behind)} behind origin. Run git pull --ff-only.`

  const unpushed = `Local main has ${commitCount(ahead)} that ${ahead === 1 ? 'is' : 'are'} not on origin`
  if (behind === 0) return `${unpushed}. Run git push origin main.`
  return `${unpushed}, and is ${behind} behind. Run git pull --no-rebase and git push origin main.`
}

const unlessOriginUnreachable = (check) => {
  try {
    return { result: check() }
  } catch {
    return { problem: ORIGIN_UNREACHABLE }
  }
}

export const beforeBumpProblems = async ({ version, target, credentials, env, git = runGit, request = fetch }) => {
  const tag = `v${version}`
  const tagCheck = unlessOriginUnreachable(() => isTagged(tag, git))
  const publication = tagCheck.result ? await publicationOf(tag, credentials, target, request) : 'not-tagged'
  if (publication === 'unpublished') return [resumeLine(version)]

  const tokenIssue = await tokenProblem(credentials, target, request)
  const notarizeIssues = distEnvProblems(env)
  if (publication === 'unknown') {
    const publicationIssue = `Could not reach GitHub, so the ${tag} release was not checked. Check the connection and try again.`
    return [tokenIssue ?? publicationIssue, ...notarizeIssues]
  }

  const mainCheck = tagCheck.problem ? tagCheck : unlessOriginUnreachable(() => mainProblem(git))
  const mainIssue = mainCheck.problem ?? mainCheck.result
  return [mainIssue, tokenIssue, ...notarizeIssues].filter(Boolean)
}

export const abortMessage = (command, problems) => `${command} aborted before building:\n\n${problems.join('\n\n')}`

export const readReleasePackage = () => {
  const { version, build } = JSON.parse(readFileSync('package.json', 'utf8'))
  const [{ owner, repo }] = build.publish
  return { version, target: { owner, repo } }
}

const entryScriptPath = process.argv[1]
const entryScriptUrl = entryScriptPath ? pathToFileURL(realpathSync(entryScriptPath)).href : null
const isRunDirectly = import.meta.url === entryScriptUrl

if (isRunDirectly) {
  const { env } = process
  const isNotarizeOnly = process.argv.includes('--notarize-only')
  const problems = isNotarizeOnly
    ? distEnvProblems(env)
    : await beforeBumpProblems({ ...readReleasePackage(), credentials: findReleaseToken(env), env })
  if (problems.length > 0) {
    console.error(abortMessage(isNotarizeOnly ? 'Dist' : 'Release', problems))
    process.exit(1)
  }
}
