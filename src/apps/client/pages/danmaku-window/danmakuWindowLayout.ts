import { onScopeDispose, ref, watch } from 'vue'

import type { EventModel } from '@/api/client-types'
import { EventDataTypes } from '@/api/generated/model'
import { usePersistedStorage, whenPersistedReady } from '@/shared/storage/persist'
import { postBroadcastMessage } from '@/shared/utils/broadcastChannel'

export type DanmakuDockAnchor =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center-left'
  | 'center'
  | 'center-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'

export type DanmakuWindowSkin = 'capsule' | 'sharp' | 'minimal'
export type DanmakuViewMode = 'single' | 'tabs' | 'split'
export type DanmakuChannelKey = 'all' | 'highlight' | 'request'

export interface DanmakuWindowLayoutSettings {
  showDanmakuStream: boolean
  showHighlightZone: boolean
  showOnlineBar: boolean
  compactHeader: boolean
  windowSkin: DanmakuWindowSkin
  viewMode: DanmakuViewMode
  dockAnchor: DanmakuDockAnchor | null
  dockMonitorName: string | null
  dockMargin: number
}

export interface DockWorkArea {
  x: number
  y: number
  width: number
  height: number
}

export interface DockAnchorOption {
  value: DanmakuDockAnchor
  label: string
  shortLabel: string
  row: 0 | 1 | 2
  col: 0 | 1 | 2
}

export interface DanmakuLayoutBCMessage {
  type: 'layout-request' | 'layout-update'
  data?: DanmakuWindowLayoutSettings
}

export const DANMAKU_LAYOUT_PERSIST_KEY = 'Setting.DanmakuWindow.Layout'
export const DANMAKU_LAYOUT_BROADCAST_CHANNEL = 'channel.danmaku.window.layout'

export const DEFAULT_DANMAKU_LAYOUT: DanmakuWindowLayoutSettings = {
  showDanmakuStream: true,
  showHighlightZone: true,
  showOnlineBar: true,
  compactHeader: false,
  windowSkin: 'capsule',
  viewMode: 'single',
  dockAnchor: null,
  dockMonitorName: null,
  dockMargin: 16,
}

export const DOCK_ANCHOR_OPTIONS: readonly DockAnchorOption[] = [
  { value: 'top-left', label: '左上停靠', shortLabel: '左上', row: 0, col: 0 },
  { value: 'top-center', label: '中上停靠', shortLabel: '中上', row: 0, col: 1 },
  { value: 'top-right', label: '右上停靠', shortLabel: '右上', row: 0, col: 2 },
  { value: 'center-left', label: '左中停靠', shortLabel: '左中', row: 1, col: 0 },
  { value: 'center', label: '屏幕居中', shortLabel: '居中', row: 1, col: 1 },
  { value: 'center-right', label: '右中停靠', shortLabel: '右中', row: 1, col: 2 },
  { value: 'bottom-left', label: '左下停靠', shortLabel: '左下', row: 2, col: 0 },
  { value: 'bottom-center', label: '中下停靠', shortLabel: '中下', row: 2, col: 1 },
  { value: 'bottom-right', label: '右下停靠', shortLabel: '右下', row: 2, col: 2 },
]

export const SKIN_OPTIONS: ReadonlyArray<{ value: DanmakuWindowSkin; label: string; description: string }> = [
  { value: 'capsule', label: '胶囊圆角', description: '柔和大圆角与轻磨砂边缘' },
  { value: 'sharp', label: '方角简洁', description: '利落直角细边框，信息密度高' },
  { value: 'minimal', label: '极简无框', description: '去除外框底板，减少画面遮挡' },
]

export const VIEW_MODE_OPTIONS: ReadonlyArray<{ value: DanmakuViewMode; label: string; description: string }> = [
  { value: 'single', label: '单栏经典', description: '单列弹幕流，可叠加顶部重点礼遇条' },
  { value: 'tabs', label: '多标签页', description: '按全部/礼遇/点播提问切换并显示未读数' },
  { value: 'split', label: '副屏三栏', description: '三列并排盯控，独立暂停与清屏' },
]

