import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach } from 'vitest'

import { createSeedState, UNASSIGNED_LANE_ID, type Phase999State } from '../../../src/shared/projectTypes.js'

const createdUserDataPaths: string[] = []

export const freshUserDataPath = () => {
  const userDataPath = mkdtempSync(path.join(tmpdir(), 'phase999-test-'))
  createdUserDataPaths.push(userDataPath)
  return userDataPath
}

afterEach(() => {
  for (const userDataPath of createdUserDataPaths.splice(0)) {
    rmSync(userDataPath, { recursive: true, force: true })
  }
})

export const stateWithBoard = (): Phase999State => {
  const seed = createSeedState()
  const projectPath = seed.snapshot.projects[0].path
  return {
    ...seed,
    scanDirectories: ['/Users/example/Projects'],
    hiddenPaths: ['/Users/example/Projects/secret'],
    thirdPartyPaths: [],
    boards: {
      [projectPath]: {
        lanes: [
          { id: 'idea', name: 'Idea', agentPrompt: 'Sketch it.', agentFilePath: '' },
          { id: 'prd', name: 'PRD', agentPrompt: '', agentFilePath: '/tmp/prd.md', orchestratorPrompt: 'Poll every 2 minutes.', orchestratorFilePath: 'docs/orch.md', currentAgentOrchestratorPrompt: 'Watch {{tickets}}', autoRunAgentId: 'codex', autoRunTerminalId: 'iterm2', autoRunWorktrees: false, fullAuto: true, autoRunModel: 'opus', orchestratorAgentId: 'codex', orchestratorModel: 'gpt-5-mini', orchestratorPollMinutes: 5, orchestratorPollActive: false }
        ],
        unassignedLane: {
          id: UNASSIGNED_LANE_ID,
          name: 'No status',
          agentPrompt: 'Triage this.',
          agentFilePath: ''
        },
        tickets: [
          {
            id: 'ticket-a',
            number: 1,
            laneId: 'idea',
            title: 'A',
            description: 'body',
            createdAt: '2026-01-01T00:00:00.000Z',
            labels: ['bug'],
            checklist: [{ text: 'step', done: true }],
            externalId: 'github:7',
            externalUrl: 'https://github.com/o/r/issues/7',
            branchName: 'feat/a',
            worktreePath: '/code/app-a',
            pullRequestUrl: 'https://github.com/o/r/pull/8',
            pullRequestState: 'merged',
            pullRequestMergedAt: '2026-01-04T00:00:00Z',
            fullAuto: true,
            externalLinks: ['https://figma.com/f', 'https://slack.com/t'],
            images: ['/data/attachments/t/a.png'],
            moveToLaneId: 'prd',
            version: '1.4.0-rc.1',
            agentId: 'codex',
            model: 'gpt-5'
          },
          {
            id: 'ticket-b',
            number: 2,
            laneId: UNASSIGNED_LANE_ID,
            title: 'B',
            description: '',
            createdAt: '2026-01-02T00:00:00.000Z',
            assigneeId: 'local',
            agentRun: { at: '2026-01-03T00:00:00.000Z', laneId: 'idea', output: 'done', succeeded: true }
          }
        ]
      }
    }
  }
}
