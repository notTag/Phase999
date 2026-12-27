/// <reference types="vite/client" />

import type { Phase999Bridge } from './shared/bridgeApi'

declare global {
  interface Window {
    phase999?: Phase999Bridge
  }
}
