import { defineStore } from 'pinia'

import { phase999Api } from '@/services/phase999Api'
import type { PromptProposalFile } from '@/shared/promptProposals'

export const usePromptProposalsStore = defineStore('promptProposals', {
  state: () => ({
    filesByProject: {} as Record<string, PromptProposalFile[]>,
    shownReadByProject: {} as Record<string, number>,
    startedReadCount: 0
  }),

  actions: {
    async load(projectPath: string) {
      this.startedReadCount += 1
      const readNumber = this.startedReadCount
      try {
        const files = await phase999Api.promptProposals(projectPath)
        const newerReadIsShown = (this.shownReadByProject[projectPath] ?? 0) > readNumber
        if (newerReadIsShown) return
        this.filesByProject[projectPath] = files
        this.shownReadByProject[projectPath] = readNumber
      } catch (error) {
        console.warn('Could not read prompt proposals', error)
      }
    }
  }
})
