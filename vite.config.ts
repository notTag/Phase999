import { fileURLToPath, URL } from 'node:url'

import vue from '@vitejs/plugin-vue'
import { configDefaults, defineConfig } from 'vitest/config'

// `--mode web` builds the browser app served by electron/web/server.ts: absolute
// asset paths (served from /) and its own outDir so it never overwrites the
// desktop renderer.
const API_ONLY_TESTS = ['electron/**/*.api.test.ts', 'evals/static/**/*.api.test.ts']
const API_TESTS = [
  'electron/ipcHandlers.test.ts',
  'electron/lanePromptFolder.test.ts',
  'electron/storage/nextLaneOnMove.test.ts',
  'electron/storage/noWorkflowLane.test.ts',
  'electron/storage/storage.test.ts',
  'electron/storage/trash.test.ts',
  'electron/web/server.test.ts',
  ...API_ONLY_TESTS
]
const RUNS_API_TESTS = Boolean(process.env.TEST_DATABASE_URL || process.env.CI)
const TEST_GIT_CONFIG = fileURLToPath(new URL('./electron/testing/test.gitconfig', import.meta.url))

export default defineConfig(({ mode }) => ({
  plugins: [vue()],
  base: mode === 'web' ? '/' : './',
  build: {
    outDir: mode === 'web' ? 'out/web' : 'out/renderer'
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@shared': fileURLToPath(new URL('./src/shared', import.meta.url))
    }
  },
  test: {
    env: { GIT_CONFIG_GLOBAL: TEST_GIT_CONFIG, GIT_CONFIG_NOSYSTEM: '1' },
    // Behavioral evals run real agents; they're opt-in via `bun run eval`.
    // .worktrees/ holds full checkouts of other branches; collecting them runs
    // every suite once per worktree and hangs the run.
    exclude: [...configDefaults.exclude, 'evals/behavioral/**', 'scripts/go-cli.test.mjs', '.worktrees/**'],
    projects: [
      { extends: true, test: { name: 'app', exclude: API_ONLY_TESTS } },
      ...(RUNS_API_TESTS
        ? [
            {
              extends: true as const,
              test: { name: 'api', include: API_TESTS, globalSetup: './electron/storage/testing/apiServer.ts', testTimeout: 30_000 }
            }
          ]
        : [])
    ]
  },
  server: {
    host: '127.0.0.1',
    strictPort: true
  }
}))
