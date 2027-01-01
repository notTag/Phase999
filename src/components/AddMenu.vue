<script lang="ts">
export interface AddMenuItem {
  label: string
  title?: string
  disabledReason?: string | null
  info?: string
  run: () => void
}
</script>

<script setup lang="ts">
import { useId } from 'vue'

import { ignoreHeldKey } from '@/components/ignoreHeldKey'
import InfoTip from '@/components/InfoTip.vue'
import { useDropdownMenu } from '@/components/useDropdownMenu'

defineProps<{ name: string; items: AddMenuItem[] }>()

const menuId = useId()
const reasonId = (itemIndex: number) => `${menuId}-reason-${itemIndex}`
const { menuRoot, menuTrigger, isMenuOpen, toggleMenu, closeMenuToTrigger, closeOnFocusOut } = useDropdownMenu()

const choose = (item: AddMenuItem) => {
  closeMenuToTrigger()
  item.run()
}
</script>

<template>
  <div ref="menuRoot" class="filter-menu" @focusout="closeOnFocusOut">
    <button
      ref="menuTrigger"
      type="button"
      class="secondary titlebar-icon-button"
      :title="name"
      :aria-label="name"
      aria-haspopup="true"
      :aria-expanded="isMenuOpen"
      @keydown="ignoreHeldKey"
      @click="toggleMenu"
    >
      +
    </button>
    <div v-if="isMenuOpen" class="filter-popover add-menu-popover" role="group" :aria-label="name">
      <div v-for="(item, itemIndex) in items" :key="item.label">
        <div class="add-menu-row">
          <button
            type="button"
            data-menu-item
            :disabled="Boolean(item.disabledReason)"
            :title="item.disabledReason || item.title"
            :aria-describedby="item.disabledReason ? reasonId(itemIndex) : undefined"
            @keydown="ignoreHeldKey"
            @click="choose(item)"
          >
            {{ item.label }}
          </button>
          <InfoTip v-if="item.info" :text="item.info" />
        </div>
        <p v-if="item.disabledReason" :id="reasonId(itemIndex)" class="add-menu-reason">{{ item.disabledReason }}</p>
      </div>
    </div>
  </div>
</template>
