import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    root: fileURLToPath(new URL('..', import.meta.url)),
    include: ['scripts/go-cli.test.mjs'],
    testTimeout: 60_000,
    hookTimeout: 60_000
  }
})
