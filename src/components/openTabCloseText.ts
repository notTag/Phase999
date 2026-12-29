import type { OpenSession, SessionOwner } from '@/shared/openSessions'

export interface CloseQuestion {
  action: string
  question: string
  detail: string
}

const ticketRunnerName = (owner: SessionOwner) => (owner.kind === 'ticket' && owner.runsScript ? 'script' : 'agent')

const agentName = ({ owner }: OpenSession): string => {
  if (owner.kind === 'ticket') return `${ticketRunnerName(owner)} on #${owner.ticketNumber}`
  return owner.kind === 'lead' ? 'Lead orchestrator' : `${owner.laneName} orchestrator`
}

export const closeButtonLabel = (session: OpenSession, isClosing: boolean, isAgentEnded: boolean): string => {
  const closeVerb = isClosing ? 'Closing' : 'Close'
  const endVerb = isClosing ? 'Ending' : 'End'
  const target = isAgentEnded ? `tab of the ${agentName(session)}` : agentName(session)
  return `${session.tab ? closeVerb : endVerb} ${target}`
}

const closeDetail = ({ owner, tab }: OpenSession, isResumable: boolean): string => {
  const closesTab = tab ? ' and closes its tab' : ''
  if (owner.kind === 'ticket' && owner.runsScript) {
    return `Ends this ticket's script${closesTab}. The run is saved as interrupted; Run starts it again.`
  }
  if (owner.kind === 'ticket') {
    const resumeNote = isResumable ? 'Resume stays available' : "it can't be resumed"
    return `Ends this ticket's agent session${closesTab}. The run is saved as interrupted; ${resumeNote}.`
  }
  if (owner.kind === 'lead') return `Ends the Lead${closesTab}. Lane orchestrators and ticket agents keep running.`
  return `Ends the orchestrator${closesTab}. Its ticket agents keep running with nothing watching them.`
}

export const closeQuestion = (
  session: OpenSession,
  isRunOver: boolean,
  isResumable: boolean,
  projectName: string | undefined,
  machineLabel: string | undefined
): CloseQuestion => {
  const place = [projectName && ` in ${projectName}`, machineLabel && ` on ${machineLabel}`].filter(Boolean).join('')
  if (isRunOver && session.tab) {
    return {
      action: 'Close tab',
      question: `Close the tab of the ${agentName(session)}${place}?`,
      detail: `This ${ticketRunnerName(session.owner)}'s run is over. Its recorded result doesn't change.`
    }
  }
  const verb = session.tab ? 'Close' : 'End'
  return {
    action: `${verb} ${session.owner.kind === 'ticket' ? ticketRunnerName(session.owner) : 'orchestrator'}`,
    question: `${verb} the ${agentName(session)}${place}?`,
    detail: closeDetail(session, isResumable)
  }
}
