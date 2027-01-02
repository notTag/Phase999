import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ReleaseCheck, ReleaseRun, ReleaseTicket } from '../src/shared/release.js'
import type { Phase999State, Ticket } from '../src/shared/projectTypes.js'
import {
  createReleaseService,
  hasOpenQuestions,
  mainDraftOf,
  nextMinorVersion,
  RELEASE_COMMANDS,
  releasePositionOf,
  releaseTargetOf,
  strayBlockmapDrafts,
  ticketsMissingFromFeatureMap,
  type GithubRelease,
  type ReleaseCommand,
  type ReleaseDependencies
} from './release.js'
import { readBuildFile, readPackageJson, runGit } from './releaseHost.js'

const TOKEN = 'secret-token'
const REPO_API = '/repos/acme/app'
const INSTALLERS = ['app-1.1.0-arm64-mac.zip', 'app-1.1.0-arm64.dmg', 'latest-mac.yml']
const BLOCKMAP = 'app-1.1.0-arm64-mac.zip.blockmap'

const uploaded = (...names: string[]) => names.map((name, index) => ({ id: index + 1, name, state: 'uploaded' }))
const releaseWith = (id: number, tag: string, names: string[], draft = true): GithubRelease => ({
  id,
  tag_name: tag,
  draft,
  html_url: `https://github.com/acme/app/releases/${tag}`,
  assets: uploaded(...names)
})

describe('release decisions', () => {
  it.each([
    ['## Open questions\nNone', false],
    ['## Open questions\n- None.', false],
    ['## Open questions\nNone\n\nPRD: docs/prd/x.md', false],
    ['## Open questions\n- None. Defaults chosen in full auto.', false],
    ['## Open questions\nNone of the themes fit. Which one?', true],
    ['## Open questions\n\n## Next\nWhat?', false],
    ['No heading here', false],
    ['## Open questions\nWhich colour?', true],
    ['## Open Questions\n### UI\n- Which colour?\n## Next', true]
  ])('open questions in %j → %s', (description, expected) => {
    expect(hasOpenQuestions(description)).toBe(expected)
  })

  const positionFacts = {
    isTagged: true,
    isPublished: false,
    hasCommitsAfterTag: true,
    isUntaggedBump: false,
    isTagOnOrigin: false,
    isBuilt: false
  }

  it.each([
    [{ isPublished: true, isBuilt: true, isTagOnOrigin: true }, 'new-batch'],
    [{ isPublished: true, isBuilt: true, isTagOnOrigin: true, hasCommitsAfterTag: false }, 'stamp-only'],
    [{ hasCommitsAfterTag: false }, 'resume'],
    [{ hasCommitsAfterTag: false, isTagOnOrigin: true }, 'resume'],
    [{}, 'resume'],
    [{ isBuilt: true }, 'resume'],
    [{ isBuilt: true, isTagOnOrigin: true }, 'resume'],
    [{ isTagOnOrigin: true }, 'needs-person'],
    [{ isTagged: false }, 'new-batch'],
    [{ isTagged: false, isUntaggedBump: true }, 'needs-person']
  ])('position with %j → %s', (facts, expected) => {
    expect(releasePositionOf({ ...positionFacts, ...facts })).toBe(expected)
  })

  it('matches whole ticket numbers in feature map commits', () => {
    const tickets = [{ number: 30 }, { number: 303 }] as ReleaseTicket[]
    const missing = ticketsMissingFromFeatureMap(tickets, ['docs: feature map for #303, #41'])
    expect(missing.map((ticket) => ticket.number)).toEqual([30])
  })

  it('bumps the minor version and refuses anything but MAJOR.MINOR.PATCH', () => {
    expect(nextMinorVersion('0.12.3')).toBe('0.13.0')
    expect(() => nextMinorVersion('1.0.0-beta.1')).toThrow('not MAJOR.MINOR.PATCH')
  })

  it('needs a release script and a GitHub publish target', () => {
    const publish = [{ provider: 'github', owner: 'acme', repo: 'app' }]
    expect(releaseTargetOf(JSON.stringify({ scripts: { release: 'x' }, build: { publish } }))).toEqual({ owner: 'acme', repo: 'app' })
    expect(releaseTargetOf(JSON.stringify({ scripts: {}, build: { publish } }))).toBeUndefined()
    expect(releaseTargetOf(JSON.stringify({ scripts: { release: 'x' } }))).toBeUndefined()
    expect(releaseTargetOf('not json')).toBeUndefined()
    expect(releaseTargetOf(undefined)).toBeUndefined()
  })

  it('picks the draft holding latest-mac.yml and only strays that hold a lone blockmap', () => {
    const main = releaseWith(1, 'v1.1.0', INSTALLERS)
    const stray = releaseWith(2, 'v1.1.0', [BLOCKMAP])
    const otherVersion = releaseWith(3, 'v0.7.0', ['old.zip.blockmap'])
    const otherDraft = releaseWith(4, 'v1.1.0', [BLOCKMAP, 'notes.txt'])
    const releases = [stray, otherVersion, otherDraft, main]
    expect(mainDraftOf(releases, 'v1.1.0')).toBe(main)
    expect(strayBlockmapDrafts(releases, 'v1.1.0', main)).toEqual([stray])
  })

  it('refuses a missing, doubled or half-uploaded draft', () => {
    const main = releaseWith(1, 'v1.1.0', INSTALLERS)
    const halfUploaded = { ...main, assets: main.assets.map((asset) => (asset.name.endsWith('.dmg') ? { ...asset, state: 'starter' } : asset)) }
    expect(() => mainDraftOf([], 'v1.1.0')).toThrow('No draft')
    expect(() => mainDraftOf([main, { ...main, id: 2 }], 'v1.1.0')).toThrow('2 drafts')
    expect(() => mainDraftOf([halfUploaded], 'v1.1.0')).toThrow('incomplete')
  })
})

