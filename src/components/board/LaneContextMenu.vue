<script setup lang="ts">
import { NO_WORKFLOW_LANE_ID, type SwimLane } from '@/shared/projectTypes'
import FloatingMenu from './FloatingMenu.vue'
import type { MenuPoint } from './useFloatingMenu'

const props = defineProps<{ lane: SwimLane; position: MenuPoint }>()
const emit = defineEmits<{
  newTicket: []
  openSettings: []
  hide: []
  close: []
}>()

const hideLabel = `Hide ${props.lane.name}`
</script>

<template>
  <FloatingMenu :header="lane.name" :position="position" @close="emit('close')">
    <button type="button" role="menuitem" class="theme-option" @click="emit('newTicket')">
      <span class="theme-name">New ticket</span>
    </button>
    <button
      v-if="lane.id !== NO_WORKFLOW_LANE_ID"
      type="button"
      role="menuitem"
      class="theme-option"
      @click="emit('openSettings')"
    >
      <span class="theme-name">Swimlane settings</span>
    </button>
    <button type="button" role="menuitem" class="theme-option" :title="hideLabel" @click="emit('hide')">
      <span class="theme-name">{{ hideLabel }}</span>
    </button>
  </FloatingMenu>
</template>
