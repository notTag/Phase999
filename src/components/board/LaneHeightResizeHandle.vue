<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

defineProps<{ upperLaneName: string; lowerLaneName: string }>()

const handleElement = ref<HTMLElement | null>(null)
const upperSharePercent = ref(50)

const measureUpperShare = () => {
  const upperLane = handleElement.value?.parentElement
  const lowerLane = upperLane?.nextElementSibling
  if (!upperLane || !lowerLane) return
  const upperHeight = upperLane.getBoundingClientRect().height
  const lowerHeight = lowerLane.getBoundingClientRect().height
  const pairHeight = upperHeight + lowerHeight
  if (pairHeight > 0) upperSharePercent.value = Math.round((upperHeight / pairHeight) * 100)
}

const laneSizeObserver = new ResizeObserver(measureUpperShare)

onMounted(() => {
  const upperLane = handleElement.value?.parentElement
  const lowerLane = upperLane?.nextElementSibling
  if (upperLane) laneSizeObserver.observe(upperLane)
  if (lowerLane) laneSizeObserver.observe(lowerLane)
})
onBeforeUnmount(() => laneSizeObserver.disconnect())
</script>

<template>
  <div
    ref="handleElement"
    class="lane-height-resize-handle"
    role="separator"
    aria-orientation="horizontal"
    :aria-label="`Resize ${upperLaneName} and ${lowerLaneName}`"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="upperSharePercent"
    tabindex="0"
  />
</template>
