<script lang="ts">
export const CHECKING = 'Checking…'
export const NONE_ACTIVE = 'None active'
export const CHECK_FAILED = "Couldn't check. Reopen this window to try again."
</script>

<script setup lang="ts">
import { onMounted, ref, useId } from 'vue'

defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()

const titleId = useId()
const closeButton = ref<HTMLButtonElement | null>(null)

const focusClose = () => closeButton.value?.focus()
defineExpose({ focusClose })

onMounted(focusClose)
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <section class="modal open-tab-modal" role="dialog" aria-modal="true" :aria-labelledby="titleId">
      <header class="open-tab-header">
        <h2 :id="titleId" :title="title">{{ title }}</h2>
        <button
          ref="closeButton"
          type="button"
          class="secondary icon-button"
          title="Close (Esc)"
          aria-label="Close"
          @click="emit('close')"
        >
          ×
        </button>
      </header>
      <slot name="notice" />
      <div class="open-tab-lists">
        <slot />
      </div>
    </section>
  </div>
</template>
