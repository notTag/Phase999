import { randomUUID } from 'node:crypto'
import { readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { StateRepository } from '../../electron/storage/stateRepository.ts'
import {
  createDefaultBoard,
  laneIdFromName,
  NO_WORKFLOW_LANE_ID,
  NO_WORKFLOW_LANE_NAME,
  UNASSIGNED_LANE_ID,
  UNASSIGNED_LANE_NAME
} from '../../src/shared/board.ts'
import { PULL_REQUEST_STATES } from '../../src/shared/github.ts'
import { AGENT_RUN_STATUSES, isWebUrl } from '../../src/shared/tickets.ts'
import { assertNotLiveUserData } from './isolated-app.mjs'
import { DATABASE_FILE_NAME } from './live-data.mjs'

export const HARMLESS_PROMPT = 'Test lane. Reply OK and stop. Do not read, change or run anything.'

const RUN_MODES = ['headless', 'terminal']
const APP_START_ALLOWANCE_MS = 60_000

const refuse = (fieldPath, problem) => {
  throw new Error(`${fieldPath} ${problem}`)
}

const text = (value, fieldPath) => (typeof value === 'string' ? value : refuse(fieldPath, 'must be text.'))

const filledText = (value, fieldPath) => text(value, fieldPath).trim() || refuse(fieldPath, 'must not be blank.')

const boolean = (value, fieldPath) => (typeof value === 'boolean' ? value : refuse(fieldPath, 'must be true or false.'))

const webUrl = (value, fieldPath) => (isWebUrl(text(value, fieldPath)) ? value : refuse(fieldPath, 'must be an http(s) URL.'))

const isoDate = (value, fieldPath) => {
  const timestamp = Date.parse(text(value, fieldPath))
  return Number.isNaN(timestamp) ? refuse(fieldPath, 'must be a date.') : new Date(timestamp).toISOString()
}

const oneOf = (choices) => (value, fieldPath) =>
  choices.includes(value) ? value : refuse(fieldPath, `must be one of ${choices.join(', ')}.`)

const listOf = (checkEntry) => (value, fieldPath) => {
  if (!Array.isArray(value)) refuse(fieldPath, 'must be a list.')
  return value.map((entry, index) => checkEntry(entry, `${fieldPath}[${index}]`))
}

const required = (checkField) => Object.assign((value, fieldPath) => checkField(value, fieldPath), { isRequired: true })

const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

const objectOf = (fieldChecks) => (value, objectPath) => {
  if (!isPlainObject(value)) refuse(objectPath || 'The seed', 'must be an object.')
  const pathOf = (field) => (objectPath ? `${objectPath}.${field}` : field)
  const allowedFields = Object.keys(fieldChecks)
  const unknownField = Object.keys(value).find((field) => !allowedFields.includes(field))
  if (unknownField !== undefined) refuse(pathOf(unknownField), `is not a seed field. Allowed: ${allowedFields.join(', ')}.`)
  const missingField = allowedFields.find((field) => fieldChecks[field].isRequired && value[field] === undefined)
  if (missingField) refuse(pathOf(missingField), 'is required.')
  const checkedFields = Object.keys(value).map((field) => [field, fieldChecks[field](value[field], pathOf(field))])
  return Object.fromEntries(checkedFields)
}

const checkedChecklistItem = objectOf({ text: required(filledText), done: boolean })

const checklistItem = (value, fieldPath) => {
  const item = typeof value === 'string' ? { text: value } : value
  return { done: false, ...checkedChecklistItem(item, fieldPath) }
}

const checkSeed = objectOf({
  lanes: listOf(objectOf({ name: required(filledText), prompt: text, fullAuto: boolean })),
  tickets: listOf(
    objectOf({
      title: required(filledText),
      lane: filledText,
      pullRequest: objectOf({ url: required(webUrl), state: oneOf(PULL_REQUEST_STATES) }),
      checklist: listOf(checklistItem),
      fullAuto: boolean,
      agentRun: objectOf({
        status: required(oneOf(AGENT_RUN_STATUSES)),
        mode: oneOf(RUN_MODES),
        output: text,
        agentId: filledText,
        sessionId: filledText,
        startedAt: isoDate,
        terminalId: filledText,
        tabTitle: filledText
      })
    })
  )
})

const isSameName = (first, second) => first.toLowerCase() === second.toLowerCase()

const BUILT_IN_LANES = [
  { id: NO_WORKFLOW_LANE_ID, name: NO_WORKFLOW_LANE_NAME },
  { id: UNASSIGNED_LANE_ID, name: UNASSIGNED_LANE_NAME }
]

const seededLane = ({ name, prompt = '', fullAuto = false }, index, seedLanes) => {
  const namePath = `lanes[${index}].name`
  const id = laneIdFromName(name)
  if (!/[a-z0-9]/.test(id)) refuse(namePath, `"${name}" needs a letter a-z or a digit.`)
  const builtInLane = BUILT_IN_LANES.find((lane) => id === lane.id || isSameName(name, lane.name))
  if (builtInLane) refuse(namePath, `"${name}" is the built-in ${builtInLane.name} lane.`)
  const earlierLane = seedLanes.slice(0, index).find((lane) => laneIdFromName(lane.name) === id)
  if (earlierLane) refuse(namePath, `"${name}" gives the same lane id as "${earlierLane.name}": ${id}.`)
  return { id, name, agentPrompt: prompt.trim() ? prompt : HARMLESS_PROMPT, agentFilePath: '', fullAuto }
}

const defaultLanes = () => createDefaultBoard().lanes.map((lane) => ({ ...lane, agentPrompt: HARMLESS_PROMPT }))

const laneIdOf = (laneReference, lanes, fieldPath) => {
  const knownLanes = [...BUILT_IN_LANES, ...lanes]
  const laneWithId = knownLanes.find(({ id }) => id === laneReference)
  const lane = laneWithId ?? knownLanes.find(({ name }) => isSameName(name, laneReference))
  const knownNames = knownLanes.map(({ name }) => name).join(', ')
  return lane?.id ?? refuse(fieldPath, `names an unknown lane "${laneReference}". Lanes: ${knownNames}.`)
}

const boardFrom = (seedContent) => {
  const { lanes: seedLanes, tickets: seedTickets } = checkSeed(seedContent, '')
  if (!seedLanes && !seedTickets) throw new Error('The seed needs lanes or tickets.')
  if (seedLanes?.length === 0) refuse('lanes', 'must not be empty.')
  const lanes = seedLanes?.map(seededLane) ?? defaultLanes()
  const tickets = (seedTickets ?? []).map(({ lane = UNASSIGNED_LANE_ID, ...ticket }, index) => ({
    ...ticket,
    laneId: laneIdOf(lane, lanes, `tickets[${index}].lane`)
  }))
  return { lanes, tickets }
}

export const readSeed = (seedPath) => {
  const absolutePath = path.resolve(seedPath)
  try {
    const seedContent = JSON.parse(readFileSync(absolutePath, 'utf8'))
    return boardFrom(seedContent)
  } catch (error) {
    throw new Error(`Seed file ${absolutePath}: ${error.message}`)
  }
}

const seededRun = ({ status, startedAt, ...runFields }, laneId, seededAt) => {
  const isRunning = status === 'running'
  const startAfterAppLaunch = new Date(seededAt.getTime() + APP_START_ALLOWANCE_MS)
  const defaultStart = isRunning ? startAfterAppLaunch : seededAt
  const runStart = startedAt ?? defaultStart.toISOString()
  const isFinished = ['succeeded', 'failed', 'blocked'].includes(status)
  return {
    mode: 'headless',
    output: '',
    ...runFields,
    status,
    laneId,
    startedAt: runStart,
    at: isRunning ? runStart : seededAt.toISOString(),
    ...(isFinished && { succeeded: status === 'succeeded' })
  }
}

const ticketRecord = ({ title, laneId, pullRequest, checklist, fullAuto = false, agentRun }, seededAt) => {
  const createdAt = seededAt.toISOString()
  const pullRequestState = pullRequest && (pullRequest.state ?? 'open')
  return {
    id: randomUUID(),
    laneId,
    title,
    description: '',
    createdAt,
    checklist,
    fullAuto,
    pullRequestUrl: pullRequest?.url,
    pullRequestState,
    pullRequestMergedAt: pullRequestState === 'merged' ? createdAt : undefined,
    agentRun: agentRun && seededRun(agentRun, laneId, seededAt)
  }
}

const testBoardProject = (projectPath) => ({
  path: projectPath,
  name: path.basename(projectPath),
  status: 'active',
  priority: 'none',
  notes: '',
  source: 'first-party',
  hasGit: true,
  hasPackageJson: true,
  hasReadme: true,
  lastScannedAt: new Date().toISOString()
})

const assertIsolatedCopy = (userData) => {
  assertNotLiveUserData(userData)
  assertNotLiveUserData(realpathSync.native(userData))
}

const withRepository = (userData, work) => {
  assertIsolatedCopy(userData)
  const repository = new StateRepository(userData)
  try {
    work(repository)
  } finally {
    repository.close()
  }
}

export const seedTestBoard = ({ userData, projectPath, seed }) =>
  withRepository(userData, (repository) => {
    const seededAt = new Date()
    repository.upsertProject(testBoardProject(projectPath))
    for (const lane of seed.lanes) repository.createSwimLane(projectPath, lane)
    for (const ticket of seed.tickets) repository.createTicket(projectPath, ticketRecord(ticket, seededAt))
  })

const saveUnsavedBoards = (repository, testBoardPath) => {
  const savedState = repository.peekState()
  const isTestBoardSaved = savedState.snapshot.projects.some((project) => project.path === testBoardPath)
  if (!isTestBoardSaved) repository.upsertProject(testBoardProject(testBoardPath))
  const { snapshot, boards = {} } = repository.peekState()
  const unsavedProjects = snapshot.projects.filter((project) => !boards[project.path])
  for (const project of unsavedProjects) {
    for (const lane of createDefaultBoard().lanes) repository.createSwimLane(project.path, lane)
  }
}

const TURN_OFF_RUNNERS_SQL = `
  INSERT INTO swim_lanes (project_path, id, name, agent_prompt, agent_file_path, position, is_unassigned)
  SELECT path, '${UNASSIGNED_LANE_ID}', '${UNASSIGNED_LANE_NAME}', '', '', -1, 1 FROM projects
  WHERE path NOT IN (SELECT project_path FROM swim_lanes WHERE id = '${UNASSIGNED_LANE_ID}');

  UPDATE workflows SET lanes_json = json_insert(lanes_json, '$[#]', json_object(
    'id', '${UNASSIGNED_LANE_ID}', 'project_path', project_path, 'name', '${UNASSIGNED_LANE_NAME}',
    'agent_prompt', '', 'agent_file_path', '', 'position', -1, 'is_unassigned', 1))
  WHERE NOT EXISTS (SELECT 1 FROM json_each(lanes_json) WHERE value ->> '$.id' = '${UNASSIGNED_LANE_ID}');

  UPDATE swim_lanes SET agent_runner = 'none', orchestrator_runner = 'none';

  UPDATE workflows SET lanes_json = (
    SELECT json_group_array(json(lane)) FROM (
      SELECT json_set(value, '$.agent_runner', 'none', '$.orchestrator_runner', 'none') AS lane
      FROM json_each(workflows.lanes_json) ORDER BY key));

  UPDATE tickets SET start_request_json = NULL WHERE start_request_json IS NOT NULL;
`

const LANES_THAT_RUN_SQL = `
  SELECT count(*) AS count FROM (
    SELECT agent_runner, orchestrator_runner FROM swim_lanes
    UNION ALL
    SELECT value ->> '$.agent_runner', value ->> '$.orchestrator_runner' FROM workflows, json_each(lanes_json))
  WHERE agent_runner IS NOT 'none' OR orchestrator_runner IS NOT 'none'
`

const turnOffRunners = (databasePath) => {
  const database = new DatabaseSync(databasePath)
  try {
    database.exec('BEGIN IMMEDIATE')
    database.exec(TURN_OFF_RUNNERS_SQL)
    const { count } = database.prepare(LANES_THAT_RUN_SQL).get()
    if (count > 0) throw new Error(`--no-agents left ${count} lanes that can still start an agent.`)
    database.exec('COMMIT')
  } finally {
    database.close()
  }
}

export const turnOffAgents = ({ userData, projectPath }) => {
  withRepository(userData, (repository) => saveUnsavedBoards(repository, projectPath))
  turnOffRunners(path.join(userData, DATABASE_FILE_NAME))
}
