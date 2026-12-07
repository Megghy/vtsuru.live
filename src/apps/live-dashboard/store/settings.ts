import { usePersistedStorage } from '@/shared/storage/persist'

import type { PanelId } from '../core/types'
import { PANEL_IDS, PANEL_META } from '../core/types'

export type PanelSort = 'time' | 'price'
export type PaidReadFilter = 'all' | 'unread' | 'read'

export type ToolbarStatKey =
  | 'duration'
  | 'danmaku'
  | 'onlineRank'
  | 'totalLikes'
  | 'watched'
  | 'popularity'
  | 'activeUsers'
  | 'totalRevenue'
  | 'sc'
  | 'gift'
  | 'guard'
  | 'perMinute'
  | 'topPayers'
  | 'mysteryBox'

export interface ToolbarStatOption {
  key: ToolbarStatKey
  label: string
  description?: string
}

export const TOOLBAR_STAT_OPTIONS: ToolbarStatOption[] = [
  { key: 'duration', label: '统计时长', description: '自重置以来的统计计时' },
  { key: 'danmaku', label: '弹幕数', description: '本场接收的弹幕总数' },
  { key: 'onlineRank', label: '在线观众', description: '在线高能观众数（未获取时为活跃互动人数）' },
  { key: 'totalLikes', label: '本场点赞', description: '本场累计总点赞数' },
  { key: 'totalRevenue', label: '总收益', description: '礼物、醒目留言与大航海总额' },
  { key: 'topPayers', label: '高额贡献用户', description: '本场打赏前 3 名观众头像及金额' },
  { key: 'watched', label: '累计看过', description: '累计观看人次' },
  { key: 'popularity', label: '人气', description: '直播间热度值' },
  { key: 'activeUsers', label: '近20分钟互动', description: '近 20 分钟内活跃去重用户数' },
  { key: 'sc', label: '醒目留言 (SC)', description: '醒目留言收益总额' },
  { key: 'gift', label: '礼物收益', description: '金瓜子礼物收益总额' },
  { key: 'guard', label: '大航海', description: '本场上舰人数' },
  { key: 'perMinute', label: '每分钟事件', description: '当前事件互动速率' },
  { key: 'mysteryBox', label: '盲盒盈亏', description: '盲盒开出总价值与投入成本差值' },
]

export const DEFAULT_TOOLBAR_STATS: Record<ToolbarStatKey, boolean> = {
  duration: true,
  danmaku: true,
  onlineRank: true,
  totalLikes: true,
  totalRevenue: true,
  topPayers: true,
  watched: false,
  popularity: false,
  activeUsers: false,
  sc: false,
  gift: false,
  guard: false,
  perMinute: false,
  mysteryBox: false,
}

export const DEFAULT_TOOLBAR_ORDER: ToolbarStatKey[] = [
  'duration',
  'danmaku',
  'onlineRank',
  'totalLikes',
  'totalRevenue',
  'topPayers',
  'watched',
  'popularity',
  'activeUsers',
  'sc',
  'gift',
  'guard',
  'perMinute',
  'mysteryBox',
]

export type LayoutColumns = 1 | 2 | 3

export interface FloatingPanelRect {
  x: number
  y: number
  width: number
  height: number
  collapsed?: boolean
}

export interface WorkspaceBounds {
  width: number
  height: number
}

export const FLOATING_MIN_WIDTH = 260
export const FLOATING_MIN_HEIGHT = 180
export const FLOATING_COLLAPSED_HEIGHT = 34

