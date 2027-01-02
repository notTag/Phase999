import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { phase999Api } from '@/services/phase999Api'
import { useLaneResize } from './useLaneResize'
import { useUnsavedLaneSizes } from './useUnsavedLaneSizes'
import { uiDemoValues } from '@/uiDemo'
import type { BoardPreferences, BoardPreferencesUpdate, SwimLane } from '@/shared/projectTypes'
import { failEverySave } from '@/stores/failingSaves'
import { useProjectsStore } from '@/stores/projects'

const pointer = (clientX: number, button = 0) =>
  ({ clientX, button, pointerId: 1, currentTarget: { setPointerCapture: () => {} } }) as unknown as PointerEvent

describe('useLaneResize', () => {
  it('keeps the grown edge under the pointer and saves the un-grown width, held on screen during the save (#350)', async () => {
    uiDemoValues.laneHoverGrow = 10
    const preferences = ref({ laneWidths: { todo: 300 } } as unknown as BoardPreferences)
    let finishSave = (_saved: boolean) => {}
    const savePreferences = vi.fn(
      (_update: BoardPreferencesUpdate) => new Promise<boolean>((resolve) => (finishSave = resolve))
    )
    const { laneResize, laneWidth, startLaneResize, trackLaneResize, endLaneResize } = useLaneResize({
      projectPath: ref('/project'),
      unsavedWidths: shallowRef({}),
      preferences,
      savePreferences,
      columnTopId: (laneId) => laneId
    })

    startLaneResize({ id: 'todo' } as SwimLane, pointer(1000))
    trackLaneResize(pointer(1110))
    expect(laneWidth('todo')).toBe(400)

    const ending = endLaneResize()
    expect(laneResize.value).toBeNull()
    trackLaneResize(pointer(1500))
    expect(laneWidth('todo')).toBe(400)
    finishSave(true)
    await ending
    expect(laneWidth('todo')).toBe(300)
    const [[update]] = savePreferences.mock.calls
    expect(update(preferences.value).laneWidths).toEqual({ todo: 400 })
  })

  const resizeFrom300 = () => {
    uiDemoValues.laneHoverGrow = 0
    const savePreferences = vi.fn(async (_update: BoardPreferencesUpdate) => true)
    const preferences = ref({ laneWidths: { todo: 300 } } as unknown as BoardPreferences)
    const resize = useLaneResize({ projectPath: ref('/project'), unsavedWidths: shallowRef({}), preferences, savePreferences, columnTopId: (laneId) => laneId })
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

  describe('when saves fail (#350)', () => {
    const resizeThroughStore = () => {
      uiDemoValues.laneHoverGrow = 0
      setActivePinia(createPinia())
      const store = useProjectsStore()
      const projectPath = ref('/project')
      const resize = useLaneResize({
        projectPath,
        unsavedWidths: useUnsavedLaneSizes(projectPath).widths,
        preferences: computed(() => store.boardPreferences(projectPath.value)),
        savePreferences: (update) => store.saveBoardPreferences(projectPath.value, update),
        columnTopId: (laneId) => laneId
      })
      const drag = (laneId: string, travel: number) => {
        resize.startLaneResize({ id: laneId } as SwimLane, pointer(1000))
        resize.trackLaneResize(pointer(1000 + travel))
        return resize.endLaneResize()
      }
      return { ...resize, store, projectPath, drag }
    }

    it('keeps the dragged width and saves it with the next resize', async () => {
      const { laneWidth, drag, store } = resizeThroughStore()
      const startWidth = laneWidth('todo')
      const { expectTriedThriceAndLoggedOnce } = failEverySave()

      await drag('todo', 50)
      expect(laneWidth('todo')).toBe(startWidth + 50)
      expectTriedThriceAndLoggedOnce()

      vi.mocked(phase999Api.saveProjectState).mockImplementation(async (state) => state)
      await drag('done', 30)
      expect(store.boardPreferences('/project').laneWidths).toEqual({ todo: startWidth + 50, done: startWidth + 30 })
    })

    it('keeps the second width when the first save finishes after it', async () => {
      const { laneWidth, drag } = resizeThroughStore()
      const startWidth = laneWidth('todo')
      failEverySave()
      vi.mocked(phase999Api.saveProjectState).mockImplementationOnce(async (state) => state)

      await Promise.all([drag('todo', 50), drag('todo', 30)])
      expect(laneWidth('todo')).toBe(startWidth + 80)
    })

    it.each(['after the save failed', 'while it is saving'])('drops the width when the project is switched %s', async (moment) => {
      const { laneWidth, drag, projectPath } = resizeThroughStore()
      const startWidth = laneWidth('todo')
      failEverySave()

      const resizing = drag('todo', 50)
      if (moment === 'after the save failed') await resizing
      projectPath.value = '/other'
      await resizing
      expect(laneWidth('todo')).toBe(startWidth)
    })
  })
})
