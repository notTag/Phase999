import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

import { StateRepository } from '../../electron/storage/stateRepository.ts'
import { attachmentsRootOf, resolveAttachmentPath } from '../../electron/ticketImages.ts'
import {
  effectiveNextLaneId,
  NO_WORKFLOW_LANE_ID,
  NO_WORKFLOW_LANE_NAME,
  UNASSIGNED_LANE_ID,
  UNASSIGNED_LANE_NAME
} from '../../src/shared/board.ts'
import { PULL_REQUEST_STATES } from '../../src/shared/github.ts'
import { conditionalNextLaneRules } from '../../src/shared/moveRules.ts'
import { QUESTION_ASKERS } from '../../src/shared/questions.ts'
import { isStoryPoints, isWebUrl, parseLabels, STORY_POINTS } from '../../src/shared/tickets.ts'
import {
  appDataFolder,
  appVariable,
  DATABASE_FILE_NAME,
  existingDatabase,
  LEGACY_DATABASE_FILE_NAME,
  LIVE_DB
} from './live-data.mjs'
import { mainCheckoutPath } from './project-path.mjs'

export const USAGE = `Usage: pt <command> [--project <path>] [--user-data <dir>]
  ticket get <n> [--fields a,b]
  lanes list
  ticket move <n> --to <lane> [--from <lane>]
  ticket update <n> [--description-file f | --append-description-file f] [--branch b] [--worktree p]
                    [--labels a,b] [--images-file f] [--next-lane <lane>] [--to <lane> [--from <lane>]]
                    [--waits-for 1,2] [--hold-lane <lane>] [--story-points ${STORY_POINTS.join('|')}]
                    [--request-start <lane>]
  ticket pr <n> --url <url> [--state ${PULL_REQUEST_STATES.join('|')}]
  ticket agent-run <n> [--path a.b]
  ticket create --title <t> [--lane <lane>] [--description-file f] [--labels a,b] [--waits-for 1,2] [--hold-lane <lane>]
  question ask --asker ${QUESTION_ASKERS.join('|')} --text-file f [--recommendation-file f]
               [--ticket <n>] [--lane <lane>] [--session <id>] [--outlives-lane true]
  question get <id>
  question confirm <id>
  question withdraw <id>
A lane is an id or a name. An empty string clears --branch, --worktree, --labels, --next-lane, --story-points, --waits-for, --hold-lane and --request-start.
--waits-for holds the ticket's agent from the hold lane on (in-development unless set) until those tickets are finished.
--request-start asks the app to start the ticket's agent, naming the lane you expect the ticket to be in.
question ask stores a question for the user and prints it with its id. Without --lane it gets the ticket's lane.
Leaving that lane ends an open question, unless it was asked with --outlives-lane true.
question confirm says you got the answer. It and question withdraw print whether they changed anything.`

const GLOBAL_OPTIONS = ['project', 'user-data']

const required = (value, optionName) => {
  if (!value?.trim()) throw new Error(`Missing ${optionName}.`)
  return value.trim()
}

