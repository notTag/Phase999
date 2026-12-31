import { describe, expect, it } from 'vitest'

import {
  canRunAgain,
  formatElapsed,
  isSameRelease,
  laneReleaseLabel,
  RELEASE_STEP_IDS,
  releaseCheckSummary,
  releaseCheckTitle,
  releaseProgressFraction,
  releaseRunSummary,
  releaseRunTitle,
  releaseStepDetail,
  runAgainHint,
  type ReleaseCheck,
  type ReleaseRun,
  type ReleaseTicket
} from './release'

const ticket = (number: number, extra: Partial<ReleaseTicket> = {}): ReleaseTicket => ({
  id: `t${number}`,
  number,
  title: `Ticket ${number}`,
  ready: true,
  hasOpenQuestions: false,
  ...extra
})

const check = (extra: Partial<ReleaseCheck> = {}): ReleaseCheck => ({
  id: 'check-1',
  position: 'new-batch',
  version: '0.13.0',
  movesTag: false,
  tickets: [ticket(1), ticket(2, { hasOpenQuestions: true }), ticket(3, { ready: false, reason: 'PR not merged yet' })],
  releasedLaneName: 'Done',
  stepsAlreadyDone: [],
  blockers: [],
  ...extra
})

const run = (extra: Partial<ReleaseRun> = {}): ReleaseRun => ({
  ...check(),
  projectPath: '/app',
  status: 'running',
  steps: RELEASE_STEP_IDS.map((id, index) => ({ id, state: index < 2 ? 'done' : index === 2 ? 'current' : 'todo' })),
  reached: 'nothing',
  output: [],
  ...extra
})

const failedAtPublish = run({
  status: 'failed',
  reached: 'tagged',
  steps: RELEASE_STEP_IDS.map((id, index) => ({ id, state: index < 3 ? 'done' : index === 3 ? 'failed' : 'todo' }))
})

describe('releaseProgressFraction', () => {
  const stepsInStates = (...states: ReleaseRun['steps'][number]['state'][]) =>
    RELEASE_STEP_IDS.map((id, index) => ({ id, state: states[index] ?? 'todo' }))

  it('counts done steps plus half of the current one', () => {
    expect(releaseProgressFraction(run({ steps: stepsInStates('current') }))).toBeCloseTo(1 / 12)
    expect(releaseProgressFraction(run())).toBeCloseTo(5 / 12)
    expect(releaseProgressFraction(run({ steps: stepsInStates('done', 'done') }))).toBeCloseTo(4 / 12)
    expect(releaseProgressFraction(run({ steps: stepsInStates('done', 'done', 'done', 'done', 'done', 'done') }))).toBe(1)
  })

  it('counts steps a resumed run already finished once', () => {
    const resumed = run({ stepsAlreadyDone: ['feature-map', 'build'], steps: stepsInStates('current', 'done', 'done') })
    expect(releaseProgressFraction(resumed)).toBeCloseTo(5 / 12)
  })

  it('stays where it was when the current step fails', () => {
    const publishing = run({ steps: stepsInStates('done', 'done', 'done', 'current') })
    expect(releaseProgressFraction(failedAtPublish)).toBe(releaseProgressFraction(publishing))
  })
})

