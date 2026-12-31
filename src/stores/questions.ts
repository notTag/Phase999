import { defineStore } from 'pinia'

import { phase999Api } from '@/services/phase999Api'
import { ipcErrorMessage } from '@/shared/ipcError'
import { isUndelivered, type Question, type QuestionChange } from '@/shared/projectTypes'

type SendOutcome = 'sent' | 'too-late' | 'failed'

const reasonOf = (error: unknown) => ipcErrorMessage(error).replace(/\.$/, '')

const isUserTypingAnswer = () => document.activeElement?.matches('.question textarea') ?? false

const readsInProgress = new Map<string, Promise<void>>()
const projectsToReadAgain = new Set<string>()

const existingQuestionIn = (change: QuestionChange | null): Question => {
  if (!change) throw new Error('This question no longer exists')
  return change.question
}

export const undeliveredTicketAgentAnswers = async (projectPath: string): Promise<Question[]> => {
  try {
    const questions = await phase999Api.listQuestions(projectPath)
    return questions.filter((question) => question.asker === 'ticket-agent' && isUndelivered(question))
  } catch {
    return []
  }
}

export const useQuestionsStore = defineStore('questions', {
  state: () => ({
    questionsByProject: {} as Record<string, Question[]>,
    loadErrorByProject: {} as Record<string, string | undefined>,
    draftById: {} as Record<string, string>,
    errorById: {} as Record<string, string | undefined>,
    sendingById: {} as Record<string, boolean>,
    shownProjectPath: null as string | null,
    hasSkippedReload: false
  }),

  actions: {
    load(projectPath: string): Promise<void> {
      projectsToReadAgain.add(projectPath)
      const readInProgress = readsInProgress.get(projectPath)
      if (readInProgress) return readInProgress
      const read = this.readUntilCurrent(projectPath).finally(() => readsInProgress.delete(projectPath))
      readsInProgress.set(projectPath, read)
      return read
    },

    async readUntilCurrent(projectPath: string) {
      while (projectsToReadAgain.delete(projectPath)) {
        try {
          const questions = await phase999Api.listQuestions(projectPath)
          if (projectsToReadAgain.has(projectPath)) continue
          this.showQuestions(projectPath, questions)
          this.loadErrorByProject[projectPath] = undefined
        } catch (error) {
          this.loadErrorByProject[projectPath] = reasonOf(error)
        }
      }
    },

    async reloadShown() {
      if (!this.shownProjectPath) return
      this.hasSkippedReload = isUserTypingAnswer()
      if (!this.hasSkippedReload) await this.load(this.shownProjectPath)
    },

    async catchUpOnSkippedReload() {
      if (this.hasSkippedReload) await this.reloadShown()
    },

    showQuestions(projectPath: string, questions: Question[]) {
      for (const { id, answer } of questions) {
        if (answer !== undefined && answer === this.draftById[id]) this.forgetDraft(id)
      }
      this.questionsByProject[projectPath] = questions
    },

    showQuestion(changed: Question) {
      const questions = this.questionsByProject[changed.projectPath] ?? []
      const updated = questions.map((question) => (question.id === changed.id ? changed : question))
      this.showQuestions(changed.projectPath, updated)
      void this.load(changed.projectPath)
    },

    forgetDraft(id: string) {
      delete this.draftById[id]
      delete this.errorById[id]
    },

    async sendAnswer(id: string): Promise<SendOutcome> {
      const answer = this.draftById[id]
      this.sendingById[id] = true
      this.errorById[id] = undefined
      try {
        const question = existingQuestionIn(await phase999Api.answerQuestion(id, answer))
        this.showQuestion(question)
        return question.answer === answer ? 'sent' : 'too-late'
      } catch (error) {
        this.errorById[id] = `Couldn't save the answer: ${reasonOf(error)}. Your text is still here. Try Send again.`
        return 'failed'
      } finally {
        delete this.sendingById[id]
      }
    },

    async reopen(id: string): Promise<boolean> {
      this.errorById[id] = undefined
      try {
        const question = existingQuestionIn(await phase999Api.reopenQuestion(id))
        this.showQuestion(question)
        return question.state === 'open'
      } catch (error) {
        this.errorById[id] = `Couldn't reopen the question: ${reasonOf(error)}.`
        return false
      }
    }
  }
})
