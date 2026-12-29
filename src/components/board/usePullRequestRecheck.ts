import { watch, type Ref } from 'vue'

export const PULL_REQUEST_RECHECK_MS = 5 * 60_000

export const usePullRequestRecheck = (
  projectPath: Readonly<Ref<string>>,
  githubUrl: Readonly<Ref<string | undefined>>,
  checkPullRequests: (projectPath: string) => Promise<void>
) => {
  watch(
    [projectPath, githubUrl],
    ([path, url], _previous, onCleanup) => {
      if (!url) return
      let isBoardOpen = true
      let nextCheck: ReturnType<typeof setTimeout> | undefined
      const checkThenWait = async () => {
        await checkPullRequests(path).catch(() => undefined)
        if (isBoardOpen) nextCheck = setTimeout(checkThenWait, PULL_REQUEST_RECHECK_MS)
      }
      onCleanup(() => {
        isBoardOpen = false
        clearTimeout(nextCheck)
      })
      void checkThenWait()
    },
    { immediate: true }
  )
}
