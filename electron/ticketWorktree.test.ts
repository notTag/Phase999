import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  fetchForWorktrees,
  localRunner,
  type MachineRunner,
  ensureTicketWorktree,
  freshMainRef,
  isWorktreeOf,
  prepareTicketWorktrees,
  repositoryRootOf,
  ticketWorktreePath
} from './ticketWorktree.js'

// Runs real git against throwaway repos: the behaviour under test is git's.
const runGit = (repositoryPath: string, ...args: string[]) =>
  execFileSync('git', ['-C', repositoryPath, ...args], { encoding: 'utf8' }).trim()
const commit = (repositoryPath: string, message: string) =>
  runGit(repositoryPath, 'commit', '-q', '--allow-empty', '-m', message)

const recordingRunner = () => {
  const commands: string[] = []
  let addsRunning = 0
  let mostAddsAtOnce = 0
  const runner: MachineRunner = {
    ...localRunner,
    run: async (args, options) => {
      const command = args.slice(2).join(' ')
      commands.push(command)
      if (!command.startsWith('worktree add')) return localRunner.run(args, options)
      addsRunning += 1
      mostAddsAtOnce = Math.max(mostAddsAtOnce, addsRunning)
      return localRunner.run(args, options).finally(() => (addsRunning -= 1))
    }
  }
  const countOf = (prefix: string) => commands.filter((command) => command.startsWith(prefix)).length
  return { runner, countOf, mostAddsAtOnce: () => mostAddsAtOnce }
}

