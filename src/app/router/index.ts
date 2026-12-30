import { ref } from 'vue'
import type { RouteRecordRaw } from 'vue-router'
import { createRouter, createWebHistory } from 'vue-router'

export const routerNavigationError = ref<string | null>(null)

import { isLoggedIn } from '@/api/account'
import { cookie } from '@/api/auth'
import { trackPageView } from '@/shared/services/analytics'
import { isStaleChunkMessage, reloadOnStaleChunk } from '@/shared/services/staleChunkReload'
import { useLoadingBarStore } from '@/app/store/useLoadingBarStore'

import client from './client'
import manage from './manage'
import obs from './obs'
import obs_store from './obs-store'
import open_live from './open-live'
import singlePage from './single-page'
import user from './user'

const routes: Array<RouteRecordRaw> = [
  {
    path: '/live',
    name: 'live-directory',
    component: async () => import('@/apps/web/pages/LiveDirectoryView.vue'),
    meta: { title: '直播与关注' },
  },
  {
    path: '/',
    name: 'index',
    component: async () => import('@/apps/web/pages/IndexView.vue'),
    meta: {
      title: 'B站主播工具与互动工作台',
    },
  },
  {
    path: '/verify',
    name: 'verify',
    component: async () => import('@/apps/web/pages/auth/VerifyView.vue'),
    meta: {
      title: '验证邮箱',
    },
  },
  {
    path: '/about',
    name: 'about',
    component: async () => import('@/apps/web/pages/AboutView.vue'),
    meta: {
      title: '关于',
    },
  },
  {
    path: '/support',
    name: 'support',
    component: async () => import('@/apps/web/pages/SupportView.vue'),
    meta: {
      title: '技术支持',
    },
  },
  {
    path: '/download',
    name: 'client-download',
    alias: ['/client-download'],
    component: async () => import('@/apps/web/pages/ClientDownloadView.vue'),
    meta: {
      title: '桌面客户端下载',
    },
  },
  {
    path: '/docs',
    name: 'docs-index',
    component: async () => import('@/apps/docs/components/DocsIndexView.vue'),
    meta: {
      title: '使用文档',
    },
  },
  {
    path: '/docs/:slug+',
    name: 'docs-article',
    component: async () => import('@/apps/docs/components/DocsArticleView.vue'),
    meta: {
      title: '使用文档',
    },
  },
  {
    path: '/reset-password',
    name: 'resetPassword',
    component: async () => import('@/apps/web/pages/auth/ChangePasswordView.vue'),
    meta: {
      title: '重置密码',
    },
  },
  {
    path: '/join',
    name: 'join',
    component: async () => import('@/apps/web/pages/JoinView.vue'),
    meta: {
      title: '加入',
    },
  },
  {
    path: '/org/join',
    name: 'org-join',
    component: async () => import('@/apps/web/pages/JoinView.vue'),
    meta: {
      layout: 'none',
      title: '加入组织',
    },
  },
  {
    path: '/org',
    name: 'org-index',
    component: async () => import('@/apps/org/pages/OrgIndexView.vue'),
    meta: {
      layout: 'manage',
      title: '组织',
    },
  },
  {
    path: '/org/:orgId',
    name: 'org-detail',
    component: async () => import('@/apps/org/pages/OrgDetailView.vue'),
    meta: {
      layout: 'manage',
      title: '组织',
    },
  },
  {
    path: '/video-collect/:id',
    name: 'video-collect',
    component: async () => import('@/apps/web/pages/video-collect/VideoCollectPublic.vue'),
    meta: {
      title: '推荐 · 视频征集',
      keepAlive: true,
    },
  },
  {
    path: '/video-collect/list/:id',
    name: 'video-collect-list',
    component: async () => import('@/apps/web/pages/video-collect/VideoCollectListView.vue'),
    meta: {
      title: '结果 · 视频征集',
      keepAlive: true,
    },
  },
  {
    path: '/feedback',
    name: 'feedback',
    component: async () => import('@/apps/web/pages/ViewerFeedbackView.vue'),
    meta: {
      title: '工单',
      keepAlive: true,
    },
  },
  {
    path: '/feedback/:id',
    name: 'feedback-detail',
    component: async () => import('@/apps/web/pages/ViewerFeedbackView.vue'),
    meta: {
      title: '工单详情',
    },
  },
  {
    path: '/bili-auth',
    name: 'bili-auth',
    component: async () => import('@/apps/web/pages/auth/BiliAuthView.vue'),
    meta: {
      title: 'B站账号认证',
    },
  },
  {
    path: '/oauth/authorize',
    name: 'oauth-authorize',
    component: async () => import('@/apps/web/pages/auth/OAuthAuthorizeView.vue'),
    meta: {
      title: '授权登录',
    },
  },
  {
    path: '/bili-user',
    name: 'bili-user',
    redirect: (to) => ({ name: 'bili-user-points', query: to.query, hash: to.hash }),
    children: [
      {
        path: 'points',
        redirect: (to) => ({ name: 'bili-user-points', query: to.query, hash: to.hash }),
      },
      {
        path: 'orders',
        redirect: (to) => ({ name: 'bili-user-orders', query: to.query, hash: to.hash }),
      },
      {
        path: 'history',
        redirect: (to) => ({ name: 'bili-user-history', query: to.query, hash: to.hash }),
      },
      {
        path: 'qa',
        redirect: (to) => ({ name: 'bili-user-qa', query: to.query, hash: to.hash }),
      },
      {
        path: 'video-collect',
        redirect: (to) => ({ name: 'bili-user-video-collect', query: to.query, hash: to.hash }),
      },
      {
        path: 'requests',
        redirect: (to) => ({ name: 'bili-user-requests', query: to.query, hash: to.hash }),
      },
      {
        path: 'forum',
        redirect: (to) => ({ name: 'bili-user-forum', query: to.query, hash: to.hash }),
      },
      {
        path: 'fan-card',
        redirect: (to) => ({ name: 'bili-user-fan-card', query: to.query, hash: to.hash }),
      },
      {
        path: 'settings',
        redirect: (to) => ({ name: 'bili-user-settings', query: to.query, hash: to.hash }),
      },
    ],
  },
  manage,
  obs,
  open_live,
  obs_store,
  // @ts-expect-error
  client,
  {
    path: '/o/:slug',
    name: 'org-public',
    component: async () => import('@/apps/org/pages/OrgPublicView.vue'),
    meta: {
      title: '组织主页',
      layout: 'none',
    },
  },
  {
    path: '/@:id',
    name: 'user',
    meta: { layout: 'user' },
    alias: '/user/:id',
    children: user,
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'notfound',
    component: async () => import('@/apps/web/pages/NotfoundView.vue'),
    meta: {
      title: '页面不存在',
    },
  },
  ...singlePage,
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})
router.beforeEach((to, from) => {
  routerNavigationError.value = null
  useLoadingBarStore().loadingBar?.start()

  const legacyObsManage = /^\/obs-store\/(gamepad|counter|clock|pngtuber)-manage$/u.exec(to.path)
  if (legacyObsManage) {
    if (legacyObsManage[1] === 'pngtuber' && (isLoggedIn.value || Boolean(cookie.value?.cookie))) {
      return {
        name: 'manage-pngtuber',
        query: to.query,
      }
    }
    return {
      name: 'manage-obsStore',
      query: { ...to.query, component: legacyObsManage[1] },
    }
  }

  // iOS Safari / QQ 等 WebView 会把路径里的 @ 百分号编码成 %40, 而 vue-router 用未解码的 pathname
  // 匹配字面量 @, 导致 /@:id 匹配失败落到 notfound. 这里规范化后重定向回 /@.
  if (to.path.startsWith('/%40')) {
    return to.fullPath.replace(/^\/%40/, '/@')
  }

  // 保留 as 参数（如果存在）
  if (from.query.as && !to.query.as) {
    return {
      ...to,
      query: {
        ...to.query,
        as: from.query.as,
      },
    }
  }
})
router.afterEach((to) => {
  routerNavigationError.value = null
  const loadingBar = useLoadingBarStore().loadingBar
  loadingBar?.finish()
  trackPageView(to)
})
router.onError((error) => {
  const message = error instanceof Error ? error.message : String(error)
  useLoadingBarStore().loadingBar?.error()
  routerNavigationError.value = message
  if (isStaleChunkMessage(message) || message.includes("Couldn't resolve component")) reloadOnStaleChunk()
})

export default router
