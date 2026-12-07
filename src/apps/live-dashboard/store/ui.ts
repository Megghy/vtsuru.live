import { defineStore } from 'pinia'
import { reactive, ref, shallowRef } from 'vue'

import { ThemeType } from '@/api/client-types'
import { usePersistedStorage } from '@/shared/storage/persist'
import { isDarkMode } from '@/shared/utils'

import type { DashboardEvent, PanelId } from '../core/types'
import type { WorkspaceBounds } from '../store/settings'

export interface PointedEvent {
  event: DashboardEvent
  x: number
  y: number
}

export type SaveImageTarget =
  | { kind: 'single'; event: DashboardEvent }
  | { kind: 'long'; title: string; events: DashboardEvent[] }

/** 中控台界面态：全局唯一的用户菜单、右键菜单、导出图片弹窗与各类面板开关 */
export const useDashboardUi = defineStore('LiveDashboardUi', () => {
  const userMenu = shallowRef<PointedEvent | null>(null)
  const contextMenu = shallowRef<PointedEvent | null>(null)
  const imageTarget = shallowRef<SaveImageTarget | null>(null)
  /** 事件 key -> 译文，仅本次会话 */
  const translations = reactive(new Map<string, string>())
  const settingsOpen = ref(false)
  const exportOpen = ref(false)
  const shortcutsOpen = ref(false)
  const searchFocusTick = ref(0)
  const replyDraft = ref('')
  const composerFocusTick = ref(0)
  const pendingRedeemCount = ref(0)
  const draggingPanelId = ref<PanelId | null>(null)
  const dragOverPanelId = ref<PanelId | null>(null)
  const workspaceBounds = ref<WorkspaceBounds>({ width: 1200, height: 720 })
  const themeType = usePersistedStorage('Settings.Theme', ThemeType.Auto)

  function insertReplyTarget(uname: string) {
    const mention = `@${uname} `
    if (!replyDraft.value.startsWith(mention)) {
      replyDraft.value = `${mention}${replyDraft.value}`.slice(0, 40)
    }
    composerFocusTick.value++
  }

  function openUserMenu(event: DashboardEvent, e: MouseEvent) {
    contextMenu.value = null
    userMenu.value = { event, x: e.clientX, y: e.clientY }
  }

  /** 有选中文字时保留浏览器原生菜单，便于复制片段 */
  function openContextMenu(event: DashboardEvent, e: MouseEvent) {
    if (window.getSelection()?.toString()) return
    e.preventDefault()
    userMenu.value = null
    contextMenu.value = { event, x: e.clientX, y: e.clientY }
  }

  function toggleTheme() {
    themeType.value = isDarkMode.value ? ThemeType.Light : ThemeType.Dark
  }

  return {
    userMenu,
    contextMenu,
    imageTarget,
    translations,
    settingsOpen,
    exportOpen,
    shortcutsOpen,
    searchFocusTick,
    replyDraft,
    composerFocusTick,
    pendingRedeemCount,
    draggingPanelId,
    dragOverPanelId,
    workspaceBounds,
    openUserMenu,
    openContextMenu,
    insertReplyTarget,
    toggleTheme,
  }
})