export interface DashboardSettings {
  layout: {
    order: PanelId[]
    hidden: PanelId[]
    /** 与 order 对应的百分比（多面板同列时用于纵向高度权重） */
    sizes: Record<PanelId, number>
    /** 工作区列数：1=竖屏单列，2=双栏，3=三栏 */
    columns: LayoutColumns
    /** 指定面板所属列索引（0..columns-1），为空时自动分配 */
    panelColumns: Partial<Record<PanelId, number>>
    /** 按 `${columns}:${actualColCount}` 记忆每列宽度百分比 */
    colSizes: Record<string, number[]>
    /** 竖屏显示器：面板上下排列（向后兼容，等同 columns === 1） */
    vertical: boolean
    /** 专注模式：隐藏的面板原地虚化而不是移除 */
    focusMode: boolean
    /** 已浮出为页内自由窗口的面板顺序（末尾为最上层） */
    floatingOrder: PanelId[]
    /** 各浮出面板的位置、尺寸与折叠态 */
    floatingRects: Partial<Record<PanelId, FloatingPanelRect>>
    /** 弹幕面板中互动区高度百分比 */
    interactionSize: number
    /** 弹幕与互动区上下互换 */
    interactionOnTop: boolean
  }
  hideRead: boolean
  cardMode: boolean
  /** 列表模式下合并连续重复弹幕 */
  collapseRepeated: boolean
  /** 弹幕面板顶部显示实时热度折线与热词条 */
  showDanmakuPulse: boolean
  /** 客户端演播快捷板折叠条是否展开 */
  streamDeckOpen: boolean
  /** 客户端顶栏隐藏底部状态栏已显示的重复指标（在线/点赞/看过/总收益） */
  hideRedundantClientStats: boolean
  /** 客户端进入中控台时自动收起左侧导航栏 */
  autoCollapseClientSidebar: boolean
  card: { size: number; autoHide: boolean; autoHideThreshold: number; autoHideSeconds: number }
  sort: Record<'sc' | 'gift', PanelSort>
  paidReadFilter: Record<'sc' | 'gift', PaidReadFilter>
  /** 礼物面板最低金额（元），0 为不过滤；大航海不受影响 */
  giftMinPrice: number
  showFreeGift: boolean
  showAvatar: boolean
  showMedal: boolean
  fontSize: number
  absoluteTime: boolean
  /** 启动时从本地库载入最近多少小时的事件 */
  historyHours: number
  /** 顶栏显示的统计指标项 */
  toolbarStats: Record<ToolbarStatKey, boolean>
  /** 顶栏统计指标项排序 */
  toolbarOrder: ToolbarStatKey[]
  /** 直播高光打点设置 */
  highlight: {
    danmakuMarkPrefix: string
    danmakuMarkRole: 'owner' | 'guard' | 'all'
    autoSaveReplayOnMark: boolean
  }
}

export interface LayoutPreset {
  id: string
  label: string
  description: string
  panels: PanelId[]
  sizes?: Partial<Record<PanelId, number>>
}

export const LAYOUT_PRESETS: LayoutPreset[] = [
  {
    id: 'default',
    label: '默认三栏',
    description: '弹幕 + 醒目留言 + 礼物',
    panels: ['danmaku', 'sc', 'gift'],
    sizes: { danmaku: 34, sc: 33, gift: 33 },
  },
  {
    id: 'chat',
    label: '杂谈读棉',
    description: '弹幕 + 醒目留言 + 提问箱 + 直播提纲',
    panels: ['danmaku', 'sc', 'question_box', 'checklist'],
    sizes: { danmaku: 30, sc: 22, question_box: 28, checklist: 20 },
  },
  {
    id: 'sing',
    label: '歌回点歌',
    description: '弹幕 + 醒目留言 + 礼物 + 点歌',
    panels: ['danmaku', 'sc', 'gift', 'song_request'],
    sizes: { danmaku: 30, sc: 22, gift: 22, song_request: 26 },
  },
  {
    id: 'interact',
    label: '抽奖核销',
    description: '弹幕 + 醒目留言 + 抽奖控台 + 积分核销',
    panels: ['danmaku', 'sc', 'lottery', 'point_redeem'],
    sizes: { danmaku: 28, sc: 20, lottery: 28, point_redeem: 24 },
  },
  {
    id: 'watch',
    label: '看片鉴赏',
    description: '弹幕 + 视频征集 + 待处理',
    panels: ['danmaku', 'video_collect', 'todo'],
    sizes: { danmaku: 36, video_collect: 38, todo: 26 },
  },
  {
    id: 'game',
    label: '游戏减噪',
    description: '弹幕 + 待处理 + 礼物',
    panels: ['danmaku', 'todo', 'gift'],
    sizes: { danmaku: 38, todo: 32, gift: 30 },
  },
]