describe('release service', { timeout: 30_000 }, () => {
  let templates: string
  let ticketOneCommit: string
  let root: string
  let projectPath: string
  let tickets: Ticket[]
  let lanes: { id: string; name: string }[]
  let releases: GithubRelease[]
  let mergeCommits: Record<number, string>
  let token: string | undefined
  let refreshToken: ReturnType<typeof vi.fn<() => Promise<string | undefined>>>
  let commandOutput: string[]
  let commandFailures: Partial<Record<ReleaseCommand, string>>
  let commandsRun: ReleaseCommand[]
  let githubWrites: string[]
  let progress: ReleaseRun[]
  let mergedInto: Record<number, string>
  let failingRequest: string | undefined
  let beforeBuild: () => void
  let onFeatureMapStep: () => void
  let onTicketsMoved: ReturnType<typeof vi.fn<() => void>>

  const gitIn = (directory: string, ...args: string[]) =>
    execFileSync('git', args, { cwd: directory, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  const git = (...args: string[]) => gitIn(projectPath, ...args)

  const commitFile = (fileName: string, content: string, subject: string) => {
    writeFileSync(path.join(projectPath, fileName), content)
    git('add', fileName)
    git('commit', '-m', subject)
    return git('rev-parse', 'HEAD')
  }

  const setVersion = (version: string) => {
    const packageJson = JSON.parse(readFileSync(path.join(projectPath, 'package.json'), 'utf8'))
    commitFile('package.json', JSON.stringify({ ...packageJson, version }), version)
    git('tag', '-a', `v${version}`, '-m', version)
  }

  const addDraft = (version: string, names = INSTALLERS) => releases.push(releaseWith(releases.length + 1, `v${version}`, names))

  const ticket = (number: number, extra: Partial<Ticket> = {}): Ticket => ({
    id: `t${number}`,
    number,
    title: `Ticket ${number}`,
    description: '',
    laneId: 'in-dev',
    createdAt: '2026-01-01',
    pullRequestUrl: `https://github.com/acme/app/pull/${number}`,
    ...extra
  })

  const mergeTicketLocally = (number: number) => {
    mergeCommits[number] = commitFile('feature-map.md', `entry ${number}`, `docs: feature map for #${number}`)
    tickets.push(ticket(number))
  }

  const mergeTicket = (number: number) => {
    mergeTicketLocally(number)
    git('push')
  }

  const commitOnOrigin = (fileName: string, content: string, subject: string) => {
    const origin = path.join(root, 'origin.git')
    const commit = [
      'commit refs/heads/main',
      'committer Teammate <teammate@example.com> 1767225600 +0000',
      `data ${Buffer.byteLength(subject)}`,
      subject,
      'from refs/heads/main^0',
      `M 100644 inline ${fileName}`,
      `data ${Buffer.byteLength(content)}`,
      content,
      ''
    ].join('\n')
    execFileSync('git', ['fast-import', '--quiet'], { cwd: origin, input: commit })
    return gitIn(origin, 'rev-parse', 'refs/heads/main')
  }

  const mergeOnGithub = (number: number, fileName = 'feature-map.md') => {
    mergeCommits[number] = commitOnOrigin(fileName, `entry ${number}`, `docs: feature map for #${number}`)
    tickets.push(ticket(number))
  }

  const fakeCommands: Record<ReleaseCommand, () => void> = {
    [RELEASE_COMMANDS.checkCredentials]: () => undefined,
    [RELEASE_COMMANDS.releaseMinor]: () => {
      setVersion('1.1.0')
      addDraft('1.1.0')
      git('push', '--follow-tags')
    },
    [RELEASE_COMMANDS.publishDraft]: () => {
      beforeBuild()
      addDraft('1.1.0')
    }
  }

  const requestGithub = async (apiPath: string, body?: unknown, method?: string): Promise<unknown> => {
    const requestName = `${method ?? 'GET'} ${apiPath}`
    if (method) githubWrites.push(requestName)
    if (requestName === failingRequest) throw new Error('502 Bad Gateway')
    const pullNumber = Number(/\/pulls\/(\d+)$/.exec(apiPath)?.[1])
    if (pullNumber) {
      const mergeCommit = mergeCommits[pullNumber]
      return {
        html_url: `https://github.com/acme/app/pull/${pullNumber}`,
        number: pullNumber,
        state: mergeCommit ? 'closed' : 'open',
        merged_at: mergeCommit ? '2026-01-02' : null,
        merge_commit_sha: mergeCommit,
        base: { ref: mergedInto[pullNumber] ?? 'main' }
      }
    }
    if (apiPath.startsWith(`${REPO_API}/pulls?`)) return []
    if (apiPath.startsWith(`${REPO_API}/releases?`)) return structuredClone(releases)
    const tag = /\/releases\/tags\/(.+)$/.exec(apiPath)?.[1]
    if (tag) return releases.find((release) => !release.draft && release.tag_name === tag)
    const releaseId = Number(/\/releases\/(\d+)$/.exec(apiPath)?.[1])
    const assetId = Number(/\/releases\/assets\/(\d+)$/.exec(apiPath)?.[1])
    if (assetId) {
      for (const release of releases) release.assets = release.assets.filter((asset) => asset.id !== assetId)
      return undefined
    }
    if (method === 'DELETE') {
      releases = releases.filter((release) => release.id !== releaseId)
      return undefined
    }
    const release = releases.find((candidate) => candidate.id === releaseId)!
    Object.assign(release, { draft: (body as { draft: boolean }).draft })
    return release
  }

  const createService = () =>
    createReleaseService({
      git: runGit,
      runCommand: async (_path, command, githubToken, onLine) => {
        commandsRun.push(command)
        onLine(`using ${githubToken}`)
        commandOutput.forEach(onLine)
        const failure = commandFailures[command]
        if (failure) throw new Error(failure)
        fakeCommands[command]()
      },
      readPackageJson,
      readBuildFile,
      requestGithub: requestGithub as ReleaseDependencies['requestGithub'],
      uploadAsset: async (apiPath, fileName) => {
        const releaseId = Number(/\/releases\/(\d+)\/assets$/.exec(apiPath)?.[1])
        releases.find((release) => release.id === releaseId)!.assets.push(...uploaded(fileName))
      },
      resolveToken: async () => token,
      refreshToken,
      repository: {
        peekState: async () => ({ boards: { [projectPath]: { lanes, tickets } } }) as unknown as Phase999State,
        moveReleasedTickets: async (_path, ticketIds, version) => {
          const isInLane = (id: string) => tickets.some((candidate) => candidate.id === id && /^in-dev(--|$)/.test(candidate.laneId))
          if (!ticketIds.every(isInLane)) throw new Error('tickets left the lane')
          tickets = tickets.map((candidate) =>
            ticketIds.includes(candidate.id) ? { ...candidate, laneId: candidate.laneId.replace('in-dev', 'in-production'), version } : candidate
          )
        }
      },
      onProgress: (run) => {
        progress.push(structuredClone(run))
        const featureMapStep = run.steps.find((step) => step.id === 'feature-map')
        if (featureMapStep?.state === 'current') onFeatureMapStep()
      },
      onTicketsMoved,
      now: () => 0
    })

  const releaseNow = async (service = createService()) => {
    const check = await service.check(projectPath)
    await service.start(projectPath, check.id)
    return { check, run: service.status(projectPath).run! }
  }

  const blockerTitles = (check: ReleaseCheck) => check.blockers.map((blocker) => blocker.title)
  const failedStepOf = (run: ReleaseRun) => run.steps.find((step) => step.state === 'failed')?.id
  const lanesOfTickets = () => tickets.map((candidate) => candidate.laneId)
  const bumpCount = () => commandsRun.filter((command) => command === RELEASE_COMMANDS.releaseMinor).length

  const copyTemplate = (name: string) => {
    rmSync(root, { recursive: true, force: true })
    cpSync(path.join(templates, name), root, { recursive: true })
  }

  const saveTemplate = (name: string) => cpSync(root, path.join(templates, name), { recursive: true })

  const createPublishedApp = () => {
    mkdirSync(root)
    execFileSync('git', ['init', '--bare', '--template=', '-b', 'main', path.join(root, 'origin.git')], { stdio: 'ignore' })
    execFileSync('git', ['init', '--template=', '-b', 'main', projectPath], { stdio: 'ignore' })
    git('remote', 'add', 'origin', '../origin.git')
    const build = { publish: [{ provider: 'github', owner: 'acme', repo: 'app' }] }
    writeFileSync(path.join(projectPath, 'package.json'), JSON.stringify({ scripts: { release: 'x' }, build }))
    writeFileSync(path.join(projectPath, '.gitignore'), 'dist\n')
    git('add', '.')
    git('commit', '-m', 'chore: package')
    setVersion('1.0.0')
    git('push', '-u', '--follow-tags', 'origin', 'main')
    mkdirSync(path.join(projectPath, 'dist'))
    writeFileSync(path.join(projectPath, 'dist', BLOCKMAP), 'blockmap')
  }

  const startFrom = (templateWithTicketOne: string) => {
    copyTemplate(templateWithTicketOne)
    mergeCommits[1] = ticketOneCommit
    tickets.push(ticket(1))
  }
  const startWithTicketOneMerged = () => startFrom('ticket-one-merged')
  const startWithTicketOneTagged = () => startFrom('ticket-one-tagged')

  beforeAll(() => {
    templates = mkdtempSync(path.join(tmpdir(), 'release-templates-'))
    root = path.join(templates, 'building')
    projectPath = path.join(root, 'app')
    tickets = []
    mergeCommits = {}
    createPublishedApp()
    saveTemplate('published')
    mergeTicket(1)
    ticketOneCommit = mergeCommits[1]
    saveTemplate('ticket-one-merged')
    setVersion('1.1.0')
    saveTemplate('ticket-one-tagged')
  })

  afterAll(() => rmSync(templates, { recursive: true, force: true }))

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'release-service-'))
    copyTemplate('published')
    projectPath = path.join(root, 'app')
    tickets = []
    lanes = [{ id: 'in-dev', name: 'In Dev Env' }, { id: 'in-production', name: 'Done' }]
    releases = [releaseWith(90, 'v0.7.0', ['old.zip.blockmap']), releaseWith(91, 'v1.0.0', INSTALLERS, false)]
    mergeCommits = {}
    mergedInto = {}
    token = TOKEN
    refreshToken = vi.fn(async () => token)
    commandOutput = []
    commandFailures = {}
    commandsRun = []
    githubWrites = []
    progress = []
    failingRequest = undefined
    beforeBuild = () => undefined
    onFeatureMapStep = () => undefined
    onTicketsMoved = vi.fn<() => void>()
  })

  afterEach(() => rmSync(root, { recursive: true, force: true }))

  it('check lists every lane ticket with its reason and changes nothing', async () => {
    startWithTicketOneMerged()
    tickets.push(ticket(2, { description: '## Open questions\nWhich?' }))
    tickets.push(ticket(3, { pullRequestUrl: undefined }))
    tickets.push(ticket(4, { laneId: 'idea' }))
    const headBefore = git('rev-parse', 'HEAD')
    const check = await createService().check(projectPath)
    expect(check).toMatchObject({ position: 'new-batch', version: '1.1.0', releasedLaneName: 'Done', blockers: [] })
    expect(check.tickets).toEqual([
      expect.objectContaining({ number: 3, ready: false, reason: 'No pull request found' }),
      expect.objectContaining({ number: 2, ready: false, reason: 'PR not merged yet', hasOpenQuestions: true }),
      expect.objectContaining({ number: 1, ready: true, pullRequest: { url: 'https://github.com/acme/app/pull/1', number: 1, state: 'merged' } })
    ])
    expect(githubWrites).toEqual([])
    expect(git('rev-parse', 'HEAD')).toBe(headBefore)
  })

  it('releases the batch, publishes one draft, removes its stray blockmap draft, moves only its tickets and hides the token', async () => {
    startWithTicketOneMerged()
    tickets.push(ticket(2))
    releases.push(releaseWith(50, 'v1.1.0', [BLOCKMAP]))
    const { run } = await releaseNow()
    expect(run).toMatchObject({ status: 'released', reached: 'moved', releaseUrl: 'https://github.com/acme/app/releases/v1.1.0' })
    expect(run.steps.every((step) => step.state === 'done')).toBe(true)
    expect(tickets.map(({ laneId, version }) => [laneId, version])).toEqual([['in-production', '1.1.0'], ['in-dev', undefined]])
    const published = releases.filter((release) => release.tag_name === 'v1.1.0')
    expect(published).toHaveLength(1)
    expect(published[0].draft).toBe(false)
    expect(published[0].assets.map((asset) => asset.name)).toEqual([...INSTALLERS, BLOCKMAP])
    expect(githubWrites.filter((write) => write.startsWith('DELETE'))).toEqual([`DELETE ${REPO_API}/releases/50`])
    expect(onTicketsMoved).toHaveBeenCalledOnce()
    expect(JSON.stringify(progress)).toContain('using ***')
    expect(JSON.stringify(progress)).not.toContain(TOKEN)
  })

  it('blocks on a dirty tree, naming the files', async () => {
    startWithTicketOneMerged()
    writeFileSync(path.join(projectPath, 'package.json'), '{"scripts":{"release":"x"},"build":{"publish":{"provider":"github","owner":"acme","repo":"app"}}}')
    writeFileSync(path.join(projectPath, 'new.txt'), '')
    const service = createService()
    const check = await service.check(projectPath)
    expect(check.blockers).toEqual([expect.objectContaining({ detail: 'package.json, new.txt' })])
    expect(() => service.start(projectPath, check.id)).toThrow('uncommitted changes')
  })

  it('blocks on a missing token, missing credentials, a missing lane and zero ready tickets', async () => {
    tickets.push(ticket(2))
    commandFailures = { [RELEASE_COMMANDS.checkCredentials]: 'Exit code 1' }
    lanes = [lanes[0]]
    const check = await createService().check(projectPath)
    expect(blockerTitles(check)).toEqual([
      'The Apple release credentials did not pass.',
      'This board has no "in-production" lane to move tickets to.',
      'No ticket is ready. Merge a pull request first.'
    ])
    token = undefined
    const withoutToken = await createService().check(projectPath)
    expect(blockerTitles(withoutToken)).toContain('No GitHub token found.')
  })

  it('#391 blocks a new batch while local main has commits that are not on origin', async () => {
    startWithTicketOneMerged()
    commitFile('code.ts', 'one', 'feat: one')
    const firstLine = git('log', '-1', '--format=%h %s')
    expect((await createService().check(projectPath)).blockers).toEqual([
      { title: 'Local main has 1 commit that is not on origin:', detail: firstLine, fix: 'Run git push origin main, then check again.' }
    ])
    commitFile('code.ts', 'two', 'feat: two')
    const secondLine = git('log', '-1', '--format=%h %s')
    mergeOnGithub(2)
    writeFileSync(path.join(projectPath, 'new.txt'), '')
    commandFailures = { [RELEASE_COMMANDS.checkCredentials]: 'Exit code 1' }
    const { blockers } = await createService().check(projectPath)
    expect(blockers[1]).toEqual({
      title: 'Local main has 2 commits that are not on origin, and is 1 behind:',
      detail: `${secondLine}\n${firstLine}`,
      fix: 'Run git pull --no-rebase and git push origin main, then check again.'
    })
    expect(blockers.map(({ title }) => title)).toEqual([
      expect.stringContaining('uncommitted changes'),
      expect.stringContaining('Local main has'),
      expect.stringContaining('Apple release credentials')
    ])
  })

  it('#391 does not block a resume for being ahead of origin', async () => {
    startWithTicketOneTagged()
    expect(await createService().check(projectPath)).toMatchObject({ position: 'resume', blockers: [] })
  })

  it('#391 resumes a release whose tag is only on origin', async () => {
    startWithTicketOneTagged()
    git('push', '--follow-tags')
    const originTag = git('rev-parse', 'refs/tags/v1.1.0')
    git('tag', '-d', 'v1.1.0')
    const { check, run } = await releaseNow()
    expect(check).toMatchObject({ position: 'resume', version: '1.1.0', blockers: [] })
    expect(run.status).toBe('released')
    expect(git('rev-parse', 'refs/tags/v1.1.0')).toBe(originTag)
  })

  it('#391 shows what the check before the bump printed, without npm lines', async () => {
    startWithTicketOneMerged()
    commandFailures = { [RELEASE_COMMANDS.releaseMinor]: 'Exit code 1: npm error command failed' }
    commandOutput = ['> preversion', 'Release aborted before building:', 'First reason.', `Second ${TOKEN}.`, 'npm error code 1', 'after']
    const { run } = await releaseNow()
    expect(failedStepOf(run)).toBe('build')
    expect(run).toMatchObject({
      reached: 'nothing',
      failure: {
        title: 'The check before the version bump did not pass:',
        detail: 'First reason.\nSecond ***.',
        fix: 'The version was not bumped, committed or tagged.'
      }
    })
  })

  it('#391 does not claim the version was not bumped when the check failed after the tag', async () => {
    startWithTicketOneMerged()
    vi.spyOn(fakeCommands, RELEASE_COMMANDS.releaseMinor).mockImplementation(() => {
      setVersion('1.1.0')
      throw new Error('Exit code 1')
    })
    commandOutput = ['Release aborted before building:', 'No GitHub token.']
    const { run } = await releaseNow()
    vi.restoreAllMocks()
    expect(run).toMatchObject({ reached: 'tagged', failure: { title: 'mise run release:minor failed', detail: 'Exit code 1' } })
  })

  it('#391 looks the token up again on every check', async () => {
    const service = createService()
    await service.check(projectPath)
    await service.check(projectPath)
    expect(refreshToken).toHaveBeenCalledTimes(2)
  })

  it('stops before the bump when a ticket has no feature map entry', async () => {
    mergeCommits[1] = commitFile('code.ts', '1', 'feat: #1')
    git('push')
    tickets.push(ticket(1))
    const { run } = await releaseNow()
    expect(failedStepOf(run)).toBe('feature-map')
    expect(run).toMatchObject({ reached: 'nothing', failure: { detail: '#1' } })
    expect(bumpCount()).toBe(0)
    expect(lanesOfTickets()).toEqual(['in-dev'])
  })

  it('stops before the bump when main cannot fast-forward', async () => {
    startWithTicketOneMerged()
    const service = createService()
    const { id } = await service.check(projectPath)
    commitOnOrigin('elsewhere.ts', 'elsewhere', 'feat: elsewhere')
    commitFile('code.ts', 'local', 'feat: local')
    await service.start(projectPath, id)
    const run = service.status(projectPath).run!
    expect(failedStepOf(run)).toBe('preflight')
    expect(bumpCount()).toBe(0)
  })

  it('sees commits that are only on GitHub as a new batch', async () => {
    mergeOnGithub(1)
    const { check, run } = await releaseNow()
    expect(check).toMatchObject({ position: 'new-batch', version: '1.1.0', blockers: [] })
    expect(run.status).toBe('released')
  })

  it('a failed publish leaves tickets alone and resumes without a second bump', async () => {
    startWithTicketOneMerged()
    failingRequest = `PATCH ${REPO_API}/releases/3`
    const service = createService()
    const { run } = await releaseNow(service)
    expect(failedStepOf(run)).toBe('publish')
    expect(run).toMatchObject({ reached: 'tagged', failure: { title: 'Publish on GitHub failed', detail: '502 Bad Gateway' } })
    expect(lanesOfTickets()).toEqual(['in-dev'])

    failingRequest = undefined
    const resumed = await releaseNow(service)
    expect(resumed.check).toMatchObject({ position: 'resume', version: '1.1.0', stepsAlreadyDone: ['preflight', 'feature-map', 'build'] })
    expect(resumed.run.status).toBe('released')
    expect(bumpCount()).toBe(1)
    expect(lanesOfTickets()).toEqual(['in-production'])
  })

  it('a build that failed after tagging rebuilds without a bump and pushes the tag', async () => {
    startWithTicketOneTagged()
    const { check, run } = await releaseNow()
    expect(check).toMatchObject({ position: 'resume', stepsAlreadyDone: ['preflight', 'feature-map'] })
    expect(run.status).toBe('released')
    expect(commandsRun).toContain(RELEASE_COMMANDS.publishDraft)
    expect(bumpCount()).toBe(0)
    expect(git('ls-remote', 'origin', 'refs/tags/v1.1.0')).toContain(git('rev-parse', 'refs/tags/v1.1.0'))
  })

  it('leaves out a ticket merged after the tag when resuming', async () => {
    startWithTicketOneTagged()
    addDraft('1.1.0')
    mergeCommits[2] = 'f'.repeat(40)
    tickets.push(ticket(2))
    const { check } = await releaseNow()
    expect(check.tickets[0]).toMatchObject({ number: 2, ready: false, reason: 'Merged after v1.1.0 was tagged' })
    expect(tickets.map(({ laneId, version }) => [laneId, version])).toEqual([['in-production', '1.1.0'], ['in-dev', undefined]])
  })

  it('leaves a ticket out when its pull request was merged into a branch that has not reached main', async () => {
    startWithTicketOneMerged()
    mergeTicket(2)
    mergedInto = { 1: 't9-parent', 2: 't9-parent' }
    mergeCommits[1] = 'f'.repeat(40)
    const check = await createService().check(projectPath)
    expect(check.tickets).toEqual([
      expect.objectContaining({ number: 2, ready: true }),
      expect.objectContaining({ number: 1, ready: false, reason: 'PR merged into t9-parent, not main' })
    ])
  })

  it('stops before the bump when a merge commit is not on main', async () => {
    startWithTicketOneMerged()
    mergeCommits[1] = 'f'.repeat(40)
    const { run } = await releaseNow()
    expect(failedStepOf(run)).toBe('preflight')
    expect(run.failure).toMatchObject({ title: 'The merged pull request is not on main for:', detail: '#1' })
    expect(bumpCount()).toBe(0)
  })

  it('does not take the number in a merge commit for a feature map entry', async () => {
    git('switch', '-c', 'side')
    commitFile('feature-map.md', 'side', 'docs: feature map for #7')
    git('switch', 'main')
    commitFile('feature-map.md', 'main', 'docs: feature map for #8')
    git('merge', '-X', 'ours', '-m', 'Merge pull request #1 from side', 'side')
    writeFileSync(path.join(projectPath, 'feature-map.md'), 'both')
    git('add', 'feature-map.md')
    git('commit', '--amend', '--no-edit')
    git('push')
    mergeCommits[1] = git('rev-parse', 'HEAD')
    tickets.push(ticket(1))
    const { run } = await releaseNow()
    expect(failedStepOf(run)).toBe('feature-map')
  })

  it('replaces a blockmap upload that never finished', async () => {
    startWithTicketOneTagged()
    addDraft('1.1.0')
    releases.at(-1)!.assets.push({ id: 77, name: BLOCKMAP, state: 'starter' })
    const { run } = await releaseNow()
    expect(run.status).toBe('released')
    expect(githubWrites).toContain(`DELETE ${REPO_API}/releases/assets/77`)
    expect(releases.at(-1)!.assets.filter((asset) => asset.name === BLOCKMAP)).toEqual([expect.objectContaining({ state: 'uploaded' })])
  })

  it('stamps a published batch with its own version even when main has moved on', async () => {
    startWithTicketOneTagged()
    releases.push(releaseWith(60, 'v1.1.0', INSTALLERS, false))
    mergeTicket(2)
    const { check, run } = await releaseNow()
    expect(check).toMatchObject({ position: 'stamp-only', version: '1.1.0' })
    expect(run.status).toBe('released')
    expect(tickets.map(({ laneId, version }) => [laneId, version])).toEqual([['in-production', '1.1.0'], ['in-dev', undefined]])
  })

  describe('tickets that already shipped (#390)', () => {
    const publishVersion = (version: string) => {
      setVersion(version)
      releases.push(releaseWith(releases.length + 60, `v${version}`, INSTALLERS, false))
    }
    const versionByTicket = () => Object.fromEntries(tickets.map(({ number, version }) => [number, version]))
    const shippedByTicket = (check: ReleaseCheck) =>
      Object.fromEntries(check.tickets.map(({ number, shippedVersion }) => [number, shippedVersion]))

    it('stamps tickets from two published versions with their own versions and builds nothing', async () => {
      startWithTicketOneMerged()
      publishVersion('1.9.0')
      mergeTicket(2)
      publishVersion('1.10.0')
      const { check, run } = await releaseNow()
      expect(check).toMatchObject({ position: 'stamp-only', version: '1.10.0' })
      expect(run.status).toBe('released')
      expect(commandsRun).toEqual([])
      expect(githubWrites).toEqual([])
      expect(versionByTicket()).toEqual({ 1: '1.9.0', 2: '1.10.0' })
      expect(lanesOfTickets()).toEqual(['in-production', 'in-production'])
    })

    it('fetches a published version tag that is only on origin before it picks a version', async () => {
      startWithTicketOneMerged()
      publishVersion('1.9.0')
      git('push', '--follow-tags')
      git('tag', '-d', 'v1.9.0')
      publishVersion('1.10.0')
      const { run } = await releaseNow()
      expect(run.status).toBe('released')
      expect(versionByTicket()).toEqual({ 1: '1.9.0' })
    })

    it('stamps a ticket that shipped from a release branch that never reached main', async () => {
      git('switch', '-c', 'release/1.0.x')
      git('push', '-u', 'origin', 'release/1.0.x')
      mergeTicket(1)
      mergedInto[1] = 'release/1.0.x'
      publishVersion('1.0.1')
      git('switch', 'main')
      mergeTicket(2)
      publishVersion('1.1.0')
      const { run } = await releaseNow()
      expect(run.status).toBe('released')
      expect(versionByTicket()).toEqual({ 1: '1.0.1', 2: '1.1.0' })
    })

    it('treats a ticket that is only in an unpublished tag as unreleased', async () => {
      startWithTicketOneTagged()
      addDraft('1.1.0')
      const check = await createService().check(projectPath)
      expect(check).toMatchObject({ position: 'resume', version: '1.1.0' })
      expect(shippedByTicket(check)).toEqual({ 1: undefined })
    })

    it('skips unpublished and unrelated tags when it looks for the version', async () => {
      startWithTicketOneTagged()
      git('tag', 'nightly')
      releases.push(releaseWith(59, 'nightly', [], false))
      publishVersion('1.2.0')
      const { run } = await releaseNow()
      expect(run.status).toBe('released')
      expect(versionByTicket()).toEqual({ 1: '1.2.0' })
    })

    it('releases a mixed batch without asking shipped tickets for a feature map entry', async () => {
      mergeCommits[1] = commitFile('code.ts', '1', 'feat: no entry')
      tickets.push(ticket(1))
      publishVersion('1.0.1')
      git('push', '--follow-tags')
      mergeTicket(2)
      setVersion('1.1.0')
      const { check, run } = await releaseNow()
      expect(check).toMatchObject({ position: 'resume', version: '1.1.0' })
      expect(shippedByTicket(check)).toEqual({ 1: '1.0.1', 2: undefined })
      expect(run.failure).toBeUndefined()
      expect(versionByTicket()).toEqual({ 1: '1.0.1', 2: '1.1.0' })
    })

    it('offers the new batch once the shipped tickets have moved', async () => {
      startWithTicketOneMerged()
      publishVersion('1.1.0')
      git('push', '--follow-tags')
      mergeTicket(2)
      const service = createService()
      await releaseNow(service)
      expect(versionByTicket()).toEqual({ 1: '1.1.0', 2: undefined })
      const next = await service.check(projectPath)
      expect(next).toMatchObject({ position: 'new-batch', version: '1.2.0', blockers: [] })
      expect(next.tickets.map(({ number }) => number)).toEqual([2])
    })

    it('never builds a new version when every ready ticket already shipped', async () => {
      startWithTicketOneMerged()
      publishVersion('1.1.0')
      git('tag', '-d', 'v1.0.0')
      git('push', 'origin', ':refs/tags/v1.0.0')
      releases = releases.filter((release) => release.tag_name !== 'v1.0.0')
      commitFile('package.json', git('show', 'HEAD~2:package.json'), 'chore: back to an untagged version')
      const check = await createService().check(projectPath)
      expect(check.position).toBe('new-batch')
      expect(blockerTitles(check)).toContain('No ticket is ready. Merge a pull request first.')
    })

    it('keeps versions already written when a later one fails, and finishes on the next run', async () => {
      startWithTicketOneMerged()
      publishVersion('1.1.0')
      mergeTicket(2)
      publishVersion('1.2.0')
      const setLane = (number: number, laneId: string) => {
        tickets = tickets.map((candidate) => (candidate.number === number ? { ...candidate, laneId } : candidate))
      }
      onTicketsMoved.mockImplementationOnce(() => setLane(1, 'idea'))
      const service = createService()
      const { run } = await releaseNow(service)
      expect(failedStepOf(run)).toBe('move-tickets')
      expect(run.reached).toBe('published')
      expect(versionByTicket()).toEqual({ 1: undefined, 2: '1.2.0' })
      setLane(1, 'in-dev')
      const again = await releaseNow(service)
      expect(again.run.status).toBe('released')
      expect(versionByTicket()).toEqual({ 1: '1.1.0', 2: '1.2.0' })
    })

    it('names each ticket with its own version when the board does not show it', async () => {
      startWithTicketOneMerged()
      publishVersion('1.1.0')
      mergeTicket(2)
      publishVersion('1.2.0')
      const undoMoves = () => {
        tickets = tickets.map((candidate) => ({ ...candidate, laneId: 'in-dev' }))
      }
      onTicketsMoved.mockImplementationOnce(() => undefined).mockImplementationOnce(undoMoves)
      const { run } = await releaseNow()
      expect(failedStepOf(run)).toBe('confirm')
      expect(run.failure).toEqual({ title: 'These tickets are not in Done with their own version:', detail: '#2 (1.2.0), #1 (1.1.0)' })
    })
  })

  it('refuses to start a check that another window replaced', async () => {
    startWithTicketOneMerged()
    const service = createService()
    const shown = await service.check(projectPath)
    await service.check(projectPath)
    expect(() => service.start(projectPath, shown.id)).toThrow('checked again in another window')
  })

  describe('a pending release with newer merges', () => {
    const pushTag = () => git('push', 'origin', 'refs/tags/v1.1.0')
    const taggedCommit = () => git('rev-parse', 'refs/tags/v1.1.0^{commit}')
    const originCommit = (ref: string) => gitIn(path.join(root, 'origin.git'), 'rev-parse', `${ref}^{commit}`)
    const draftsForVersion = () => releases.filter((release) => release.tag_name === 'v1.1.0')
    const laneAndVersion = () => tickets.map(({ laneId, version }) => [laneId, version])
    const startChecked = async (changeAfterCheck: () => void) => {
      const service = createService()
      const { id } = await service.check(projectPath)
      changeAfterCheck()
      await service.start(projectPath, id)
      return service.status(projectPath).run!
    }

    it.each([
      ['only on origin', () => mergeOnGithub(2)],
      ['already in local main', () => mergeTicketLocally(2)]
    ])('moves the tag and ships every ticket when nothing was built and the merge is %s', async (_place, mergeNewer) => {
      startWithTicketOneTagged()
      const bumpCommit = taggedCommit()
      addDraft('1.1.0', ['latest-mac.yml'])
      const leftoverDraft = releases.at(-1)!
      leftoverDraft.id = 70
      mergeNewer()
      let draftsAtBuild = -1
      let tagAtBuild = ''
      beforeBuild = () => {
        draftsAtBuild = draftsForVersion().length
        tagAtBuild = taggedCommit()
      }
      const { check, run } = await releaseNow()
      expect(check).toMatchObject({ position: 'resume', movesTag: true, version: '1.1.0', stepsAlreadyDone: ['preflight'], blockers: [] })
      expect(run.failure).toBeUndefined()
      expect(run.status).toBe('released')
      expect(draftsAtBuild).toBe(0)
      expect(githubWrites.filter((write) => write.startsWith('DELETE'))).toEqual([`DELETE ${REPO_API}/releases/70`])
      expect(tagAtBuild).toBe(git('rev-parse', 'main'))
      expect(tagAtBuild).not.toBe(bumpCommit)
      expect(git('cat-file', '-t', 'refs/tags/v1.1.0')).toBe('tag')
      expect(originCommit('refs/tags/v1.1.0')).toBe(tagAtBuild)
      expect(originCommit('main')).toBe(tagAtBuild)
      expect(bumpCount()).toBe(0)
      expect(laneAndVersion()).toEqual([['in-production', '1.1.0'], ['in-production', '1.1.0']])
      expect(releases.some((release) => release.tag_name === 'v0.7.0')).toBe(true)
    })

    it('blocks a rebuild that would ship no tickets', async () => {
      startWithTicketOneTagged()
      mergeOnGithub(2)
      tickets.length = 0
      const check = await createService().check(projectPath)
      expect(check).toMatchObject({ position: 'resume', movesTag: true })
      expect(check.blockers.map(({ title }) => title)).toEqual(['No ticket is ready. Merge a pull request first.'])
    })

    it('rebuilds when two drafts both look complete', async () => {
      startWithTicketOneTagged()
      addDraft('1.1.0')
      addDraft('1.1.0')
      mergeOnGithub(2)
      const { check, run } = await releaseNow()
      expect(check.movesTag).toBe(true)
      expect(run.status).toBe('released')
      expect(draftsForVersion()).toHaveLength(1)
    })

    it('stops before touching the tag or the draft when a newer ticket has no feature map entry', async () => {
      startWithTicketOneTagged()
      addDraft('1.1.0', ['latest-mac.yml'])
      const tagBefore = git('rev-parse', 'refs/tags/v1.1.0')
      mergeOnGithub(2, 'code.ts')
      const { run } = await releaseNow()
      expect(failedStepOf(run)).toBe('feature-map')
      expect(run.failure).toMatchObject({ detail: '#2' })
      expect(git('rev-parse', 'refs/tags/v1.1.0')).toBe(tagBefore)
      expect(githubWrites).toEqual([])
    })

    it('resumes again after the rebuild fails', async () => {
      startWithTicketOneTagged()
      mergeOnGithub(2)
      const service = createService()
      commandFailures = { [RELEASE_COMMANDS.publishDraft]: 'Exit code 1' }
      const stopped = await releaseNow(service)
      expect(failedStepOf(stopped.run)).toBe('build')
      commandFailures = {}
      const resumed = await releaseNow(service)
      expect(resumed.check).toMatchObject({ position: 'resume', movesTag: false })
      expect(resumed.run.status).toBe('released')
      expect(laneAndVersion()).toEqual([['in-production', '1.1.0'], ['in-production', '1.1.0']])
    })

    it.each([
      ['only on origin, tag not pushed', false, () => mergeOnGithub(2)],
      ['only on origin, tag pushed', true, () => mergeOnGithub(2)],
      ['already in local main, tag not pushed', false, () => mergeTicketLocally(2)],
      ['already in local main, tag pushed', true, () => mergeTicketLocally(2)]
    ])('publishes the built commit and keeps later tickets when the merge is %s', async (_place, isTagPushed, mergeNewer) => {
      startWithTicketOneTagged()
      addDraft('1.1.0')
      if (isTagPushed) pushTag()
      const builtCommit = taggedCommit()
      mergeNewer()
      const { check, run } = await releaseNow()
      expect(check).toMatchObject({ position: 'resume', movesTag: false, stepsAlreadyDone: ['preflight', 'feature-map', 'build'] })
      expect(run.failure).toBeUndefined()
      expect(run.status).toBe('released')
      expect(commandsRun).toEqual([])
      expect(taggedCommit()).toBe(builtCommit)
      expect(originCommit('refs/tags/v1.1.0')).toBe(builtCommit)
      expect(originCommit('main')).toBe(git('rev-parse', 'main'))
      expect(laneAndVersion()).toEqual([['in-production', '1.1.0'], ['in-dev', undefined]])
    })

    it('resumes as built when a merge during the build made the push fail', async () => {
      startWithTicketOneTagged()
      const builtCommit = taggedCommit()
      beforeBuild = () => mergeOnGithub(2)
      const service = createService()
      const stopped = await releaseNow(service)
      expect(failedStepOf(stopped.run)).toBe('publish')
      beforeBuild = () => undefined
      const resumed = await releaseNow(service)
      expect(resumed.check).toMatchObject({ position: 'resume', movesTag: false })
      expect(resumed.run.status).toBe('released')
      expect(originCommit('refs/tags/v1.1.0')).toBe(builtCommit)
      expect(laneAndVersion()).toEqual([['in-production', '1.1.0'], ['in-dev', undefined]])
    })

    it('needs a person when the tag is on origin without a complete draft', async () => {
      startWithTicketOneTagged()
      pushTag()
      mergeOnGithub(2)
      const service = createService()
      const check = await service.check(projectPath)
      expect(check).toMatchObject({ position: 'needs-person', movesTag: false, version: '1.1.0' })
      expect(check.blockers[0].title).toBe('v1.1.0 is on origin but has no complete draft')
      expect(check.blockers[0].fix).toContain('git push origin :refs/tags/v1.1.0')
      expect(() => service.start(projectPath, check.id)).toThrow('is on origin')

      git('push', 'origin', ':refs/tags/v1.1.0')
      expect(await service.check(projectPath)).toMatchObject({ position: 'resume', movesTag: true, blockers: [] })
    })

    it.each([
      ['not built', () => undefined],
      ['built', () => addDraft('1.1.0')]
    ])('undoes a conflicting merge and names the files when the release is %s', async (_state, prepareDraft) => {
      startWithTicketOneTagged()
      prepareDraft()
      commitFile('code.ts', 'local', 'feat: local')
      mergeOnGithub(2, 'code.ts')
      const mainBefore = git('rev-parse', 'main')
      const tagBefore = git('rev-parse', 'refs/tags/v1.1.0')
      const { run } = await releaseNow()
      expect(failedStepOf(run)).toBe('preflight')
      expect(run.failure).toMatchObject({ title: 'origin/main conflicts with the local main in:', detail: 'code.ts' })
      expect(run.failure?.fix).toContain('v1.1.0 tag are unchanged')
      expect(git('rev-parse', 'main')).toBe(mainBefore)
      expect(git('rev-parse', 'refs/tags/v1.1.0')).toBe(tagBefore)
      expect(git('status', '--porcelain')).toBe('')
      expect(() => git('rev-parse', '--verify', '--quiet', 'MERGE_HEAD')).toThrow()
      expect(githubWrites).toEqual([])
    })

    it("shows git's own message when the merge cannot start", async () => {
      startWithTicketOneTagged()
      mergeOnGithub(2)
      git('config', 'merge.ff', 'only')
      const { run } = await releaseNow()
      expect(failedStepOf(run)).toBe('preflight')
      expect(run.failure?.title).toBe('Could not merge origin/main into main.')
      expect(run.failure?.detail).toContain('git merge:')
    })

    it.each([
      ['before the run starts', 'preflight', () => pushTag(), () => undefined],
      ['during the feature map check', 'build', () => undefined, () => pushTag()]
    ])('never moves a tag that reaches origin %s', async (_moment, failedStep, changeAfterCheck, duringFeatureMapStep) => {
      startWithTicketOneTagged()
      mergeOnGithub(2)
      const tagBefore = git('rev-parse', 'refs/tags/v1.1.0')
      onFeatureMapStep = duringFeatureMapStep
      const run = await startChecked(changeAfterCheck)
      expect(failedStepOf(run)).toBe(failedStep)
      expect(run.failure?.title).toBe('The v1.1.0 tag is now on origin, so it was not moved.')
      expect(git('rev-parse', 'refs/tags/v1.1.0')).toBe(tagBefore)
      expect(commandsRun).not.toContain(RELEASE_COMMANDS.publishDraft)
    })

    it('asks for a new check when a merge changes whether the tag moves', async () => {
      startWithTicketOneTagged()
      const run = await startChecked(() => mergeOnGithub(2))
      expect(failedStepOf(run)).toBe('preflight')
      expect(run.failure?.title).toBe('main changed since this release was checked.')
    })
  })

  it('publishes when another merge lands right after main and the tag were pushed', async () => {
    startWithTicketOneMerged()
    const pushRelease = fakeCommands[RELEASE_COMMANDS.releaseMinor]
    vi.spyOn(fakeCommands, RELEASE_COMMANDS.releaseMinor).mockImplementation(() => {
      pushRelease()
      mergeOnGithub(2)
    })
    const { run } = await releaseNow()
    vi.restoreAllMocks()
    expect(run.status).toBe('released')
  })

  it('reports a finished release with nothing new as having no ready ticket', async () => {
    const check = await createService().check(projectPath)
    expect(check).toMatchObject({ position: 'new-batch', version: '1.1.0' })
    expect(blockerTitles(check)).toEqual(['No ticket is ready. Merge a pull request first.'])
  })

  it('stops with tickets unmoved when one left the lane during the release', async () => {
    startWithTicketOneMerged()
    mergeTicket(2)
    const service = createService()
    const { id } = await service.check(projectPath)
    const finished = service.start(projectPath, id)
    tickets = tickets.map((candidate) => (candidate.number === 2 ? { ...candidate, laneId: 'idea' } : candidate))
    await finished
    const run = service.status(projectPath).run!
    expect(failedStepOf(run)).toBe('move-tickets')
    expect(run.reached).toBe('published')
    expect(lanesOfTickets()).toEqual(['in-dev', 'idea'])
  })

  describe('a cloned workflow (#471)', () => {
    const CLONE_SUFFIX = '--3f9a1c2e'
    const cloneLanes = [
      { id: `in-dev${CLONE_SUFFIX}`, name: 'Clone Dev' },
      { id: `in-production${CLONE_SUFFIX}`, name: 'Clone Done' }
    ]
    const startWithOneTicketPerWorkflow = () => {
      startWithTicketOneMerged()
      mergeTicket(2)
      lanes = cloneLanes
      tickets = tickets.map((candidate) => (candidate.number === 1 ? { ...candidate, laneId: cloneLanes[0].id } : candidate))
    }

    it("releases only the clone's tickets, into the clone's own lane, also after a workflow switch", async () => {
      startWithOneTicketPerWorkflow()
      const sourceLanes = [{ id: 'in-dev', name: 'In Dev Env' }, { id: 'in-production', name: 'Done' }]
      const service = createService()
      const check = await service.check(projectPath)
      expect(check.tickets.map(({ number }) => number)).toEqual([1])
      expect(check.releasedLaneName).toBe('Clone Done')
      const finished = service.start(projectPath, check.id)
      lanes = sourceLanes
      await finished
      expect(service.status(projectPath).run?.status).toBe('released')
      expect(lanesOfTickets()).toEqual([cloneLanes[1].id, 'in-dev'])
    })

    it("is refused when only another workflow's In Production lane is there", async () => {
      startWithOneTicketPerWorkflow()
      lanes = [cloneLanes[0], { id: 'in-production', name: 'Done' }]
      const check = await createService().check(projectPath)
      expect(blockerTitles(check)).toContain('This board has no "in-production" lane to move tickets to.')
    })
  })

  it('refuses a start without a check and a second start', async () => {
    startWithTicketOneMerged()
    const service = createService()
    expect(() => service.start(projectPath, 'unknown')).toThrow('Check the release')
    const { id } = await service.check(projectPath)
    const finished = service.start(projectPath, id)
    expect(() => service.start(projectPath, id)).toThrow('already running')
    await expect(service.check(projectPath)).rejects.toThrow('already running')
    await finished
  })
})
