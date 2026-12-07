import type {
  BlockLayoutSlot,
  BlockNode,
  BlockPageProject,
  LayoutColumnTemplate,
  PageLayoutConfig,
  PageLayoutMobileOrder,
  PageLayoutMode,
} from './schemaTypes'

export const PAGE_LAYOUT_MODES: readonly PageLayoutMode[] = [
  'stack',
  'sidebar-left',
  'sidebar-right',
  'banner-sidebar-left',
  'banner-sidebar-right',
  'bento',
] as const

export const PAGE_LAYOUT_MOBILE_ORDERS: readonly PageLayoutMobileOrder[] = [
  'default',
  'main-first',
  'aside-first',
] as const

export const LAYOUT_COLUMN_TEMPLATES: readonly LayoutColumnTemplate[] = [
  'equal',
  '1:2',
  '2:1',
  '1:3',
  '3:1',
  '1:2:1',
  '2:1:1',
  '1:1:2',
  'sidebar-left',
  'sidebar-right',
] as const

export interface PageLayoutMeta {
  mode: PageLayoutMode
  label: string
  shortLabel: string
  description: string
  hasSidebar: boolean
  hasBanner: boolean
  sidebarSide: 'left' | 'right' | null
  isBento: boolean
  isMultiColumn: boolean
}

export const PAGE_LAYOUT_OPTIONS: readonly PageLayoutMeta[] = [
  {
    mode: 'stack',
    label: '标准单栏',
    shortLabel: '单栏',
    description: '自上而下居中流式排版，适合链接树与长图文',
    hasSidebar: false,
    hasBanner: false,
    sidebarSide: null,
    isBento: false,
    isMultiColumn: false,
  },
  {
    mode: 'sidebar-left',
    label: '左侧栏 + 主内容',
    shortLabel: '左双栏',
    description: '左侧固定信息栏，右侧展示日程、视频或作品列表',
    hasSidebar: true,
    hasBanner: false,
    sidebarSide: 'left',
    isBento: false,
    isMultiColumn: true,
  },
  {
    mode: 'sidebar-right',
    label: '主内容 + 右侧栏',
    shortLabel: '右双栏',
    description: '左侧主内容流，右侧放置名片、状态或快捷入口',
    hasSidebar: true,
    hasBanner: false,
    sidebarSide: 'right',
    isBento: false,
    isMultiColumn: true,
  },
  {
    mode: 'banner-sidebar-left',
    label: '横幅 + 左侧双栏',
    shortLabel: '顶+左栏',
    description: '顶部全宽头图或名片通栏，下方左侧栏配主内容区',
    hasSidebar: true,
    hasBanner: true,
    sidebarSide: 'left',
    isBento: false,
    isMultiColumn: true,
  },
  {
    mode: 'banner-sidebar-right',
    label: '横幅 + 右侧双栏',
    shortLabel: '顶+右栏',
    description: '顶部全宽头图或名片通栏，下方主内容区配右侧栏',
    hasSidebar: true,
    hasBanner: true,
    sidebarSide: 'right',
    isBento: false,
    isMultiColumn: true,
  },
  {
    mode: 'bento',
    label: '整页 Bento 网格',
    shortLabel: 'Bento',
    description: '顶层区块直接按多列网格混排，支持跨列与跨行',
    hasSidebar: false,
    hasBanner: false,
    sidebarSide: null,
    isBento: true,
    isMultiColumn: true,
  },
] as const

const PAGE_LAYOUT_META_MAP = new Map<PageLayoutMode, PageLayoutMeta>(
  PAGE_LAYOUT_OPTIONS.map((item) => [item.mode, item]),
)

export interface LayoutColumnTemplateMeta {
  value: LayoutColumnTemplate
  label: string
  shortLabel: string
  columns: number | null
  gridTemplate: string | null
}

