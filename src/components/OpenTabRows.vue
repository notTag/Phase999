<script setup lang="ts">
import type { OpenTabFocus } from '@/components/openTabFocus'
import type { OpenSession } from '@/shared/openSessions'
import { useMachinesStore } from '@/stores/machines'

defineProps<{ sessions: OpenSession[]; tabFocus: OpenTabFocus }>()

const machines = useMachinesStore()
</script>

<template>
  <ul>
    <li v-for="session in sessions" :key="session.key">
      <component
        :is="session.tab ? 'button' : 'div'"
        class="open-tab-row"
        :type="session.tab ? 'button' : undefined"
        :disabled="session.tab && tabFocus.focusingKey === session.key ? true : undefined"
        :aria-busy="tabFocus.focusingKey === session.key ? true : undefined"
        @click="tabFocus.goToTab(session, $event)"
      >
        <span v-if="session.ticketNumber" class="open-tab-number">#{{ session.ticketNumber }}</span>
        <span class="open-tab-name" :title="session.name">{{ session.name }}</span>
        <span v-if="!session.tab" class="open-tab-pill">headless</span>
        <span v-if="session.machineRef" class="open-tab-pill" :title="machines.labelOf(session.machineRef)">
          {{ machines.labelOf(session.machineRef) }}
        </span>
        <span v-if="session.laneName" class="open-tab-lane" :title="session.laneName">{{ session.laneName }}</span>
        <span class="open-tab-go" aria-hidden="true">
          <template v-if="session.tab">{{ tabFocus.focusingKey === session.key ? '…' : '↗' }}</template>
        </span>
      </component>
      <p v-if="tabFocus.error?.key === session.key" class="open-tab-note field-error" role="alert">
        {{ tabFocus.error.message }}
      </p>
    </li>
  </ul>
</template>
