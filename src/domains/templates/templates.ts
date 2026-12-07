import { defineAsyncComponent, markRaw } from 'vue'

import { SITE_TEMPLATES } from '@/domains/user-page/site-templates/registry'
import type { TemplateCapability } from './templateCapabilities'

export interface TemplateMapType {
  [key: string]: {
    name: string
    settingName?: string
    component: any
    /** 该模板拥有的能力标签, 用于在模板管理页展示与对比 */
    capabilities?: readonly TemplateCapability[]
  }
}

const scheduleCoreCapabilities = [
  'scheduleDate',
  'todayHighlight',
  'scheduleStats',
  'weekSwitch',
  'imageExport',
] as const satisfies readonly TemplateCapability[]
const scheduleConfigCapabilities = [
  'templateConfig',
  'customHeading',
  'customColors',
] as const satisfies readonly TemplateCapability[]
const scheduleArtworkCapabilities = [
  'characterArtwork',
  'avatarFallback',
] as const satisfies readonly TemplateCapability[]

export const ScheduleTemplateMap: TemplateMapType = {
  default: {
    name: '默认',
    component: markRaw(
      defineAsyncComponent(async () => import('@/domains/schedule/templates/DefaultScheduleTemplate.vue')),
    ),
    capabilities: ['scheduleDate', 'todayHighlight', 'scheduleStats'],
  },
  get ''() {
    return this.default
  },
  pinky: {
    name: '粉粉',
    settingName: 'Template.Schedule.Pinky',
    component: markRaw(
      defineAsyncComponent(async () => import('@/domains/schedule/templates/PinkySchedule.vue')),
    ),
    capabilities: [
      ...scheduleCoreCapabilities,
      ...scheduleArtworkCapabilities,
      ...scheduleConfigCapabilities,
      'backgroundImage',
    ],
  },
  magazine: {
    name: '直播周刊',
    settingName: 'Template.Schedule.Magazine',
    component: markRaw(
      defineAsyncComponent(async () => import('@/domains/schedule/templates/MagazineSchedule.vue')),
    ),
    capabilities: [
      ...scheduleCoreCapabilities,
      'categorySummary',
      ...scheduleArtworkCapabilities,
      ...scheduleConfigCapabilities,
      'backgroundImage',
    ],
  },
  kawaii: {
    name: '梦色直播手帐',
    settingName: 'Template.Schedule.Kawaii',
    component: markRaw(
      defineAsyncComponent(async () => import('@/domains/schedule/templates/KawaiiSchedule.vue')),
    ),
    capabilities: [
      ...scheduleCoreCapabilities,
      'categorySummary',
      ...scheduleArtworkCapabilities,
      ...scheduleConfigCapabilities,
      'backgroundImage',
      'decorativeImages',
      'artworkPosition',
    ],
  },
  neon: {
    name: '信号播控台',
    settingName: 'Template.Schedule.NeonStage',
    component: markRaw(
      defineAsyncComponent(async () => import('@/domains/schedule/templates/NeonStageSchedule.vue')),
    ),
    capabilities: [
      ...scheduleCoreCapabilities,
      'categorySummary',
      ...scheduleArtworkCapabilities,
      ...scheduleConfigCapabilities,
      'backgroundImage',
    ],
  },
  liveposter: {
    name: '直播海报',
    settingName: 'Template.Schedule.LivePoster',
    component: markRaw(
      defineAsyncComponent(async () => import('@/domains/schedule/templates/LivePosterSchedule.vue')),
    ),
    capabilities: [
      ...scheduleCoreCapabilities,
      'categorySummary',
      ...scheduleArtworkCapabilities,
      ...scheduleConfigCapabilities,
      'backgroundImage',
      'artworkEffect',
    ],
  },
  prismstage: {
    name: '七曜物候历',
    settingName: 'Template.Schedule.PrismStage',
    component: markRaw(
      defineAsyncComponent(async () => import('@/domains/schedule/templates/PrismStageSchedule.vue')),
    ),
    capabilities: [...scheduleCoreCapabilities, ...scheduleConfigCapabilities, 'backgroundImage'],
  },
  kinari: {
    name: '白和纸手帖',
    settingName: 'Template.Schedule.Kinari',
    component: markRaw(
      defineAsyncComponent(async () => import('@/domains/schedule/templates/KinariSchedule.vue')),
    ),
    capabilities: [...scheduleCoreCapabilities, ...scheduleConfigCapabilities, 'backgroundImage'],
  },
  retrodesktop: {
    name: 'Schedule.exe',
    settingName: 'Template.Schedule.RetroDesktop',
    component: markRaw(
      defineAsyncComponent(async () => import('@/domains/schedule/templates/RetroDesktopSchedule.vue')),
    ),
    capabilities: [...scheduleCoreCapabilities, 'templateConfig', 'customHeading', 'appearancePreset'],
  },
  timegrid: {
    name: '时序周历',
    settingName: 'Template.Schedule.TimeGrid',
    component: markRaw(
      defineAsyncComponent(async () => import('@/domains/schedule/templates/TimeGridSchedule.vue')),
    ),
    capabilities: [...scheduleCoreCapabilities, 'categorySummary', ...scheduleConfigCapabilities, 'backgroundImage'],
  },
}

