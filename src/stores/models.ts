import { defineStore } from 'pinia'

import { phase999Api } from '@/services/phase999Api'
import type { DetectedModels, ModelDetection } from '@/shared/projectTypes'

export const useModelsStore = defineStore('models', {
  state: () => ({
    detected: {} as DetectedModels,
    fetchedAt: '',
    loading: false
  }),

  actions: {
    apply(detection: ModelDetection | undefined) {
      if (!detection) return
      this.detected = detection.models
      this.fetchedAt = detection.fetchedAt
    },

    async loadOnce() {
      if (this.fetchedAt || this.loading) return
      this.loading = true
      try {
        const detection = await phase999Api.detectedModels()?.catch(() => undefined)
        this.apply(detection)
      } finally {
        this.loading = false
      }
    },

    async refresh() {
      this.loading = true
      try {
        this.apply(await phase999Api.refreshModels())
      } finally {
        this.loading = false
      }
    }
  }
})
