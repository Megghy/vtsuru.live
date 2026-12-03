import { fileURLToPath } from 'node:url'

import type { Plugin } from 'vite'

import { createAppViteConfig } from '../../tooling/vite.shared.ts'

const obsStoreWidgetDevPlugin: Plugin = {
  name: 'vtsuru-obs-store-dev-rewrite',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      const url = req.url ?? ''
      if (/^\/obs-store\/(?!.*-manage(?:\/|\?|$))[^/?]+/.test(url)) {
        const queryIndex = url.indexOf('?')
        req.url = queryIndex >= 0 ? `/obs/index.html${url.slice(queryIndex)}` : '/obs/index.html'
      }
      next()
    })
  },
}

export default {
  ...createAppViteConfig({
    host: 'obs',
    base: '/obs/',
    outDir: 'dist/obs',
    port: 5201,
    extraPlugins: [obsStoreWidgetDevPlugin],
  }),
  publicDir: fileURLToPath(new URL('public', import.meta.url)),
}
