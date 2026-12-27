import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SOURCE_FILES = ['development-company.md', 'influencer-content-team.md']
const HERE = path.dirname(fileURLToPath(import.meta.url))

const usage = `Usage:
  node docs/persona-workflows/publish.mjs --port <cdp-port> --db <expected-db-path> --board <scratch-board-path>
  node docs/persona-workflows/publish.mjs --port <cdp-port> --db <expected-db-path> --verify <fresh-board-path>`

const valueAfter = (argv, flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined)

export const parseWorkflowSource = (markdown) => {
  const name = markdown.match(/^# (.+?) — persona workflow$/m)[1]
  const sections = markdown.split(/^## \d+\. /m).slice(1)
  const lanes = sections.map((section) => {
    const laneName = section.slice(0, section.indexOf('\n')).trim()
    const fencedPrompt = section.match(/```markdown\n([\s\S]*?)\n```/)
    return { name: laneName, agentPrompt: fencedPrompt ? fencedPrompt[1] : '' }
  })
  return { name, lanes }
}

const readSources = () =>
  SOURCE_FILES.map((fileName) => parseWorkflowSource(readFileSync(path.join(HERE, fileName), 'utf8')))

const rendererTarget = async (port) => {
  const response = await fetch(`http://127.0.0.1:${port}/json`)
  const targets = await response.json()
  const page = targets.find((target) => target.type === 'page')
  if (!page) throw new Error(`No renderer page on CDP port ${port}.`)
  return page.webSocketDebuggerUrl
}

const evaluateInRenderer = async (port, functionSource, argument) => {
  const socket = new WebSocket(await rendererTarget(port))
  await new Promise((resolve, reject) => {
    socket.onopen = resolve
    socket.onerror = reject
  })
  const expression = `(${functionSource})(${JSON.stringify(argument)})`
  const reply = new Promise((resolve) => {
    socket.onmessage = (event) => resolve(JSON.parse(event.data))
  })
  socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
  const { result } = await reply
  socket.close()
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text)
  return result.result.value
}

const databasePathOf = (port) => evaluateInRenderer(port, `() => window.phase999.getDatabasePath()`)

const assertExpectedDatabase = async (port, expectedDbPath) => {
  const actualDbPath = await databasePathOf(port)
  if (path.resolve(actualDbPath) !== path.resolve(expectedDbPath)) {
    throw new Error(`CDP port ${port} drives ${actualDbPath}, not ${expectedDbPath}. Aborting.`)
  }
}

const buildAndPublish = async ({ board, workflow }) => {
  const api = window.phase999
  const workflowNamed = async (name) => (await api.workflowSummaries(board)).find((summary) => summary.name === name)
  await api.ensureWorkflow(board)
  await api.createEmptyWorkflow(board, workflow.name)
  const created = await workflowNamed(workflow.name)
  await api.activateWorkflow(board, created.id)
  const laneIds = workflow.lanes.map(() => crypto.randomUUID())
  for (const [index, lane] of workflow.lanes.entries()) {
    const isTerminal = index === workflow.lanes.length - 1
    await api.createLane(board, {
      id: laneIds[index],
      name: lane.name,
      agentPrompt: lane.agentPrompt,
      agentFilePath: '',
      closesTicket: isTerminal
    })
  }
  for (const [index, laneId] of laneIds.slice(0, -1).entries()) {
    await api.updateLane(board, laneId, { nextLaneId: laneIds[index + 1] })
  }
  await api.publishWorkflow(board, created.id, 'new')
  await api.publishWorkflow(board, created.id, 'overwrite')
  const published = await workflowNamed(workflow.name)
  return { storeEntryId: published.storeEntryId, updatePending: Boolean(published.updatePending) }
}

const addFromStoreAndRead = async ({ board, workflowName }) => {
  const api = window.phase999
  await api.ensureWorkflow(board)
  const entry = (await api.listWorkflowStore()).find((candidate) => candidate.name === workflowName)
  if (!entry) throw new Error(`"${workflowName}" is not in the Workflow Store.`)
  await api.addWorkflowFromStore(board, entry.id)
  const added = (await api.workflowSummaries(board)).find((summary) => summary.storeEntryId === entry.id)
  const state = await api.activateWorkflow(board, added.id)
  const boardLanes = state.boards[board].lanes
  return boardLanes.map((lane) => ({
    id: lane.id,
    name: lane.name,
    agentPrompt: lane.agentPrompt,
    nextLaneId: lane.nextLaneId ?? null,
    closesTicket: Boolean(lane.closesTicket)
  }))
}

export const laneMismatches = (sourceLanes, boardLanes) => {
  const problems = []
  if (boardLanes.length !== sourceLanes.length) problems.push(`lane count ${boardLanes.length}, expected ${sourceLanes.length}`)
  for (const [index, source] of sourceLanes.entries()) {
    const lane = boardLanes[index]
    if (!lane) continue
    const isTerminal = index === sourceLanes.length - 1
    const expectedNextId = isTerminal ? null : boardLanes[index + 1]?.id
    if (lane.name !== source.name) problems.push(`lane ${index + 1} is "${lane.name}", expected "${source.name}"`)
    if (lane.agentPrompt !== source.agentPrompt) problems.push(`"${source.name}" prompt differs from the repo source`)
    if (lane.nextLaneId !== expectedNextId) problems.push(`"${source.name}" Next Lane is not the following lane`)
    if (lane.closesTicket !== isTerminal) problems.push(`"${source.name}" closesTicket is ${lane.closesTicket}`)
  }
  return problems
}

const takenWorkflowNames = async ({ board, names }) => {
  const api = window.phase999
  await api.ensureWorkflow(board)
  const storeNames = (await api.listWorkflowStore()).map((entry) => entry.name)
  const boardNames = (await api.workflowSummaries(board)).map((summary) => summary.name)
  return names.filter((name) => storeNames.includes(name) || boardNames.includes(name))
}

const publishAll = async (port, board) => {
  const workflows = readSources()
  const names = workflows.map((workflow) => workflow.name)
  const taken = await evaluateInRenderer(port, takenWorkflowNames.toString(), { board, names })
  if (taken.length > 0) {
    throw new Error(`Already in the Workflow Store or on ${board}: ${taken.join(', ')}. Delete them first; nothing was published.`)
  }
  for (const workflow of workflows) {
    const result = await evaluateInRenderer(port, buildAndPublish.toString(), { board, workflow })
    if (result.updatePending) throw new Error(`"${workflow.name}" reports an update pending after republish.`)
    console.log(`published "${workflow.name}" store entry ${result.storeEntryId}, no update pending`)
  }
}

const verifyAll = async (port, board) => {
  let failed = false
  for (const workflow of readSources()) {
    const boardLanes = await evaluateInRenderer(port, addFromStoreAndRead.toString(), { board, workflowName: workflow.name })
    const problems = laneMismatches(workflow.lanes, boardLanes)
    failed ||= problems.length > 0
    const verdict = problems.length === 0 ? 'OK' : `FAIL\n  - ${problems.join('\n  - ')}`
    console.log(`"${workflow.name}": ${boardLanes.map((lane) => lane.name).join(' → ')} ${verdict}`)
  }
  if (failed) process.exit(1)
}

const main = async () => {
  const argv = process.argv.slice(2)
  const port = valueAfter(argv, '--port')
  const expectedDbPath = valueAfter(argv, '--db')
  const board = valueAfter(argv, '--board')
  const verifyBoard = valueAfter(argv, '--verify')
  if (!port || !expectedDbPath || Boolean(board) === Boolean(verifyBoard)) throw new Error(usage)
  await assertExpectedDatabase(port, expectedDbPath)
  if (board) await publishAll(port, board)
  else await verifyAll(port, verifyBoard)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