export const DEFAULT_LAYOUT: DashboardSettings['layout'] = {
  order: [...PANEL_IDS],
  hidden: [
    'vote',
    'song_request',
    'queue',
    'todo',
    'question_box',
    'point_redeem',
    'video_collect',
    'lottery',
    'checklist',
    'transcript',
  ],
  sizes: {
    danmaku: 34,
    sc: 33,
    gift: 33,
    vote: 25,
    song_request: 25,
    queue: 25,
    todo: 26,
    question_box: 26,
    point_redeem: 25,
    video_collect: 28,
    lottery: 28,
    checklist: 22,
    transcript: 24,
  },
  columns: 3,
  panelColumns: {},
  colSizes: {},
  vertical: false,
  focusMode: false,
  floatingOrder: [],
  floatingRects: {},
  interactionSize: 22,
  interactionOnTop: false,
}

const DEFAULT_SETTINGS: DashboardSettings = {
  layout: DEFAULT_LAYOUT,
  hideRead: false,
  cardMode: false,
  collapseRepeated: false,
  showDanmakuPulse: true,
  streamDeckOpen: false,
  hideRedundantClientStats: true,
  autoCollapseClientSidebar: true,
  card: { size: 24, autoHide: false, autoHideThreshold: 10, autoHideSeconds: 60 },
  sort: { sc: 'time', gift: 'time' },
  paidReadFilter: { sc: 'all', gift: 'all' },
  giftMinPrice: 0,
  showFreeGift: false,
  showAvatar: true,
  showMedal: true,
  fontSize: 15,
  absoluteTime: false,
  historyHours: 12,
  toolbarStats: DEFAULT_TOOLBAR_STATS,
  toolbarOrder: DEFAULT_TOOLBAR_ORDER,
  highlight: {
    danmakuMarkPrefix: '!mark',
    danmakuMarkRole: 'guard',
    autoSaveReplayOnMark: false,
  },
}

/** 旧配置缺少后加入的面板时，追加到末尾并沿用其默认显隐 */
export function mergeLayout(
  stored: Partial<DashboardSettings['layout']> | undefined,
  defaults: DashboardSettings['layout'],
) {
  const columns: LayoutColumns =
    stored?.columns === 1 || stored?.columns === 2 || stored?.columns === 3
      ? stored.columns
      : stored?.vertical
        ? 1
        : defaults.columns
  const layout: DashboardSettings['layout'] = {
    ...defaults,
    ...stored,
    columns,
    vertical: columns === 1,
    sizes: { ...defaults.sizes, ...stored?.sizes },
    panelColumns: { ...stored?.panelColumns },
    colSizes: { ...stored?.colSizes },
    floatingOrder: [],
    floatingRects: sanitizeFloatingRects(stored?.floatingRects),
  }
  const validOrder = layout.order.filter((id) => PANEL_IDS.includes(id))
  const validHidden = layout.hidden.filter((id) => PANEL_IDS.includes(id))
  const added = PANEL_IDS.filter((id) => !validOrder.includes(id))
  layout.order = [...validOrder, ...added]
  layout.hidden = [...validHidden, ...added.filter((id) => defaults.hidden.includes(id))]
  const hiddenSet = new Set(layout.hidden)
  layout.floatingOrder = dedupePanelIds(stored?.floatingOrder ?? []).filter((id) => !hiddenSet.has(id))
  return layout
}

function dedupePanelIds(ids: readonly PanelId[]): PanelId[] {
  const seen = new Set<PanelId>()
  const result: PanelId[] = []
  for (const id of ids) {
    if (PANEL_IDS.includes(id) && !seen.has(id)) {
      seen.add(id)
      result.push(id)
    }
  }
  return result
}

function sanitizeFloatingRects(
  raw: Partial<Record<PanelId, Partial<FloatingPanelRect>>> | undefined,
): Partial<Record<PanelId, FloatingPanelRect>> {
  const result: Partial<Record<PanelId, FloatingPanelRect>> = {}
  if (!raw) return result
  for (const id of PANEL_IDS) {
    const item = raw[id]
    if (!item) continue
    if (
      typeof item.x === 'number' &&
      Number.isFinite(item.x) &&
      typeof item.y === 'number' &&
      Number.isFinite(item.y) &&
      typeof item.width === 'number' &&
      Number.isFinite(item.width) &&
      typeof item.height === 'number' &&
      Number.isFinite(item.height)
    ) {
      result[id] = {
        x: Math.round(item.x),
        y: Math.round(item.y),
        width: Math.max(FLOATING_MIN_WIDTH, Math.round(item.width)),
        height: Math.max(FLOATING_MIN_HEIGHT, Math.round(item.height)),
        collapsed: Boolean(item.collapsed),
      }
    }
  }
  return result
}

