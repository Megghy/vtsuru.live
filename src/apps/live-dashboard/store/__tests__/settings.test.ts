import { describe, expect, it } from 'vitest'

import { PANEL_IDS, type PanelId } from '../../core/types'
import {
  applyLayoutPreset,
  bringFloatingPanelToFront,
  clampFloatingRect,
  DEFAULT_LAYOUT,
  DEFAULT_TOOLBAR_STATS,
  distributePanelsIntoColumns,
  dockPanel,
  filterByPaidReadMode,
  floatPanel,
  getFloatingPanels,
  getTiledPanels,
  hideLayoutPanel,
  LAYOUT_PRESETS,
  mergeLayout,
  movePanelToColumn,
  swapOrMovePanels,
  TOOLBAR_STAT_OPTIONS,
} from '../settings'

describe('mergeLayout', () => {
  it('旧配置追加新面板并沿用默认隐藏，保留用户顺序与尺寸', () => {
    const layout = mergeLayout(
      { order: ['gift', 'danmaku', 'sc'], hidden: ['sc'], sizes: { danmaku: 50, sc: 20, gift: 30 } as never },
      DEFAULT_LAYOUT,
    )
    expect(layout.order.slice(0, 3)).toEqual(['gift', 'danmaku', 'sc'])
    expect(layout.order).toEqual(['gift', 'danmaku', 'sc', ...PANEL_IDS.slice(3)])
    expect(layout.hidden).toEqual(['sc', ...PANEL_IDS.slice(3)])
    expect(layout.sizes).toMatchObject({ danmaku: 50, gift: 30, vote: DEFAULT_LAYOUT.sizes.vote })
  })

  it('已包含全部面板时不改动显隐', () => {
    const customOrder: PanelId[] = ['vote', ...PANEL_IDS.filter((id) => id !== 'vote')]
    const layout = mergeLayout({ order: customOrder, hidden: [] }, DEFAULT_LAYOUT)
    expect(layout.order[0]).toBe('vote')
    expect(layout.hidden).toEqual([])
  })

  it('applyLayoutPreset 切换到指定场景预设并仅展示该场景面板', () => {
    const settings = { layout: structuredClone(DEFAULT_LAYOUT) } as Parameters<typeof applyLayoutPreset>[0]
    applyLayoutPreset(settings, 'chat')
    const chatPreset = LAYOUT_PRESETS.find((p) => p.id === 'chat')!
    const visible = settings.layout.order.filter((id) => !settings.layout.hidden.includes(id))
    expect(visible).toEqual(chatPreset.panels)
  })

  it('DEFAULT_TOOLBAR_STATS 默认仅开启精简的核心指标，其余项可选', () => {
    expect(DEFAULT_TOOLBAR_STATS.duration).toBe(true)
    expect(DEFAULT_TOOLBAR_STATS.danmaku).toBe(true)
    expect(DEFAULT_TOOLBAR_STATS.onlineRank).toBe(true)
    expect(DEFAULT_TOOLBAR_STATS.totalLikes).toBe(true)
    expect(DEFAULT_TOOLBAR_STATS.totalRevenue).toBe(true)
    expect(DEFAULT_TOOLBAR_STATS.topPayers).toBe(true)

    expect(DEFAULT_TOOLBAR_STATS.watched).toBe(false)
    expect(DEFAULT_TOOLBAR_STATS.popularity).toBe(false)
    expect(DEFAULT_TOOLBAR_STATS.activeUsers).toBe(false)
    expect(DEFAULT_TOOLBAR_STATS.sc).toBe(false)
    expect(DEFAULT_TOOLBAR_STATS.gift).toBe(false)
    expect(DEFAULT_TOOLBAR_STATS.guard).toBe(false)
    expect(DEFAULT_TOOLBAR_STATS.perMinute).toBe(false)
    expect(DEFAULT_TOOLBAR_STATS.mysteryBox).toBe(false)

    expect(TOOLBAR_STAT_OPTIONS.length).toBe(14)
  })
})

describe('filterByPaidReadMode', () => {
  const items = [{ key: 'a' }, { key: 'b' }, { key: 'c' }]
  const readKeys = new Set(['b'])

  it('all 模式遵循全局 hideRead 设置', () => {
    expect(filterByPaidReadMode(items, readKeys, 'all', false).map((i) => i.key)).toEqual(['a', 'b', 'c'])
    expect(filterByPaidReadMode(items, readKeys, 'all', true).map((i) => i.key)).toEqual(['a', 'c'])
  })

  it('unread 与 read 模式不受全局 hideRead 干扰', () => {
    expect(filterByPaidReadMode(items, readKeys, 'unread', false).map((i) => i.key)).toEqual(['a', 'c'])
    expect(filterByPaidReadMode(items, readKeys, 'read', true).map((i) => i.key)).toEqual(['b'])
  })
})