const REQUEST_QUESTION_RE =
  /点歌|点播|想听|歌单|求唱|能唱|唱一?首|排队|上车|插队|提问|请问|问一下|问个问题|q\s*&\s*a|\bqa\b|^q[:：]|[？?]/i

export function isHighlightEvent(item: EventModel): boolean {
  return (
    item.type === EventDataTypes.Gift ||
    item.type === EventDataTypes.SC ||
    item.type === EventDataTypes.Guard
  )
}

export function isRequestOrQuestionEvent(item: EventModel): boolean {
  if (item.type !== EventDataTypes.Message) return false
  const text = item.msg?.trim()
  if (!text) return false
  return REQUEST_QUESTION_RE.test(text)
}

export function computeDockPosition(
  workArea: DockWorkArea,
  windowWidth: number,
  windowHeight: number,
  anchor: DanmakuDockAnchor,
  marginPx: number,
): { x: number; y: number } {
  const safeMargin = Math.max(0, Math.round(marginPx))
  const availW = Math.max(0, workArea.width - windowWidth)
  const availH = Math.max(0, workArea.height - windowHeight)

  const minX = workArea.x + Math.min(safeMargin, Math.floor(availW / 2))
  const maxX = workArea.x + Math.max(0, availW - Math.min(safeMargin, Math.floor(availW / 2)))
  const minY = workArea.y + Math.min(safeMargin, Math.floor(availH / 2))
  const maxY = workArea.y + Math.max(0, availH - Math.min(safeMargin, Math.floor(availH / 2)))

  const centerX = workArea.x + Math.round(availW / 2)
  const centerY = workArea.y + Math.round(availH / 2)

  let x = centerX
  let y = centerY

  if (anchor.endsWith('left')) x = minX
  else if (anchor.endsWith('right')) x = maxX

  if (anchor.startsWith('top')) y = minY
  else if (anchor.startsWith('bottom')) y = maxY

  return {
    x: Math.round(Math.min(Math.max(x, minX), Math.max(minX, maxX))),
    y: Math.round(Math.min(Math.max(y, minY), Math.max(minY, maxY))),
  }
}

export function formatCompactCount(num: number): string {
  if (!num || num <= 0) return '0'
  if (num >= 10000) {
    return `${(num / 10000).toFixed(1).replace(/\.0$/, '')}w`
  }
  return num.toLocaleString()
}

export function formatCompactIncome(amount: number): string {
  if (!amount || amount <= 0) return '0'
  return amount % 1 === 0 ? String(amount) : amount.toFixed(1)
}

export function computeRecentActivityStats(
  items: ReadonlyArray<{ uid?: number; uname?: string; timestamp?: number; type: EventDataTypes }>,
  now: number,
  windowMs = 10 * 60 * 1000,
): { activeAudienceCount: number; interactionCount: number } {
  const cutoff = now - windowMs
  const activeKeys = new Set<string>()
  let interactionCount = 0

  for (const item of items) {
    if (item.timestamp !== undefined && item.timestamp < cutoff) continue
    const key = item.uid && item.uid > 0 ? `u:${item.uid}` : item.uname ? `n:${item.uname}` : ''
    if (key) activeKeys.add(key)
    if (
      item.type === EventDataTypes.Message ||
      item.type === EventDataTypes.Gift ||
      item.type === EventDataTypes.SC ||
      item.type === EventDataTypes.Guard ||
      item.type === EventDataTypes.Like
    ) {
      interactionCount += 1
    }
  }

  return {
    activeAudienceCount: activeKeys.size,
    interactionCount,
  }
}

