import './legacyPreferences'

import { createPinia } from 'pinia'
import { createApp } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'

import App from './App.vue'
import { ignoreHeldEnterOnButtons } from './heldEnter'
import { showNavigationErrors } from './navigationErrors'
import { webBridge } from './services/webBridge'
import { applyUiDemo, closeSettingsOnNavigation } from './uiDemo'
import DashboardView from './views/DashboardView.vue'
import './styles/index.css'

// The web build has no preload; install the HTTP bridge before anything reads
// window.phase999. MODE is a build-time constant, so desktop builds drop it.
if (import.meta.env.MODE === 'web') window.phase999 = webBridge

// Before mount so stored UI Demo values paint on the first frame.
applyUiDemo()

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: DashboardView },
    { path: '/board/:projectPath', component: () => import('./views/BoardView.vue') }
  ]
})

closeSettingsOnNavigation(router)
showNavigationErrors(router)

ignoreHeldEnterOnButtons()

createApp(App).use(createPinia()).use(router).mount('#app')