// A bare "origin", the user's checkout cloned from it, and a second clone that
// stands in for teammates pushing to main after the checkout last pulled.
describe('ticket worktrees', () => {
  let template: string
  let scratch: string
  let checkoutPath: string
  let teammatePath: string

  beforeAll(() => {
    template = mkdtempSync(path.join(tmpdir(), 'ticket-worktree-template-'))
    const templateOrigin = path.join(template, 'origin.git')
    const templateTeammate = path.join(template, 'teammate')
    const templateCheckout = path.join(template, 'checkout')
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', templateOrigin])
    execFileSync('git', ['clone', '-q', templateOrigin, templateTeammate], { stdio: 'ignore' })
    commit(templateTeammate, 'init')
    runGit(templateTeammate, 'push', '-q', 'origin', 'main')
    execFileSync('git', ['clone', '-q', templateOrigin, templateCheckout])
    for (const clone of [templateTeammate, templateCheckout]) runGit(clone, 'remote', 'set-url', 'origin', '../origin.git')
  })

  afterAll(() => rmSync(template, { recursive: true, force: true }))

  beforeEach(() => {
    scratch = mkdtempSync(path.join(tmpdir(), 'ticket-worktree-'))
    cpSync(template, scratch, { recursive: true })
    checkoutPath = path.join(scratch, 'checkout')
    teammatePath = path.join(scratch, 'teammate')
  })

  afterEach(() => rmSync(scratch, { recursive: true, force: true }))

  const setUp = async () => {
    const root = await repositoryRootOf(checkoutPath)
    return { root, baseRef: await freshMainRef(root) }
  }

  it('branches from freshly fetched main, not the stale local checkout', async () => {
    commit(teammatePath, 'landed after the checkout last pulled')
    runGit(teammatePath, 'push', '-q', 'origin', 'main')
    const remoteMainSha = runGit(teammatePath, 'rev-parse', 'HEAD')

    const { root, baseRef } = await setUp()
    const worktree = await ensureTicketWorktree(root, 1, 'ticket-1', baseRef)
    expect(baseRef).toBe('origin/main')
    expect(runGit(worktree, 'rev-parse', 'HEAD')).toBe(remoteMainSha)
    expect(runGit(checkoutPath, 'rev-parse', 'HEAD')).not.toBe(remoteMainSha)
  })

  // Tracking origin/main would make a bare `git push` from the worktree aim at main.
  it('does not set the new branch to track main', async () => {
    const { root, baseRef } = await setUp()
    const worktree = await ensureTicketWorktree(root, 2, 'ticket-2', baseRef)
    expect(runGit(worktree, 'for-each-ref', '--format=%(refname:short)>%(upstream)', 'refs/heads/ticket-2')).toBe('ticket-2>')
  })

  it('gives each ticket its own worktree on its own branch', async () => {
    const { root, baseRef } = await setUp()
    const first = await ensureTicketWorktree(root, 3, 'ticket-3-first', baseRef)
    const second = await ensureTicketWorktree(root, 4, 'ticket-4-second', baseRef)
    expect(first).not.toBe(second)
    expect(runGit(first, 'branch', '--show-current')).toBe('ticket-3-first')
    expect(runGit(second, 'branch', '--show-current')).toBe('ticket-4-second')
  })

  it('prepares one worktree per ticket from a single fetch', async () => {
    const { runner, countOf } = recordingRunner()
    const tickets = [
      { number: 20, branchName: 'ticket-20' },
      { number: 21, branchName: 'ticket-21' }
    ]
    const worktreePaths = await prepareTicketWorktrees(checkoutPath, tickets, runner)
    expect(countOf('fetch')).toBe(1)
    const root = await repositoryRootOf(checkoutPath)
    expect(worktreePaths).toStrictEqual([ticketWorktreePath(root, 20), ticketWorktreePath(root, 21)])
  })

  it('makes worktrees from one shared fetch, one at a time, when launches overlap (#403)', async () => {
    const isFetched = true
    await fetchForWorktrees(checkoutPath)
    const fetchedMainSha = runGit(checkoutPath, 'rev-parse', 'origin/main')
    commit(teammatePath, 'landed after the shared fetch')
    runGit(teammatePath, 'push', '-q', 'origin', 'main')

    const { runner, countOf, mostAddsAtOnce } = recordingRunner()
    const numbers = [30, 31, 32]
    const prepared = await Promise.all(
      numbers.map((number) => prepareTicketWorktrees(checkoutPath, [{ number, branchName: `ticket-${number}` }], runner, { isFetched }))
    )

    expect(prepared.flat().map((worktree) => runGit(worktree, 'rev-parse', 'HEAD'))).toEqual(numbers.map(() => fetchedMainSha))
    expect(countOf('fetch')).toBe(0)
    expect(countOf('worktree add')).toBe(numbers.length)
    expect(mostAddsAtOnce()).toBe(1)
  })

  it('accepts only checkouts git lists for the project as an agent directory', async () => {
    const { root, baseRef } = await setUp()
    const worktree = await ensureTicketWorktree(root, 22, 'ticket-22', baseRef)
    const plainDirectoryInside = path.join(root, '.worktrees')
    await expect(isWorktreeOf(checkoutPath, worktree)).resolves.toBe(true)
    await expect(isWorktreeOf(checkoutPath, checkoutPath)).resolves.toBe(true)
    await expect(isWorktreeOf(checkoutPath, plainDirectoryInside)).resolves.toBe(false)
    await expect(isWorktreeOf(checkoutPath, teammatePath)).resolves.toBe(false)
    await expect(isWorktreeOf(checkoutPath, '/')).resolves.toBe(false)
  })

  it('reuses the worktree on a re-run instead of failing', async () => {
    const { root, baseRef } = await setUp()
    const created = await ensureTicketWorktree(root, 5, 'ticket-5', baseRef)
    await expect(ensureTicketWorktree(root, 5, 'ticket-5', baseRef)).resolves.toBe(created)
  })

  it('reuses a worktree that already holds the branch at another path', async () => {
    const { root, baseRef } = await setUp()
    const legacyPath = path.join(root, '.worktrees', 'ticket-10')
    runGit(root, 'worktree', 'add', '-q', '-b', 'ticket-10-legacy', legacyPath, baseRef)
    const worktree = await ensureTicketWorktree(root, 10, 'ticket-10-legacy', baseRef)
    expect(realpathSync(worktree)).toBe(realpathSync(legacyPath))
  })

  it('recreates a worktree whose directory was deleted by hand', async () => {
    const { root, baseRef } = await setUp()
    const created = await ensureTicketWorktree(root, 11, 'ticket-11', baseRef)
    rmSync(created, { recursive: true, force: true })
    await expect(ensureTicketWorktree(root, 11, 'ticket-11', baseRef)).resolves.toBe(created)
    expect(runGit(created, 'branch', '--show-current')).toBe('ticket-11')
  })

  it('checks out an existing branch rather than recreating it', async () => {
    runGit(checkoutPath, 'branch', 'feature/already-here')
    const { root, baseRef } = await setUp()
    const worktree = await ensureTicketWorktree(root, 6, 'feature/already-here', baseRef)
    expect(runGit(worktree, 'branch', '--show-current')).toBe('feature/already-here')
  })

  it('keeps the worktrees out of the main checkout status, excluding them once', async () => {
    const { root, baseRef } = await setUp()
    await ensureTicketWorktree(root, 7, 'ticket-7', baseRef)
    await ensureTicketWorktree(root, 8, 'ticket-8', baseRef)
    expect(runGit(checkoutPath, 'status', '--porcelain')).toBe('')
    const exclude = readFileSync(path.join(root, '.git', 'info', 'exclude'), 'utf8')
    expect(exclude.split('\n').filter((line) => line === '/.worktrees/')).toHaveLength(1)
  })

  it('refuses a branch name git would reject, before touching the disk', async () => {
    const { root, baseRef } = await setUp()
    await expect(ensureTicketWorktree(root, 9, 'bad..name', baseRef)).rejects.toThrow('not a valid branch name')
    expect(existsSync(ticketWorktreePath(root, 9))).toBe(false)
  })

  it('falls back to local main when the project has no origin', async () => {
    runGit(checkoutPath, 'remote', 'remove', 'origin')
    const { baseRef } = await setUp()
    expect(baseRef).toBe('main')
  })

  it('asks for an origin or a main branch when the project has neither', async () => {
    runGit(checkoutPath, 'remote', 'remove', 'origin')
    runGit(checkoutPath, 'branch', '-m', 'main', 'trunk')
    await expect(setUp()).rejects.toThrow('Auto Run needs an origin remote or a local "main" branch.')
  })

  // TMPDIR can sit inside a checkout (sandboxed runs), so git would walk up into
  // that repo. The ceiling stops the walk at tmpdir. ticketWorktree.ts copies
  // process.env when it loads, so the module is re-imported after stubbing.
  it('says so when the project is not a git repository', async () => {
    const realTmpdir = realpathSync(tmpdir())
    vi.stubEnv('GIT_CEILING_DIRECTORIES', realTmpdir)
    vi.resetModules()
    const isolated = await import('./ticketWorktree.js')
    const notARepository = mkdtempSync(path.join(realTmpdir, 'not-a-repo-'))
    try {
      await expect(isolated.repositoryRootOf(notARepository)).rejects.toThrow('git repository')
    } finally {
      rmSync(notARepository, { recursive: true, force: true })
      vi.unstubAllEnvs()
    }
  })
})
