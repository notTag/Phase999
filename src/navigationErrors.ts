import type { Router } from 'vue-router'

import { useProjectsStore } from './stores/projects'

export const PAGE_LOAD_ERROR = 'Could not open that page. Reload the app and try again.'

export const showNavigationErrors = (router: Router) =>
  router.onError(() => {
    useProjectsStore().error = PAGE_LOAD_ERROR
  })
