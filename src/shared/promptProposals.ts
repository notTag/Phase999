import type { LaneMarkdownKind } from './agents.js'

export const PROMPT_PROPOSAL_FOLDER = 'docs/prompt-proposals'
export const MAX_PROPOSAL_BYTES = 256 * 1024

export interface PromptProposalFile {
  path: string
  blobId: string
  text: string | null
}

export type DiffLineKind = 'unchanged' | 'removed' | 'added'

export interface DiffLine {
  kind: DiffLineKind
  text: string
}

export interface PromptChange {
  lines: DiffLine[]
  oldLines: string[]
  newLines: string[]
}

export interface PromptProposal {
  key: string
  fileName: string
  ticketNumber: number
  laneId: string
  kind: LaneMarkdownKind
  reason: string
  changes: PromptChange[]
}

export interface UnusableProposal {
  key: string
  fileName: string
  problem: string
}

export type PromptChangeState =
  | { status: 'ready'; startLine: number }
  | { status: 'applied' }
  | { status: 'missing' }
  | { status: 'repeated'; count: number }

class ProposalProblem extends Error {}

const VISIBLE_EMOJI_JOINERS =
  /(?<=\p{Extended_Pictographic}\p{Emoji_Modifier}?\uFE0F?)\u200D(?=\p{Extended_Pictographic})|(?<=\p{Emoji})\uFE0F/gu
const HIDDEN_CHARACTER = /[\p{Default_Ignorable_Code_Point}\u2028\u2029]|[^\P{Cc}\t]/u

const refuseHiddenCharacters = (lines: string[]) => {
  const hiddenLineIndex = lines.findIndex((line) => HIDDEN_CHARACTER.test(line.replace(VISIBLE_EMOJI_JOINERS, '')))
  if (hiddenLineIndex === -1) return
  throw new ProposalProblem(`Line ${hiddenLineIndex + 1} has hidden characters that could conceal an instruction.`)
}

const HEADER_FENCE = '---'

const headerFields = (headerLines: string[]) => {
  const fields = new Map<string, string>()
  headerLines.forEach((line, index) => {
    if (!line.trim()) return
    const field = /^(\w+):\s*(.*?)\s*$/.exec(line)
    const lineNumber = index + 2
    if (!field) throw new ProposalProblem(`Line ${lineNumber} of the header isn't "name: value".`)
    const [, name, value] = field
    if (fields.has(name)) throw new ProposalProblem(`Line ${lineNumber} names "${name}" a second time.`)
    fields.set(name, value)
  })
  return fields
}

const isPromptKind = (value: string | undefined): value is LaneMarkdownKind => value === 'agent' || value === 'orchestrator'

const readHeader = (lines: string[]) => {
  const headerEnd = lines.indexOf(HEADER_FENCE, 1)
  const hasHeader = lines[0] === HEADER_FENCE && headerEnd !== -1
  if (!hasHeader) throw new ProposalProblem('Has no header between two "---" lines at the top.')
  const fields = headerFields(lines.slice(1, headerEnd))
  const ticketNumber = Number(fields.get('ticket'))
  const laneId = fields.get('lane')
  const kind = fields.get('prompt')
  if (!Number.isSafeInteger(ticketNumber) || ticketNumber <= 0) throw new ProposalProblem('The header needs "ticket" with a ticket number.')
  if (!laneId) throw new ProposalProblem('The header needs "lane" with a lane id.')
  if (!isPromptKind(kind)) throw new ProposalProblem('The header needs "prompt" set to "agent" or "orchestrator".')
  return { ticketNumber, laneId, kind, bodyStart: headerEnd + 1 }
}

const DIFF_FENCE = /^(`{3,})\s*diff\s*$/

const readDiffBlock = (lines: string[], bodyStart: number) => {
  const openings = lines.flatMap((line, index) => (index >= bodyStart && DIFF_FENCE.test(line) ? [index] : []))
  if (openings.length === 0) throw new ProposalProblem('Has no diff block.')
  if (openings.length > 1) throw new ProposalProblem(`Has ${openings.length} diff blocks. Only one is allowed.`)
  const [opening] = openings
  const fence = DIFF_FENCE.exec(lines[opening])?.[1] ?? ''
  const closesBlock = (line: string) => line.startsWith(fence) && /^`+\s*$/.test(line)
  const closing = lines.findIndex((line, index) => index > opening && closesBlock(line))
  if (closing === -1) throw new ProposalProblem(`The diff block on line ${opening + 1} is never closed.`)
  const reason = lines.slice(bodyStart, opening).join('\n').trim()
  return { reason, diffLines: lines.slice(opening + 1, closing), firstLineNumber: opening + 2 }
}

const CHANGE_MARKER = '@@'
const NO_FINAL_NEWLINE_NOTE = '\\ No newline at end of file'
const LINE_KIND_BY_PREFIX: Record<string, DiffLineKind> = { ' ': 'unchanged', '-': 'removed', '+': 'added' }

const readDiffLine = (line: string, lineNumber: number): DiffLine => {
  if (line === '') return { kind: 'unchanged', text: '' }
  const kind = LINE_KIND_BY_PREFIX[line[0]]
  if (!kind) throw new ProposalProblem(`Line ${lineNumber} doesn't start with a space, "-" or "+".`)
  return { kind, text: line.slice(1) }
}

const textOfLinesExcept = (lines: DiffLine[], excludedKind: DiffLineKind) =>
  lines.filter((line) => line.kind !== excludedKind).map((line) => line.text)

const isBlank = (lines: string[]) => lines.every((line) => !line.trim())

