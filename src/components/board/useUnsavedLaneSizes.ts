import { shallowRef, watch, type Ref, type ShallowRef } from 'vue'

export type LaneSizes = Record<string, number>

export type UnsavedLaneSizes = {
  widths: ShallowRef<LaneSizes>
  heightWeights: ShallowRef<LaneSizes>
}

export const useUnsavedLaneSizes = (projectPath: Ref<string>): UnsavedLaneSizes => {
  const widths = shallowRef<LaneSizes>({})
  const heightWeights = shallowRef<LaneSizes>({})

  const dropUnsavedSizes = () => {
    widths.value = {}
    heightWeights.value = {}
  }
  watch(projectPath, dropUnsavedSizes, { flush: 'sync' })

  return { widths, heightWeights }
}

export const keepUntilSaved = async (
  unsavedSizes: ShallowRef<LaneSizes>,
  changedSizes: LaneSizes,
  saveSizes: (sizes: LaneSizes) => Promise<boolean>
) => {
  const sizesToSave = { ...unsavedSizes.value, ...changedSizes }
  unsavedSizes.value = sizesToSave
  const saved = await saveSizes(sizesToSave)
  const isLatestSave = unsavedSizes.value === sizesToSave
  if (saved && isLatestSave) unsavedSizes.value = {}
}
