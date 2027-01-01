import { shallowRef, watch, type Ref } from 'vue'

export type LaneSizes = Record<string, number>

type UnsavedLaneSizesSources = {
  projectPath: Ref<string>
  saveSizes: (sizes: LaneSizes) => Promise<boolean>
}

export const useUnsavedLaneSizes = ({ projectPath, saveSizes }: UnsavedLaneSizesSources) => {
  const unsavedSizes = shallowRef<LaneSizes>({})

  const dropUnsavedSizes = () => {
    unsavedSizes.value = {}
  }

  const keepUntilSaved = async (changedSizes: LaneSizes) => {
    const sizesToSave = { ...unsavedSizes.value, ...changedSizes }
    unsavedSizes.value = sizesToSave
    const saved = await saveSizes(sizesToSave)
    const isLatestSave = unsavedSizes.value === sizesToSave
    if (saved && isLatestSave) dropUnsavedSizes()
  }

  watch(projectPath, dropUnsavedSizes, { flush: 'sync' })

  return { unsavedSizes, keepUntilSaved }
}
