<script setup lang="ts">
import { computed } from 'vue'

import { useProjectsStore } from '@/stores/projects'

const store = useProjectsStore()

const label = computed(() => {
  const progress = store.scanProgress
  if (!progress) return 'Scanning...'
  const folderWord = progress.directoriesSeen === 1 ? 'folder' : 'folders'
  return `Scanned ${progress.directoriesSeen} ${folderWord}`
})
</script>

<template>
  <span class="scan-progress" :title="store.scanProgress?.currentPath">
    <span>{{ label }}</span>
    <span v-if="store.scanProgress" class="scan-progress-path">{{ store.scanProgress.currentPath }}</span>
  </span>
</template>
