import path from 'node:path'
import { fileURLToPath } from 'node:url'

import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig, type PluginOption, type ProxyOptions, type UserConfig } from 'vite'

const toolingDir = path.dirname(fileURLToPath(import.meta.url))
export const repoRoot = path.resolve(toolingDir, '..')

export interface AppViteOptions {
  host: 'studio' | 'obs' | 'public-page' | 'desktop'
  base: string
  outDir: string
  port: number
  copyPublicDir?: boolean
  extraPlugins?: PluginOption[]
  proxy?: Record<string, string | ProxyOptions>
}

export function createAppViteConfig(options: AppViteOptions): UserConfig {
  const plugins: PluginOption[] = [
    tailwindcss(),
    react(),
    babel({
      presets: [reactCompilerPreset()],
    }),
  ]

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
            ],
          },
        },
      },
    },
  })
}
