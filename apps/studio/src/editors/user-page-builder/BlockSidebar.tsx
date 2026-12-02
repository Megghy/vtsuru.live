import {
  draggable,
  dropTargetForElements,
  monitorForElements,
} from '@atlaskit/pragmatic-drag-and-drop/element/adapter'
import type {
  BlockNode,
  BlockType,
  UserPageConfig,
  UserPageRenderMode,
  UserPagesSettings,
} from '@vtsuru/scene-core/user-page'
import {
  Badge,
  Button,
  confirm,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SimpleTooltip,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@vtsuru/ui'
import {
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Eye,
  EyeOff,
  FileText,
  FolderPlus,
  GripVertical,
  Home,
  Layers,
  Plus,
  Search,
  Trash2,
  Ungroup,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import {
  BLOCK_CATALOG,
  BLOCK_CATALOG_MAP,
  BLOCK_CATEGORIES,
  getBlockTitleHint,
  type BlockCategory,
} from './blockCatalog'
import { blockContainsId, flattenBlocks, getLayoutChildrenReadonly } from './blockTree'
import { HOME_PAGE_KEY, MAX_SUB_PAGES, validatePageSlug } from './useUserPageBuilder'

interface BlockSidebarProps {
  settings: UserPagesSettings
  activePageKey: string
  activePage: UserPageConfig
  blocks: BlockNode[]
  selectedBlockId: string | null
  onSelectPage: (pageKey: string) => void
  onAddSubPage: (slug: string, title: string, mode: UserPageRenderMode) => boolean
  onDeleteSubPage: (slug: string) => void
  onSelectBlock: (blockId: string | null) => void
  onAddBlock: (type: BlockType, targetParentId?: string | null) => void
  onDuplicateBlock: (blockId: string) => void
  onToggleBlockHidden: (blockId: string) => void
  onDeleteBlock: (blockId: string) => void
  onMoveBlockTo: (blockId: string, targetParentId: string | null, targetIndex?: number) => void
  onUngroupLayout: (layoutId: string) => void
}

const MODE_LABELS: Record<UserPageRenderMode, string> = {
  legacy: '经典',
  block: '积木',
  contrib: '社区',
  custom: 'TSX',
}

type DropPosition = 'before' | 'after' | 'inside' | null

function getVisibilityBadges(block: BlockNode): string[] {
  const v = block.visibility
  if (!v) return []
  const badges: string[] = []
  if (v.liveState === 'live') badges.push('直播')
  else if (v.liveState === 'offline') badges.push('未播')
  if (v.device === 'desktop') badges.push('桌面')
  else if (v.device === 'mobile') badges.push('移动')
  if (v.startsAt || v.endsAt) badges.push('定时')
  return badges
}

function TreeBlockItem({
  block,
  depth,
  parentId,
  index,
  selectedBlockId,
  expandedIds,
  onToggleExpand,
  onSelectBlock,
  onToggleHidden,
  onDuplicate,
  onDelete,
  onAddChildToLayout,
  onUngroupLayout,
}: {
  block: BlockNode
  depth: number
  parentId: string | null
  index: number
  selectedBlockId: string | null
  expandedIds: Set<string>
  onToggleExpand: (id: string) => void
  onSelectBlock: (id: string) => void
  onToggleHidden: (id: string) => void
  onDuplicate: (id: string) => void
  onDelete: (id: string) => void
  onAddChildToLayout: (layoutId: string) => void
  onUngroupLayout: (layoutId: string) => void
}) {
  const rowRef = useRef<HTMLDivElement | null>(null)
  const [dragging, setDragging] = useState(false)
  const [dropPos, setDropPos] = useState<DropPosition>(null)

  const isLayout = block.type === 'layout'
  const children = isLayout ? (getLayoutChildrenReadonly(block) ?? []) : []
  const isExpanded = expandedIds.has(block.id)
  const selected = selectedBlockId === block.id

  useEffect(() => {
    const el = rowRef.current
    if (!el) return
    const cleanDrag = draggable({
      element: el,
      getInitialData: () => ({
        kind: 'page-block',
        blockId: block.id,
        parentId,
        index,
      }),
      onDragStart: () => setDragging(true),
      onDrop: () => setDragging(false),
    })

    const computePos = (clientY: number): Exclude<DropPosition, null> => {
      const rect = el.getBoundingClientRect()
      const ratio = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5
      if (isLayout && ratio >= 0.25 && ratio <= 0.75) {
        return 'inside'
      }
      return ratio < 0.5 ? 'before' : 'after'
    }

    const cleanDrop = dropTargetForElements({
      element: el,
      canDrop: ({ source }) =>
        source.data.kind === 'page-block' && source.data.blockId !== block.id,
      getData: ({ input }) => ({
        kind: 'page-block',
        blockId: block.id,
        parentId,
        index,
        isLayout,
        childCount: children.length,
        position: computePos(input.clientY),
      }),
      onDrag: ({ location }) => {
        setDropPos(computePos(location.current.input.clientY))
      },
      onDragEnter: ({ location }) => {
        setDropPos(computePos(location.current.input.clientY))
      },
      onDragLeave: () => setDropPos(null),
      onDrop: () => setDropPos(null),
    })

    return () => {
      cleanDrag()
      cleanDrop()
    }
  }, [block.id, children.length, index, isLayout, parentId])

  const meta = BLOCK_CATALOG_MAP[block.type]
  const titleHint = getBlockTitleHint(block)
  const visBadges = getVisibilityBadges(block)

  const dropIndicatorClass =
    dropPos === 'inside'
      ? 'ring-2 ring-[var(--brand)] bg-[var(--brand-soft)]'
      : dropPos === 'before'
        ? 'border-t-2 border-t-[var(--brand)]'
        : dropPos === 'after'
          ? 'border-b-2 border-b-[var(--brand)]'
          : ''

  return (
    <div className="space-y-0.5">
      <div
        ref={rowRef}
        onClick={() => onSelectBlock(block.id)}
        style={depth > 0 ? { marginLeft: `${Math.min(depth, 4) * 12}px` } : undefined}
        className={`group flex items-center gap-1 rounded-md border px-1.5 py-1.5 cursor-pointer select-none transition-colors ${
          selected
            ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-foreground'
            : 'border-transparent hover:bg-muted/70 text-foreground'
        } ${dragging ? 'opacity-45' : ''} ${dropIndicatorClass}`}
      >
        {isLayout ? (
          <Button
            variant="ghost"
            size="icon-xs"
            className="shrink-0"
            onClick={(e) => {
              e.stopPropagation()
              onToggleExpand(block.id)
            }}
            aria-label={isExpanded ? '收起容器' : '展开容器'}
          >
            {isExpanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
          </Button>
        ) : (
          <GripVertical className="size-3.5 shrink-0 text-muted-foreground/70 cursor-grab ml-0.5" />
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1 min-w-0">
            <span
              className={`text-xs font-medium truncate ${
                block.hidden ? 'line-through text-muted-foreground' : 'text-foreground'
              }`}
            >
              {block.name?.trim() || meta?.label || block.type}
            </span>
            {isLayout ? (
              <Badge
                variant="secondary"
                className="text-[9px] px-1 py-0"
              >
                {children.length}
              </Badge>
            ) : null}
          </div>
          {titleHint && titleHint !== block.name?.trim() ? (
            <div className="text-[10px] text-muted-foreground truncate">{titleHint}</div>
          ) : null}
          {visBadges.length > 0 ? (
            <div className="flex flex-wrap gap-1 mt-0.5">
              {visBadges.map((tag) => (
                <span
                  key={tag}
                  className="rounded bg-muted px-1 text-[9px] text-muted-foreground"
                >
                  {tag}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <div
          className="flex items-center gap-0.5 shrink-0 opacity-75 group-hover:opacity-100"
          onClick={(e) => e.stopPropagation()}
        >
          {isLayout ? (
            <>
              <SimpleTooltip content="添加子区块到此容器">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => onAddChildToLayout(block.id)}
                  aria-label="添加子区块"
                >
                  <FolderPlus className="size-3" />
                </Button>
              </SimpleTooltip>
              <SimpleTooltip content="解散布局容器">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => onUngroupLayout(block.id)}
                  aria-label="解散容器"
                >
                  <Ungroup className="size-3" />
                </Button>
              </SimpleTooltip>
            </>
          ) : null}
          <SimpleTooltip content={block.hidden ? '显示区块' : '隐藏区块'}>
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => onToggleHidden(block.id)}
              aria-label={block.hidden ? '显示区块' : '隐藏区块'}
            >
              {block.hidden ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="复制区块">
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => onDuplicate(block.id)}
              aria-label="复制区块"
            >
              <Copy className="size-3" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="删除区块">
            <Button
              variant="ghost"
              size="icon-xs"
              className="text-destructive hover:text-destructive"
              onClick={() => onDelete(block.id)}
              aria-label="删除区块"
            >
              <Trash2 className="size-3" />
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      {isLayout && isExpanded ? (
        <div className="space-y-0.5">
          {children.length === 0 ? (
            <div
              style={{ marginLeft: `${Math.min(depth + 1, 4) * 12}px` }}
              className="rounded border border-dashed border-border/70 px-2 py-1.5 text-[10px] text-muted-foreground flex-between gap-1"
            >
              <span>空容器，可拖入或添加子区块</span>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => onAddChildToLayout(block.id)}
              >
                <Plus className="size-3" />
                添加
              </Button>
            </div>
          ) : (
            children.map((child, childIdx) => (
              <TreeBlockItem
                key={child.id}
                block={child}
                depth={depth + 1}
                parentId={block.id}
                index={childIdx}
                selectedBlockId={selectedBlockId}
                expandedIds={expandedIds}
                onToggleExpand={onToggleExpand}
                onSelectBlock={onSelectBlock}
                onToggleHidden={onToggleHidden}
                onDuplicate={onDuplicate}
                onDelete={onDelete}
                onAddChildToLayout={onAddChildToLayout}
                onUngroupLayout={onUngroupLayout}
              />
            ))
          )}
        </div>
      ) : null}
    </div>
  )
}

export function BlockSidebar({
  settings,
  activePageKey,
  activePage,
  blocks,
  selectedBlockId,
  onSelectPage,
  onAddSubPage,
  onDeleteSubPage,
  onSelectBlock,
  onAddBlock,
  onDuplicateBlock,
  onToggleBlockHidden,
  onDeleteBlock,
  onMoveBlockTo,
  onUngroupLayout,
}: BlockSidebarProps) {
  const [newPageOpen, setNewPageOpen] = useState(false)
  const [newSlug, setNewSlug] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newMode, setNewMode] = useState<UserPageRenderMode>('block')

  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerTargetParentId, setPickerTargetParentId] = useState<string | null>(null)
  const [pickerCategory, setPickerCategory] = useState<BlockCategory | '全部'>('全部')
  const [pickerSearch, setPickerSearch] = useState('')

  const [collapsedLayouts, setCollapsedLayouts] = useState<Set<string>>(() => new Set())
  const rootEndRef = useRef<HTMLDivElement | null>(null)
  const [rootEndHover, setRootEndHover] = useState(false)

  const expandedIds = useMemo(() => {
    const all = flattenBlocks(blocks)
    const set = new Set<string>()
    for (const b of all) {
      if (b.type === 'layout' && !collapsedLayouts.has(b.id)) {
        set.add(b.id)
      }
    }
    return set
  }, [blocks, collapsedLayouts])

  const toggleExpand = (id: string) => {
    setCollapsedLayouts((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const subPageEntries = useMemo(() => Object.entries(settings.pages ?? {}), [settings.pages])
  const slugError = newSlug.trim() ? validatePageSlug(newSlug, settings.pages ?? {}) : null

  useEffect(() => {
    const el = rootEndRef.current
    if (!el) return
    return dropTargetForElements({
      element: el,
      canDrop: ({ source }) => source.data.kind === 'page-block',
      getData: () => ({
        kind: 'root-end',
        parentId: null,
        index: blocks.length,
      }),
      onDragEnter: () => setRootEndHover(true),
      onDragLeave: () => setRootEndHover(false),
      onDrop: () => setRootEndHover(false),
    })
  }, [blocks.length])

  useEffect(() => {
    return monitorForElements({
      canMonitor: ({ source }) => source.data.kind === 'page-block',
      onDrop: ({ source, location }) => {
        const dest = location.current.dropTargets[0]
        if (!dest) return
        const sourceId = String(source.data.blockId ?? '')
        if (!sourceId) return

        if (dest.data.kind === 'root-end') {
          onMoveBlockTo(sourceId, null, blocks.length)
          return
        }
        if (dest.data.kind !== 'page-block') return

        const targetId = String(dest.data.blockId ?? '')
        if (!targetId || targetId === sourceId) return

        const pos = dest.data.position as DropPosition
        const targetParentId = typeof dest.data.parentId === 'string' ? dest.data.parentId : null
        const targetIndex = Number(dest.data.index)

        if (pos === 'inside' && dest.data.isLayout) {
          const sourceNode = flattenBlocks(blocks).find((b) => b.id === sourceId)
          if (sourceNode && blockContainsId(sourceNode, targetId)) return
          onMoveBlockTo(sourceId, targetId, Number(dest.data.childCount ?? 0))
          return
        }

        if (!Number.isInteger(targetIndex)) return
        const insertIndex = pos === 'after' ? targetIndex + 1 : targetIndex
        onMoveBlockTo(sourceId, targetParentId, insertIndex)
      },
    })
  }, [blocks, onMoveBlockTo])

  const filteredCatalog = useMemo(() => {
    const kw = pickerSearch.trim().toLowerCase()
    return BLOCK_CATALOG.filter((item) => {
      if (pickerCategory !== '全部' && item.category !== pickerCategory) return false
      if (!kw) return true
      return (
        item.label.toLowerCase().includes(kw) ||
        item.type.toLowerCase().includes(kw) ||
        item.description.toLowerCase().includes(kw) ||
        item.keywords.some((k) => k.toLowerCase().includes(kw))
      )
    })
  }, [pickerCategory, pickerSearch])

  const openBlockPicker = (targetParentId: string | null = null) => {
    setPickerTargetParentId(targetParentId)
    setPickerSearch('')
    setPickerCategory('全部')
    setPickerOpen(true)
  }

  const totalBlocksCount = useMemo(() => flattenBlocks(blocks).length, [blocks])

  return (
    <aside className="w-72 shrink-0 border-r border-border bg-card flex flex-col overflow-hidden">
      {/* 多页面管理 */}
      <div className="p-3 border-b border-border space-y-2">
        <div className="flex-between gap-2">
          <span className="text-xs font-semibold text-foreground">
            页面 ({1 + subPageEntries.length}/{1 + MAX_SUB_PAGES})
          </span>
          <Button
            variant="outline"
            size="xs"
            disabled={subPageEntries.length >= MAX_SUB_PAGES}
            onClick={() => {
              setNewSlug('')
              setNewTitle('')
              setNewMode('block')
              setNewPageOpen(true)
            }}
          >
            <Plus className="size-3" />
            子页
          </Button>
        </div>

        <div className="space-y-1 max-h-40 overflow-y-auto scrollbar-thin pr-0.5">
          {/* 首页 */}
          <div
            onClick={() => onSelectPage(HOME_PAGE_KEY)}
            className={`flex-between gap-1.5 rounded-md border px-2 py-1.5 cursor-pointer transition-colors ${
              activePageKey === HOME_PAGE_KEY
                ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-foreground'
                : 'border-transparent hover:bg-muted/70 text-muted-foreground'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <Home className="size-3.5 shrink-0" />
              <span className="text-xs font-medium truncate">
                {settings.home?.title || '频道首页'}
              </span>
            </div>
            <Badge
              variant="secondary"
              className="text-[10px]"
            >
              {MODE_LABELS[settings.home?.mode ?? 'legacy']}
            </Badge>
          </div>

          {/* 子页列表 */}
          {subPageEntries.map(([slug, page]) => {
            const active = activePageKey === slug
            return (
              <div
                key={slug}
                onClick={() => onSelectPage(slug)}
                className={`group flex-between gap-1.5 rounded-md border px-2 py-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-foreground'
                    : 'border-transparent hover:bg-muted/70 text-muted-foreground'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  {page.mode === 'custom' ? (
                    <Code2 className="size-3.5 shrink-0 text-amber-500" />
                  ) : (
                    <FileText className="size-3.5 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate">{page.title || slug}</div>
                    <div className="text-[10px] font-mono text-muted-foreground truncate">
                      /{slug}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Badge
                    variant="outline"
                    className="text-[10px]"
                  >
                    {MODE_LABELS[page.mode]}
                  </Badge>
                  <SimpleTooltip content="删除子页">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      className="opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation()
                        void (async () => {
                          const ok = await confirm({
                            title: `删除子页「${page.title || slug}」？`,
                            description: `删除后路径 /${slug} 将不可访问（可通过撤销恢复）。`,
                            confirmText: '删除',
                            destructive: true,
                          })
                          if (ok) onDeleteSubPage(slug)
                        })()
                      }}
                      aria-label="删除子页"
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  </SimpleTooltip>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Block 嵌套编排区 */}
      <div className="px-3 pt-3 pb-2 flex-between gap-2">
        <div className="flex items-center gap-1.5">
          <Layers className="size-3.5 text-muted-foreground" />
          <span className="text-xs font-semibold text-foreground">
            区块编排 ({totalBlocksCount})
          </span>
        </div>
        <Button
          variant="brand"
          size="xs"
          onClick={() => openBlockPicker(null)}
        >
          <Plus className="size-3" />
          添加区块
        </Button>
      </div>

      <ScrollArea className="flex-1 min-h-0 px-2 pb-3">
        {activePage.mode !== 'block' ? (
          <div className="m-1 rounded-lg border border-dashed border-border p-3 text-center space-y-2">
            <p className="text-xs text-muted-foreground">
              当前页面为「{MODE_LABELS[activePage.mode]}」模式，切换为积木模式即可拖拽编排区块。
            </p>
            <Button
              variant="outline"
              size="xs"
              onClick={() => openBlockPicker(null)}
            >
              添加区块并切换积木模式
            </Button>
          </div>
        ) : blocks.length === 0 ? (
          <div className="m-1 rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
            当前页面还没有区块，点击右上角「添加区块」开始构建。
          </div>
        ) : (
          <div className="space-y-0.5">
            {blocks.map((block, idx) => (
              <TreeBlockItem
                key={block.id}
                block={block}
                depth={0}
                parentId={null}
                index={idx}
                selectedBlockId={selectedBlockId}
                expandedIds={expandedIds}
                onToggleExpand={toggleExpand}
                onSelectBlock={(id) => onSelectBlock(id)}
                onToggleHidden={onToggleBlockHidden}
                onDuplicate={onDuplicateBlock}
                onDelete={onDeleteBlock}
                onAddChildToLayout={(layoutId) => openBlockPicker(layoutId)}
                onUngroupLayout={onUngroupLayout}
              />
            ))}
            <div
              ref={rootEndRef}
              className={`mt-2 rounded border border-dashed py-1.5 text-center text-[10px] transition-colors ${
                rootEndHover
                  ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-foreground'
                  : 'border-transparent text-muted-foreground/60'
              }`}
            >
              拖拽至此处可移出容器并置底
            </div>
          </div>
        )}
      </ScrollArea>

      {/* 新建子页弹窗 */}
      <Dialog
        open={newPageOpen}
        onOpenChange={setNewPageOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>新建自定义子页面</DialogTitle>
            <DialogDescription>
              每个主播最多创建 {MAX_SUB_PAGES} 个子页，访问地址为 /@账号名/slug。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <FormField
              label="路径标识 (slug)"
              required
              error={slugError}
            >
              <Input
                value={newSlug}
                placeholder="例如：about、commission、stage"
                onChange={(e) => setNewSlug(e.target.value)}
              />
            </FormField>
            <FormField label="页面标题">
              <Input
                value={newTitle}
                placeholder="显示在导航栏与浏览器标签页"
                onChange={(e) => setNewTitle(e.target.value)}
              />
            </FormField>
            <FormField label="页面渲染模式">
              <Select
                value={newMode}
                onValueChange={(v) => {
                  if (v) setNewMode(v as UserPageRenderMode)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="block">可视化积木 (Block)</SelectItem>
                  <SelectItem value="custom">自定义代码 (.tsx)</SelectItem>
                  <SelectItem value="legacy">经典档案视图</SelectItem>
                  <SelectItem value="contrib">社区投稿展示</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setNewPageOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={!newSlug.trim() || Boolean(slugError)}
              onClick={() => {
                if (onAddSubPage(newSlug, newTitle, newMode)) {
                  setNewPageOpen(false)
                }
              }}
            >
              创建子页
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 全量 46 种 Block 分类选择器弹窗 */}
      <Dialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
      >
        <DialogContent className="sm:max-w-3xl max-h-[80vh] flex flex-col gap-3">
          <DialogHeader>
            <DialogTitle>
              {pickerTargetParentId ? '向布局容器添加子区块' : '添加页面区块'}（共{' '}
              {BLOCK_CATALOG.length} 种）
            </DialogTitle>
            <DialogDescription>
              按分类或关键词检索，点击任意区块即可插入
              {pickerTargetParentId ? '选中的布局容器' : '当前页面末尾'}。
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-48">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="搜索区块名称、类型或说明..."
                className="pl-8"
              />
            </div>
            <Tabs
              value={pickerCategory}
              onValueChange={(v) => {
                if (typeof v === 'string') setPickerCategory(v as BlockCategory | '全部')
              }}
            >
              <TabsList>
                <TabsTrigger value="全部">全部</TabsTrigger>
                {BLOCK_CATEGORIES.map((cat) => (
                  <TabsTrigger
                    key={cat}
                    value={cat}
                  >
                    {cat}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>

          <Separator />

          <ScrollArea className="flex-1 min-h-0 max-h-[52vh]">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pr-2">
              {filteredCatalog.map((def) => (
                <Button
                  key={def.type}
                  variant="outline"
                  className="h-auto flex-col items-start justify-start p-3 text-left whitespace-normal gap-1"
                  onClick={() => {
                    onAddBlock(def.type, pickerTargetParentId)
                    setPickerOpen(false)
                  }}
                >
                  <div className="flex-between w-full gap-1.5">
                    <span className="text-xs font-semibold text-foreground">{def.label}</span>
                    <Badge
                      variant="secondary"
                      className="text-[10px]"
                    >
                      {def.category}
                    </Badge>
                  </div>
                  <span className="text-[11px] text-muted-foreground leading-snug">
                    {def.description}
                  </span>
                </Button>
              ))}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </aside>
  )
}
