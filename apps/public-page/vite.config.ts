import type { Plugin } from 'vite'

import { createAppViteConfig } from '../../tooling/vite.shared.ts'

function publicPageDevRewrite(): Plugin {
  return {
    name: 'vtsuru-public-page-dev-rewrite',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = req.url ?? ''
        if (
          url.startsWith('/%40') ||
          url.startsWith('/user/') ||
          (url.startsWith('/@') &&
            !url.startsWith('/@vite') &&
            !url.startsWith('/@react-refresh') &&
            !url.startsWith('/@fs') &&
            !url.startsWith('/@id'))
        ) {
          req.url = '/_public/index.html'
        }
        next()
      })
    },
  }
}

export default createAppViteConfig({
  host: 'public-page',
  base: '/_public/',
  outDir: 'dist/_public',
  port: 5202,
  enableUno: true,
  extraPlugins: [publicPageDevRewrite()],
})
