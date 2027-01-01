import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

import { focusNeighbourItem } from '@/components/board/useFloatingMenu'

const ENABLED_ITEM = '[data-menu-item]:not(:disabled)'

export const useDropdownMenu = () => {
  const menuRoot = ref<HTMLElement | null>(null)
  const menuTrigger = ref<HTMLButtonElement | null>(null)
  const isMenuOpen = ref(false)

  const enabledItems = () => [...(menuRoot.value?.querySelectorAll<HTMLButtonElement>(ENABLED_ITEM) ?? [])]

  const closeMenu = () => {
    isMenuOpen.value = false
  }

  const closeMenuToTrigger = () => {
    closeMenu()
    menuTrigger.value?.focus()
  }

  const toggleMenu = async () => {
    isMenuOpen.value = !isMenuOpen.value
    await nextTick()
    enabledItems()[0]?.focus()
  }

  const keyActions: Record<string, () => void> = {
    Escape: closeMenuToTrigger,
    ArrowDown: () => focusNeighbourItem(enabledItems(), 1),
    ArrowUp: () => focusNeighbourItem(enabledItems(), -1)
  }

  const handleMenuKey = (event: KeyboardEvent) => {
    const action = keyActions[event.key]
    const movesTextCaret = event.target instanceof HTMLInputElement && event.key !== 'Escape'
    if (!action || movesTextCaret) return
    event.preventDefault()
    event.stopPropagation()
    action()
  }

  const closeWhenLeftFor = (target: EventTarget | null) => {
    if (target && !menuRoot.value?.contains(target as Node)) closeMenu()
  }
  const closeOnOutsidePointer = (event: PointerEvent) => closeWhenLeftFor(event.target)
  const closeOnFocusOut = (event: FocusEvent) => closeWhenLeftFor(event.relatedTarget)

  const stopListening = () => {
    document.removeEventListener('keydown', handleMenuKey)
    document.removeEventListener('pointerdown', closeOnOutsidePointer)
  }

  const startListening = () => {
    document.addEventListener('keydown', handleMenuKey)
    document.addEventListener('pointerdown', closeOnOutsidePointer)
  }

  watch(isMenuOpen, (isOpen) => (isOpen ? startListening() : stopListening()))
  onBeforeUnmount(stopListening)

  return { menuRoot, menuTrigger, isMenuOpen, toggleMenu, closeMenuToTrigger, closeOnFocusOut }
}
