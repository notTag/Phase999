import { computed, onBeforeUnmount, watch, type Ref } from 'vue'
import { openQuestionCount } from '@/shared/questions'
import type { ProjectBoard } from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'
import { useQuestionsStore } from '@/stores/questions'

export const useBoardQuestions = (projectPath: Ref<string>, board: Ref<ProjectBoard>) => {
  const projects = useProjectsStore()
  const questions = useQuestionsStore()

  watch(
    [projectPath, () => projects.loaded],
    ([path, isLoaded]) => {
      questions.shownProjectPath = isLoaded ? path : null
      void questions.reloadShown()
    },
    { immediate: true }
  )

  const ticketPlaces = computed(() => board.value.tickets.map(({ id, laneId }) => `${id}:${laneId}`).join())
  const reloadOnceMovesAreStored = async () => {
    await projects.pendingWritesSettled()
    await questions.reloadShown()
  }
  watch(ticketPlaces, reloadOnceMovesAreStored)

  onBeforeUnmount(() => (questions.shownProjectPath = null))

  const openCount = computed(() => openQuestionCount(questions.questionsByProject[projectPath.value] ?? []))
  return { openCount }
}