const toChange = (lines: DiffLine[], changeNumber: number): PromptChange => {
  const oldLines = textOfLinesExcept(lines, 'added')
  const newLines = textOfLinesExcept(lines, 'removed')
  if (isBlank(oldLines)) throw new ProposalProblem(`Change ${changeNumber} has no old text. Add an unchanged line next to it.`)
  if (isBlank(newLines)) throw new ProposalProblem(`Change ${changeNumber} has no new text. Add an unchanged line next to it.`)
  if (oldLines.join('\n') === newLines.join('\n')) throw new ProposalProblem(`Change ${changeNumber} changes nothing.`)
  return { lines, oldLines, newLines }
}

const readChanges = (diffLines: string[], firstLineNumber: number): PromptChange[] => {
  const linesByChange: DiffLine[][] = []
  diffLines.forEach((line, index) => {
    if (line.startsWith(CHANGE_MARKER)) {
      linesByChange.push([])
      return
    }
    const currentChange = linesByChange.at(-1)
    if (!currentChange || line === NO_FINAL_NEWLINE_NOTE) return
    currentChange.push(readDiffLine(line, firstLineNumber + index))
  })
  if (linesByChange.length === 0) throw new ProposalProblem('The diff block has no "@@" line to start a change.')
  return linesByChange.map((lines, index) => toChange(lines, index + 1))
}

const fileNameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1)

const readProposal = (text: string | null) => {
  if (text === null) throw new ProposalProblem(`Is larger than ${MAX_PROPOSAL_BYTES / 1024} KB.`)
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  refuseHiddenCharacters(lines)
  const { bodyStart, ...header } = readHeader(lines)
  const { reason, diffLines, firstLineNumber } = readDiffBlock(lines, bodyStart)
  return { ...header, reason, changes: readChanges(diffLines, firstLineNumber) }
}

export const proposalKey = ({ path, blobId }: Pick<PromptProposalFile, 'path' | 'blobId'>) => `${path}@${blobId}`

const unknownLaneKey = (key: string) => `${key}#unknown-lane`

export const dismissibleKeys = (file: PromptProposalFile) => {
  const key = proposalKey(file)
  return [key, unknownLaneKey(key)]
}

export const parsePromptProposal = (file: PromptProposalFile): PromptProposal | UnusableProposal => {
  const identity = { key: proposalKey(file), fileName: fileNameOf(file.path) }
  try {
    return { ...identity, ...readProposal(file.text) }
  } catch (error) {
    if (!(error instanceof ProposalProblem)) throw error
    return { ...identity, problem: error.message }
  }
}

export const sortPromptProposals = (files: PromptProposalFile[], knownLaneIds: string[]) => {
  const proposals: PromptProposal[] = []
  const unusable: UnusableProposal[] = []
  for (const file of files) {
    const parsed = parsePromptProposal(file)
    if ('problem' in parsed) {
      unusable.push(parsed)
    } else if (knownLaneIds.includes(parsed.laneId)) {
      proposals.push(parsed)
    } else {
      const { key, fileName, laneId } = parsed
      unusable.push({ key: unknownLaneKey(key), fileName, problem: `Names the lane "${laneId}", which this workflow doesn't have.` })
    }
  }
  proposals.sort((first, second) => first.ticketNumber - second.ticketNumber || first.fileName.localeCompare(second.fileName))
  return { proposals, unusable }
}

const startsOf = (soughtLines: string[], lines: string[]): number[] =>
  lines.flatMap((_, start) => (soughtLines.every((soughtLine, offset) => lines[start + offset] === soughtLine) ? [start] : []))

const appearInOrder = (soughtLines: string[], lines: string[]) => {
  let foundCount = 0
  for (const line of lines) {
    if (line === soughtLines[foundCount]) foundCount += 1
  }
  return foundCount === soughtLines.length
}

export const promptChangeState = ({ oldLines, newLines }: PromptChange, prompt: string): PromptChangeState => {
  const promptLines = prompt.split('\n')
  const onlyAddsLines = startsOf(oldLines, newLines).length > 0
  if (onlyAddsLines && appearInOrder(newLines, promptLines)) return { status: 'applied' }
  const oldTextStarts = startsOf(oldLines, promptLines)
  if (oldTextStarts.length === 1) return { status: 'ready', startLine: oldTextStarts[0] }
  if (oldTextStarts.length > 1) return { status: 'repeated', count: oldTextStarts.length }
  const promptHasNewText = startsOf(newLines, promptLines).length > 0
  return { status: promptHasNewText ? 'applied' : 'missing' }
}

export const acceptPromptChange = (change: PromptChange, prompt: string): string | null => {
  const state = promptChangeState(change, prompt)
  if (state.status !== 'ready') return null
  const promptLines = prompt.split('\n')
  const linesBefore = promptLines.slice(0, state.startLine)
  const linesAfter = promptLines.slice(state.startLine + change.oldLines.length)
  return [...linesBefore, ...change.newLines, ...linesAfter].join('\n')
}

export const acceptAllPromptChanges = (changes: PromptChange[], prompt: string) => {
  const changesOfferedToUser = changes.filter((change) => promptChangeState(change, prompt).status === 'ready')
  let nextPrompt = prompt
  let acceptedCount = 0
  for (const change of changesOfferedToUser) {
    const acceptedPrompt = acceptPromptChange(change, nextPrompt)
    if (acceptedPrompt === null) continue
    nextPrompt = acceptedPrompt
    acceptedCount += 1
  }
  return { prompt: nextPrompt, acceptedCount }
}

export const hasUnappliedChange = (proposal: PromptProposal, prompt: string) =>
  proposal.changes.some((change) => promptChangeState(change, prompt).status !== 'applied')

export const isProposalWaiting = (proposal: PromptProposal, prompt: string, dismissedKeys: string[]) =>
  !dismissedKeys.includes(proposal.key) && hasUnappliedChange(proposal, prompt)