export function getWorkspacePanels(
  layout: DashboardSettings['layout'],
  inTauri: boolean,
): { id: PanelId; blurred: boolean }[] {
  return layout.order
    .filter(
      (id) =>
        (inTauri || !PANEL_META[id].clientOnly) &&
        (layout.focusMode || !layout.hidden.includes(id)),
    )
    .map((id) => ({ id, blurred: layout.hidden.includes(id) }))
}

/** 分栏平铺区域内展示的面板（排除已浮出且未隐藏的面板） */
export function getTiledPanels(
  layout: DashboardSettings['layout'],
  inTauri: boolean,
): { id: PanelId; blurred: boolean }[] {
  const floatingSet = new Set(getFloatingPanels(layout, inTauri))
  return getWorkspacePanels(layout, inTauri).filter((item) => !floatingSet.has(item.id))
}

/** 按叠放顺序返回当前有效的页内浮出面板 */
export function getFloatingPanels(
  layout: DashboardSettings['layout'],
  inTauri: boolean,
): PanelId[] {
  const hiddenSet = new Set(layout.hidden)
  return dedupePanelIds(layout.floatingOrder).filter(
    (id) => (inTauri || !PANEL_META[id].clientOnly) && !hiddenSet.has(id),
  )
}

export function clampFloatingRect(
  rect: FloatingPanelRect,
  bounds: WorkspaceBounds,
): FloatingPanelRect {
  const safeW = Math.max(FLOATING_MIN_WIDTH, Math.floor(bounds.width))
  const safeH = Math.max(FLOATING_MIN_HEIGHT, Math.floor(bounds.height))
  const width = Math.min(safeW, Math.max(FLOATING_MIN_WIDTH, Math.round(rect.width)))
  const height = Math.min(safeH, Math.max(FLOATING_MIN_HEIGHT, Math.round(rect.height)))
  const occupiedHeight = rect.collapsed ? FLOATING_COLLAPSED_HEIGHT : height
  const maxX = Math.max(0, Math.floor(bounds.width) - width)
  const maxY = Math.max(0, Math.floor(bounds.height) - occupiedHeight)
  return {
    x: Math.min(maxX, Math.max(0, Math.round(rect.x))),
    y: Math.min(maxY, Math.max(0, Math.round(rect.y))),
    width,
    height,
    collapsed: Boolean(rect.collapsed),
  }
}

export function createDefaultFloatingRect(
  bounds: WorkspaceBounds,
  existingCount: number,
): FloatingPanelRect {
  const safeW = Math.max(FLOATING_MIN_WIDTH, Math.floor(bounds.width))
  const safeH = Math.max(FLOATING_MIN_HEIGHT, Math.floor(bounds.height))
  const width = Math.min(400, Math.max(FLOATING_MIN_WIDTH, Math.round(safeW * 0.34)))
  const height = Math.min(440, Math.max(240, Math.round(safeH * 0.56)))
  const offset = (existingCount % 5) * 28
  return clampFloatingRect(
    {
      x: Math.max(12, safeW - width - 16 - offset),
      y: 16 + offset,
      width,
      height,
      collapsed: false,
    },
    bounds,
  )
}

export function floatPanel(
  layout: DashboardSettings['layout'],
  id: PanelId,
  bounds: WorkspaceBounds,
) {
  if (layout.hidden.includes(id)) {
    layout.hidden = layout.hidden.filter((h) => h !== id)
  }
  const existing = layout.floatingRects[id]
  const nextCount = layout.floatingOrder.filter((item) => item !== id).length
  layout.floatingRects = {
    ...layout.floatingRects,
    [id]: existing
      ? clampFloatingRect({ ...existing, collapsed: false }, bounds)
      : createDefaultFloatingRect(bounds, nextCount),
  }
  layout.floatingOrder = [...layout.floatingOrder.filter((item) => item !== id), id]
}

