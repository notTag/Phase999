import { computed } from 'vue'

import { boardLanesWithUnassigned } from '@/shared/projectTypes'
import { sortPromptProposals } from '@/shared/promptProposals'
import { usePromptProposalsStore } from '@/stores/promptProposals'
import type { useBoardContext } from './boardContext'

type ProposalContext = Pick<ReturnType<typeof useBoardContext>, 'projectPath' | 'board' | 'preferences'>

export const usePromptProposals = ({ projectPath, board, preferences }: ProposalContext) => {
  const proposalsStore = usePromptProposalsStore()
  const files = computed(() => proposalsStore.filesByProject[projectPath.value] ?? [])
  const knownLaneIds = computed(() => boardLanesWithUnassigned(board.value).map((lane) => lane.id))
  const sortedProposals = computed(() => sortPromptProposals(files.value, knownLaneIds.value))
  const dismissedKeys = computed(() => preferences.value.dismissedPromptProposals ?? [])
  return { files, sortedProposals, dismissedKeys }
}
