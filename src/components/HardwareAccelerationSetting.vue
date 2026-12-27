<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { project999Api } from '@/services/project999Api'
import { ipcErrorMessage } from '@/shared/ipcError'
import type { HardwareAccelerationStatus } from '@/shared/launchSettings'

const status = ref<HardwareAccelerationStatus | null>(null)
const actionError = ref<string | null>(null)
const restarting = ref(false)

const override = computed(() => status.value?.override ?? null)
const isChecked = computed(() => (status.value?.saved ?? true) && !override.value)
const needsRestart = computed(() => {
  if (!status.value || override.value) return false
  return status.value.saved !== status.value.launchedWith
})
const describedBy = computed(() =>
  override.value ? 'hardware-acceleration-hint hardware-acceleration-override' : 'hardware-acceleration-hint'
)

const save = async (event: Event) => {
  const checkbox = event.target as HTMLInputElement
  actionError.value = null
  try {
    status.value = await project999Api.setHardwareAcceleration(checkbox.checked)
  } catch (error) {
    checkbox.checked = isChecked.value
    actionError.value = `Couldn't save: ${ipcErrorMessage(error)}. The setting wasn't changed. Try again.`
  }
}

const restart = async () => {
  restarting.value = true
  actionError.value = null
  try {
    await project999Api.relaunchApp()
  } catch (error) {
    restarting.value = false
    actionError.value = `Couldn't restart: ${ipcErrorMessage(error)}`
  }
}

onMounted(async () => {
  status.value = await project999Api.hardwareAccelerationStatus()
})
</script>

<template>
  <section class="hardware-acceleration" aria-labelledby="rendering-heading">
    <p id="rendering-heading" class="eyebrow">Rendering</p>
    <label>
      <input
        type="checkbox"
        :checked="isChecked"
        :disabled="!status || Boolean(override)"
        :aria-describedby="describedBy"
        @change="save"
      />
      Use hardware acceleration
    </label>
    <p id="hardware-acceleration-hint" class="field-hint">
      Turn it off if text looks scrambled. Applies to every board and window.
    </p>
    <p v-if="actionError" class="field-hint field-error" role="alert">{{ actionError }}</p>
    <div v-if="override" id="hardware-acceleration-override" class="hardware-acceleration-note">
      <span>Off for this launch: <code>{{ override }}</code> is set. Reopen the app without it to change this.</span>
    </div>
    <div v-else-if="needsRestart" class="hardware-acceleration-note" role="status">
      <span>Restart Project999 to apply</span>
      <button v-if="status?.canRelaunch" type="button" class="secondary" :disabled="restarting" @click="restart">
        {{ restarting ? 'Restarting…' : 'Restart now' }}
      </button>
    </div>
  </section>
</template>