export function dockPanel(layout: DashboardSettings['layout'], id: PanelId) {
  if (!layout.floatingOrder.includes(id)) return
  layout.floatingOrder = layout.floatingOrder.filter((item) => item !== id)
}

export function dockAllFloatingPanels(layout: DashboardSettings['layout']) {
  if (layout.floatingOrder.length === 0) return
  layout.floatingOrder = []
}

export function bringFloatingPanelToFront(layout: DashboardSettings['layout'], id: PanelId) {
  if (!layout.floatingOrder.includes(id) || layout.floatingOrder.at(-1) === id) return
  layout.floatingOrder = [...layout.floatingOrder.filter((item) => item !== id), id]
}

export function hideLayoutPanel(layout: DashboardSettings['layout'], id: PanelId) {
  if (!layout.hidden.includes(id)) {
    layout.hidden = [...layout.hidden, id]
  }
  if (layout.floatingOrder.includes(id)) {
    layout.floatingOrder = layout.floatingOrder.filter((item) => item !== id)
  }
}

export function getDefaultColumnWidths(colCount: number): number[] {
  if (colCount <= 1) return [100]
  if (colCount === 2) return [56, 44]
  return [38, 31, 31]
}

/** 将可见面板按列数和用户显式列指派分组为二维列矩阵 */
export function distributePanelsIntoColumns(
  panels: readonly PanelId[],
  columns: LayoutColumns,
  panelColumns?: Partial<Record<PanelId, number>>,
): PanelId[][] {
  if (panels.length === 0) return []
  if (columns === 1) return [[...panels]]

  const cols: PanelId[][] = Array.from({ length: columns }, () => [])
  const unassigned: PanelId[] = []

  for (const id of panels) {
    const col = panelColumns?.[id]
    if (typeof col === 'number' && Number.isInteger(col) && col >= 0 && col < columns) {
      cols[col].push(id)
    } else {
      unassigned.push(id)
    }
  }

  for (const id of unassigned) {
    if (cols[0].length === 0) {
      cols[0].push(id)
      continue
    }
    const targetCols = cols.slice(1)
    let bestIdx = 1
    let bestLen = targetCols[0].length
    for (let i = 1; i < targetCols.length; i++) {
      if (targetCols[i].length < bestLen) {
        bestLen = targetCols[i].length
        bestIdx = i + 1
      }
    }
    cols[bestIdx].push(id)
  }

  return cols.filter((group) => group.length > 0)
}

/** 获取面板当前所属有效列索引（未显式指定时基于当前布局自动计算） */
export function resolvePanelColumnMap(
  panels: readonly PanelId[],
  columns: LayoutColumns,
  panelColumns?: Partial<Record<PanelId, number>>,
): Map<PanelId, number> {
  const groups = distributePanelsIntoColumns(panels, columns, panelColumns)
  const map = new Map<PanelId, number>()
  groups.forEach((group, colIdx) => {
    for (const id of group) {
      map.set(id, colIdx)
    }
  })
  return map
}

/** 在画布上直接拖动面板互换位置（同步交换 order 顺序与所属列） */
export function swapOrMovePanels(
  layout: DashboardSettings['layout'],
  sourceId: PanelId,
  targetId: PanelId,
  visiblePanels: readonly PanelId[],
) {
  if (sourceId === targetId) return
  const srcIdx = layout.order.indexOf(sourceId)
  const dstIdx = layout.order.indexOf(targetId)
  if (srcIdx === -1 || dstIdx === -1) return

  const colMap = resolvePanelColumnMap(visiblePanels, layout.columns, layout.panelColumns)
  const srcCol = colMap.get(sourceId)
  const dstCol = colMap.get(targetId)

  const nextOrder = [...layout.order]
  nextOrder[srcIdx] = targetId
  nextOrder[dstIdx] = sourceId
  layout.order = nextOrder

  if (layout.columns > 1 && srcCol !== undefined && dstCol !== undefined && srcCol !== dstCol) {
    layout.panelColumns = {
      ...layout.panelColumns,
      [sourceId]: dstCol,
      [targetId]: srcCol,
    }
  }
}

