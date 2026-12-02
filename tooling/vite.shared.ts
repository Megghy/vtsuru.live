import path from 'node:path'
import { fileURLToPath } from 'node:url'

import babel from '@rolldown/plugin-babel'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import UnoCSS from 'unocss/vite'
import { defineConfig, type PluginOption, type ProxyOptions, type UserConfig } from 'vite'

import { presetVtsuru } from '../packages/ui/src/uno.preset.ts'

const toolingDir = path.dirname(fileURLToPath(import.meta.url))
export const repoRoot = path.resolve(toolingDir, '..')

export interface AppViteOptions {
  host: 'studio' | 'obs' | 'public-page' | 'desktop'
  base: string
  outDir: string
  port: number
  enableUno?: boolean
  copyPublicDir?: boolean
  extraPlugins?: PluginOption[]
  proxy?: Record<string, string | ProxyOptions>
}

export function createAppViteConfig(options: AppViteOptions): UserConfig {
  const plugins: PluginOption[] = [
    react(),
    babel({
      presets: [reactCompilerPreset()],
    }),
  ]

  if (options.enableUno !== false) {
    plugins.push(
      UnoCSS({
        presets: [presetVtsuru()],
        content: {
          filesystem: [
            path.resolve(repoRoot, 'packages/ui/src/**/*.{ts,tsx}'),
            path.resolve(repoRoot, `apps/${options.host}/src/**/*.{ts,tsx}`),
          ],
        },
      }),
    )
  }

  if (options.extraPlugins) {
    plugins.push(...options.extraPlugins)
  }

  return defineConfig({
    base: options.base,
    publicDir: options.copyPublicDir ? path.resolve(repoRoot, 'public') : false,
    plugins,
    server: {
      host: '127.0.0.1',
      port: options.port,
      strictPort: true,
      proxy: options.proxy,
    },
    build: {
      outDir: path.resolve(repoRoot, options.outDir),
      emptyOutDir: true,
      target: 'es2022',
      sourcemap: false,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'framework-vendor',
                test: /node_modules[\\/](react|react-dom|scheduler|@tanstack[\\/]react-router|@tanstack[\\/]react-query|jotai|@base-ui[\\/]react|sonner)[\\/]/,
                priority: 30,
              },
              {
                name: 'monaco',
                test: /node_modules[\\/]monaco-editor[\\/]/,
                priority: 25,
              },
              {
                name: 'heavy-media',
                test: /node_modules[\\/](three|echarts|@ffmpeg|onnxruntime-web|libpag|@rive-app|lottie-web)[\\/]/,
                priority: 20,
              },
            ],
          },
        },
      },
    },
  })
}
