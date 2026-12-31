import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { beforeBumpProblems, buildProblems, distEnvProblems, findReleaseToken, tokenProblem, withReleaseToken } from './check-release-env.mjs'

const appleIdCredentials = {
  APPLE_ID: 'dev@example.com',
  APPLE_APP_SPECIFIC_PASSWORD: 'abcd-efgh-ijkl-mnop',
  APPLE_TEAM_ID: 'TEAM123456'
}

const target = { owner: 'acme', repo: 'app' }
const credentials = { source: 'GH_TOKEN', token: 'secret-token' }
const keychainEnv = { APPLE_KEYCHAIN_PROFILE: 'notary' }
const RESUME_LINE = 'v1.0.0 is tagged but not published. To finish it, open Release… on the Release lane in the app.'

const pushCheckPath = '/acme/app.git/info/refs'
const releasePath = '/repos/acme/app/releases/tags/v1.0.0'
const repoPath = '/repos/acme/app'
const everythingFine = { [pushCheckPath]: 200, [releasePath]: 200, [repoPath]: 200 }
const githubAnswering = (statuses) => async (url) => {
  const status = statuses[new URL(url).pathname]
  if (!status) throw new Error('offline')
  return new Response('', { status })
}

describe('#391 findReleaseToken', () => {
  const readGhToken = () => 'from-gh'

  it('follows the order electron-builder uses', () => {
    const env = { GITHUB_TOKEN: 'third', GH_TOKEN: 'second', GITHUB_RELEASE_TOKEN: 'first' }
    expect(findReleaseToken(env, readGhToken)).toEqual({ source: 'GITHUB_RELEASE_TOKEN', token: 'first' })
    delete env.GITHUB_RELEASE_TOKEN
    expect(findReleaseToken(env, readGhToken)).toEqual({ source: 'GH_TOKEN', token: 'second' })
    delete env.GH_TOKEN
    expect(findReleaseToken(env, readGhToken)).toEqual({ source: 'GITHUB_TOKEN', token: 'third' })
  })

  it('falls back to gh and hands that token on as GH_TOKEN', () => {
    const fromGh = findReleaseToken({}, readGhToken)
    expect(fromGh).toEqual({ source: 'The token from gh auth token', token: 'from-gh' })
    expect(withReleaseToken({ HOME: '/' }, fromGh)).toEqual({ HOME: '/', GH_TOKEN: 'from-gh' })
  })

  it('finds nothing when gh is signed out too', () => {
    expect(findReleaseToken({}, () => '')).toBeNull()
  })
})

describe('#391 tokenProblem', () => {
  const problemFor = (status) => tokenProblem(credentials, target, githubAnswering({ [pushCheckPath]: status }))

  it('passes a token that can push', async () => {
    expect(await problemFor(200)).toBeNull()
  })

  it.each([
    [401, 'GH_TOKEN was rejected by GitHub.'],
    [403, "GH_TOKEN can't write to acme/app."],
    [404, "GH_TOKEN can't write to acme/app."],
    [500, 'Could not reach GitHub'],
    [undefined, 'Could not reach GitHub']
  ])('status %s → %s', async (status, expected) => {
    const problem = await problemFor(status)
    expect(problem).toContain(expected)
    expect(problem).not.toContain(credentials.token)
  })

  it('names a missing token', async () => {
    expect(await tokenProblem(null, target)).toBe('No GitHub token. Run gh auth login, or set GITHUB_TOKEN.')
  })
})

describe('#391 buildProblems', () => {
  const request = githubAnswering(everythingFine)

  it('passes with a token and either set of Apple credentials', async () => {
    expect(await buildProblems({ credentials, target, env: appleIdCredentials, request })).toEqual([])
    expect(await buildProblems({ credentials, target, env: keychainEnv, request })).toEqual([])
  })

  it('reports a missing token and missing credentials together', async () => {
    expect(await buildProblems({ credentials: null, target, env: {}, request })).toEqual([
      expect.stringContaining('No GitHub token'),
      expect.stringContaining('No notarization credentials')
    ])
  })
})

