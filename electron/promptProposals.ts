import { MAX_PROPOSAL_BYTES, PROMPT_PROPOSAL_FOLDER, type PromptProposalFile } from '../src/shared/promptProposals.js'
import { runGit } from './releaseHost.js'
import { knownDefaultRef } from './ticketWorktree.js'

const TREE_ENTRY = /^\d+ blob (?<blobId>[0-9a-f]+) +(?<byteCount>\d+)\t(?<path>.+)$/s

const readTreeEntry = async (projectPath: string, treeEntry: string): Promise<PromptProposalFile[]> => {
  const { blobId, byteCount, path } = TREE_ENTRY.exec(treeEntry)?.groups ?? {}
  if (!path?.endsWith('.md')) return []
  const isTooLarge = Number(byteCount) > MAX_PROPOSAL_BYTES
  const text = isTooLarge ? null : await runGit(projectPath, ['cat-file', 'blob', blobId])
  return [{ path, blobId, text }]
}

export const readPromptProposals = async (projectPath: string): Promise<PromptProposalFile[]> => {
  const defaultRef = await knownDefaultRef(projectPath).catch(() => null)
  if (!defaultRef) return []
  const listing = await runGit(projectPath, ['ls-tree', '-l', '-z', defaultRef, `${PROMPT_PROPOSAL_FOLDER}/`])
  const treeEntries = listing.split('\0').filter(Boolean)
  const files = await Promise.all(treeEntries.map((treeEntry) => readTreeEntry(projectPath, treeEntry)))
  return files.flat()
}
