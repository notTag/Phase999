import { defineStore } from 'pinia'

import { phase999Api } from '@/services/phase999Api'
import type { ReleaseRun } from '@/shared/release'

export const useReleaseStore = defineStore('release', {
  state: () => ({
    availableByProject: {} as Record<string, boolean>,
    runByProject: {} as Record<string, ReleaseRun>,
    isFollowingProgress: false
  }),

  actions: {
    runOf(projectPath: string): ReleaseRun | null {
      return this.runByProject[projectPath] ?? null
    },

    keepRun(run: ReleaseRun) {
      this.runByProject[run.projectPath] = run
    },

    followProgress() {
      if (this.isFollowingProgress) return
      this.isFollowingProgress = true
      phase999Api.onReleaseProgress((run) => this.keepRun(run))
    },

    async load(projectPath: string) {
      if (!phase999Api.canRelease()) return
      this.followProgress()
      const { available, run } = await phase999Api.releaseStatus(projectPath)
      this.availableByProject[projectPath] = available
      if (run) this.keepRun(run)
    },

    check(projectPath: string) {
      return phase999Api.checkRelease(projectPath)
    },

    async start(projectPath: string, checkId: string) {
      await phase999Api.runRelease(projectPath, checkId)
    }
  }
})
