import { expect, it } from 'vitest'

import type { Row } from './rowMappers'
import { sharedLanesFingerprint, type PromptsByLaneId } from './stateRepository'

const FIXTURE_PATH = '../../server/testdata/fingerprints.json'

const TRICKY_TEXTS = {
  'html characters': '<b>&amp;</b> a > b && c < d',
  'line separators': 'one\u2028two\u2029three',
  'escaped line separators': 'typed \\u2028 and \\\\u2029 \\\u2028',
  'quotes and backslashes': '"double" \'single\' \\ \\n C:\\path\\',
  'control characters': '\u0000\u0001\b\t\n\u000b\f\r\u001f\u007f\u0080',
  emoji: '🚀 naïve ✓ 👩‍💻',
  empty: ''
}

const laneRow = (id: string, position: number, text: string): Row => ({
  id,
  name: `Lane ${text}`,
  agent_prompt: text,
  agent_file_path: '',
  orchestrator_file_path: '',
  output_target: '',
  closes_ticket: 0,
  position,
  is_unassigned: 0,
  auto_run_agent_id: null,
  orchestrator_poll_minutes: 2,
  next_lane_rules_json: JSON.stringify([{ rule: text, laneId: 'dev' }])
})

const withAutoRunColumn = (row: Row): Row => ({ ...row, auto_run_json: null })

const withDefaultRunners = (row: Row): Row => ({ ...row, agent_runner: '', orchestrator_runner: '' })

const fingerprintCase = (name: string, lanes: Row[], prompts: PromptsByLaneId) => ({
  name,
  lanes,
  prompts,
  fingerprint: sharedLanesFingerprint(lanes, prompts)
})

const trickyCases = Object.entries(TRICKY_TEXTS).map(([name, text]) =>
  fingerprintCase(name, [laneRow('idea', 0, text)], { idea: { agent: text, orchestrator: `${text}${text}` } })
)

const severalLanes = [laneRow('idea', 0, 'first'), laneRow('in-dev', 1, 'second'), laneRow('0a-b', 2, 'third')]
const severalPrompts: PromptsByLaneId = {
  'in-dev': { agent: 'dev <agent>', orchestrator: '' },
  idea: { agent: '', orchestrator: 'idea & more' },
  '0a-b': { agent: 'a', orchestrator: 'b' }
}

const cases = [
  ...trickyCases,
  fingerprintCase('no lanes', [], {}),
  fingerprintCase('several lanes', severalLanes, severalPrompts),
  fingerprintCase('several lanes with auto_run_json', severalLanes.map(withAutoRunColumn), severalPrompts),
  fingerprintCase('auto_run_json in one lane only', [withAutoRunColumn(severalLanes[0]), severalLanes[1]], severalPrompts),
  fingerprintCase('a stored legacy default prompt column', [{ ...severalLanes[0], default_agent_orchestrator_prompt: 'kept' }], {}),
  fingerprintCase('lanes that still run agents', severalLanes.map(withDefaultRunners), severalPrompts),
  fingerprintCase('a lane that runs a script', [{ ...withDefaultRunners(severalLanes[0]), agent_runner: 'script' }], {})
]

it('#380: a lane published before scripts keeps its fingerprint, and a changed choice gets a new one', () => {
  const published = sharedLanesFingerprint(severalLanes, severalPrompts)
  const scriptLanes = severalLanes.map((lane) => ({ ...withDefaultRunners(lane), agent_runner: 'script' }))
  expect(sharedLanesFingerprint(severalLanes.map(withDefaultRunners), severalPrompts)).toBe(published)
  expect(sharedLanesFingerprint(scriptLanes, severalPrompts)).not.toBe(published)
})

it('#340: the fingerprints the Go server tests against match sharedLanesFingerprint (refresh with bun run test -u)', async () => {
  await expect(JSON.stringify(cases, null, 2) + '\n').toMatchFileSnapshot(FIXTURE_PATH)
})