describe('2D 多列布局与面板拖拽换位', () => {
  it('distributePanelsIntoColumns 在 1/2/3 列下正确分布面板', () => {
    const panels: PanelId[] = ['danmaku', 'sc', 'gift', 'song_request']
    expect(distributePanelsIntoColumns(panels, 1)).toEqual([panels])
    expect(distributePanelsIntoColumns(panels, 2)).toEqual([
      ['danmaku'],
      ['sc', 'gift', 'song_request'],
    ])
    expect(distributePanelsIntoColumns(panels, 3)).toEqual([
      ['danmaku'],
      ['sc', 'song_request'],
      ['gift'],
    ])
  })

  it('swapOrMovePanels 同步交换面板顺序与所属列', () => {
    const layout = structuredClone(DEFAULT_LAYOUT)
    const visible: PanelId[] = ['danmaku', 'sc', 'gift']
    swapOrMovePanels(layout, 'gift', 'danmaku', visible)
    expect(layout.order.slice(0, 3)).toEqual(['gift', 'sc', 'danmaku'])
    expect(layout.panelColumns.gift).toBe(0)
    expect(layout.panelColumns.danmaku).toBe(2)
  })

  it('movePanelToColumn 支持将面板移入指定列底部', () => {
    const layout = structuredClone(DEFAULT_LAYOUT)
    const visible: PanelId[] = ['danmaku', 'sc', 'gift']
    movePanelToColumn(layout, 'gift', 1, visible)
    expect(distributePanelsIntoColumns(['danmaku', 'sc', 'gift'], 3, layout.panelColumns)).toEqual([
      ['danmaku'],
      ['sc', 'gift'],
    ])
  })

  it('mergeLayout 兼容旧版 vertical=true 自动迁移为 columns=1', () => {
    const layout = mergeLayout({ vertical: true }, DEFAULT_LAYOUT)
    expect(layout.columns).toBe(1)
    expect(layout.vertical).toBe(true)
  })
})

describe('页内单模块浮出与停靠', () => {
  const bounds = { width: 1200, height: 800 }

  it('floatPanel 将面板从分栏抽离并记录默认位置尺寸，dockPanel 停靠回分栏', () => {
    const layout = structuredClone(DEFAULT_LAYOUT)
    floatPanel(layout, 'sc', bounds)

    expect(getFloatingPanels(layout, false)).toEqual(['sc'])
    expect(getTiledPanels(layout, false).map((p) => p.id)).toEqual(['danmaku', 'gift'])
    expect(layout.floatingRects.sc).toBeDefined()
    expect(layout.floatingRects.sc!.x).toBeGreaterThanOrEqual(0)
    expect(layout.floatingRects.sc!.y).toBeGreaterThanOrEqual(0)

    dockPanel(layout, 'sc')
    expect(getFloatingPanels(layout, false)).toEqual([])
    expect(getTiledPanels(layout, false).map((p) => p.id)).toEqual(['danmaku', 'sc', 'gift'])
  })

  it('bringFloatingPanelToFront 调整浮窗叠放顺序至末尾最上层', () => {
    const layout = structuredClone(DEFAULT_LAYOUT)
    floatPanel(layout, 'sc', bounds)
    floatPanel(layout, 'gift', bounds)
    expect(layout.floatingOrder).toEqual(['sc', 'gift'])

    bringFloatingPanelToFront(layout, 'sc')
    expect(layout.floatingOrder).toEqual(['gift', 'sc'])
  })

  it('hideLayoutPanel 与 applyLayoutPreset 会同步清理浮出列表但保留记忆坐标', () => {
    const settings = { layout: structuredClone(DEFAULT_LAYOUT) } as Parameters<typeof applyLayoutPreset>[0]
    floatPanel(settings.layout, 'sc', bounds)
    hideLayoutPanel(settings.layout, 'sc')
    expect(settings.layout.floatingOrder).toEqual([])
    expect(settings.layout.hidden).toContain('sc')
    expect(settings.layout.floatingRects.sc).toBeDefined()

    floatPanel(settings.layout, 'gift', bounds)
    applyLayoutPreset(settings, 'chat')
    expect(settings.layout.floatingOrder).toEqual([])
  })

  it('clampFloatingRect 将越界位置和尺寸限制在工作区范围内', () => {
    const clamped = clampFloatingRect(
      { x: 1100, y: 760, width: 420, height: 500, collapsed: false },
      { width: 900, height: 600 },
    )
    expect(clamped.width).toBe(420)
    expect(clamped.height).toBe(500)
    expect(clamped.x).toBe(480)
    expect(clamped.y).toBe(100)
  })
})
