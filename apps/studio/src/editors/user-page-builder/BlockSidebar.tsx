import {
  draggable,
  dropTargetForElements,
  monitorForElements,
} from '@atlaskit/pragmatic-drag-and-drop/element/adapter'
import { reorder } from '@atlaskit/pragmatic-drag-and-drop/reorder'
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
  Code2,
  Copy,
  Eye,
  EyeOff,
  FileText,
  GripVertical,
  Home,
  Layers,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import {
  BLOCK_CATALOG,
  BLOCK_CATALOG_MAP,
  BLOCK_CATEGORIES,
  type BlockCategory,
} from './blockCatalog'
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
  onAddBlock: (type: BlockType) => void
  onDuplicateBlock: (blockId: string) => void
  onToggleBlockHidden: (blockId: string) => void
  onDeleteBlock: (blockId: string) => void
  onReorderBlocks: (nextBlocks: BlockNode[]) => void
}

const MODE_LABELS: Record<UserPageRenderMode, string> = {
  legacy: '经典',
  block: '积木',
  contrib: '社区',
  custom: 'TSX',
}

function DraggableBlockRow({
  block,
  index,
  selected,
  onSelect,
  onToggleHidden,
  onDuplicate,
  onDelete,
}: {
  block: BlockNode
  index: number
  selected: boolean
  onSelect: () => void
  onToggleHidden: () => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const rowRef = useRef<HTMLDivElement | null>(null)
  const [dragging, setDragging] = useState(false)
  const [dragOver, setDragOver] = useState(false)

  useEffect(() => {
    const el = rowRef.current
    if (!el) return
    const cleanDrag = draggable({
      element: el,
      getInitialData: () => ({ kind: 'page-block', blockId: block.id, index }),
      onDragStart: () => setDragging(true),
      onDrop: () => setDragging(false),
    })
    const cleanDrop = dropTargetForElements({
      element: el,
      canDrop: ({ source }) => source.data.kind === 'page-block',
      getData: () => ({ kind: 'page-block', blockId: block.id, index }),
      onDragEnter: () => setDragOver(true),
      onDragLeave: () => setDragOver(false),
      onDrop: () => setDragOver(false),
    })
    return () => {
      cleanDrag()
      cleanDrop()
    }
  }, [block.id, index])

  const meta = BLOCK_CATALOG_MAP[block.type]
  const titleHint =
    typeof block.props.title === 'string'
      ? block.props.title
      : typeof block.props.text === 'string'
        ? block.props.text
        : typeof block.props.name === 'string'
          ? block.props.name
          : ''

  return (
    <div
      ref={rowRef}
      onClick={onSelect}
      className={`group flex items-center gap-1.5 rounded-md border px-2 py-1.5 cursor-pointer select-none transition-colors ${
        selected
          ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-foreground'
          : 'border-transparent hover:bg-muted/70 text-foreground'
      } ${dragging ? 'opacity-45' : ''} ${dragOver ? 'ring-1 ring-[var(--brand)]' : ''}`}
    >
      <GripVertical className="size-3.5 shrink-0 text-muted-foreground/70 cursor-grab" />
      <div className="min-w-0 flex-1">
        <div
          className={`text-xs font-medium truncate ${
            block.hidden ? 'line-through text-muted-foreground' : 'text-foreground'
          }`}
        >
          {meta?.label ?? block.type}
        </div>
        {titleHint ? (
          <div className="text-[10px] text-muted-foreground truncate">{titleHint}</div>
        ) : null}
      </div>
      <div
        className="flex items-center gap-0.5 shrink-0 opacity-75 group-hover:opacity-100"
        onClick={(e) => e.stopPropagation()}
      >
        <SimpleTooltip content={block.hidden ? '显示区块' : '隐藏区块'}>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={onToggleHidden}
            aria-label={block.hidden ? '显示区块' : '隐藏区块'}
          >
            {block.hidden ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="复制区块">
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={onDuplicate}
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
            onClick={onDelete}
            aria-label="删除区块"
          >
            <Trash2 className="size-3" />
          </Button>
        </SimpleTooltip>
      </div>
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
  onReorderBlocks,
}: BlockSidebarProps) {
  const [newPageOpen, setNewPageOpen] = useState(false)
  const [newSlug, setNewSlug] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newMode, setNewMode] = useState<UserPageRenderMode>('block')

  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerCategory, setPickerCategory] = useState<BlockCategory | '全部'>('全部')
  const [pickerSearch, setPickerSearch] = useState('')

  const subPageEntries = useMemo(() => Object.entries(settings.pages ?? {}), [settings.pages])
  const slugError = newSlug.trim() ? validatePageSlug(newSlug, settings.pages ?? {}) : null

  useEffect(() => {
    return monitorForElements({
      canMonitor: ({ source }) => source.data.kind === 'page-block',
      onDrop: ({ source, location }) => {
        const destination = location.current.dropTargets[0]
        if (!destination) return
        const startIndex = Number(source.data.index)
        const finishIndex = Number(destination.data.index)
        if (
          !Number.isInteger(startIndex) ||
          !Number.isInteger(finishIndex) ||
          startIndex === finishIndex
        ) {
          return
        }
        const next = reorder({ list: blocks, startIndex, finishIndex })
        onReorderBlocks(next)
      },
    })
  }, [blocks, onReorderBlocks])

  const filteredCatalog = useMemo(() => {
    const kw = pickerSearch.trim().toLowerCase()
    return BLOCK_CATALOG.filter((item) => {
      if (pickerCategory !== '全部' && item.category !== pickerCategory) return false
      if (!kw) return true
      return (
        item.label.toLowerCase().includes(kw) ||
        item.type.toLowerCase().includes(kw) ||
        item.description.toLowerCase().includes(kw)
      )
    })
  }, [pickerCategory, pickerSearch])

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

      {/* Block 编排区 */}
      <div className="px-3 pt-3 pb-2 flex-between gap-2">
        <div className="flex items-center gap-1.5">
          <Layers className="size-3.5 text-muted-foreground" />
          <span className="text-xs font-semibold text-foreground">区块编排 ({blocks.length})</span>
        </div>
        <Button
          variant="brand"
          size="xs"
          onClick={() => {
            setPickerSearch('')
            setPickerCategory('全部')
            setPickerOpen(true)
          }}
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
              onClick={() => setPickerOpen(true)}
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
              <DraggableBlockRow
                key={block.id}
                block={block}
                index={idx}
                selected={selectedBlockId === block.id}
                onSelect={() => onSelectBlock(block.id)}
                onToggleHidden={() => onToggleBlockHidden(block.id)}
                onDuplicate={() => onDuplicateBlock(block.id)}
                onDelete={() => onDeleteBlock(block.id)}
              />
            ))}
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

      {/* 45 种 Block 分类选择器弹窗 */}
      <Dialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
      >
        <DialogContent className="sm:max-w-3xl max-h-[80vh] flex flex-col gap-3">
          <DialogHeader>
            <DialogTitle>添加页面区块（共 {BLOCK_CATALOG.length} 种）</DialogTitle>
            <DialogDescription>
              按分类或关键词检索，点击任意区块即可插入页面末尾。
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
                    onAddBlock(def.type)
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
