import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import vue from '@vitejs/plugin-vue'
import { configDefaults, defineConfig } from 'vitest/config'

import { customHtmlSandboxLibsPlugin } from './scripts/customHtmlSandboxLibsPlugin.ts'

const root = path.dirname(fileURLToPath(import.meta.url))

// Files matching DOM tokens, Vue SFC imports, or an explicit @vitest-environment directive run in happy-dom/jsdom;
// all other pure TS tests run directly in node without DOM environment startup overhead.
const DOM_REQUIRED_RE =
  /@vitest-environment\s+(?:jsdom|happy-dom)|\b(?:mount|shallowMount|@vue\/test-utils|document\.|window\.|HTMLElement|Element|DOMParser|createElement|localStorage|sessionStorage|navigator\.|location\.|FileReader|ResizeObserver|IntersectionObserver|matchMedia|requestAnimationFrame|getComputedStyle|AudioContext|KeyboardEvent|MouseEvent|CustomEvent|MutationObserver|HTMLIFrameElement|DOMPurify)\b|(?:from|import\s*\()\s*['"][^'"]+\.vue['"]/

// Only tests that mutate module mocks, raw global descriptors, or require jsdom need per-file module isolation.
// vi.spyOn / vi.stubGlobal / vi.stubEnv are restored automatically in src/test/setup.ts afterEach.
const ISOLATION_REQUIRED_RE =
  /vi\.(?:mock|doMock|unmock|resetModules)|Object\.defineProperty\s*\(\s*(?:window|globalThis|document|navigator)|@vitest-environment\s+jsdom/

function collectTestFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      collectTestFiles(full, out)
    } else if (entry.name.endsWith('.test.ts') || entry.name.endsWith('.spec.ts')) {
      out.push(path.relative(root, full).replaceAll('\\', '/'))
    }
  }
  return out
}

function classifyTests() {
  const nodeFast: string[] = []
  const domFast: string[] = []
  const nodeIsolated: string[] = []

  const allFiles = [
    ...collectTestFiles(path.join(root, 'packages')),
    ...collectTestFiles(path.join(root, 'src')),
  ]

  for (const rel of allFiles) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8')
    const needsDom = !/@vitest-environment\s+node\b/.test(src) && DOM_REQUIRED_RE.test(src)
    if (ISOLATION_REQUIRED_RE.test(src)) {
      if (!needsDom) nodeIsolated.push(rel)
    } else {
      ;(needsDom ? domFast : nodeFast).push(rel)
    }
  }

  return { nodeFast, domFast, nodeIsolated }
}

const { nodeFast, domFast, nodeIsolated } = classifyTests()
const maxWorkers = Math.min(18, Math.max(2, os.availableParallelism()))

const happyDomEnvironmentOptions = {
  happyDOM: {
    settings: {
      disableCSSFileLoading: true,
      disableJavaScriptFileLoading: true,
      disableIframePageLoading: true,
      handleDisabledFileLoadingAsSuccess: true,
    },
  },
}

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(root, 'src'),
      '@vtsuru/danmaku': path.resolve(root, 'packages/danmaku/src/index.ts'),
      'worker-timers': path.resolve(root, 'src/test/workerTimersMock.ts'),
    },
  },
  plugins: [customHtmlSandboxLibsPlugin(), vue()],
  test: {
    globals: true,
    pool: 'threads',
    maxWorkers,
    setupFiles: ['src/test/setup.ts'],
    server: { deps: { inline: ['@vtsuru/danmaku'] } },
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          isolate: false,
          include: nodeFast,
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'happy-dom',
          environmentOptions: happyDomEnvironmentOptions,
          isolate: false,
          include: domFast,
        },
      },
      {
        extends: true,
        test: {
          name: 'isolated-node',
          environment: 'node',
          isolate: true,
          include: nodeIsolated,
        },
      },
      {
        extends: true,
        test: {
          name: 'isolated-dom',
          environment: 'happy-dom',
          environmentOptions: happyDomEnvironmentOptions,
          isolate: true,
          // Catch-all pattern ensures newly created test files in watch mode run safely in isolated happy-dom.
          include: ['packages/**/*.{test,spec}.ts', 'src/**/*.{test,spec}.ts'],
          exclude: [...configDefaults.exclude, ...nodeFast, ...domFast, ...nodeIsolated],
        },
      },
    ],
  },
})
