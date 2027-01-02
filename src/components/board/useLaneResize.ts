import { ref, watch, type Ref, type ShallowRef } from 'vue'
import { DEFAULT_LANE_WIDTH, clampLaneWidth, setLaneWidth, type BoardPreferences, type BoardPreferencesUpdate, type SwimLane } from '@/shared/projectTypes'

import { uiDemoValues } from '@/uiDemo'
import { keepUntilSaved, type LaneSizes } from './useUnsavedLaneSizes'

const hoverGrowFactor = () => 1 + Number(uiDemoValues.laneHoverGrow) / 100

type LaneResizeSources = {
  projectPath: Ref<string>
  unsavedWidths: ShallowRef<LaneSizes>
  preferences: Ref<BoardPreferences>
  savePreferences: (update: BoardPreferencesUpdate) => Promise<boolean>
  columnTopId: (laneId: string) => string
}

const setLaneWidths = (preferences: BoardPreferences, widths: LaneSizes) =>
  Object.entries(widths).reduce((next, [laneId, width]) => setLaneWidth(next, laneId, width), preferences)

export const useLaneResize = ({ projectPath, unsavedWidths, preferences, savePreferences, columnTopId }: LaneResizeSources) => {
  const laneResize = ref<{ laneId: string; startX: number; startWidth: number; width: number } | null>(null)
  const saveWidths = (widths: LaneSizes) => savePreferences((current) => setLaneWidths(current, widths))
  watch(projectPath, () => (laneResize.value = null), { flush: 'sync' })

  const laneWidth = (laneId: string) => {
    const widthOwnerId = columnTopId(laneId)
    if (laneResize.value?.laneId === widthOwnerId) return laneResize.value.width
    return unsavedWidths.value[widthOwnerId] ?? preferences.value.laneWidths[widthOwnerId] ?? DEFAULT_LANE_WIDTH
  }

  const startLaneResize = (lane: SwimLane, event: PointerEvent) => {
    if (event.button !== 0) return
    const startWidth = laneWidth(lane.id)
    laneResize.value = { laneId: columnTopId(lane.id), startX: event.clientX, startWidth, width: startWidth }
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }

  const trackLaneResize = (event: PointerEvent) => {
    const resize = laneResize.value
    if (!resize) return
    const pointerTravel = event.clientX - resize.startX
    const savedWidthTravel = pointerTravel / hoverGrowFactor()
    resize.width = clampLaneWidth(resize.startWidth + savedWidthTravel)
  }

  const endLaneResize = async () => {
    const resize = laneResize.value
    laneResize.value = null
    if (!resize || resize.width === resize.startWidth) return
    await keepUntilSaved(unsavedWidths, { [resize.laneId]: resize.width }, saveWidths)
  }

  return { laneResize, laneWidth, startLaneResize, trackLaneResize, endLaneResize }
}