const parseTicketNumber = (token = '') => {
  const digits = token.replace(/^#/, '')
  const number = Number(digits)
  const isTicketNumber = /^[1-9]\d*$/.test(digits) && Number.isSafeInteger(number)
  if (!isTicketNumber) throw new Error(`Not a ticket number: "${token}"`)
  return number
}

const readTextFile = (filePath) => {
  const absolutePath = resolve(filePath)
  if (!existsSync(absolutePath)) throw new Error(`No file at ${absolutePath}`)
  return readFileSync(absolutePath, 'utf8')
}

const readImagePaths = (filePath, attachmentsRoot) => {
  const fileText = readTextFile(filePath)
  let imagePaths
  try {
    imagePaths = JSON.parse(fileText)
  } catch {
    throw new Error(`${filePath} is not valid JSON.`)
  }
  const isAbsolutePath = (entry) => typeof entry === 'string' && isAbsolute(entry)
  const isPathList = Array.isArray(imagePaths) && imagePaths.every(isAbsolutePath)
  if (!isPathList) throw new Error(`${filePath} must hold a JSON array of absolute paths.`)
  const missingPath = imagePaths.find((imagePath) => !existsSync(imagePath))
  if (missingPath) throw new Error(`No image at ${missingPath}`)
  const outsidePath = imagePaths.find((imagePath) => !resolveAttachmentPath(attachmentsRoot, imagePath))
  if (outsidePath) throw new Error(`The app only shows images inside ${attachmentsRoot}, not ${outsidePath}`)
  return imagePaths
}

const BUILT_IN_LANES = [
  { id: NO_WORKFLOW_LANE_ID, name: NO_WORKFLOW_LANE_NAME, position: -2 },
  { id: UNASSIGNED_LANE_ID, name: UNASSIGNED_LANE_NAME, position: -1 }
]

const lanesWithBuiltIn = (positionedLanes) => {
  const lanes = positionedLanes.map(({ lane, position }) => ({ id: lane.id, name: lane.name, position }))
  const unsavedLanes = BUILT_IN_LANES.filter(({ id }) => !lanes.some((lane) => lane.id === id))
  return [...unsavedLanes, ...lanes]
}

const resolveLaneId = (lanes, laneReference) => {
  const laneWithId = lanes.find((lane) => lane.id === laneReference)
  if (laneWithId) return laneWithId.id
  const wantedName = laneReference.trim().toLowerCase()
  const lanesWithName = lanes.filter((lane) => lane.name.trim().toLowerCase() === wantedName)
  if (lanesWithName.length === 1) return lanesWithName[0].id
  const problem = lanesWithName.length > 1 ? 'Ambiguous' : 'Unknown'
  const laneList = lanes.map(({ id, name }) => `${id} (${name})`).join(', ')
  throw new Error(`${problem} lane "${laneReference}". Lanes: ${laneList}`)
}

const openBoard = (repository, projectPath, attachmentsRoot) => {
  repository.readProject(projectPath)
  const positionedLanes = repository.lanesOf(projectPath)
  const lanes = lanesWithBuiltIn(positionedLanes)
  const laneById = new Map(positionedLanes.map(({ lane }) => [lane.id, lane]))
  const laneIdOf = (laneReference) => resolveLaneId(lanes, laneReference)
  const laneNameOf = (laneId) => lanes.find((lane) => lane.id === laneId)?.name ?? null

  const findTicket = (numberToken) => {
    const number = parseTicketNumber(numberToken)
    const ticket = repository.ticketNumbered(projectPath, number)
    if (!ticket) throw new Error(`No ticket #${number} in project ${projectPath}`)
    return ticket
  }

  const summaryOf = (ticket) => {
    const nextLaneId = effectiveNextLaneId(ticket, laneById.get(ticket.laneId)) ?? null
    return {
      number: ticket.number,
      id: ticket.id,
      title: ticket.title,
      laneId: ticket.laneId,
      laneName: laneNameOf(ticket.laneId),
      nextLaneId,
      nextLaneName: laneNameOf(nextLaneId),
      branchName: ticket.branchName ?? null,
      worktreePath: ticket.worktreePath ?? null,
      pullRequestUrl: ticket.pullRequestUrl ?? null,
      pullRequestState: ticket.pullRequestState ?? null,
      fullAuto: ticket.fullAuto,
      updatedAt: ticket.updatedAt ?? null,
      startRequest: ticket.startRequest ?? null,
      startRefusal: ticket.startRefusal ?? null
    }
  }

  const moveTicket = (ticket, { to, from }, patch) => {
    const toLaneId = laneIdOf(required(to, '--to <lane>'))
    const isCurrentLane = from === ticket.laneId
    const expectedLaneId = from === undefined || isCurrentLane ? from : laneIdOf(from)
    const moved = repository.moveTicket(ticket.id, { toLaneId, fromLaneId: expectedLaneId, patch })
    return { ...summaryOf(moved.ticket), from: moved.fromLaneId, to: toLaneId }
  }

  const hasSavedLanes = positionedLanes.length > 0
  return { repository, projectPath, attachmentsRoot, lanes, hasSavedLanes, laneIdOf, findTicket, summaryOf, moveTicket }
}

const getTicket = (board, { fields }, numberToken) => {
  const ticket = board.findTicket(numberToken)
  if (fields === undefined) return board.summaryOf(ticket)
  const validNames = Object.keys(ticket)
  const requestedNames = parseLabels(required(fields, '--fields <a,b>'))
  const unknownNames = requestedNames.filter((name) => !validNames.includes(name))
  if (unknownNames.length > 0) {
    throw new Error(`Unknown field ${unknownNames.join(', ')}. Valid fields: ${validNames.join(', ')}`)
  }
  return Object.fromEntries(requestedNames.map((name) => [name, ticket[name] ?? null]))
}

const appendedDescription = (currentDescription, addedText) =>
  currentDescription.trim() ? `${currentDescription.trimEnd()}\n\n${addedText}` : addedText

const labelsOrNull = (labelsText) => {
  const labels = parseLabels(labelsText)
  return labels.length > 0 ? labels : null
}

const awaitedNumbersOrNull = (board, numbersText) => {
  const tokens = parseLabels(numbersText)
  const numbers = tokens.map((token) => board.findTicket(token).number)
  return numbers.length > 0 ? [...new Set(numbers)] : null
}

const waitPatchOf = (board, options) => {
  const patch = {}
  if (options['waits-for'] !== undefined) patch.waitsFor = awaitedNumbersOrNull(board, options['waits-for'])
  if (options['hold-lane'] !== undefined) {
    patch.holdLaneId = options['hold-lane'] ? board.laneIdOf(options['hold-lane']) : null
  }
  return patch
}

const storyPointsOrNull = (pointsText) => {
  const trimmedText = pointsText.trim()
  if (!trimmedText) return null
  const points = Number(trimmedText)
  if (!isStoryPoints(points)) throw new Error(`storyPoints must be one of ${STORY_POINTS.join(', ')}`)
  return points
}

const fieldPatchOf = (board, options) => {
  const patch = {}
  if (options['description-file'] !== undefined) patch.description = readTextFile(options['description-file'])
  if (options.branch !== undefined) patch.branchName = options.branch.trim() || null
  if (options.worktree !== undefined) patch.worktreePath = options.worktree.trim() || null
  if (options.labels !== undefined) patch.labels = labelsOrNull(options.labels)
  if (options['images-file'] !== undefined) patch.images = readImagePaths(options['images-file'], board.attachmentsRoot)
  if (options['story-points'] !== undefined) patch.storyPoints = storyPointsOrNull(options['story-points'])
  if (options['next-lane'] !== undefined) {
    patch.moveToLaneId = options['next-lane'] ? board.laneIdOf(options['next-lane']) : null
  }
  if (options['request-start'] !== undefined) {
    patch.startRequest = options['request-start']
      ? { id: randomUUID(), laneId: board.laneIdOf(options['request-start']) }
      : null
  }
  Object.assign(patch, waitPatchOf(board, options))
  return patch
}

const updateTicket = (board, options, numberToken) => {
  const appendFile = options['append-description-file']
  if (options['description-file'] !== undefined && appendFile !== undefined) {
    throw new Error('Pass --description-file or --append-description-file, not both.')
  }
  if (options['next-lane'] !== undefined && options.to !== undefined) {
    throw new Error('--next-lane cannot be combined with --to: the move clears it.')
  }
  if (options.from !== undefined && options.to === undefined) throw new Error('--from needs --to.')

  const ticket = board.findTicket(numberToken)
  const fieldPatch = fieldPatchOf(board, options)
  const addedText = appendFile === undefined ? undefined : readTextFile(appendFile)
  const patchFromCurrent = (current) => {
    const patch = { ...fieldPatch }
    if (addedText !== undefined) patch.description = appendedDescription(current.description, addedText)
    if (options['next-lane'] !== undefined) patch.nextLaneRules = conditionalNextLaneRules(current)
    return patch
  }

  if (options.to !== undefined) return board.moveTicket(ticket, options, patchFromCurrent)
  const hasFieldEdits = Object.keys(fieldPatch).length > 0 || addedText !== undefined
  if (!hasFieldEdits) throw new Error('Nothing to update.')
  const updated = board.repository.updateTicket(ticket.id, patchFromCurrent)
  return board.summaryOf(updated)
}

const setPullRequest = (board, options, numberToken) => {
  const url = required(options.url, '--url <url>')
  if (!isWebUrl(url)) throw new Error(`Not an http(s) URL: "${url}"`)
  const { state } = options
  if (state !== undefined && !PULL_REQUEST_STATES.includes(state)) {
    throw new Error(`Unknown state "${state}". Valid states: ${PULL_REQUEST_STATES.join(', ')}`)
  }
  const ticket = board.findTicket(numberToken)
  const updated = board.repository.updateTicket(ticket.id, (current) => {
    const isSamePullRequest = current.pullRequestUrl === url
    const knownState = isSamePullRequest ? current.pullRequestState : null
    const pullRequestState = state ?? knownState
    const knownMergedAt = isSamePullRequest ? current.pullRequestMergedAt : null
    const mergedAt = knownMergedAt ?? new Date().toISOString()
    const pullRequestMergedAt = pullRequestState === 'merged' ? mergedAt : null
    return { pullRequestUrl: url, pullRequestState, pullRequestMergedAt }
  })
  return board.summaryOf(updated)
}

const valueAtPath = (root, dottedPath) =>
  dottedPath.split('.').reduce((value, key) => {
    const isContainer = typeof value === 'object' && value !== null
    if (isContainer && Object.hasOwn(value, key)) return value[key]
    const availableKeys = isContainer ? Object.keys(value).join(', ') : 'none'
    throw new Error(`No "${key}" at --path ${dottedPath}. Keys there: ${availableKeys}`)
  }, root)

const getAgentRun = (board, options, numberToken) => {
  const ticket = board.findTicket(numberToken)
  if (!ticket.agentRun) throw new Error(`Ticket #${ticket.number} has no agent run.`)
  if (options.path === undefined) return ticket.agentRun
  return valueAtPath(ticket.agentRun, required(options.path, '--path <a.b>'))
}

const createTicket = (board, options) => {
  if (!board.hasSavedLanes) {
    throw new Error(`Project ${board.projectPath} has no saved lanes yet. Add its first ticket in the app.`)
  }
  const title = required(options.title, '--title <t>')
  const laneId = options.lane === undefined ? UNASSIGNED_LANE_ID : board.laneIdOf(options.lane)
  const descriptionFile = options['description-file']
  const description = descriptionFile === undefined ? '' : readTextFile(descriptionFile)
  const labels = labelsOrNull(options.labels ?? '') ?? undefined
  const createdAt = new Date().toISOString()
  const ticket = { id: randomUUID(), laneId, title, description, labels, createdAt, ...waitPatchOf(board, options) }
  const created = board.repository.createTicket(board.projectPath, ticket)
  return board.summaryOf(created)
}

const trueOrFalse = (value, optionName) => {
  if (value !== 'true' && value !== 'false') throw new Error(`${optionName} must be true or false.`)
  return value === 'true'
}

const askQuestion = (board, options) => {
  const asker = required(options.asker, '--asker <who>')
  const question = readTextFile(required(options['text-file'], '--text-file <f>'))
  const recommendationFile = options['recommendation-file']
  const recommendation = recommendationFile === undefined ? undefined : readTextFile(recommendationFile)
  const outlivesLane = trueOrFalse(options['outlives-lane'] ?? 'false', '--outlives-lane')
  const ticket = options.ticket === undefined ? undefined : board.findTicket(options.ticket)
  const lane = options.lane === undefined ? undefined : required(options.lane, '--lane <lane>')
  const isTicketLane = lane === ticket?.laneId
  const laneId = lane === undefined || isTicketLane ? lane : board.laneIdOf(lane)
  const sessionId = options.session?.trim() || undefined
  return board.repository.askQuestion({
    projectPath: board.projectPath,
    ticketId: ticket?.id,
    laneId,
    asker,
    sessionId,
    question,
    recommendation,
    outlivesLane
  })
}

const findQuestion = (board, idToken) => {
  const id = idToken?.trim()
  if (!id) throw new Error('Missing question id.')
  const question = board.repository.question(id)
  if (question?.projectPath !== board.projectPath) throw new Error(`Question ${id} does not exist.`)
  return question
}

const confirmAnswer = (board, _options, idToken) => board.repository.confirmAnswer(findQuestion(board, idToken).id)

const withdrawQuestion = (board, _options, idToken) => board.repository.withdrawQuestion(findQuestion(board, idToken).id)

const ASK_OPTIONS = ['asker', 'text-file', 'recommendation-file', 'ticket', 'lane', 'session', 'outlives-lane']

const UPDATE_OPTIONS = [
  'description-file',
  'append-description-file',
  'branch',
  'worktree',
  'labels',
  'images-file',
  'next-lane',
  'story-points',
  'waits-for',
  'hold-lane',
  'request-start',
  'to',
  'from'
]

const COMMANDS = {
  'lanes list': { options: [], run: (board) => board.lanes },
  'ticket get': { options: ['fields'], takesTarget: true, run: getTicket },
  'ticket move': {
    options: ['to', 'from'],
    takesTarget: true,
    run: (board, options, numberToken) => board.moveTicket(board.findTicket(numberToken), options)
  },
  'ticket update': { options: UPDATE_OPTIONS, takesTarget: true, run: updateTicket },
  'ticket pr': { options: ['url', 'state'], takesTarget: true, run: setPullRequest },
  'ticket agent-run': { options: ['path'], takesTarget: true, run: getAgentRun },
  'ticket create': { options: ['title', 'lane', 'description-file', 'labels', 'waits-for', 'hold-lane'], run: createTicket },
  'question ask': { options: ASK_OPTIONS, run: askQuestion },
  'question get': { options: [], takesTarget: true, run: (board, _options, idToken) => findQuestion(board, idToken) },
  'question confirm': { options: [], takesTarget: true, run: confirmAnswer },
  'question withdraw': { options: [], takesTarget: true, run: withdrawQuestion }
}

const parseCommand = ([group = '', action = '', ...rest]) => {
  const commandName = `${group} ${action}`.trim()
  if (!Object.hasOwn(COMMANDS, commandName)) {
    const commandNames = Object.keys(COMMANDS).join(', ')
    throw new Error(`Unknown command "${commandName}". Commands: ${commandNames}. See --help.`)
  }
  const command = COMMANDS[commandName]
  const optionNames = [...GLOBAL_OPTIONS, ...command.options]
  const optionSpecs = Object.fromEntries(optionNames.map((name) => [name, { type: 'string' }]))
  const { values, positionals } = parseArgs({ args: rest, allowPositionals: true, options: optionSpecs })
  const [unexpectedArgument] = positionals.slice(command.takesTarget ? 1 : 0)
  if (unexpectedArgument !== undefined) throw new Error(`Unexpected argument "${unexpectedArgument}".`)
  return { command, options: values, target: positionals[0] }
}

const folderOption = (value, optionName, defaultFolder) =>
  value === undefined ? defaultFolder() : resolve(required(value, optionName))

const runningAppFolder = () => {
  const isolatedFolder = appVariable(process.env, 'USER_DATA')
  return isolatedFolder ? resolve(isolatedFolder) : dirname(LIVE_DB)
}

const databaseFileNameIn = (userDataPath) => {
  const databasePath = join(userDataPath, DATABASE_FILE_NAME)
  const legacyDatabasePath = join(userDataPath, LEGACY_DATABASE_FILE_NAME)
  return basename(existingDatabase(databasePath, legacyDatabasePath))
}

export const userDataPathFrom = (commandArguments) => {
  const options = { 'user-data': { type: 'string' } }
  const { values } = parseArgs({ args: commandArguments, options, strict: false, allowPositionals: true })
  return folderOption(values['user-data'], '--user-data <dir>', appDataFolder)
}

export const runTicketCommand = (commandArguments) => {
  const { command, options, target } = parseCommand(commandArguments)
  const projectPath = folderOption(options.project, '--project <path>', mainCheckoutPath)
  const userDataPath = folderOption(options['user-data'], '--user-data <dir>', runningAppFolder)
  const databaseFileName = databaseFileNameIn(userDataPath)
  const repository = new StateRepository(userDataPath, undefined, { runsMigrations: false, databaseFileName })
  try {
    const board = openBoard(repository, projectPath, attachmentsRootOf(userDataPath))
    return command.run(board, options, target)
  } finally {
    repository.close()
  }
}
