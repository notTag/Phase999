<script setup lang="ts">
import type { Component } from 'vue'
import NoneIcon from '@/components/icons/NoneIcon.vue'
import ScriptIcon from '@/components/icons/ScriptIcon.vue'
import SparkleIcon from '@/components/icons/SparkleIcon.vue'
import { lockedControl } from '@/components/lockedAttributes'
import type { LaneRunner, LaneSection } from '@/shared/projectTypes'

const props = defineProps<{ section: LaneSection; runner: LaneRunner; lockedReason?: string }>()
const emit = defineEmits<{ switch: [runner: LaneRunner] }>()

const SECTION_NAMES: Record<LaneSection, string> = { agent: 'Agent', orchestrator: 'Orchestrator' }

const RUNNER_OPTIONS: { value: LaneRunner; name: string; icon: Component; tooltips: Record<LaneSection, string> }[] = [
  {
    value: 'agent',
    name: 'Agent',
    icon: SparkleIcon,
    tooltips: { agent: 'Agent: an agent works each ticket', orchestrator: 'Agent: an orchestrator watches the lane' }
  },
  {
    value: 'script',
    name: 'Script',
    icon: ScriptIcon,
    tooltips: { agent: 'Script: your script runs once per ticket', orchestrator: 'Script: your script runs once per launch' }
  },
  {
    value: 'none',
    name: 'None',
    icon: NoneIcon,
    tooltips: { agent: 'None: nothing runs for tickets', orchestrator: 'None: no orchestrator runs' }
  }
]

const switchTo = (runner: LaneRunner) => {
  if (runner !== props.runner) emit('switch', runner)
}
</script>

<template>
  <div class="runner-switch" :class="`is-${runner}`" role="group" :aria-label="`${SECTION_NAMES[section]} section runs`">
    <span class="runner-switch-slider" aria-hidden="true" />
    <button
      v-for="option in RUNNER_OPTIONS"
      :key="option.value"
      type="button"
      :aria-label="option.name"
      :aria-pressed="runner === option.value"
      :title="option.tooltips[section]"
      v-bind="lockedControl(lockedReason)"
      @click="switchTo(option.value)"
    >
      <component :is="option.icon" />
    </button>
  </div>
</template>
