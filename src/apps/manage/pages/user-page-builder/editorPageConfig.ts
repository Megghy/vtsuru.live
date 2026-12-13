import { createDefaultCustomPageProps } from '@/domains/user-page/block/customHtmlContract'
import type { BlockPageProject } from '@/domains/user-page/block/schema'
import { listContribPageRefs } from '@/domains/user-page/contrib/registry'
import type { UserPageConfig, UserPagesSettings } from '@/domains/user-page/types'

import { createId } from './editorHelpers'

export function createDefaultProject(): BlockPageProject {
  return {
    version: 1,
    blocks: [
      { id: createId(), type: 'profile' },
      { id: createId(), type: 'buttons', props: { items: [] } },
      { id: createId(), type: 'footer' },
    ],
  }
}

export function isValidPageConfig(config: unknown): boolean {
  if (!config || typeof config !== 'object' || Array.isArray(config)) return false
  const page = config as UserPageConfig
  if (page.mode === 'legacy') return true
  if (page.mode === 'block') return !!page.block
  if (page.mode === 'contrib') return !!page.contrib
  if (page.mode === 'custom') return !!page.custom
  return false
}

export function isEmptyDraftPlaceholder(settings: UserPagesSettings | null): boolean {
  if (!settings || settings.version !== 2 || Object.keys(settings.pages ?? {}).length !== 0) return false
  if (Object.keys(settings).some((key) => !['version', 'home', 'pages'].includes(key))) return false
  if (!settings.home || settings.home.mode !== 'legacy') return false
  const homeKeys = Object.keys(settings.home)
  return homeKeys.length === 1 && homeKeys[0] === 'mode'
}

export function isMeaningfulSettings(settings: UserPagesSettings | null): settings is UserPagesSettings {
  if (!settings || settings.version !== 2) return false
  if (isValidPageConfig(settings.home)) return true
  return Object.values(settings.pages ?? {}).some(isValidPageConfig)
}

export function ensurePageConfig(settings: UserPagesSettings, key: string): UserPageConfig {
  const existing = key === 'home' ? settings.home : settings.pages?.[key]
  if (existing?.mode === 'custom') existing.custom ??= createDefaultCustomPageProps()
  if (key === 'home') {
    settings.home ??= { mode: 'block', block: createDefaultProject() }
    if (!isValidPageConfig(settings.home)) {
      settings.home.mode = 'block'
      settings.home.block ??= createDefaultProject()
    }
    if (settings.home.mode === 'custom') settings.home.custom ??= createDefaultCustomPageProps()
    return settings.home
  }

  settings.pages ??= {}
  settings.pages[key] ??= { mode: 'block', block: createDefaultProject() }
  if (!isValidPageConfig(settings.pages[key])) {
    settings.pages[key].mode = 'block'
    settings.pages[key].block ??= createDefaultProject()
  }
  if (settings.pages[key].mode === 'custom') settings.pages[key].custom ??= createDefaultCustomPageProps()
  return settings.pages[key]
}

export interface PageModeOption {
  value: UserPageConfig['mode']
  label: string
  tag?: string
  description: string
}

export const PAGE_MODE_OPTIONS: PageModeOption[] = [
  {
    value: 'block',
    label: '可视化自由搭建',
    tag: '推荐',
    description: '使用丰富的预设组件（个人信息、按钮组、歌单、视频等）自由拼装页面，支持拖拽排序与响应式预览。',
  },
  {
    value: 'legacy',
    label: '经典模板',
    description: '使用系统内置的经典名片模板，支持基础信息、展示视频、外链列表等固定结构。',
  },
  {
    value: 'contrib',
    label: '扩展组件页',
    description: '加载社区开发者贡献的独立定制页面组件（如专属互动页、小游戏等，需配置页面 ID）。',
  },
  { value: 'custom', label: '自定义代码页', description: '使用 Vue 单文件组件编写完整页面。' },
]

export function getAvailablePageModeOptions(isHome: boolean, currentMode?: UserPageConfig['mode'], advanced = true): PageModeOption[] {
  const hasContribPages = listContribPageRefs().length > 0
  return PAGE_MODE_OPTIONS.filter((option) => {
    if (!advanced && (option.value === 'contrib' || option.value === 'custom')) return false
    if (option.value === 'legacy' && !isHome) return false
    if (option.value === 'contrib' && !hasContribPages && currentMode !== 'contrib') return false
    return true
  })
}

export function getPageModeLabel(mode: UserPageConfig['mode']) {
  if (mode === 'legacy') return '经典模板'
  if (mode === 'block') return '可视化搭建'
  if (mode === 'contrib') return '扩展组件页'
  if (mode === 'custom') return '自定义代码页'
  return '未知模式'
}
