import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { useLaneHeightResize } from './useLaneHeightResize'
import { useUnsavedLaneSizes } from './useUnsavedLaneSizes'
import { createDefaultBoardPreferences, type BoardPreferences, type BoardPreferencesUpdate } from '@/shared/projectTypes'
import { failEverySave } from '@/stores/failingSaves'
import { useProjectsStore } from '@/stores/projects'

const PADDING_AND_BORDER = 26
const GAP = 12
const RELEASE_LANE = 'in-dev'

const pointer = (clientY: number, button = 0) =>
  ({ clientY, button, pointerId: 1, currentTarget: { setPointerCapture: () => {} } }) as unknown as PointerEvent

const key = (name: string, modifiers = {}) =>
  ({ key: name, preventDefault: () => {}, ...modifiers }) as unknown as KeyboardEvent

const stack = ({ laneIds = ['a', 'b', 'c'], columnHeight = 924, weights = {} as Record<string, number> } = {}) => {
  const preferences = ref<BoardPreferences>({ ...createDefaultBoardPreferences(), laneHeightWeights: weights })
  const savePreferences = vi.fn(async (update: BoardPreferencesUpdate) => {
    preferences.value = update(preferences.value)
    return true
  })
  const projectPath = ref('/project')
  const heightOf = (laneId: string): number => {
    const flexHeight = columnHeight - GAP * (laneIds.length - 1) - PADDING_AND_BORDER * laneIds.length
    const growOf = (id: string) => resize.laneFlexGrow(id, laneIds)
    const totalGrow = laneIds.reduce((total, id) => total + growOf(id), 0)
    return PADDING_AND_BORDER + (flexHeight * growOf(laneId)) / Math.max(1, totalGrow)
  }
  const measureLane = (laneId: string) => ({ height: heightOf(laneId), paddingAndBorder: PADDING_AND_BORDER })
  const unsavedWeights = useUnsavedLaneSizes(projectPath).heightWeights
  const resize = useLaneHeightResize({ projectPath, unsavedWeights, preferences, savePreferences, measureLane })
  const drag = async (upperId: string, lowerId: string, travel: number) => {
    resize.startLaneHeightDrag(upperId, lowerId, pointer(500))
    resize.trackLaneHeightDrag(pointer(500 + travel / 2))
    resize.trackLaneHeightDrag(pointer(500 + travel))
    await resize.endLaneHeightResize()
  }
  return { ...resize, projectPath, preferences, savePreferences, heightOf, drag }
}