describe('#391 beforeBumpProblems', { timeout: 30_000 }, () => {
  let template
  let root
  let app

  const gitIn = (directory, ...args) => execFileSync('git', args, { cwd: directory, encoding: 'utf8', stdio: 'pipe' }).trim()
  const git = (args) => gitIn(app, ...args)
  const commit = (directory, subject) => gitIn(directory, 'commit', '--allow-empty', '-m', subject)
  const commitOnOrigin = () => {
    const otherClone = path.join(root, 'other')
    gitIn(root, 'clone', 'origin.git', otherClone)
    commit(otherClone, 'elsewhere')
    gitIn(otherClone, 'push')
  }
  const problemsWith = (overrides = {}) => {
    const { statuses, ...context } = overrides
    const request = githubAnswering({ ...everythingFine, ...statuses })
    return beforeBumpProblems({ version: '1.0.0', target, credentials, env: keychainEnv, git, request, ...context })
  }

  beforeAll(() => {
    template = mkdtempSync(path.join(tmpdir(), 't391-release-template-'))
    app = path.join(template, 'app')
    gitIn(template, 'init', '--bare', '-b', 'main', 'origin.git')
    gitIn(template, 'init', '-b', 'main', 'app')
    git(['remote', 'add', 'origin', '../origin.git'])
    const packageJson = {
      name: 'app',
      version: '1.0.0',
      scripts: { preversion: `"${process.execPath}" "${path.resolve('scripts/check-release-env.mjs')}"` },
      build: { publish: [{ provider: 'github', ...target }] }
    }
    writeFileSync(path.join(app, 'package.json'), JSON.stringify(packageJson))
    git(['add', '.'])
    commit(app, 'first')
    git(['push', '-u', 'origin', 'main'])
  })

  afterAll(() => rmSync(template, { recursive: true, force: true }))

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 't391-release-check-'))
    app = path.join(root, 'app')
    cpSync(template, root, { recursive: true })
  })

  afterEach(() => rmSync(root, { recursive: true, force: true }))

  it('passes on a level main, tagged and published or never tagged', async () => {
    expect(await problemsWith()).toEqual([])
    git(['tag', 'v1.0.0'])
    expect(await problemsWith()).toEqual([])
  })

  it('names how far main is from origin and the fix', async () => {
    commit(app, 'local')
    expect(await problemsWith()).toEqual(['Local main has 1 commit that is not on origin. Run git push origin main.'])
    commit(app, 'local too')
    expect(await problemsWith()).toEqual(['Local main has 2 commits that are not on origin. Run git push origin main.'])
    commitOnOrigin()
    expect(await problemsWith()).toEqual([
      'Local main has 2 commits that are not on origin, and is 1 behind. Run git pull --no-rebase and git push origin main.'
    ])
    git(['reset', '--hard', 'HEAD~2'])
    expect(await problemsWith()).toEqual(['Local main is 1 commit behind origin. Run git pull --ff-only.'])
  })

  it('refuses another branch and a detached HEAD', async () => {
    git(['switch', '-c', 'side'])
    expect(await problemsWith()).toEqual(['On branch side, not main. Run git switch main.'])
    git(['switch', '--detach'])
    expect(await problemsWith()).toEqual(['On a detached HEAD, not main. Run git switch main.'])
  })

  it('prints only the resume line for a tagged, unpublished version, even when main is ahead', async () => {
    commit(app, '1.0.0')
    git(['tag', 'v1.0.0'])
    expect(await problemsWith({ statuses: { [releasePath]: 404 }, env: {} })).toEqual([RESUME_LINE])
  })

  it('finds a tag that is only on origin', async () => {
    git(['push', 'origin', 'HEAD:refs/tags/v1.0.0'])
    expect(await problemsWith({ statuses: { [releasePath]: 404 } })).toEqual([RESUME_LINE])
  })

  it('does not take a hidden repo or a GitHub error for an unpublished release', async () => {
    git(['tag', 'v1.0.0'])
    const hiddenRepo = { [releasePath]: 404, [repoPath]: 404 }
    expect(await problemsWith({ statuses: hiddenRepo, credentials: null })).toEqual([expect.stringContaining('No GitHub token')])
    expect(await problemsWith({ statuses: { [releasePath]: 500 } })).toEqual([
      'Could not reach GitHub, so the v1.0.0 release was not checked. Check the connection and try again.'
    ])
  })

  it('stops when origin cannot be reached', async () => {
    git(['remote', 'set-url', 'origin', '../missing.git'])
    const unreachable = 'Could not reach origin, so main was not checked. Check the connection and try again.'
    expect(await problemsWith()).toEqual([unreachable])
    git(['tag', 'v1.0.0'])
    expect(await problemsWith()).toEqual([unreachable])
  })

  it('reports main, the token and the Apple credentials together', async () => {
    commit(app, 'local')
    expect(await problemsWith({ credentials: null, env: {} })).toEqual([
      expect.stringContaining('Local main has 1 commit'),
      expect.stringContaining('No GitHub token'),
      expect.stringContaining('No notarization credentials')
    ])
  })

  describe('from npm version minor', () => {
    const repoState = () => [readFileSync(path.join(app, 'package.json'), 'utf8'), git(['rev-parse', 'HEAD']), git(['tag'])]
    const bumpMinor = (variables) => {
      const signedOutGh = path.join(root, 'bin')
      mkdirSync(signedOutGh, { recursive: true })
      writeFileSync(path.join(signedOutGh, 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o755 })
      const { GIT_CONFIG_GLOBAL, PATH } = process.env
      const env = { HOME: root, PATH: `${signedOutGh}:${PATH}`, GIT_CONFIG_GLOBAL, ...keychainEnv, ...variables }
      return spawnSync('npm', ['version', 'minor'], { cwd: app, env, encoding: 'utf8' })
    }

    it('changes nothing when a check fails', () => {
      commit(app, 'local')
      const before = repoState()
      const { status, stderr } = bumpMinor()
      expect(status).not.toBe(0)
      expect(stderr).toContain('Release aborted before building:')
      expect(stderr).toContain('Run git push origin main.')
      expect(stderr).toContain('No GitHub token.')
      expect(repoState()).toEqual(before)
    })

    it('bumps and tags when every check passes', () => {
      const answerEverything = 'data:text/javascript,globalThis.fetch=async()=>new%20Response()'
      const { status, stdout, stderr } = bumpMinor({ GH_TOKEN: credentials.token, NODE_OPTIONS: `--import=${answerEverything}` })
      expect(stderr).not.toContain('aborted')
      expect(status).toBe(0)
      expect(git(['tag'])).toBe('v1.1.0')
      expect(stdout + stderr).not.toContain(credentials.token)
    })
  })
})

