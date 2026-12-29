<script setup lang="ts">
import { computed, useId } from 'vue'

const props = defineProps<{ pressed: boolean; explanation: string; overridingLaneName?: string }>()
defineEmits<{ toggle: [] }>()

const explanationId = useId()
const isOverridden = computed(() => props.pressed && props.overridingLaneName !== undefined)
const overriddenHint = computed(
  () => `Off here: ${props.overridingLaneName} has Full auto off. This ticket's own setting is ON — click to turn it off.`
)
const stateLabel = computed(() => {
  if (isOverridden.value) return 'On · lane off'
  return props.pressed ? 'On' : 'Off'
})
const stateHint = computed(() => {
  if (isOverridden.value) return overriddenHint.value
  return props.pressed ? 'Full auto is ON — click to turn off.' : 'Full auto is OFF — click to turn on.'
})
const description = computed(() =>
  isOverridden.value ? `${overriddenHint.value} ${props.explanation}` : props.explanation
)
const tooltip = computed(() => `${stateHint.value}\n\n${props.explanation}`)
</script>

<template>
  <button
    type="button"
    class="full-auto-toggle"
    :class="{ 'is-overridden': isOverridden }"
    :aria-pressed="pressed"
    :title="tooltip"
    :aria-describedby="explanationId"
    @click="$emit('toggle')"
  >
    Full auto: {{ stateLabel }}
    <span :id="explanationId" hidden>{{ description }}</span>
  </button>
</template>
