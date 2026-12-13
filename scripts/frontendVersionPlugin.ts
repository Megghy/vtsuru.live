import type { Plugin } from 'vite'

export interface FrontendBuildVersion {
  version: string
  builtAt: string
}

function formatUtcTimestamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}_${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`
}

const EXPLICIT_TIMEZONE_RE = /(?:Z|[+-]\d{2}:?\d{2})$/i

export function resolveFrontendBuildVersion(
  env: Record<string, string | undefined> = process.env,
  now: Date = new Date(),
): FrontendBuildVersion {
  const rawBuiltAt = env.BUILD_TIME?.trim()
  const parsedBuiltAt = rawBuiltAt && EXPLICIT_TIMEZONE_RE.test(rawBuiltAt) ? Date.parse(rawBuiltAt) : Number.NaN
  const builtAtDate = Number.isNaN(parsedBuiltAt) ? now : new Date(parsedBuiltAt)
  const builtAt = builtAtDate.toISOString()

  const rawVersion = env.BUILD_VERSION?.trim()
  const version = rawVersion || formatUtcTimestamp(builtAtDate)

  return { version, builtAt }
}

export function frontendVersionPlugin(info: FrontendBuildVersion): Plugin {
  return {
    name: 'frontend-version',
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: { name: 'vtsuru-version', content: info.version },
          injectTo: 'head',
        },
        {
          tag: 'meta',
          attrs: { name: 'vtsuru-built-at', content: info.builtAt },
          injectTo: 'head',
        },
      ]
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: `${JSON.stringify(info, null, 2)}\n`,
      })
    },
  }
}
