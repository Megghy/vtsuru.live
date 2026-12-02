import { createAppViteConfig } from '../../tooling/vite.shared.ts'

export default createAppViteConfig({
  host: 'studio',
  base: '/',
  outDir: 'dist',
  port: 5200,
  enableUno: true,
  copyPublicDir: true,
  proxy: {
    // 精确匹配 /obs、/obs/* 与 /obs-store/<widget>（排除 /obs-store 首页与 *-manage 控制台）
    '^/obs(?:/|$)': {
      target: 'http://127.0.0.1:5201',
      ws: true,
      rewrite: (path) => path.replace(/^\/obs(?=\?|$)/, '/obs/'),
    },
    '^/obs-store/(?!.*-manage(?:/|\\?|$))[^/?]+': {
      target: 'http://127.0.0.1:5201',
      ws: true,
    },
    // 匹配 /_public/*、/%40*、/user/* 与用户公开页 /@*，避开 Vite 内部 /@vite /@react-refresh /@fs /@id
    '^/(?:_public(?:/|$)|%40|user/|@(?!vite(?:/|$)|react-refresh(?:/|$)|fs(?:/|$)|id(?:/|$)))': {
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