describe('useLaneHeightResize', () => {
  it('splits an untouched stack evenly', () => {
    const { heightOf } = stack()
    expect([heightOf('a'), heightOf('b'), heightOf('c')]).toEqual([300, 300, 300])
  })

  it('keeps the edge under the pointer, leaves other lanes alone and saves once on release', async () => {
    const { startLaneHeightDrag, trackLaneHeightDrag, endLaneHeightResize, heightOf, savePreferences, preferences } = stack()
    startLaneHeightDrag('a', 'b', pointer(500))
    trackLaneHeightDrag(pointer(530))
    expect(heightOf('a')).toBeCloseTo(330)
    trackLaneHeightDrag(pointer(560))
    expect(heightOf('a')).toBeCloseTo(360)
    expect(heightOf('b')).toBeCloseTo(240)
    expect(heightOf('c')).toBeCloseTo(300)
    expect(savePreferences).not.toHaveBeenCalled()

    await endLaneHeightResize()
    expect(savePreferences).toHaveBeenCalledOnce()
    expect(heightOf('a')).toBeCloseTo(360)
    const { a, b } = preferences.value.laneHeightWeights
    expect(a + b).toBeCloseTo(2)
    trackLaneHeightDrag(pointer(700))
    expect(heightOf('a')).toBeCloseTo(360)
  })

  it('stops at the minimum of either lane, higher for the Release lane', async () => {
    const { drag, heightOf } = stack({ laneIds: ['a', RELEASE_LANE] })
    await drag('a', RELEASE_LANE, -900)
    expect(heightOf('a')).toBeCloseTo(120)
    await drag('a', RELEASE_LANE, 900)
    expect(heightOf(RELEASE_LANE)).toBeCloseTo(160)
  })

  it('does not move a pair too short for both minimums', async () => {
    const { drag, evenOutLaneHeights, savePreferences } = stack({ laneIds: ['a', 'b'], columnHeight: 240, weights: { a: 1.2, b: 0.8 } })
    await drag('a', 'b', 40)
    await evenOutLaneHeights('a', 'b')
    expect(savePreferences).not.toHaveBeenCalled()
  })

  it('lets a lane already below its minimum grow but not shrink', async () => {
    const { drag, heightOf, savePreferences } = stack({ laneIds: ['a', 'b'], columnHeight: 412, weights: { a: 0.4, b: 1.6 } })
    const squeezedHeight = heightOf('a')
    expect(squeezedHeight).toBeLessThan(120)
    await drag('a', 'b', -20)
    expect(savePreferences).not.toHaveBeenCalled()
    await drag('a', 'b', 10)
    expect(heightOf('a')).toBeCloseTo(squeezedHeight + 10)
  })

  it('saves nothing for a click, a return to the start or another mouse button', async () => {
    const { drag, startLaneHeightDrag, trackLaneHeightDrag, endLaneHeightResize, savePreferences } = stack()
    await drag('a', 'b', 0)
    startLaneHeightDrag('a', 'b', pointer(500))
    trackLaneHeightDrag(pointer(560))
    trackLaneHeightDrag(pointer(500))
    await endLaneHeightResize()
    startLaneHeightDrag('a', 'b', pointer(500, 2))
    trackLaneHeightDrag(pointer(560))
    await endLaneHeightResize()
    expect(savePreferences).not.toHaveBeenCalled()
  })

  it('moves 16px per arrow press and saves a held key once, on release', async () => {
    const { resizeLaneHeightByKey, endLaneHeightKeyResize, heightOf, savePreferences } = stack()
    resizeLaneHeightByKey('a', 'b', key('ArrowDown'))
    resizeLaneHeightByKey('a', 'b', key('ArrowDown'))
    resizeLaneHeightByKey('a', 'b', key('ArrowDown'))
    expect(heightOf('a')).toBeCloseTo(348)
    expect(savePreferences).not.toHaveBeenCalled()
    endLaneHeightKeyResize(key('ArrowDown'))
    expect(savePreferences).toHaveBeenCalledOnce()
    resizeLaneHeightByKey('a', 'b', key('ArrowUp'))
    endLaneHeightKeyResize(key('ArrowUp'))
    expect(savePreferences).toHaveBeenCalledTimes(2)
    expect(heightOf('a')).toBeCloseTo(332)
  })

  it('keeps a resize whose save is still running when the next one starts', async () => {
    const { startLaneHeightDrag, drag, endLaneHeightResize, heightOf, preferences, savePreferences } = stack()
    const finishSaves: (() => void)[] = []
    savePreferences.mockImplementation(async (update) => {
      await new Promise<void>((resolve) => finishSaves.push(resolve))
      preferences.value = update(preferences.value)
      return true
    })
    const firstResize = drag('a', 'b', 60)
    startLaneHeightDrag('a', 'b', pointer(500))
    await endLaneHeightResize()
    expect(heightOf('a')).toBeCloseTo(360)

    const secondResize = drag('b', 'c', 40)
    finishSaves[0]()
    await firstResize
    expect(heightOf('b')).toBeCloseTo(280)
    finishSaves[1]()
    await secondResize
    expect(heightOf('a')).toBeCloseTo(360)
    expect(heightOf('b')).toBeCloseTo(280)
    expect(Object.keys(preferences.value.laneHeightWeights)).toEqual(['a', 'b', 'c'])
  })

  it('keeps the dragged heights when every save fails, and saves them with the next resize (#350)', async () => {
    setActivePinia(createPinia())
    const store = useProjectsStore()
    const { drag, heightOf, preferences, savePreferences } = stack({ laneIds: ['a', 'b', 'c', 'd'], columnHeight: 1236 })
    savePreferences.mockImplementationOnce((update) => store.saveBoardPreferences('/project', update))
    const { expectTriedThriceAndLoggedOnce } = failEverySave()

    await drag('a', 'b', 60)
    expect(heightOf('a')).toBeCloseTo(360)
    expectTriedThriceAndLoggedOnce()

    await drag('c', 'd', 40)
    expect(Object.keys(preferences.value.laneHeightWeights)).toEqual(['a', 'b', 'c', 'd'])
    expect(heightOf('a')).toBeCloseTo(360)
  })

  it('drops unsaved heights when the project is switched (#350)', async () => {
    const { drag, heightOf, projectPath, savePreferences } = stack()
    savePreferences.mockResolvedValue(false)
    await drag('a', 'b', 60)
    projectPath.value = '/other'
    expect(heightOf('a')).toBeCloseTo(300)
  })

  it('leaves arrow keys pressed with a modifier alone', () => {
    const { resizeLaneHeightByKey, heightOf } = stack()
    resizeLaneHeightByKey('a', 'b', key('ArrowDown', { metaKey: true }))
    expect(heightOf('a')).toBe(300)
  })

  it('evens out only the pair, by double-click or Enter', async () => {
    const { drag, evenOutLaneHeights, resizeLaneHeightByKey, heightOf, savePreferences } = stack({ weights: { a: 1.5, b: 0.9, c: 0.6 } })
    const lowestLaneHeight = heightOf('c')
    await evenOutLaneHeights('a', 'b')
    expect(heightOf('a')).toBeCloseTo(heightOf('b'))
    expect(heightOf('c')).toBeCloseTo(lowestLaneHeight)
    await drag('a', 'b', 50)
    savePreferences.mockClear()
    resizeLaneHeightByKey('a', 'b', key('Enter'))
    expect(savePreferences).toHaveBeenCalledOnce()
    expect(heightOf('a')).toBeCloseTo(heightOf('b'))
  })

  it('fills the column when the visible weights add up to less than 1', () => {
    const { laneFlexGrow } = stack({ weights: { a: 0.4, b: 0.2, c: 2.4 } })
    expect(laneFlexGrow('a', ['a'])).toBe(1)
    expect(laneFlexGrow('a', ['a', 'b']) + laneFlexGrow('b', ['a', 'b'])).toBeCloseTo(1)
    expect(laneFlexGrow('a', ['a', 'c'])).toBe(0.4)
  })
})
