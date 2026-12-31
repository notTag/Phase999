import { describe, expect, it } from 'vitest'

import {
  laneLaunchPlan,
  NO_TICKETS_REASON,
  NOTHING_RUNS_REASON,
  scriptMachineRefusal,
  scriptPathRefusal,
  scriptSectionsOf
} from './laneRunner'
import { laneHasAgentWork, laneMayHaveAgentWork } from './moveRules'
import type { LaneRunner, SwimLane, Ticket } from './tickets'

const lane = (fields: Partial<SwimLane> = {}): SwimLane => ({ id: 'dev', name: 'In Dev', agentPrompt: '', agentFilePath: '', ...fields })
const runners: LaneRunner[] = ['agent', 'script', 'none']
const combinations = runners.flatMap((agentRunner) => runners.map((orchestratorRunner) => [agentRunner, orchestratorRunner] as const))

describe('#380 laneLaunchPlan', () => {
  it.each(combinations)('with tickets, Agent=%s and Orchestrator=%s start exactly what they say', (agentRunner, orchestratorRunner) => {
    const plan = laneLaunchPlan(lane({ agentRunner, orchestratorRunner }), 3)
    const startsNothing = agentRunner === 'none' && orchestratorRunner === 'none'
    expect(plan).toEqual({
      tickets: agentRunner,
      orchestrator: orchestratorRunner,
      ...(startsNothing && { blockedReason: NOTHING_RUNS_REASON })
    })
  })

  it.each(combinations)('without tickets, Agent=%s and Orchestrator=%s start only the orchestrator', (agentRunner, orchestratorRunner) => {
    const plan = laneLaunchPlan(lane({ agentRunner, orchestratorRunner }), 0)
    const noOrchestratorReason = agentRunner === 'none' ? NOTHING_RUNS_REASON : NO_TICKETS_REASON
    expect(plan).toEqual({
      tickets: 'none',
      orchestrator: orchestratorRunner,
      ...(orchestratorRunner === 'none' && { blockedReason: noOrchestratorReason })
    })
  })

  it('treats a lane without choices as Agent and Agent', () => {
    expect(laneLaunchPlan(lane(), 1)).toEqual({ tickets: 'agent', orchestrator: 'agent' })
    expect(scriptSectionsOf(laneLaunchPlan(lane(), 1))).toEqual([])
  })

  it('names the sections that run a script', () => {
    expect(scriptSectionsOf({ tickets: 'script', orchestrator: 'agent' })).toEqual(['agent'])
    expect(scriptSectionsOf({ tickets: 'agent', orchestrator: 'script' })).toEqual(['orchestrator'])
  })
})

describe('#380 agent work follows the choice', () => {
  it.each([
    ['agent', '', false],
    ['agent', 'Build it.', true],
    ['script', '', true],
    ['script', 'Build it.', true],
    ['none', '', false],
    ['none', 'Build it.', false]
  ] as const)('Agent=%s with the prompt %j has work: %s', (agentRunner, agentPrompt, hasWork) => {
    expect(laneHasAgentWork(lane({ agentRunner, agentPrompt }))).toBe(hasWork)
    expect(laneMayHaveAgentWork(lane({ agentRunner, agentPrompt }))).toBe(hasWork)
  })

  it('ignores a prompt file when nothing runs', () => {
    const parkedLane = lane({ agentRunner: 'none', agentFilePath: 'docs/dev.md' })
    expect(laneHasAgentWork(parkedLane, true)).toBe(false)
    expect(laneMayHaveAgentWork(parkedLane)).toBe(false)
  })
})

describe('#380 refused scripts', () => {
  it('names the lane and the section with no path', () => {
    expect(scriptPathRefusal(lane(), 'agent')).toBe('In Dev: no script path set for the ticket script.')
    expect(scriptPathRefusal(lane({ orchestratorScriptPath: ' ' }), 'orchestrator')).toBe('In Dev: no script path set for the orchestrator script.')
  })

  it.each(['bin/run.sh', '~run.sh', './run.sh'])('refuses the relative path %s', (agentScriptPath) => {
    expect(scriptPathRefusal(lane({ agentScriptPath }), 'agent')).toContain('must start with / or ~')
  })

  it.each(['/bin/run.sh', '~/bin/run.sh'])('accepts %s', (agentScriptPath) => {
    expect(scriptPathRefusal(lane({ agentScriptPath }), 'agent')).toBeUndefined()
  })

  const ticket = { id: 't', number: 42, laneId: 'dev', title: 'T', machine: 'studio' } as Ticket
  const machines = { machineOfTicket: () => 'studio', orchestratorMachine: 'studio', labelOf: (machineRef: string) => machineRef }

  it('refuses a script set to run on another machine', () => {
    const ticketPlan = { tickets: 'script', orchestrator: 'none' } as const
    const orchestratorPlan = { tickets: 'agent', orchestrator: 'script' } as const
    expect(scriptMachineRefusal(lane(), ticketPlan, [ticket], machines)).toMatch(
      /^In Dev: scripts run only on this Mac, and #42 is set to run on studio\./
    )
    expect(scriptMachineRefusal(lane(), orchestratorPlan, [ticket], machines)).toContain('the orchestrator is set to run on studio')
  })

  it.each([
    ['on the ticket', ticket, lane({ autoRunHost: 'studio' })],
    ['in lane settings', { ...ticket, machine: undefined }, lane({ autoRunHost: 'studio' })],
    ['in Settings → Auto Run', { ...ticket, machine: undefined }, lane()]
  ])('says to change the machine %s', (place, remoteTicket, scriptLane) => {
    const plan = { tickets: 'script', orchestrator: 'none' } as const
    expect(scriptMachineRefusal(scriptLane, plan, [remoteTicket], machines)).toContain(`Change its machine ${place}.`)
  })

  it('leaves remote agents alone', () => {
    const plan = { tickets: 'agent', orchestrator: 'agent' } as const
    expect(scriptMachineRefusal(lane(), plan, [ticket], machines)).toBeUndefined()
  })
})