export const LAYOUT_COLUMN_TEMPLATE_OPTIONS: readonly LayoutColumnTemplateMeta[] = [
  { value: 'equal', label: '等分列', shortLabel: '等分', columns: null, gridTemplate: null },
  {
    value: '1:2',
    label: '1 : 2（左窄右宽）',
    shortLabel: '1:2',
    columns: 2,
    gridTemplate: 'minmax(0, 1fr) minmax(0, 2fr)',
  },
  {
    value: '2:1',
    label: '2 : 1（左宽右窄）',
    shortLabel: '2:1',
    columns: 2,
    gridTemplate: 'minmax(0, 2fr) minmax(0, 1fr)',
  },
  {
    value: '1:3',
    label: '1 : 3（极窄配宽）',
    shortLabel: '1:3',
    columns: 2,
    gridTemplate: 'minmax(0, 1fr) minmax(0, 3fr)',
  },
  {
    value: '3:1',
    label: '3 : 1（宽配极窄）',
    shortLabel: '3:1',
    columns: 2,
    gridTemplate: 'minmax(0, 3fr) minmax(0, 1fr)',
  },
  {
    value: 'sidebar-left',
    label: '左固定侧栏 + 自适应',
    shortLabel: '左固',
    columns: 2,
    gridTemplate: 'minmax(200px, 280px) minmax(0, 1fr)',
  },
  {
    value: 'sidebar-right',
    label: '自适应 + 右固定侧栏',
    shortLabel: '右固',
    columns: 2,
    gridTemplate: 'minmax(0, 1fr) minmax(200px, 280px)',
  },
  {
    value: '1:2:1',
    label: '1 : 2 : 1（三栏居中）',
    shortLabel: '1:2:1',
    columns: 3,
    gridTemplate: 'minmax(0, 1fr) minmax(0, 2fr) minmax(0, 1fr)',
  },
  {
    value: '2:1:1',
    label: '2 : 1 : 1（三栏主左）',
    shortLabel: '2:1:1',
    columns: 3,
    gridTemplate: 'minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr)',
  },
  {
    value: '1:1:2',
    label: '1 : 1 : 2（三栏主右）',
    shortLabel: '1:1:2',
    columns: 3,
    gridTemplate: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 2fr)',
  },
] as const

const COLUMN_TEMPLATE_MAP = new Map<LayoutColumnTemplate, LayoutColumnTemplateMeta>(
  LAYOUT_COLUMN_TEMPLATE_OPTIONS.map((item) => [item.value, item]),
)

export function getLayoutColumnTemplateMeta(template: unknown): LayoutColumnTemplateMeta | null {
  if (typeof template !== 'string') return null
  return COLUMN_TEMPLATE_MAP.get(template as LayoutColumnTemplate) ?? null
}

export function resolveLayoutGridColumnsCss(columns: number, columnTemplate?: unknown): string | undefined {
  const meta = getLayoutColumnTemplateMeta(columnTemplate)
  if (meta?.gridTemplate) return meta.gridTemplate
  return `repeat(${columns}, minmax(0, 1fr))`
}

export interface ResolvedPageLayout extends PageLayoutMeta {
  sidebarWidth: number
  sidebarSticky: boolean
  columns: number
  gap: number | null
  mobileOrder: PageLayoutMobileOrder
}

export function resolvePageLayout(raw?: PageLayoutConfig | null): ResolvedPageLayout {
  const mode: PageLayoutMode =
    raw?.mode && PAGE_LAYOUT_META_MAP.has(raw.mode) ? raw.mode : 'stack'
  const meta = PAGE_LAYOUT_META_MAP.get(mode)!
  const rawWidth = Number(raw?.sidebarWidth)
  const sidebarWidth =
    Number.isInteger(rawWidth) && rawWidth >= 220 && rawWidth <= 480 ? rawWidth : 300
  const rawColumns = Number(raw?.columns)
  const columns = Number.isInteger(rawColumns) && rawColumns >= 2 && rawColumns <= 6 ? rawColumns : 3
  const rawGap = Number(raw?.gap)
  const gap = Number.isFinite(rawGap) && rawGap >= 0 && rawGap <= 80 ? rawGap : null
  const mobileOrder: PageLayoutMobileOrder =
    raw?.mobileOrder === 'main-first' || raw?.mobileOrder === 'aside-first'
      ? raw.mobileOrder
      : 'default'

  return {
    ...meta,
    sidebarWidth,
    sidebarSticky: raw?.sidebarSticky === true,
    columns,
    gap,
    mobileOrder,
  }
}

export function resolveBlockSlot(block: BlockNode, mode: PageLayoutMode): BlockLayoutSlot {
  const meta = PAGE_LAYOUT_META_MAP.get(mode)
  if (meta?.hasBanner && block.slot === 'banner') return 'banner'
  if (meta?.hasSidebar && block.slot === 'aside') return 'aside'
  return 'main'
}

export function isWidePageLayout(project?: BlockPageProject | null): boolean {
  return resolvePageLayout(project?.layout).isMultiColumn
}
