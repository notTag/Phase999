import { describe, expect, it } from 'vitest'

import {
  acceptAllPromptChanges,
  acceptPromptChange,
  isProposalWaiting,
  parsePromptProposal,
  promptChangeState,
  sortPromptProposals,
  type PromptProposal
} from './promptProposals'

const fileWith = (text: string | null, path = 'docs/prompt-proposals/t7-test.md') => ({ path, blobId: 'abc', text })
const HEADER = '---\nticket: 7\nlane: review\nprompt: agent\n---\n'
const proposalText = (diff: string, reason = '') => `${HEADER}${reason}\n\`\`\`diff\n${diff}\n\`\`\`\n`
const parsed = (diff: string, reason?: string) => {
  const proposal = parsePromptProposal(fileWith(proposalText(diff, reason)))
  if ('problem' in proposal) throw new Error(proposal.problem)
  return proposal
}
const changeOf = (diff: string) => parsed(diff).changes[0]
const problemOf = (text: string | null) => {
  const proposal = parsePromptProposal(fileWith(text))
  return 'problem' in proposal ? proposal.problem : null
}

describe('reading a proposal file', () => {
  it('reads the header, the reason and each change', () => {
    const proposal = parsed('@@\n-old\n+new\n@@ -4,2 +4,3 @@ context\n kept\n\n+added', 'Because.\n\nTwice.')
    expect(proposal).toMatchObject({ key: 'docs/prompt-proposals/t7-test.md@abc', fileName: 't7-test.md', ticketNumber: 7, laneId: 'review', kind: 'agent', reason: 'Because.\n\nTwice.' })
    expect(proposal.changes.map(({ oldLines, newLines }) => ({ oldLines, newLines }))).toEqual([
      { oldLines: ['old'], newLines: ['new'] },
      { oldLines: ['kept', ''], newLines: ['kept', '', 'added'] }
    ])
  })

  it('reads pasted git diff output', () => {
    const diff = 'diff --git a/a b/b\nindex 1..2 100644\n--- a/a\n+++ b/b\n@@ -1 +1 @@\n-old\n\\ No newline at end of file\n+new\n\\ No newline at end of file'
    expect(changeOf(diff)).toMatchObject({ oldLines: ['old'], newLines: ['new'] })
  })

  it('reads Windows line endings as plain ones', () => {
    const proposal = parsePromptProposal(fileWith(proposalText('@@\n-old\n+new').replace(/\n/g, '\r\n')))
    expect(proposal).toMatchObject({ changes: [{ oldLines: ['old'], newLines: ['new'] }] })
  })

  it('keeps fences that are part of the prompt', () => {
    expect(changeOf('@@\n ```diff\n-old\n+new\n ```').newLines).toEqual(['```diff', 'new', '```'])
  })

  it.each([
    ['no header', '```diff\n@@\n-a\n+b\n```', 'no header'],
    ['a bad ticket', proposalText('@@\n-a\n+b').replace('ticket: 7', 'ticket: seven'), '"ticket"'],
    ['an unclosed header', '---\nticket: 7\nlane: review\nprompt: agent\n', 'no header'],
    ['a header line that is not a field', proposalText('@@\n-a\n+b').replace('lane: review', 'lane review'), 'Line 3 of the header'],
    ['ticket zero', proposalText('@@\n-a\n+b').replace('ticket: 7', 'ticket: 0'), '"ticket"'],
    ['no lane', proposalText('@@\n-a\n+b').replace('lane: review\n', ''), '"lane"'],
    ['a bad prompt', proposalText('@@\n-a\n+b').replace('prompt: agent', 'prompt: lead'), '"prompt"'],
    ['a repeated field', proposalText('@@\n-a\n+b').replace('lane: review', 'lane: review\nlane: idea'), 'Line 4'],
    ['no diff block', HEADER, 'no diff block'],
    ['two diff blocks', `${proposalText('@@\n-a\n+b')}${'```diff\n@@\n-a\n+b\n```'}`, '2 diff blocks'],
    ['an open diff block', `${HEADER}\`\`\`diff\n@@\n-a\n+b`, 'never closed'],
    ['no change marker', proposalText('-a\n+b'), '"@@"'],
    ['a line with no prefix', proposalText('@@\n-a\n+b\nc'), 'Line 11 doesn\'t start'],
    ['only added lines', proposalText('@@\n+b'), 'no old text'],
    ['only removed lines', proposalText('@@\n-a'), 'no new text'],
    ['a change that changes nothing', proposalText('@@\n a'), 'changes nothing'],
    ['too much text', null, '256 KB']
  ])('reports %s', (_name, text, expectedProblem) => {
    expect(problemOf(text)).toContain(expectedProblem)
  })

  it.each([
    ['a zero-width space', '\u200b'],
    ['a joiner outside an emoji', 'a\u200db'],
    ['a direction override', '\u202e'],
    ['a Unicode tag', '\u{e0041}'],
    ['a variation selector used as data', '\u{e0101}'],
    ['an escape character', '\u001b'],
    ['a lone carriage return', 'a\rb'],
    ['a line separator', '\u2028']
  ])('refuses %s and names the line', (_name, hidden) => {
    expect(problemOf(proposalText(`@@\n-old\n+new${hidden}`))).toBe('Line 10 has hidden characters that could conceal an instruction.')
  })

  it.each(['⚠️', '👩🏽‍💻', '❤️‍🔥', '1️⃣', '\tindented → “quoted”'])('allows %s', (visible) => {
    expect(problemOf(proposalText(`@@\n-old\n+new ${visible}`))).toBeNull()
  })

  it('reports a lane the workflow lacks and keeps the good proposals, by ticket number', () => {
    const good = proposalText('@@\n-a\n+b')
    const files = [
      fileWith(good.replace('ticket: 7', 'ticket: 10'), 'docs/prompt-proposals/t10.md'),
      fileWith(good, 'docs/prompt-proposals/t7.md'),
      fileWith(good.replace('lane: review', 'lane: gone'), 'docs/prompt-proposals/t8.md'),
      fileWith('broken', 'docs/prompt-proposals/t9.md')
    ]
    const { proposals, unusable } = sortPromptProposals(files, ['review'])
    expect(proposals.map((proposal) => proposal.ticketNumber)).toEqual([7, 10])
    expect(unusable.map((file) => file.fileName)).toEqual(['t8.md', 't9.md'])
    expect(unusable[0].problem).toBe('Names the lane "gone", which this workflow doesn\'t have.')
  })
})

