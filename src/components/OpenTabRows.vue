<script setup lang="ts">
import type { OpenTabClose } from '@/components/openTabClose'
import type { OpenTabFocus, RowErrors } from '@/components/openTabFocus'
import type { OpenSession } from '@/shared/openSessions'
import { useMachinesStore } from '@/stores/machines'

const props = defineProps<{
  sessions: OpenSession[]
  tabFocus: OpenTabFocus
  tabClose: OpenTabClose
  rowErrors: RowErrors
}>()

const machines = useMachinesStore()

const isBusy = (session: OpenSession) =>
  props.tabFocus.focusingKey === session.key || props.tabClose.isClosing(session)
</script>

<template>
  <ul>
    <li v-for="session in sessions" :key="session.key">
      <div class="open-tab-item" :class="{ 'is-closing': tabClose.isClosing(session) }">
        <component
          :is="session.tab ? 'button' : 'div'"
          class="open-tab-row"
          :type="session.tab ? 'button' : undefined"
          :disabled="session.tab && isBusy(session) ? true : undefined"
          :aria-busy="isBusy(session) ? true : undefined"
          @click="tabFocus.goToTab(session, $event)"
        >
          <span v-if="session.ticketNumber" class="open-tab-number">#{{ session.ticketNumber }}</span>
          <span class="open-tab-name" :title="session.name">{{ session.name }}</span>
          <span v-if="!session.tab" class="open-tab-pill">headless</span>
          <span v-if="session.machineRef" class="open-tab-pill" :title="machines.labelOf(session.machineRef)">
            {{ machines.labelOf(session.machineRef) }}
          </span>
          <span v-if="tabClose.isClosing(session)" class="open-tab-closing">{{ session.tab ? 'Closing…' : 'Ending…' }}</span>
          <span v-else-if="session.laneName" class="open-tab-lane" :title="session.laneName">{{ session.laneName }}</span>
          <span class="open-tab-go" aria-hidden="true">
            <template v-if="session.tab && !tabClose.isClosing(session)">{{ isBusy(session) ? '…' : '↗' }}</template>
          </span>
        </component>
        <button
          type="button"
          class="secondary icon-button open-tab-close"
          :title="tabClose.labelOf(session)"
          :aria-label="tabClose.labelOf(session)"
          :aria-disabled="tabClose.isClosing(session) ? true : undefined"
          @click="tabClose.request(session, $event)"
        >
          ×
        </button>
      </div>
      <p v-if="rowErrors.has(session.key)" class="open-tab-note field-error" role="alert">
        {{ rowErrors.get(session.key) }}
      </p>
    </li>
  </ul>
</template>
