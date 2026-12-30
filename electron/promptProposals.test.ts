import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MAX_PROPOSAL_BYTES } from '../src/shared/promptProposals.js'
import { readPromptProposals } from './promptProposals.js'

describe('reading prompt proposals from git', () => {
  let scratch: string
  let repositoryPath: string

  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', ['-C', cwd, '-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { encoding: 'utf8' }).trim()
  const writeProposal = (projectPath: string, fileName: string, text: string) => {
    const filePath = path.join(projectPath, 'docs', 'prompt-proposals', fileName)
    mkdirSync(path.dirname(filePath), { recursive: true })
    writeFileSync(filePath, text)
  }
  const commitAll = () => {
    git(repositoryPath, 'add', '-A')
    git(repositoryPath, 'commit', '-q', '--allow-empty', '-m', 'change')
  }
  const cloneRepository = () => {
    const clonePath = path.join(scratch, 'clone')
    execFileSync('git', ['clone', '-q', repositoryPath, clonePath])
    return clonePath
  }

  beforeEach(() => {
    scratch = mkdtempSync(path.join(tmpdir(), 'prompt-proposals-'))
    repositoryPath = path.join(scratch, 'repository')
    execFileSync('git', ['init', '-q', '-b', 'main', repositoryPath])
  })
  afterEach(() => rmSync(scratch, { recursive: true, force: true }))

  it('reads markdown files directly in the folder, with their blob ids', async () => {
    writeProposal(repositoryPath, 't1-één.md', 'first\n')
    writeProposal(repositoryPath, 'notes.txt', 'not a proposal')
    writeProposal(repositoryPath, 'nested/t2.md', 'too deep')
    commitAll()
    const blobId = git(repositoryPath, 'rev-parse', 'HEAD:docs/prompt-proposals/t1-één.md')
    expect(await readPromptProposals(repositoryPath)).toEqual([{ path: 'docs/prompt-proposals/t1-één.md', blobId, text: 'first' }])
  })

  it('ignores other branches and uncommitted files', async () => {
    commitAll()
    git(repositoryPath, 'switch', '-q', '-c', 'feature')
    writeProposal(repositoryPath, 't1.md', 'unmerged')
    commitAll()
    writeProposal(repositoryPath, 't2.md', 'uncommitted')
    expect(await readPromptProposals(repositoryPath)).toEqual([])
  })

  it('reads the origin default branch as last fetched, without fetching', async () => {
    commitAll()
    const clonePath = cloneRepository()
    writeProposal(repositoryPath, 't1.md', 'merged later')
    commitAll()
    expect(await readPromptProposals(clonePath)).toEqual([])
    git(clonePath, 'fetch', '-q')
    expect(await readPromptProposals(clonePath)).toHaveLength(1)
  })

  it("reads a subfolder project's own folder, not the repository's", async () => {
    const projectPath = path.join(repositoryPath, 'apps', 'board')
    writeProposal(repositoryPath, 't1.md', 'of the repository')
    writeProposal(projectPath, 't2.md', 'of the project')
    commitAll()
    expect(await readPromptProposals(projectPath)).toMatchObject([{ path: 'docs/prompt-proposals/t2.md', text: 'of the project' }])
  })

  it('leaves out the text of a file over the size limit', async () => {
    writeProposal(repositoryPath, 't1.md', 'x'.repeat(MAX_PROPOSAL_BYTES + 1))
    commitAll()
    expect(await readPromptProposals(repositoryPath)).toMatchObject([{ text: null }])
  })

  it('finds nothing, without an error, when there is no folder or no commit', async () => {
    expect(await readPromptProposals(repositoryPath)).toEqual([])
    commitAll()
    expect(await readPromptProposals(repositoryPath)).toEqual([])
  })

  it('finds nothing in a folder without git, even when the temp folder is inside a checkout', async () => {
    vi.stubEnv('GIT_CEILING_DIRECTORIES', realpathSync(tmpdir()))
    vi.resetModules()
    const isolated = await import('./promptProposals.js')
    try {
      expect(() => git(scratch, 'rev-parse', '--show-toplevel')).toThrow('not a git repository')
      expect(await isolated.readPromptProposals(scratch)).toEqual([])
    } finally {
      vi.unstubAllEnvs()
    }
  })
})
