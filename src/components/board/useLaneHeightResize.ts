import { ref, watch, type Ref, type ShallowRef } from 'vue'
import { setLaneHeightWeights, type BoardPreferences, type BoardPreferencesUpdate } from '@/shared/projectTypes'
import { RELEASE_LANE_ID } from '@/shared/release'
import { keepUntilSaved, type LaneSizes } from './useUnsavedLaneSizes'

const DEFAULT_HEIGHT_WEIGHT = 1
const MIN_LANE_HEIGHT = 120
const MIN_RELEASE_LANE_HEIGHT = 160
const SMALLEST_MOVE_PX = 0.5
const KEYBOARD_STEP_PX = 16
const HEIGHT_CHANGE_BY_KEY: Record<string, number> = { ArrowUp: -KEYBOARD_STEP_PX, ArrowDown: KEYBOARD_STEP_PX }

export type LaneHeight = { height: number; paddingAndBorder: number }

type LaneHeightResize = {
  upperId: string
  lowerId: string
  startUpper: LaneHeight
  startLower: LaneHeight
  startWeights: Record<string, number>
  startPointerY: number | null
  upperHeight: number
}

type LaneHeightResizeSources = {
  projectPath: Ref<string>
  unsavedWeights: ShallowRef<LaneSizes>
  preferences: Ref<BoardPreferences>
  savePreferences: (update: BoardPreferencesUpdate) => Promise<boolean>
  measureLane: (laneId: string) => LaneHeight
}

export const measureLaneElement = (element: HTMLElement): LaneHeight => {
  const style = getComputedStyle(element)
  const edges = [style.paddingTop, style.paddingBottom, style.borderTopWidth, style.borderBottomWidth]
  const paddingAndBorder = edges.reduce((total, edge) => total + parseFloat(edge), 0)
  return { height: element.getBoundingClientRect().height, paddingAndBorder }
}

const minimumHeight = (laneId: string) => (laneId === RELEASE_LANE_ID ? MIN_RELEASE_LANE_HEIGHT : MIN_LANE_HEIGHT)

const pairHeight = ({ startUpper, startLower }: LaneHeightResize) => startUpper.height + startLower.height

const hasMoved = ({ upperHeight, startUpper }: LaneHeightResize) =>
  Math.abs(upperHeight - startUpper.height) >= SMALLEST_MOVE_PX

const resizedWeights = (resize: LaneHeightResize): Record<string, number> => {
  const { upperId, lowerId, startUpper, startLower, startWeights, upperHeight } = resize
  if (!hasMoved(resize)) return startWeights
  const pairWeight = startWeights[upperId] + startWeights[lowerId]
  const upperFlexHeight = upperHeight - startUpper.paddingAndBorder
  const pairFlexHeight = pairHeight(resize) - startUpper.paddingAndBorder - startLower.paddingAndBorder
  const upperWeight = (pairWeight * upperFlexHeight) / pairFlexHeight
  return { [upperId]: upperWeight, [lowerId]: pairWeight - upperWeight }
}

const resizeUpperLaneTo = (resize: LaneHeightResize, wantedHeight: number) => {
  const { upperId, lowerId, startUpper, startLower } = resize
  const upperMinimum = minimumHeight(upperId)
  const lowerMinimum = minimumHeight(lowerId)
  if (pairHeight(resize) < upperMinimum + lowerMinimum) return
  const smallest = Math.min(upperMinimum, startUpper.height)
  const largest = pairHeight(resize) - Math.min(lowerMinimum, startLower.height)
  resize.upperHeight = Math.min(largest, Math.max(smallest, wantedHeight))
}

export const useLaneHeightResize = ({
  projectPath,
  unsavedWeights,
  preferences,
  savePreferences,
  measureLane
}: LaneHeightResizeSources) => {
  const laneHeightResize = ref<LaneHeightResize | null>(null)
  const saveWeights = (weights: LaneSizes) => savePreferences((current) => setLaneHeightWeights(current, weights))
  watch(projectPath, () => (laneHeightResize.value = null), { flush: 'sync' })

  const heightWeight = (laneId: string) => {
    const resize = laneHeightResize.value
    const liveWeight = resize ? resizedWeights(resize)[laneId] : undefined
    const savedWeight = preferences.value.laneHeightWeights[laneId]
    return liveWeight ?? unsavedWeights.value[laneId] ?? savedWeight ?? DEFAULT_HEIGHT_WEIGHT
  }

  const laneFlexGrow = (laneId: string, visibleLaneIds: string[]) => {
    const totalWeight = visibleLaneIds.reduce((total, visibleLaneId) => total + heightWeight(visibleLaneId), 0)
    const columnFillingTotal = Math.min(1, totalWeight)
    return heightWeight(laneId) / columnFillingTotal
  }

  const endLaneHeightResize = async () => {
    const resize = laneHeightResize.value
    laneHeightResize.value = null
    if (!resize || !hasMoved(resize)) return
    await keepUntilSaved(unsavedWeights, resizedWeights(resize), saveWeights)
  }

  const beginResize = (upperId: string, lowerId: string, startPointerY: number | null) => {
    void endLaneHeightResize()
    const startUpper = measureLane(upperId)
    laneHeightResize.value = {
      upperId,
      lowerId,
      startUpper,
      startLower: measureLane(lowerId),
      startWeights: { [upperId]: heightWeight(upperId), [lowerId]: heightWeight(lowerId) },
      startPointerY,
      upperHeight: startUpper.height
    }
    return laneHeightResize.value
  }

  const startLaneHeightDrag = (upperId: string, lowerId: string, event: PointerEvent) => {
    if (event.button !== 0) return
    beginResize(upperId, lowerId, event.clientY)
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }

  const trackLaneHeightDrag = (event: PointerEvent) => {
    const resize = laneHeightResize.value
    if (!resize || resize.startPointerY === null) return
    const pointerTravel = event.clientY - resize.startPointerY
    resizeUpperLaneTo(resize, resize.startUpper.height + pointerTravel)
  }

  const evenOutLaneHeights = (upperId: string, lowerId: string) => {
    const resize = beginResize(upperId, lowerId, null)
    resizeUpperLaneTo(resize, pairHeight(resize) / 2)
    return endLaneHeightResize()
  }

  const resizeLaneHeightByKey = (upperId: string, lowerId: string, event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const heightChange = HEIGHT_CHANGE_BY_KEY[event.key]
    if (heightChange === undefined && event.key !== 'Enter') return
    event.preventDefault()
    if (heightChange === undefined) return void evenOutLaneHeights(upperId, lowerId)
    const resize = laneHeightResize.value ?? beginResize(upperId, lowerId, null)
    resizeUpperLaneTo(resize, resize.upperHeight + heightChange)
  }

  const endLaneHeightKeyResize = (event: KeyboardEvent) => {
    if (event.key in HEIGHT_CHANGE_BY_KEY) void endLaneHeightResize()
  }

  return {
    laneFlexGrow,
    startLaneHeightDrag,
    trackLaneHeightDrag,
    endLaneHeightResize,
    evenOutLaneHeights,
    resizeLaneHeightByKey,
    endLaneHeightKeyResize
  }
}