describe('distEnvProblems', () => {
  it('passes with a keychain profile and no GitHub token', () => {
    expect(distEnvProblems({ APPLE_KEYCHAIN_PROFILE: 'notary' })).toEqual([])
  })

  it('fails on an empty env with only the notarization problem', () => {
    expect(distEnvProblems({})).toEqual([expect.stringContaining('No notarization credentials')])
  })
  it('rejects a partial credential set, which electron-builder throws on mid-build', () => {
    const { APPLE_TEAM_ID, ...withoutTeamId } = appleIdCredentials
    expect(distEnvProblems(withoutTeamId)).toEqual([expect.stringContaining('APPLE_TEAM_ID')])
  })

  it('rejects a stray partial set even when a later set is complete', () => {
    const env = { APPLE_ID: 'dev@example.com', APPLE_KEYCHAIN_PROFILE: 'notary' }
    expect(distEnvProblems(env)).toEqual([expect.stringContaining('APPLE_APP_SPECIFIC_PASSWORD')])
  })

  it.each([
    ['no credentials', {}],
    ['partial credentials, which electron-builder throws on', { APPLE_ID: 'dev@example.com' }]
  ])('puts process.env back after %s', (_case, env) => {
    const before = process.env
    distEnvProblems(env)
    expect(process.env).toBe(before)
  })

  it('stops a dist build from the command line, naming only the notarization problem (#446)', () => {
    const script = path.resolve('scripts/check-release-env.mjs')
    const { status, stderr } = spawnSync(process.execPath, [script, '--notarize-only'], { env: { PATH: process.env.PATH }, encoding: 'utf8' })
    expect(status).toBe(1)
    expect(stderr).toContain('Dist aborted before building:\n\nNo notarization credentials')
    expect(stderr).not.toContain('No GitHub token')
  })
})
