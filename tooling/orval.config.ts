import { defineConfig } from 'orval'

const BINARY_PATH =
  /\/api\/tts\/(azure|mimo|synthesize|mimo\/preview|mimo\/custom)$|\/api\/schedule\/\{id\}\.ics$|\/api\/vtsuru\/gen-face\//

const EXTRA_MEDIA = new Set(['text/json', 'text/plain', 'application/*+json'])

function stripExtraMedia(content?: Record<string, unknown>): void {
  if (!content) return
  for (const type of Object.keys(content)) {
    if (EXTRA_MEDIA.has(type)) {
      delete content[type]
    }
  }
}

export default defineConfig({
  vtsuru: {
    input: {
      target: '../openapi.json',
      override: {
        transformer(spec) {
          if (!spec.paths) return spec
          for (const routePath of Object.keys(spec.paths)) {
            if (BINARY_PATH.test(routePath)) {
              delete spec.paths[routePath]
              continue
            }
            const item = spec.paths[routePath]
            if (!item || typeof item !== 'object') continue
            for (const op of Object.values(item)) {
              if (!op || typeof op !== 'object') continue
              const record = op as {
                requestBody?: { content?: Record<string, unknown> }
                responses?: Record<string, { content?: Record<string, unknown> }>
              }
              stripExtraMedia(record.requestBody?.content)
              if (!record.responses) continue
              for (const response of Object.values(record.responses)) {
                stripExtraMedia(response?.content)
              }
            }
          }
          return spec
        },
      },
    },
    output: {
      mode: 'tags-split',
      target: '../packages/api/src/generated/endpoints.ts',
      schemas: '../packages/api/src/generated/model',
      client: 'fetch',
      indexFiles: true,
      override: {
        enumGenerationType: 'const',
        mutator: {
          path: '../packages/api/src/client.ts',
          name: 'vtsuruMutator',
        },
        fetch: {
          includeHttpResponseReturnType: false,
        },
      },
    },
  },
})
