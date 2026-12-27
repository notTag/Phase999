<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { focusNeighbourItem, useFloatingMenu, type MenuPoint } from './useFloatingMenu'

const props = defineProps<{ header: string; position: MenuPoint }>()
const emit = defineEmits<{ close: [] }>()

const menuElement = ref<HTMLElement | null>(null)
const placement = useFloatingMenu(menuElement, props.position, () => emit('close'))

const menuItems = () => [...(menuElement.value?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])]

const keyActions: Record<string, () => void> = {
  ArrowDown: () => focusNeighbourItem(menuItems(), 1),
  ArrowUp: () => focusNeighbourItem(menuItems(), -1),
  Tab: () => emit('close')
}

const handleMenuKey = (event: KeyboardEvent) => {
  const action = keyActions[event.key]
  if (!action) return
  event.preventDefault()
  action()
}

onMounted(() => menuItems()[0]?.focus())
</script>

<template>
  <div
    ref="menuElement"
    class="filter-popover ticket-context-menu"
    role="menu"
    :aria-label="header"
    :style="{ left: `${placement.x}px`, top: `${placement.y}px` }"
    @keydown="handleMenuKey"
    @contextmenu.prevent
  >
    <p class="context-menu-header" :title="header">{{ header }}</p>
    <slot />
  </div>
</template>
