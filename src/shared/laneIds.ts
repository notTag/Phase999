import { UNASSIGNED_LANE_ID } from './board.js'

export type LaneIdMap = ReadonlyMap<string, string>

const WORKFLOW_SUFFIX = /--[0-9a-f]{8}$/
const SUFFIX_DIGIT_COUNT = 8

export const baseLaneId = (laneId: string): string => laneId.replace(WORKFLOW_SUFFIX, '')

const workflowSuffixOf = (laneId: string): string => laneId.match(WORKFLOW_SUFFIX)?.[0] ?? ''

export const siblingLaneId = (laneId: string, siblingBaseId: string): string => `${siblingBaseId}${workflowSuffixOf(laneId)}`

export const laneWithBaseId = <Lane extends { id: string }>(lanes: Lane[], baseId: string): Lane | undefined =>
  lanes.find((lane) => baseLaneId(lane.id) === baseId)

export const newWorkflowSuffix = (): string => `--${crypto.randomUUID().slice(0, SUFFIX_DIGIT_COUNT)}`

const keepsIdInClone = (laneId: string): boolean => laneId === UNASSIGNED_LANE_ID

export const clonedLaneIds = (laneIds: string[]): LaneIdMap => {
  const suffix = newWorkflowSuffix()
  const takenBaseIds = new Set<string>()
  const clonedIds = new Map<string, string>()
  for (const laneId of laneIds.filter((id) => !keepsIdInClone(id))) {
    const baseId = baseLaneId(laneId)
    const isBaseTaken = takenBaseIds.has(baseId)
    takenBaseIds.add(baseId)
    clonedIds.set(laneId, isBaseTaken ? crypto.randomUUID() : `${baseId}${suffix}`)
  }
  return clonedIds
}

const DISTINCT_ID = /[-\p{N}]/u
const ENCLOSING_PAIRS = new Set(["''", '""', '``', '()', '‘’', '“”'])
const LANE_WORD_FOLLOWS = /^[ \t]+(?:[sS]wim[ -]?)?[lL]ane(?:[^\p{L}\p{N}_]|$)/u
const LANE_ID_FIELD_PRECEDES =
  /(?:(?:^|[^\p{L}\p{N}])(?:[sS]wim[ -]?)?lane|Lane|LANE)(?:[ _]?(?:id|Id|ID)(?:[ \t]*[:=][ \t]*|[ \t]+)|[ \t]*=[ \t]*)$/u
const LANE_PLACE_PRECEDES = /(?:^|[^\p{L}\p{N}])(?:[tT]o|[iI]n|[iI]nto|[fF]rom)[ \t]+(?:[sS]wim[ -]?)?[lL]ane[ \t]+$/u
const LANE_WORD_PRECEDES = /(?:(?:^|[^\p{L}\p{N}])(?:[sS]wim[ -]?)?lane|Lane|LANE)(?:[ \t]*:[ \t]*|[ \t]+)$/u
const LANE_FLAG_PRECEDES = /(?:^|[^\p{L}\p{N}_-])--(?:to|from|lane|watch-lane|next-lane|hold-lane)(?:[ \t]+|=)$/u
const MOVE_WORD = /(?:^|[^\p{L}\p{N}])[mM]ov(?:e|es|ed|ing)(?:[^\p{L}\p{N}]|$)/u
const TO_PRECEDES = /(?:^|[^\p{L}\p{N}])to[ \t]+$/u
const MENTION_ENDS = /^(?:\p{P}|[ \t\r]*$)/u

const isLaneMention = (lineBefore: string, lineAfter: string): boolean => {
  const isEnclosed = ENCLOSING_PAIRS.has(`${lineBefore.slice(-1)}${lineAfter.slice(0, 1)}`)
  if (isEnclosed || LANE_WORD_FOLLOWS.test(lineAfter)) return true
  const alwaysNamesLane = [LANE_ID_FIELD_PRECEDES, LANE_PLACE_PRECEDES, LANE_FLAG_PRECEDES]
  if (alwaysNamesLane.some((pattern) => pattern.test(lineBefore))) return true
  if (!MENTION_ENDS.test(lineAfter)) return false
  const saysMove = MOVE_WORD.test(lineBefore) || MOVE_WORD.test(lineAfter)
  return LANE_WORD_PRECEDES.test(lineBefore) || (saysMove && TO_PRECEDES.test(lineBefore))
}

const REGEX_SYNTAX = /[\\^$.*+?()[\]{}|/]/g

const wholeIdPattern = (laneIds: string[]): RegExp => {
  const longestFirst = [...laneIds].sort((first, second) => second.length - first.length)
  const anyLaneId = longestFirst.map((laneId) => laneId.replace(REGEX_SYNTAX, '\\$&')).join('|')
  return new RegExp(`(?<![\\p{L}\\p{N}_\\-/.])(?:${anyLaneId})(?![\\p{L}\\p{N}_\\-/]|\\.[\\p{L}\\p{N}])`, 'gu')
}

export const withLaneIdsReplaced = (text: string, laneIds: LaneIdMap): string => {
  if (laneIds.size === 0) return text
  return text.replace(wholeIdPattern([...laneIds.keys()]), (laneId: string, offset: number) => {
    const newLaneId = laneIds.get(laneId)!
    if (DISTINCT_ID.test(laneId)) return newLaneId
    const lineBefore = text.slice(0, offset).split('\n').at(-1)!
    const lineAfter = text.slice(offset + laneId.length).split('\n', 1)[0]
    return isLaneMention(lineBefore, lineAfter) ? newLaneId : laneId
  })
}
