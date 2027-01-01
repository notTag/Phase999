import { nextTick, onBeforeUnmount, shallowRef, watch } from 'vue'

interface SavedCopySource<Value> {
  readStored: () => Value
  writeStored: (value: Value) => Promise<unknown>
  asStored?: (value: Value) => Value
}

export const useSavedCopy = <Value>({ readStored, writeStored, asStored = (value) => value }: SavedCopySource<Value>) => {
  const shown = shallowRef(readStored())
  const typed = shallowRef<Value | null>(null)
  let pendingSaves = 0

  const isShown = (value: Value) => JSON.stringify(value) === JSON.stringify(shown.value)

  const showStored = () => {
    const stored = readStored()
    if (isShown(stored)) return
    typed.value = null
    shown.value = stored
  }

  watch(() => JSON.stringify(readStored()), () => {
    if (pendingSaves === 0) showStored()
  })

  const holdTyped = (value: Value) => {
    typed.value = value
  }

  const save = async (value: Value) => {
    const nextStored = asStored(value)
    typed.value = null
    shown.value = nextStored
    pendingSaves += 1
    try {
      await writeStored(nextStored)
      await nextTick()
    } finally {
      pendingSaves -= 1
      if (pendingSaves === 0 && typed.value === null) showStored()
    }
  }

  const finishTyping = () => {
    const unsaved = typed.value
    if (unsaved !== null && !isShown(asStored(unsaved))) {
      void save(unsaved)
      return
    }
    typed.value = null
    if (pendingSaves === 0) showStored()
  }

  onBeforeUnmount(finishTyping)

  return { shown, typed, holdTyped, save, finishTyping }
}
