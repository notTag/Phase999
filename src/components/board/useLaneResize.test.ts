import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useLaneResize } from './useLaneResize'
import { uiDemoValues } from '@/uiDemo'
import type { BoardPreferences, SwimLane } from '@/shared/projectTypes'

const pointer = (clientX: number, button = 0) =>
  ({ clientX, button, pointerId: 1, currentTarget: { setPointerCapture: () => {} } }) as unknown as PointerEvent

describe('useLaneResize', () => {
  it('keeps the grown edge under the pointer and saves the un-grown width before releasing it', async () => {
    uiDemoValues.laneHoverGrow = 10
    const preferences = ref({ laneWidths: { todo: 300 } } as unknown as BoardPreferences)
    let finishSave = () => {}
    const savePreferences = vi.fn(
      (_next: BoardPreferences) => new Promise<void>((resolve) => (finishSave = resolve))
    )
    const { laneResize, laneWidth, startLaneResize, trackLaneResize, endLaneResize } = useLaneResize({
      preferences,
      savePreferences,
      columnTopId: (laneId) => laneId
    })

    startLaneResize({ id: 'todo' } as SwimLane, pointer(1000))
    trackLaneResize(pointer(1110))
    expect(laneWidth('todo')).toBe(400)

    const ending = endLaneResize()
    expect(laneResize.value).not.toBeNull()
    finishSave()
    await ending
    expect(laneResize.value).toBeNull()
    expect(savePreferences).toHaveBeenCalledWith(expect.objectContaining({ laneWidths: { todo: 400 } }))
  })

  const resizeFrom300 = () => {
    uiDemoValues.laneHoverGrow = 0
    const savePreferences = vi.fn(async (_next: BoardPreferences) => undefined)
    const preferences = ref({ laneWidths: { todo: 300 } } as unknown as BoardPreferences)
    const resize = useLaneResize({ preferences, savePreferences, columnTopId: (laneId) => laneId })
    return { ...resize, savePreferences }
  }

  it('starts nothing from a button other than the main one', () => {
    const { laneResize, startLaneResize } = resizeFrom300()
    startLaneResize({ id: 'todo' } as SwimLane, pointer(1000, 2))
    expect(laneResize.value).toBeNull()
  })

  it('saves nothing when released at the width it started on', async () => {
    const { laneResize, startLaneResize, trackLaneResize, endLaneResize, savePreferences } = resizeFrom300()
    startLaneResize({ id: 'todo' } as SwimLane, pointer(1000))
    trackLaneResize(pointer(1050))
    trackLaneResize(pointer(1000))
    await endLaneResize()
    expect(savePreferences).not.toHaveBeenCalled()
    expect(laneResize.value).toBeNull()
  })

  it.each([
    [-5000, 200],
    [5000, 900]
  ])('stops at the width limit when dragged by %i', (travel, width) => {
    const { laneWidth, startLaneResize, trackLaneResize } = resizeFrom300()
    startLaneResize({ id: 'todo' } as SwimLane, pointer(1000))
    trackLaneResize(pointer(1000 + travel))
    expect(laneWidth('todo')).toBe(width)
  })
})