/** 将面板移入指定列末尾 */
export function movePanelToColumn(
  layout: DashboardSettings['layout'],
  panelId: PanelId,
  targetColIdx: number,
  visiblePanels: readonly PanelId[],
) {
  const clampedCol = Math.max(0, Math.min(layout.columns - 1, targetColIdx))
  const groups = distributePanelsIntoColumns(visiblePanels, layout.columns, layout.panelColumns)

  const nextCols: Partial<Record<PanelId, number>> = {}
  groups.forEach((group, idx) => {
    for (const id of group) {
      if (id !== panelId) nextCols[id] = idx
    }
  })
  nextCols[panelId] = clampedCol
  layout.panelColumns = nextCols

  const targetGroup = groups[clampedCol] ?? []
  const anchorId = targetGroup.findLast((id) => id !== panelId)
  if (anchorId) {
    const without = layout.order.filter((id) => id !== panelId)
    const anchorIdx = without.indexOf(anchorId)
    without.splice(anchorIdx + 1, 0, panelId)
    layout.order = without
  }
}

/** 前移/后移面板（在当前可见序列中与相邻面板交换） */
export function movePanelStep(
  layout: DashboardSettings['layout'],
  panelId: PanelId,
  delta: -1 | 1,
  visiblePanels: readonly PanelId[],
) {
  const idx = visiblePanels.indexOf(panelId)
  const targetIdx = idx + delta
  if (idx === -1 || targetIdx < 0 || targetIdx >= visiblePanels.length) return
  swapOrMovePanels(layout, panelId, visiblePanels[targetIdx], visiblePanels)
}

export function applyLayoutPreset(settings: DashboardSettings, presetId: string) {
  const preset = LAYOUT_PRESETS.find((p) => p.id === presetId)
  if (!preset) return
  const activeSet = new Set(preset.panels)
  const rest = PANEL_IDS.filter((id) => !activeSet.has(id))
  settings.layout.order = [...preset.panels, ...rest]
  settings.layout.hidden = [...rest]
  settings.layout.panelColumns = {}
  settings.layout.floatingOrder = []
  if (settings.layout.columns === 1) {
    settings.layout.columns = 3
    settings.layout.vertical = false
  }
  if (preset.sizes) {
    settings.layout.sizes = { ...settings.layout.sizes, ...preset.sizes }
  }
}

export function mergeToolbarOrder(stored: ToolbarStatKey[] | undefined, defaults: ToolbarStatKey[]) {
  if (!Array.isArray(stored)) return [...defaults]
  const valid = stored.filter((k) => defaults.includes(k))
  const missing = defaults.filter((k) => !valid.includes(k))
  return [...valid, ...missing]
}

export function filterByPaidReadMode<T extends { key: string }>(
  list: T[],
  readKeys: ReadonlySet<string>,
  mode: PaidReadFilter,
  globalHideRead: boolean,
): T[] {
  if (mode === 'unread') return list.filter((e) => !readKeys.has(e.key))
  if (mode === 'read') return list.filter((e) => readKeys.has(e.key))
  return globalHideRead ? list.filter((e) => !readKeys.has(e.key)) : list
}

export function useDashboardSettings() {
  return usePersistedStorage<DashboardSettings>('vtsuru:settings:live-dashboard', structuredClone(DEFAULT_SETTINGS), {
    mergeDefaults: (stored, defaults) => ({
      ...defaults,
      ...stored,
      layout: mergeLayout(stored.layout, defaults.layout),
      card: { ...defaults.card, ...stored.card },
      sort: { ...defaults.sort, ...stored.sort },
      paidReadFilter: { ...defaults.paidReadFilter, ...stored.paidReadFilter },
      toolbarStats: { ...defaults.toolbarStats, ...stored.toolbarStats },
      toolbarOrder: mergeToolbarOrder(stored.toolbarOrder, defaults.toolbarOrder),
      highlight: { ...defaults.highlight, ...stored.highlight },
    }),
  })
}

export function resetLayout(settings: DashboardSettings) {
  settings.layout = structuredClone(DEFAULT_LAYOUT)
}
