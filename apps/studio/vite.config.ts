import { createAppViteConfig } from '../../tooling/vite.shared.ts'

export default createAppViteConfig({
  host: 'studio',
  base: '/',
  outDir: 'dist',
  port: 5200,
  enableUno: true,
  copyPublicDir: true,
  proxy: {
    // 精确匹配 /obs 与 /obs/*，避免误吞 /obs-store 等主站路由
    '^/obs(?:/|$)': {
      target: 'http://127.0.0.1:5201',
      ws: true,
      rewrite: (path) => path.replace(/^\/obs(?=\?|$)/, '/obs/'),
    },
    // 匹配 /_public/*、/%40* 与用户公开页 /@*，避开 Vite 内部 /@vite /@react-refresh /@fs /@id
    '^/(?:_public(?:/|$)|%40|@(?!vite(?:/|$)|react-refresh(?:/|$)|fs(?:/|$)|id(?:/|$)))': {
      target: 'http://127.0.0.1:5202',
      ws: true,
    },
    // 精确匹配 /client 与 /client/*
    '^/client(?:/|$)': {
      target: 'http://127.0.0.1:5203',
      ws: true,
      rewrite: (path) => path.replace(/^\/client(?=\?|$)/, '/client/'),
    },
  },
})