describe('release wording', () => {
  it('labels the lane action', () => {
    expect(laneReleaseLabel(null)).toBe('Release…')
    expect(laneReleaseLabel(run())).toBe('Releasing v0.13.0 · 3 of 6')
    expect(laneReleaseLabel(failedAtPublish)).toBe('✕ Release stopped · 4 of 6')
    expect(laneReleaseLabel(run({ status: 'released' }))).toBe('Release…')
  })

  it('counts what ships and flags open questions', () => {
    expect(releaseCheckSummary(check())).toBe('2 of 3 tickets ship. 1 has open questions and still ships.')
  })

  it('says where a resume continues', () => {
    const resume = check({ position: 'resume', stepsAlreadyDone: ['preflight', 'feature-map', 'build'], tickets: [ticket(1)] })
    expect(releaseCheckTitle(resume)).toBe('Resume v0.13.0')
    expect(releaseCheckSummary(resume)).toBe(
      'v0.13.0 is built but not published. Continues at step 4 with the 1 ticket already in it. Anything merged later waits for the next version.'
    )
    expect(releaseStepDetail('build', resume)).toBe('Already built and tagged. Not built again')
  })

  it('keeps its wording for a resume that only has to build', () => {
    const unbuilt = check({ position: 'resume', stepsAlreadyDone: ['preflight', 'feature-map'], tickets: [ticket(1)] })
    expect(releaseCheckSummary(unbuilt)).toBe('v0.13.0 is tagged but not published. Continues at step 3 with the 1 ticket already in it.')
    expect(releaseStepDetail('build', unbuilt)).toBe('Already tagged. Builds again, not bumped again')
  })

  it('says that the tag moves when main has newer commits', () => {
    const moving = check({ position: 'resume', movesTag: true, stepsAlreadyDone: ['preflight'] })
    expect(releaseCheckSummary(moving)).toBe(
      'v0.13.0 is tagged but not fully built. main has newer commits, so the tag moves to main and v0.13.0 builds from there. 2 of 3 tickets ship. 1 has open questions and still ships.'
    )
    expect(releaseStepDetail('build', moving)).toBe('Moves the tag to main, then builds')
  })

  it('says what a stopped run did and did not do', () => {
    expect(releaseRunTitle(failedAtPublish)).toBe('v0.13.0 stopped at Publish on GitHub')
    expect(releaseRunSummary(failedAtPublish, 'In Dev Env')).toBe('v0.13.0 is tagged, but not published. No tickets moved.')
    expect(releaseRunSummary({ ...failedAtPublish, reached: 'nothing' }, 'In Dev Env')).toBe(
      'Nothing was built or published. No tickets moved.'
    )
  })

  it('sums up a finished run', () => {
    expect(releaseRunSummary(run({ status: 'released' }), 'In Dev Env')).toBe('2 tickets moved to Done. 1 stays in In Dev Env.')
  })

  describe('with tickets from several versions (#390)', () => {
    const shipped = (number: number, shippedVersion: string, extra: Partial<ReleaseTicket> = {}) => ticket(number, { shippedVersion, ...extra })
    const published = ['preflight', 'feature-map', 'build', 'publish'] as const
    const built = ['preflight', 'feature-map', 'build'] as const
    const stampOnly = (tickets: ReleaseTicket[]) => check({ position: 'stamp-only', stepsAlreadyDone: [...published], tickets })
    const resume = (tickets: ReleaseTicket[]) => check({ position: 'resume', stepsAlreadyDone: [...built], tickets })

    it('says that published tickets keep the version they shipped in', () => {
      const mixed = stampOnly([shipped(1, '0.13.0'), shipped(2, '0.12.0')])
      expect(releaseCheckSummary(mixed)).toBe(
        'v0.13.0 is published, but 2 shipped tickets have not moved. Continues at step 5. Tickets are stamped with the version they shipped in.'
      )
      expect(releaseStepDetail('move-tickets', mixed)).toBe('2 tickets, each stamped with its own version')
      expect(releaseCheckSummary(stampOnly([shipped(1, '0.12.0')]))).toContain('but 1 shipped ticket has not moved.')
    })

    it('names the one older version every ticket gets', () => {
      const older = stampOnly([shipped(1, '0.12.0'), shipped(2, '0.12.0')])
      expect(releaseStepDetail('move-tickets', older)).toBe('2 tickets, stamped 0.12.0')
    })

    it('leaves shipped tickets out of the count when the tag moves', () => {
      const tickets = [ticket(1), ticket(2), shipped(3, '0.12.0'), shipped(4, '0.11.0', { hasOpenQuestions: true })]
      const moving = check({ position: 'resume', movesTag: true, stepsAlreadyDone: ['preflight'], tickets })
      expect(releaseCheckSummary(moving)).toMatch(
        /builds from there\. 2 of 4 tickets ship\. 2 already shipped in earlier versions and only move to Done\.$/
      )
    })

    it('leaves shipped tickets out of a built batch', () => {
      expect(releaseCheckSummary(resume([ticket(1, { hasOpenQuestions: true }), shipped(2, '0.12.0')]))).toBe(
        'v0.13.0 is built but not published. Continues at step 4 with the 1 ticket already in it. 1 has open questions and still ships. 1 already shipped in an earlier version and only moves to Done. Anything merged later waits for the next version.'
      )
      expect(releaseCheckSummary(resume([shipped(2, '0.12.0')]))).toContain('Continues at step 4. 1 already shipped')
    })

    it('does not claim that nothing moved when the move step fails', () => {
      const tickets = [shipped(1, '0.13.0'), shipped(2, '0.12.0')]
      const stopped = run({ status: 'failed', reached: 'published', tickets })
      expect(releaseRunSummary(stopped, 'In Dev Env')).toBe('v0.13.0 is published. Some tickets may not have moved.')
    })

    it('keeps its wording when every ticket shipped in the run version', () => {
      const single = stampOnly([shipped(1, '0.13.0')])
      expect(releaseCheckSummary(single)).toBe(
        'v0.13.0 is published, but its tickets have not moved. Continues at step 5 with the 1 ticket already in it.'
      )
      expect(releaseStepDetail('move-tickets', single)).toBe('1 ticket, stamped 0.13.0')
      const stopped = run({ status: 'failed', reached: 'published', tickets: single.tickets })
      expect(releaseRunSummary(stopped, 'In Dev Env')).toBe('v0.13.0 is published. No tickets moved.')
    })

    it('is the same release only while each ticket keeps its version', () => {
      expect(isSameRelease(run({ tickets: [ticket(1)] }), check({ tickets: [shipped(1, '0.13.0')] }))).toBe(true)
      expect(isSameRelease(run({ tickets: [ticket(1)] }), check({ tickets: [shipped(1, '0.12.0')] }))).toBe(false)
    })
  })

  it('counts several open questions and tickets that stay', () => {
    const withQuestions = [ticket(1, { hasOpenQuestions: true }), ticket(2, { hasOpenQuestions: true })]
    const staying = [ticket(3, { ready: false }), ticket(4, { ready: false })]
    const tickets = [...withQuestions, ...staying]
    expect(releaseCheckSummary(check({ tickets }))).toBe('2 of 4 tickets ship. 2 have open questions and still ship.')
    expect(releaseRunSummary(run({ status: 'released', tickets }), 'In Dev Env')).toBe('2 tickets moved to Done. 2 stay in In Dev Env.')
    expect(releaseRunSummary(run({ status: 'released', tickets: withQuestions }), 'In Dev Env')).toBe('2 tickets moved to Done.')
  })

  it('offers no release when a person has to look first', () => {
    const stuck = check({ position: 'needs-person' })
    expect(releaseCheckTitle(stuck)).toBe("v0.13.0 can't be resumed")
    expect(releaseCheckSummary(stuck)).toBe('Nothing was changed.')
  })

  it('titles and sums up a run by its status', () => {
    expect(releaseCheckTitle(check())).toBe('Release v0.13.0')
    expect(releaseRunTitle(run())).toBe('Releasing v0.13.0')
    expect(releaseRunTitle(run({ status: 'released' }))).toBe('v0.13.0 is released')
    expect(releaseRunSummary(run(), 'In Dev Env')).toBe(
      'Step 3 of 6. Keeps running if you close this. Quitting the app stops it.'
    )
  })

  it.each([
    ['nothing', true, 'Run again to start from step 1.'],
    ['tagged', true, "Run again to resume from this step. The version won't be bumped twice."],
    ['moved', false, 'Look at v0.13.0 on GitHub to confirm it. Check again looks for the next release.']
  ] as const)('says how a run that reached %s goes on', (reached, canRun, hint) => {
    const stopped = run({ status: 'failed', reached })
    expect(canRunAgain(stopped)).toBe(canRun)
    expect(runAgainHint(stopped)).toBe(hint)
  })

  it('formats elapsed time', () => {
    expect(formatElapsed(6_400)).toBe('0:06')
    expect(formatElapsed(588_000)).toBe('9:48')
  })

  it('treats a changed batch, version or tag move as another release', () => {
    expect(isSameRelease(run(), check())).toBe(true)
    expect(isSameRelease(run(), check({ version: '0.14.0' }))).toBe(false)
    expect(isSameRelease(run(), check({ movesTag: true }))).toBe(false)
    expect(isSameRelease(run(), check({ tickets: [ticket(1)] }))).toBe(false)
  })
})
