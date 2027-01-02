<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

import { phase999Api } from '@/services/phase999Api'
import { errorMessage } from '@/shared/errorMessage'
import { isAgentStartLimit, MAX_AGENT_START_LIMIT, MIN_AGENT_START_LIMIT } from '@/shared/launchSettings'
import { plural } from '@/shared/projectTypes'

const savedLimit = ref<number | null>(null)
const limitField = ref<HTMLInputElement | null>(null)
const saveError = ref<string | null>(null)
let isSaving = false

const showSavedLimit = () => {
  if (limitField.value) limitField.value.value = String(savedLimit.value)
}

const save = async (limit: number) => {
  if (isSaving || !isAgentStartLimit(limit)) return showSavedLimit()
  isSaving = true
  saveError.value = null
  try {
    savedLimit.value = await phase999Api.setAgentStartLimit(limit)
  } catch (error) {
    saveError.value = `Couldn't save: ${errorMessage(error)}. The setting wasn't changed. Try again.`
  } finally {
    isSaving = false
    showSavedLimit()
  }
}

const loadSavedLimit = async () => {
  savedLimit.value = await phase999Api.agentStartLimit()
}

onMounted(() => {
  window.addEventListener('focus', loadSavedLimit)
  return loadSavedLimit()
})
onBeforeUnmount(() => window.removeEventListener('focus', loadSavedLimit))
</script>

<template>
  <section v-if="savedLimit !== null" class="agent-start-limit" aria-labelledby="agents-heading">
    <p id="agents-heading" class="eyebrow">Agents</p>
    <div class="agent-start-limit-row">
      <label id="agent-start-limit-caption" for="agent-start-limit">Agents starting at once</label>
      <div class="poll-stepper" role="group" data-repeats-while-held aria-labelledby="agent-start-limit-caption">
        <button
          type="button"
          aria-label="Decrease agents starting at once"
          :aria-disabled="savedLimit === MIN_AGENT_START_LIMIT"
          @click="save(savedLimit - 1)"
        >−</button>
        <span class="poll-stepper-value">
          <input
            id="agent-start-limit"
            ref="limitField"
            type="number"
            :min="MIN_AGENT_START_LIMIT"
            :max="MAX_AGENT_START_LIMIT"
            step="1"
            :value="savedLimit"
            aria-describedby="agent-start-limit-hint"
            @change="save(($event.target as HTMLInputElement).valueAsNumber)"
            @keydown.esc.stop="($event.target as HTMLInputElement).blur()"
          />
        </span>
        <span class="poll-stepper-status" aria-live="polite">{{ plural(savedLimit, 'agent') }}</span>
        <button
          type="button"
          aria-label="Increase agents starting at once"
          :aria-disabled="savedLimit === MAX_AGENT_START_LIMIT"
          @click="save(savedLimit + 1)"
        >+</button>
      </div>
    </div>
    <p id="agent-start-limit-hint" class="field-hint">
      {{ MIN_AGENT_START_LIMIT }} to {{ MAX_AGENT_START_LIMIT }}. Lower it if agents fail to launch. Doesn't limit how many run. Applies to every board on this Mac.
    </p>
    <p v-if="saveError" class="field-hint field-error" role="alert">{{ saveError }}</p>
  </section>
</template>