export const IndexTemplateMap: TemplateMapType = Object.fromEntries(
  SITE_TEMPLATES.map((tpl) => [
    tpl.id,
    {
      name: tpl.name,
      component: tpl.homeComponent,
      capabilities: tpl.capabilities,
    },
  ]),
)

export const SongListTemplateMap: TemplateMapType = {
  card: {
    name: '卡片列表',
    component: markRaw(
      defineAsyncComponent(async () => import('@/domains/song-list/templates/CardSongListTemplate.vue')),
    ),
    capabilities: [
      'showName',
      'showTranslateName',
      'showAuthor',
      'showLanguage',
      'showTags',
      'showDescription',
      'showCover',
      'songCount',
      'search',
      'filterByTag',
      'filterByAuthor',
      'filterByLanguage',
      'filterByOption',
      'sort',
      'randomPick',
      'audioPreview',
      'selfViewGuard',
      'requestSong',
      'liveRequestStatus',
      'platformLink',
      'scPrice',
      'guardRequirement',
      'fanMedalRequirement',
      'lazyLoad',
      'templateConfig',
    ],
  },
  traditional: {
    name: '列表（较推荐）',
    settingName: 'Template.SongList.Traditional',
    component: markRaw(
      defineAsyncComponent(async () => import('@/domains/song-list/templates/TraditionalSongListTemplate.vue')),
    ),
    capabilities: [
      'showName',
      'showTranslateName',
      'showAuthor',
      'showLanguage',
      'showTags',
      'showDescription',
      'songCount',
      'search',
      'filterByTag',
      'filterByAuthor',
      'filterByLanguage',
      'filterByOption',
      'sort',
      'randomPick',
      'audioPreview',
      'selfViewGuard',
      'requestSong',
      'liveRequestStatus',
      'platformLink',
      'scPrice',
      'guardRequirement',
      'fanMedalRequirement',
      'lazyLoad',
      'templateConfig',
    ],
  },
  simple: {
    name: '侧栏卡片',
    component: markRaw(
      defineAsyncComponent(async () => import('@/domains/song-list/templates/SimpleSongListTemplate.vue')),
    ),
    capabilities: [
      'showName',
      'showTranslateName',
      'showAuthor',
      'showLanguage',
      'showTags',
      'showDescription',
      'songCount',
      'search',
      'filterByTag',
      'filterByAuthor',
      'filterByLanguage',
      'filterByOption',
      'sort',
      'randomPick',
      'audioPreview',
      'selfViewGuard',
      'requestSong',
      'liveRequestStatus',
      'embedRequestQueue',
      'platformLink',
      'scPrice',
      'guardRequirement',
      'fanMedalRequirement',
      'lazyLoad',
      'templateConfig',
    ],
  },
  gallery: {
    name: '封面画廊',
    component: markRaw(
      defineAsyncComponent(async () => import('@/domains/song-list/templates/GallerySongListTemplate.vue')),
    ),
    capabilities: [
      'showName',
      'showTranslateName',
      'showAuthor',
      'showLanguage',
      'showTags',
      'showDescription',
      'showCover',
      'songCount',
      'search',
      'filterByTag',
      'filterByAuthor',
      'filterByLanguage',
      'filterByOption',
      'sort',
      'randomPick',
      'audioPreview',
      'selfViewGuard',
      'requestSong',
      'liveRequestStatus',
      'platformLink',
      'scPrice',
      'guardRequirement',
      'fanMedalRequirement',
      'lazyLoad',
      'templateConfig',
    ],
  },
  compact: {
    name: '紧凑列表（大曲库）',
    component: markRaw(
      defineAsyncComponent(async () => import('@/domains/song-list/templates/CompactSongListTemplate.vue')),
    ),
    capabilities: [
      'showName',
      'showTranslateName',
      'showAuthor',
      'showLanguage',
      'showTags',
      'showDescription',
      'showCover',
      'songCount',
      'search',
      'filterByTag',
      'filterByAuthor',
      'filterByLanguage',
      'filterByOption',
      'sort',
      'randomPick',
      'audioPreview',
      'selfViewGuard',
      'requestSong',
      'liveRequestStatus',
      'platformLink',
      'scPrice',
      'guardRequirement',
      'fanMedalRequirement',
      'virtualScroll',
      'templateConfig',
    ],
  },
  immersive: {
    name: '沉浸播放器',
    component: markRaw(
      defineAsyncComponent(async () => import('@/domains/song-list/templates/ImmersiveSongListTemplate.vue')),
    ),
    capabilities: [
      'showName',
      'showTranslateName',
      'showAuthor',
      'showLanguage',
      'showTags',
      'showDescription',
      'showCover',
      'songCount',
      'search',
      'filterByTag',
      'filterByAuthor',
      'filterByLanguage',
      'filterByOption',
      'sort',
      'randomPick',
      'audioPreview',
      'selfViewGuard',
      'requestSong',
      'liveRequestStatus',
      'platformLink',
      'scPrice',
      'guardRequirement',
      'fanMedalRequirement',
      'virtualScroll',
      'templateConfig',
    ],
  },
}
