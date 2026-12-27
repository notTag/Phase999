<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { phase999Api } from '@/services/phase999Api'
import { ipcErrorMessage } from '@/shared/ipcError'
import type { HardwareAccelerationStatus } from '@/shared/launchSettings'

const status = ref<HardwareAccelerationStatus | null>(null)
const actionError = ref<string | null>(null)
const restarting = ref(false)

const needsRestart = computed(() => status.value?.saved !== status.value?.launchedWith)

const save = async (event: Event) => {
  const checkbox = event.target as HTMLInputElement
  actionError.value = null
  try {
    status.value = await phase999Api.setHardwareAcceleration(checkbox.checked)
  } catch (error) {
    checkbox.checked = status.value!.saved
    actionError.value = `Couldn't save: ${ipcErrorMessage(error)}. The setting wasn't changed. Try again.`
  }
}

const restart = async () => {
  restarting.value = true
  actionError.value = null
  try {
    await phase999Api.relaunchApp()
  } catch (error) {
    restarting.value = false
    actionError.value = `Couldn't restart: ${ipcErrorMessage(error)}`
  }
}

onMounted(async () => {
  status.value = await phase999Api.hardwareAccelerationStatus()
})
</script>

<template>
  <section v-if="status && !status.forcedOff" class="hardware-acceleration" aria-labelledby="rendering-heading">
    <p id="rendering-heading" class="eyebrow">Rendering</p>
    <label>
      <input
        type="checkbox"
        :checked="status.saved"
        aria-describedby="hardware-acceleration-hint"
        @change="save"
      />
      Use hardware acceleration
    </label>
    <p id="hardware-acceleration-hint" class="field-hint">
      Turn it off if text looks scrambled. Applies to every board and window.
    </p>
    <p v-if="actionError" class="field-hint field-error" role="alert">{{ actionError }}</p>
    <div v-if="needsRestart" class="hardware-acceleration-note" role="status">
      <span>Restart Phase999 to apply</span>
      <button v-if="status.canRelaunch" type="button" class="secondary" :disabled="restarting" @click="restart">
        {{ restarting ? 'Restarting…' : 'Restart now' }}
      </button>
    </div>
  </section>
</template>
