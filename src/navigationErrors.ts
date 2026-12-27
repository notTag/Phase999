import type { Router } from 'vue-router'

import { useProjectsStore } from './stores/projects'

export const PAGE_LOAD_ERROR = 'Could not open that page. Reload the app and try again.'

const clearPageLoadError = () => {
  const store = useProjectsStore()
  if (store.error === PAGE_LOAD_ERROR) store.error = null
}

export const showNavigationErrors = (router: Router) => {
  router.onError(() => {
    useProjectsStore().error = PAGE_LOAD_ERROR
  })
  router.afterEach((_to, _from, failure) => {
    if (!failure) clearPageLoadError()
  })
}