export function normalizeLayoutSettings(raw?: Partial<DanmakuWindowLayoutSettings> | null): DanmakuWindowLayoutSettings {
  return {
    showDanmakuStream: raw?.showDanmakuStream ?? DEFAULT_DANMAKU_LAYOUT.showDanmakuStream,
    showHighlightZone: raw?.showHighlightZone ?? DEFAULT_DANMAKU_LAYOUT.showHighlightZone,
    showOnlineBar: raw?.showOnlineBar ?? DEFAULT_DANMAKU_LAYOUT.showOnlineBar,
    compactHeader: raw?.compactHeader ?? DEFAULT_DANMAKU_LAYOUT.compactHeader,
    windowSkin: raw?.windowSkin === 'sharp' || raw?.windowSkin === 'minimal' ? raw.windowSkin : 'capsule',
    viewMode: raw?.viewMode === 'tabs' || raw?.viewMode === 'split' ? raw.viewMode : 'single',
    dockAnchor: raw?.dockAnchor ?? null,
    dockMonitorName: raw?.dockMonitorName ?? null,
    dockMargin:
      typeof raw?.dockMargin === 'number' && Number.isFinite(raw.dockMargin)
        ? Math.min(120, Math.max(0, Math.round(raw.dockMargin)))
        : DEFAULT_DANMAKU_LAYOUT.dockMargin,
  }
}

export function useDanmakuWindowLayout(role: 'manager' | 'window') {
  const layout = usePersistedStorage<DanmakuWindowLayoutSettings>(DANMAKU_LAYOUT_PERSIST_KEY, {
    ...DEFAULT_DANMAKU_LAYOUT,
  })
  const isReady = ref(false)
  let disposed = false
  let applyingRemote = false
  let lastSerialized = JSON.stringify(normalizeLayoutSettings(layout.value))
  let bc: BroadcastChannel | undefined

  if (typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel(DANMAKU_LAYOUT_BROADCAST_CHANNEL)
    bc.onmessage = (event: MessageEvent<DanmakuLayoutBCMessage>) => {
      if (disposed) return
      const msg = event.data
      if (!msg) return
      if (msg.type === 'layout-request') {
        if (role === 'manager') {
          void whenPersistedReady(layout).then(() => {
            if (disposed) return
            const normalized = normalizeLayoutSettings(layout.value)
            lastSerialized = JSON.stringify(normalized)
            postBroadcastMessage(bc, {
              type: 'layout-update',
              data: normalized,
            } satisfies DanmakuLayoutBCMessage)
          })
        }
        return
      }
      if (msg.type === 'layout-update' && msg.data) {
        const normalized = normalizeLayoutSettings(msg.data)
        const nextSerialized = JSON.stringify(normalized)
        const currentSerialized = JSON.stringify(normalizeLayoutSettings(layout.value))
        lastSerialized = nextSerialized
        if (nextSerialized === currentSerialized) return
        applyingRemote = true
        try {
          layout.value = normalized
        } finally {
          applyingRemote = false
        }
      }
    }
  }

  void whenPersistedReady(layout).then(() => {
    if (disposed) return
    const normalized = normalizeLayoutSettings(layout.value)
    lastSerialized = JSON.stringify(normalized)
    applyingRemote = true
    try {
      layout.value = normalized
    } finally {
      applyingRemote = false
    }
    isReady.value = true
    if (role === 'window') {
      postBroadcastMessage(bc, { type: 'layout-request' } satisfies DanmakuLayoutBCMessage)
    } else {
      postBroadcastMessage(bc, {
        type: 'layout-update',
        data: normalized,
      } satisfies DanmakuLayoutBCMessage)
    }
  })

  const stopWatch = watch(
    layout,
    (nextVal) => {
      if (disposed || applyingRemote || !isReady.value) return
      const normalized = normalizeLayoutSettings(nextVal)
      const nextSerialized = JSON.stringify(normalized)
      if (nextSerialized === lastSerialized) return
      lastSerialized = nextSerialized
      postBroadcastMessage(bc, {
        type: 'layout-update',
        data: normalized,
      } satisfies DanmakuLayoutBCMessage)
    },
    { deep: true, flush: 'sync' },
  )

  onScopeDispose(() => {
    disposed = true
    stopWatch()
    bc?.close()
    bc = undefined
  })

  return {
    layout,
    isReady,
  }
}