describe('state of a change', () => {
  const replacement = changeOf('@@\n-old\n+new')
  const addition = changeOf('@@\n kept\n+added')

  it.each([
    ['row 1: an accepted addition', addition, 'top\nkept\nadded', { status: 'applied' }],
    ['row 1: an accepted addition with a line put in between', addition, 'kept\nother\nadded', { status: 'applied' }],
    ['row 2: the added line stands before its place', addition, 'added\nkept', { status: 'ready', startLine: 1 }],
    ['row 4: a removed line that was edited, between unchanged lines', changeOf('@@\n a\n-old\n b'), 'a\nold, edited\nb', { status: 'missing' }],
    ['row 2: old text once', replacement, 'top\nold\nend', { status: 'ready', startLine: 1 }],
    ['row 2: an addition not made yet', addition, 'kept\nother', { status: 'ready', startLine: 0 }],
    ['row 3: new text without the old', replacement, 'top\nnew', { status: 'applied' }],
    ['row 4: neither', replacement, 'top', { status: 'missing' }],
    ['row 4: old text twice', replacement, 'old\nold', { status: 'repeated', count: 2 }],
    ['row 4: old text twice beside the new', replacement, 'old\nnew\nold', { status: 'repeated', count: 2 }],
    ['old text inside a longer line', replacement, 'very old', { status: 'missing' }],
    ['a blank prompt', replacement, '', { status: 'missing' }]
  ])('%s', (_name, change, prompt, expectedState) => {
    expect(promptChangeState(change, prompt)).toEqual(expectedState)
  })
})

describe('accepting', () => {
  it('replaces only the old lines and keeps every other character', () => {
    const prompt = '  top\r\n\nold\n\ttail  \n\n'
    expect(acceptPromptChange(changeOf('@@\n-old\n+new\n+more'), prompt)).toBe('  top\r\n\nnew\nmore\n\ttail  \n\n')
  })

  it('writes $ patterns as they are', () => {
    const newText = "$& $1 $$ $` '\\'' $VERSION"
    expect(acceptPromptChange(changeOf(`@@\n-old\n+${newText}`), 'a\nold\nb')).toBe(`a\n${newText}\nb`)
  })

  it('writes nothing when the change no longer fits', () => {
    expect(acceptPromptChange(changeOf('@@\n-old\n+new'), 'edited')).toBeNull()
  })

  it('accepts what fits, top to bottom, against the result so far', () => {
    const { changes } = parsed('@@\n-one\n+two\n@@\n-one\n+other\n@@\n-end\n+END\n@@\n-gone\n+x')
    expect(acceptAllPromptChanges(changes, 'one\nend')).toEqual({ prompt: 'two\nEND', acceptedCount: 2 })
  })

  it('never writes a change that only fits after another one, since its diff was not offered', () => {
    const { changes } = parsed('@@\n Never merge without approval.\n-\n Run the tests.\n@@\n-Never merge without approval.\n Run the tests.\n@@\n-teh\n+the')
    const prompt = 'Never merge without approval.\n\nRun the tests.\nteh'
    expect(changes.map((change) => promptChangeState(change, prompt).status)).toEqual(['ready', 'applied', 'ready'])
    expect(acceptAllPromptChanges(changes, prompt)).toEqual({ prompt: 'Never merge without approval.\nRun the tests.\nthe', acceptedCount: 2 })
  })
})

describe('a waiting proposal', () => {
  const proposal: PromptProposal = parsed('@@\n-old\n+new\n@@\n-second\n+changed')

  it('waits until every change is applied', () => {
    expect(isProposalWaiting(proposal, 'new\nsecond', [])).toBe(true)
    expect(isProposalWaiting(proposal, 'new\nchanged', [])).toBe(false)
  })

  it('stops waiting when dismissed, until its file changes', () => {
    expect(isProposalWaiting(proposal, 'old', [proposal.key])).toBe(false)
    expect(isProposalWaiting({ ...proposal, key: 'docs/prompt-proposals/t7-test.md@changed' }, 'old', [proposal.key])).toBe(true)
  })
})
