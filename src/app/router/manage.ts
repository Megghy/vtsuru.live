import type { RouteRecordRaw } from 'vue-router'

import { createToolRoutes } from './tool-routes'

// 管理页面
const manageRoute: RouteRecordRaw = {
  path: '/manage',
  name: 'manage',
  meta: { layout: 'manage' as const },
  // 只做路径分组；页面由布局的 RouterView + KeepAlive 渲染。
  children: [
    {
      path: '',
      name: 'manage-index',
      component: async () => import('@/apps/manage/pages/DashboardView.vue'),
      meta: {
        title: '面板',
        pageWidth: 'md',
      },
    },
    {
      path: 'user',
      redirect: { name: 'bili-user-points' },
      meta: { workspace: 'user' },
      children: [
        {
          path: 'points',
          name: 'bili-user-points',
          component: async () => import('@/apps/account/pages/point/PointOverviewView.vue'),
          meta: { title: '我的积分与签到', workspace: 'user', pageWidth: 'lg' },
        },
        {
          path: 'grants',
          name: 'bili-user-grants',
          component: async () => import('@/apps/account/pages/point/PointGrantsView.vue'),
          meta: { title: '待领取礼物', workspace: 'user', pageWidth: 'lg' },
        },
        {
          path: 'orders',
          name: 'bili-user-orders',
          component: async () => import('@/apps/account/pages/point/PointOrderView.vue'),
          meta: { title: '我的订单', workspace: 'user', pageWidth: 'lg' },
        },
        {
          path: 'history',
          name: 'bili-user-history',
          component: async () => import('@/apps/account/pages/point/PointUserHistoryView.vue'),
          meta: { title: '积分记录', workspace: 'user', pageWidth: 'lg' },
        },
        {
          path: 'qa',
          name: 'bili-user-qa',
          component: async () => import('@/apps/account/pages/viewer/ViewerQaView.vue'),
          meta: { title: '我的棉花糖', workspace: 'user', pageWidth: 'lg', requiresBiliAuth: false },
        },
        {
          path: 'video-collect',
          name: 'bili-user-video-collect',
          component: async () => import('@/apps/account/pages/viewer/ViewerVideoCollectView.vue'),
          meta: { title: '我的视频投稿', workspace: 'user', pageWidth: 'lg' },
        },
        {
          path: 'requests',
          name: 'bili-user-requests',
          component: async () => import('@/apps/account/pages/viewer/ViewerRequestsView.vue'),
          meta: { title: '点播与排队', workspace: 'user', pageWidth: 'lg' },
        },
        {
          path: 'forum',
          name: 'bili-user-forum',
          component: async () => import('@/apps/account/pages/viewer/ViewerForumView.vue'),
          meta: { title: '我的讨论区', workspace: 'user', pageWidth: 'lg', requiresBiliAuth: false },
        },
        {
          path: 'fan-card',
          name: 'bili-user-fan-card',
          component: async () => import('@/apps/account/pages/viewer/ViewerFanCardView.vue'),
          meta: { title: '我的粉丝名片', workspace: 'user', pageWidth: 'lg' },
        },
        {
          path: 'settings',
          name: 'bili-user-settings',
          component: async () => import('@/apps/account/pages/point/PointUserSettings.vue'),
          meta: { title: '账户设置', workspace: 'user', pageWidth: 'lg', requiresBiliAuth: false },
        },
      ],
    },
    {
      path: 'song-list',
      name: 'manage-songList',
      component: async () => import('@/apps/manage/pages/SongListManageView.vue'),
      meta: {
        title: '歌单',
        keepAlive: true,
        pageWidth: 'xl',
      },
    },
    {
      path: 'question-box',
      name: 'manage-questionBox',
      component: async () => import('@/apps/manage/pages/QuestionBoxManageView.vue'),
      meta: {
        title: '提问箱',
        keepAlive: true,
        pageWidth: 'xl',
      },
    },
    {
      path: 'lottery',
      name: 'manage-lottery',
      component: async () => import('@/apps/manage/pages/LotteryView.vue'),
      meta: {
        title: '动态抽奖',
        keepAlive: true,
        pageWidth: 'xl',
      },
    },
    {
      path: 'history',
      name: 'manage-history',
      component: async () => import('@/apps/manage/pages/HistoryView.vue'),
      meta: {
        title: '历史',
        keepAlive: true,
        pageWidth: 'xl',
      },
    },
    {
      path: 'schedule',
      name: 'manage-schedule',
      component: async () => import('@/apps/manage/pages/ScheduleManageView.vue'),
      meta: {
        title: '日程',
        keepAlive: true,
        pageWidth: 'xl',
      },
    },
    {
      path: 'event',
      name: 'manage-event',
      component: async () => import('@/apps/manage/pages/EventView.vue'),
      meta: {
        title: '事件记录',
        keepAlive: true,
        pageWidth: 'xl',
      },
    },
    {
      path: 'fans/:ouid?',
      name: 'manage-fans',
      component: async () => import('@/apps/manage/pages/fan/FanProfileManageView.vue'),
      meta: {
        title: '粉丝档案',
        keepAlive: true,
        pageWidth: 'xl',
      },
    },
    {
      path: 'video-collect',
      name: 'manage-videoCollect',
      component: async () => import('@/apps/manage/pages/video-collect/VideoCollectManageView.vue'),
      meta: {
        title: '视频征集',
        keepAlive: true,
        pageWidth: 'xl',
      },
    },
    {
      path: 'video-collect/:id',
      name: 'manage-videoCollect-Detail',
      component: async () => import('@/apps/manage/pages/video-collect/VideoCollectDetailView.vue'),
      meta: {
        title: '详情 · 视频征集',
        parent: 'manage-videoCollect',
        pageWidth: 'xl',
      },
    },
    {
      path: 'live-lottery',
      name: 'manage-liveLottery',
      component: async () => import('@/apps/manage/pages/LotteryView.vue'),
      meta: {
        title: '弹幕抽奖',
        keepAlive: true,
        danmaku: true,
        pageWidth: 'xl',
      },
    },
    {
      path: 'obs-store',
      name: 'manage-obsStore',
      component: async () => import('@/apps/obs-store/pages/OBSComponentStoreView.vue'),
      meta: {
        title: 'OBS 组件库',
        keepAlive: true,
        danmaku: true,
        pageWidth: 'xl',
      },
    },
    {
      path: 'obs-scene-editor',
      name: 'manage-obsSceneEditor',
      component: async () => import('@/apps/obs-scene/pages/ObsSceneEditorView.vue'),
      meta: {
        title: 'OBS 场景编辑器',
        keepAlive: true,
        pageWidth: 'full',
      },
    },
    {
      path: 'pngtuber',
      name: 'manage-pngtuber',
      component: async () => import('@/apps/obs-store/components/pngtuber/PngtuberViewer.vue'),
      meta: {
        title: 'PNGtuber',
        keepAlive: true,
        pageWidth: 'xl',
      },
    },
    {
      path: 'queue',
      name: 'manage-liveQueue',
      component: async () => import('@/apps/manage/pages/QueueManageView.vue'),
      meta: {
        title: '排队',
        keepAlive: true,
        danmaku: true,
        pageWidth: 'xl',
      },
    },
    {
      path: 'speech',
      name: 'manage-speech',
      component: async () => import('@/apps/manage/pages/ReadDanmakuManageView.vue'),
      meta: {
        title: '读弹幕',
        keepAlive: true,
        danmaku: true,
        pageWidth: 'xl',
      },
    },
    {
      path: 'live-request',
      name: 'manage-liveRequest',
      component: async () => import('@/apps/manage/pages/LiveRequestManageView.vue'),
      meta: {
        title: '点播',
        keepAlive: true,
        danmaku: true,
        pageWidth: 'xl',
      },
    },
    {
      path: 'music-request',
      name: 'manage-musicRequest',
      component: async () => import('@/apps/manage/pages/MusicRequestManageView.vue'),
      meta: {
        title: '点歌机',
        keepAlive: true,
        danmaku: true,
        pageWidth: 'xl',
      },
    },
    {
      path: 'danmuji',
      name: 'manage-danmuji',
      component: async () => import('@/apps/manage/pages/DanmujiManageView.vue'),
      meta: {
        title: '弹幕机',
        keepAlive: true,
        danmaku: true,
        isNew: true,
        pageWidth: 'xl',
      },
    },
    {
      path: 'vote',
      name: 'manage-danmakuVote',
      component: async () => import('@/apps/manage/pages/VoteManageView.vue'),
      meta: {
        title: '弹幕投票',
        keepAlive: true,
        danmaku: true,
        pageWidth: 'xl',
      },
    },
    {
      path: 'live',
      name: 'manage-live',
      component: async () => import('@/apps/manage/pages/live/LiveManager.vue'),
      meta: {
        title: '直播记录',
        keepAlive: true,
        pageWidth: 'lg',
      },
    },
    {
      path: 'live/:id',
      name: 'manage-liveDetail',
      component: async () => import('@/apps/manage/pages/live/LiveDetailManage.vue'),
      meta: {
        title: '直播详情',
        parent: 'manage-live',
        pageWidth: 'lg',
      },
    },
    {
      path: 'feedback',
      name: 'manage-feedback',
      component: async () => import('@/shared/components/FeedbackManage.vue'),
      meta: {
        title: '工单',
        pageWidth: 'xl',
      },
    },
    {
      path: 'feedback/:id',
      name: 'manage-feedback-detail',
      component: async () => import('@/shared/components/FeedbackManage.vue'),
      meta: {
        title: '工单详情',
        pageWidth: 'xl',
      },
    },
    {
      path: 'point',
      name: 'manage-point',
      component: async () => import('@/apps/manage/pages/point/PointManage.vue'),
      meta: {
        title: '积分',
        pageWidth: 'xl',
      },
    },
    {
      path: 'forum',
      name: 'manage-forum',
      component: async () => import('@/apps/manage/pages/ForumManage.vue'),
      meta: {
        title: '粉丝讨论区',
        pageWidth: 'xl',
      },
    },
    {
      path: 'analyze',
      name: 'manage-analyze',
      component: async () => import('@/apps/manage/pages/AnalyzeView.vue'),
      meta: {
        title: '直播数据',
        pageWidth: 'xl',
      },
    },
    {
      path: 'tools',
      name: 'manage-tools-dashboard',
      component: async () => import('@/apps/manage/pages/tools/ToolsDashboardView.vue'),
      meta: {
        title: '直播工具箱',
        keepAlive: true,
        pageWidth: 'xl',
      },
    },
    ...createToolRoutes('manage'),
    {
      path: 'qq-bot',
      name: 'manage-qqBot',
      component: async () => import('@/apps/manage/pages/QqBotManageView.vue'),
      meta: {
        title: 'QQ 群机器人',
        pageWidth: 'md',
      },
    },
    {
      path: 'api-keys',
      name: 'manage-apiKeys',
      component: async () => import('@/apps/manage/pages/ApiKeyManageView.vue'),
      meta: {
        title: 'API 密钥',
        pageWidth: 'lg',
      },
    },
    {
      path: 'user-page-builder',
      name: 'manage-userPageBuilder',
      component: async () => import('@/apps/manage/pages/UserPageBuilderView.vue'),
      meta: {
        title: '主页装修',
        pageWidth: 'full',
      },
    },
  ],
}

export default manageRoute
