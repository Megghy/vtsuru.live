import { FileKind } from '@vtsuru/api/generated'
import {
  DEFAULT_CUSTOM_TSX_TEMPLATE,
  normalizeCustomTsxProps,
  type BlockNode,
  type BlockVisibility,
  type ContribPageRef,
  type UserPageConfig,
  type UserPageRenderMode,
  type UserPagesSettings,
} from '@vtsuru/scene-core/user-page'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Badge,
  Button,
  FormField,
  Input,
  NumberField,
  Progress,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SettingRow,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from '@vtsuru/ui'
import { Code2, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { renderBasicBlockInspector } from './block-inspectors/BasicBlockInspectors'
import { DataBlockInspectorRouter } from './block-inspectors/DataBlockInspectors'
import { buildInternalPageOptions, FileAssetField } from './block-inspectors/inspectorShared'
import { InteractionLayoutInspectorRouter } from './block-inspectors/InteractionLayoutInspectors'
import { renderMediaBlockInspector } from './block-inspectors/MediaBlockInspectors'
import { BLOCK_CATALOG_MAP } from './blockCatalog'
import { findParentGridInfo } from './blockTree'
import { HOME_PAGE_KEY } from './builderPageModel'

interface BlockInspectorProps {
  settings: UserPagesSettings
  activePageKey: string
  activePage: UserPageConfig
  blocks: BlockNode[]
  selectedBlock: BlockNode | null
  legacyIndexSettings?: ReactNode
  configBytes: number
  maxConfigBytes: number
  onUpdateActivePage: (updater: (page: UserPageConfig) => void, label?: string) => void
  onRenameSubPage: (oldSlug: string, nextSlug: string) => boolean
  onUpdateBlock: (blockId: string, updater: (block: BlockNode) => void, label?: string) => void
  onDeleteBlock: (blockId: string) => void
  onOpenCustomPageCode: () => void
  onOpenCustomBlockCode: (block: BlockNode) => void
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function unixToDatetimeLocal(ts: number | undefined): string {
  if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) return ''
  const d = new Date(ts * 1000)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

function datetimeLocalToUnix(raw: string): number | undefined {
  const s = raw.trim()
  if (!s) return undefined
  const ms = Date.parse(s)
  return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : undefined
}

const DEFAULT_CONTRIB_PAGE = { scope: 'global', pageId: '' } satisfies ContribPageRef

function ContribPageFields({
  reference,
  onChange,
}: {
  reference: ContribPageRef
  onChange: (changes: Partial<ContribPageRef>) => void
}) {
  return (
    <div className="space-y-3">
      <FormField label="投稿范围">
        <Select
          value={reference.scope}
          onValueChange={(scope) => {
            if (scope) onChange({ scope })
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="global">全部主播</SelectItem>
            <SelectItem value="streamer">指定主播</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
      <FormField label="投稿页面 ID">
        <Input
          value={reference.pageId}
          onChange={(event) => onChange({ pageId: event.target.value.trim() })}
        />
      </FormField>
      {reference.scope === 'streamer' && (
        <FormField label="主播 ID">
          <NumberField
            min={1}
            value={reference.streamerId}
            onValueChange={(streamerId) => onChange({ streamerId: streamerId ?? undefined })}
          />
        </FormField>
      )}
    </div>
  )
}

const UNFRAMED_BY_DEFAULT = new Set([
  'layout',
  'spacer',
  'divider',
  'footer',
  'button',
  'buttons',
  'text',
  'heading',
])

export function BlockInspector({
  settings,
  activePageKey,
  activePage,
  blocks,
  selectedBlock,
  legacyIndexSettings,
  configBytes,
  maxConfigBytes,
  onUpdateActivePage,
  onRenameSubPage,
  onUpdateBlock,
  onDeleteBlock,
  onOpenCustomPageCode,
  onOpenCustomBlockCode,
}: BlockInspectorProps) {
  const [slugDraft, setSlugDraft] = useState(activePageKey)
  const [prevActiveKey, setPrevActiveKey] = useState(activePageKey)
  if (prevActiveKey !== activePageKey) {
    setPrevActiveKey(activePageKey)
    setSlugDraft(activePageKey)
  }

  const internalPages = buildInternalPageOptions(settings.pages)
  const capacityPct = Math.min(100, Math.round((configBytes / maxConfigBytes) * 100))

  const setProp = (key: string, value: unknown) => {
    if (!selectedBlock) return
    onUpdateBlock(selectedBlock.id, (draft) => {
      if (value === undefined) delete draft.props[key]
      else draft.props[key] = value
    })
  }

  const updateVisibility = (patch: Partial<BlockVisibility>) => {
    if (!selectedBlock) return
    onUpdateBlock(selectedBlock.id, (draft) => {
      const next = { ...draft.visibility, ...patch }
      for (const k of Object.keys(next) as Array<keyof BlockVisibility>) {
        if (next[k] === undefined) delete next[k]
      }
      if (Object.keys(next).length > 0) draft.visibility = next
      else delete draft.visibility
    })
  }

  const renderBlockFields = (block: BlockNode) => {
    const editorProps = { block, setProp, onOpenCustomBlockCode, internalPages }
    return (
      renderBasicBlockInspector(editorProps) ??
      renderMediaBlockInspector(editorProps) ??
      DataBlockInspectorRouter(editorProps) ??
      InteractionLayoutInspectorRouter(editorProps)
    )
  }

  const parentGrid = selectedBlock ? findParentGridInfo(blocks, selectedBlock.id) : null
  const isFramed =
    selectedBlock && typeof selectedBlock.props.framed === 'boolean'
      ? selectedBlock.props.framed
      : selectedBlock
        ? !UNFRAMED_BY_DEFAULT.has(selectedBlock.type)
        : true
  const isBackgrounded =
    selectedBlock && typeof selectedBlock.props.backgrounded === 'boolean'
      ? selectedBlock.props.backgrounded
      : selectedBlock
        ? !UNFRAMED_BY_DEFAULT.has(selectedBlock.type)
        : true

  return (
    <aside className="w-80 shrink-0 border-l border-border bg-card flex flex-col overflow-hidden">
      <Tabs
        defaultValue="block"
        className="flex-1 min-h-0 flex flex-col"
      >
        <div className="p-2.5 border-b border-border space-y-2">
          <TabsList className="w-full">
            <TabsTrigger value="block">{legacyIndexSettings ? '经典主页' : '区块属性'}</TabsTrigger>
            <TabsTrigger value="page">页面与 SEO</TabsTrigger>
          </TabsList>
          <div className="space-y-1">
            <div className="flex-between text-[11px] text-muted-foreground">
              <span>配置体积</span>
              <span className="tabular-nums">
                {(configBytes / 1024).toFixed(1)} / {Math.round(maxConfigBytes / 1024)} KiB (
                {capacityPct}%)
              </span>
            </div>
            <Progress value={capacityPct} />
          </div>
        </div>

        <ScrollArea className="flex-1 min-h-0">
          {/* 区块属性面板 */}
          <TabsContent
            value="block"
            className="m-0 p-3 space-y-4"
          >
            {legacyIndexSettings ? (
              legacyIndexSettings
            ) : !selectedBlock ? (
              <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                在左侧树或画布中点击任意区块，即可在此编辑其属性、外观与显示条件。
              </div>
            ) : (
              <>
                <div className="flex-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">
                      {selectedBlock.name?.trim() ||
                        BLOCK_CATALOG_MAP[selectedBlock.type]?.label ||
                        selectedBlock.type}
                    </div>
                    <Badge
                      variant="outline"
                      className="text-[10px] mt-1 font-mono"
                    >
                      {selectedBlock.type}
                    </Badge>
                  </div>
                  <Button
                    variant="destructive"
                    size="xs"
                    onClick={() => onDeleteBlock(selectedBlock.id)}
                  >
                    <Trash2 className="size-3" />
                    删除
                  </Button>
                </div>

                {/* 位于 layout 容器内时的 Bento 跨列/跨行设置 */}
                {parentGrid ? (
                  <div className="rounded-lg border border-border bg-muted/30 p-2.5 space-y-2">
                    <div className="flex-between">
                      <span className="text-xs font-semibold">容器网格跨度</span>
                      {parentGrid.columns ? (
                        <span className="text-[11px] text-muted-foreground tabular-nums">
                          父容器 {parentGrid.columns} 列
                        </span>
                      ) : null}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <FormField label="跨列 (colSpan)">
                        <NumberField
                          min={1}
                          max={parentGrid.columns ?? 4}
                          value={selectedBlock.colSpan ?? 1}
                          onValueChange={(v) => {
                            if (typeof v === 'number') {
                              onUpdateBlock(selectedBlock.id, (d) => {
                                if (v <= 1) delete d.colSpan
                                else d.colSpan = v
                              })
                            }
                          }}
                        />
                      </FormField>
                      <FormField label="跨行 (rowSpan)">
                        <NumberField
                          min={1}
                          max={6}
                          value={selectedBlock.rowSpan ?? 1}
                          onValueChange={(v) => {
                            if (typeof v === 'number') {
                              onUpdateBlock(selectedBlock.id, (d) => {
                                if (v <= 1) delete d.rowSpan
                                else d.rowSpan = v
                              })
                            }
                          }}
                        />
                      </FormField>
                    </div>
                  </div>
                ) : null}

                <Separator />

                {renderBlockFields(selectedBlock)}

                <Separator />

                {/* 通用区块元属性与显示规则 */}
                <Accordion
                  multiple
                  defaultValue={['meta']}
                  className="w-full rounded-lg border border-border px-2.5 bg-background/50"
                >
                  <AccordionItem
                    value="meta"
                    className="border-b-0"
                  >
                    <AccordionTrigger className="text-xs font-semibold py-2">
                      容器外观与锚点命名
                    </AccordionTrigger>
                    <AccordionContent className="space-y-2.5 pb-3">
                      <FormField label="区块备注名称（仅编辑器可见）">
                        <Input
                          value={selectedBlock.name ?? ''}
                          maxLength={50}
                          placeholder="例如：置顶开播公告"
                          onChange={(e) =>
                            onUpdateBlock(selectedBlock.id, (d) => {
                              const trimmed = e.target.value.slice(0, 50)
                              if (trimmed) d.name = trimmed
                              else delete d.name
                            })
                          }
                        />
                      </FormField>
                      <FormField label="页内锚点 ID（可选）">
                        <Input
                          value={selectedBlock.anchorId ?? ''}
                          placeholder="例如：intro、schedule"
                          onChange={(e) =>
                            onUpdateBlock(selectedBlock.id, (d) => {
                              d.anchorId = e.target.value
                            })
                          }
                        />
                      </FormField>
                      <SettingRow
                        variant="compact"
                        title="临时隐藏该区块"
                      >
                        <Switch
                          size="sm"
                          checked={Boolean(selectedBlock.hidden)}
                          onCheckedChange={(checked) =>
                            onUpdateBlock(selectedBlock.id, (d) => {
                              d.hidden = checked
                            })
                          }
                        />
                      </SettingRow>
                      {selectedBlock.type !== 'divider' && selectedBlock.type !== 'spacer' ? (
                        <>
                          <SettingRow
                            variant="compact"
                            title="显示卡片边框"
                          >
                            <Switch
                              size="sm"
                              checked={isFramed}
                              onCheckedChange={(checked) => setProp('framed', checked)}
                            />
                          </SettingRow>
                          <SettingRow
                            variant="compact"
                            title="显示卡片底色"
                          >
                            <Switch
                              size="sm"
                              checked={isBackgrounded}
                              onCheckedChange={(checked) => setProp('backgrounded', checked)}
                            />
                          </SettingRow>
                        </>
                      ) : null}
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem
                    value="visibility"
                    className="border-b-0 border-t border-border"
                  >
                    <AccordionTrigger className="text-xs font-semibold py-2">
                      条件可见性规则
                    </AccordionTrigger>
                    <AccordionContent className="space-y-2.5 pb-3">
                      <div className="grid grid-cols-2 gap-2">
                        <FormField label="直播状态">
                          <Select
                            value={selectedBlock.visibility?.liveState ?? 'any'}
                            onValueChange={(v) =>
                              updateVisibility({
                                liveState: v === 'live' || v === 'offline' ? v : undefined,
                              })
                            }
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="any">始终显示</SelectItem>
                              <SelectItem value="live">仅直播中</SelectItem>
                              <SelectItem value="offline">仅未开播</SelectItem>
                            </SelectContent>
                          </Select>
                        </FormField>
                        <FormField label="可见设备">
                          <Select
                            value={selectedBlock.visibility?.device ?? 'any'}
                            onValueChange={(v) =>
                              updateVisibility({
                                device: v === 'desktop' || v === 'mobile' ? v : undefined,
                              })
                            }
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="any">全部设备</SelectItem>
                              <SelectItem value="desktop">仅桌面端</SelectItem>
                              <SelectItem value="mobile">仅移动端</SelectItem>
                            </SelectContent>
                          </Select>
                        </FormField>
                      </div>
                      <FormField label="定时上架（开始时间）">
                        <div className="flex items-center gap-1">
                          <Input
                            type="datetime-local"
                            value={unixToDatetimeLocal(selectedBlock.visibility?.startsAt)}
                            onChange={(e) =>
                              updateVisibility({ startsAt: datetimeLocalToUnix(e.target.value) })
                            }
                            className="flex-1 min-w-0"
                          />
                          {selectedBlock.visibility?.startsAt ? (
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() => updateVisibility({ startsAt: undefined })}
                            >
                              清除
                            </Button>
                          ) : null}
                        </div>
                      </FormField>
                      <FormField label="定时下架（结束时间）">
                        <div className="flex items-center gap-1">
                          <Input
                            type="datetime-local"
                            value={unixToDatetimeLocal(selectedBlock.visibility?.endsAt)}
                            onChange={(e) =>
                              updateVisibility({ endsAt: datetimeLocalToUnix(e.target.value) })
                            }
                            className="flex-1 min-w-0"
                          />
                          {selectedBlock.visibility?.endsAt ? (
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() => updateVisibility({ endsAt: undefined })}
                            >
                              清除
                            </Button>
                          ) : null}
                        </div>
                      </FormField>
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </>
            )}
          </TabsContent>

          {/* 页面与 SEO 设置 */}
          <TabsContent
            value="page"
            className="m-0 p-3 space-y-3"
          >
            {activePageKey === HOME_PAGE_KEY ? (
              <FormField label="当前页面路径">
                <Input
                  readOnly
                  value="/ (首页)"
                  className="font-mono text-xs"
                />
              </FormField>
            ) : (
              <FormField label="子页路径标识 (slug)">
                <div className="flex items-center gap-1.5">
                  <Input
                    value={slugDraft}
                    onChange={(e) => setSlugDraft(e.target.value)}
                    className="font-mono text-xs flex-1 min-w-0"
                  />
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={slugDraft.trim() === activePageKey}
                    onClick={() => onRenameSubPage(activePageKey, slugDraft)}
                  >
                    修改
                  </Button>
                </div>
              </FormField>
            )}

            <FormField label="页面渲染模式">
              <Select
                value={activePage.mode}
                onValueChange={(v) => {
                  if (!v) return
                  const nextMode = v as UserPageRenderMode
                  onUpdateActivePage((page) => {
                    page.mode = nextMode
                    if (nextMode === 'block' && !page.block) {
                      page.block = { version: 1, blocks: [] }
                    }
                    if (nextMode === 'contrib' && !page.contrib) {
                      page.contrib = { ...DEFAULT_CONTRIB_PAGE }
                    }
                    if (nextMode === 'custom' && !page.custom) {
                      page.custom = normalizeCustomTsxProps({
                        tsxSource: DEFAULT_CUSTOM_TSX_TEMPLATE,
                      })
                    }
                  }, '切换页面模式')
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="block">可视化积木 (Block)</SelectItem>
                  {activePageKey === HOME_PAGE_KEY ? (
                    <SelectItem value="legacy">经典档案主页</SelectItem>
                  ) : null}
                  <SelectItem value="contrib">社区投稿展示</SelectItem>
                  <SelectItem value="custom">自定义代码 (.tsx)</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            {activePage.mode === 'contrib' && (
              <ContribPageFields
                reference={activePage.contrib ?? DEFAULT_CONTRIB_PAGE}
                onChange={(changes) =>
                  onUpdateActivePage((page) => {
                    page.contrib = { ...(page.contrib ?? DEFAULT_CONTRIB_PAGE), ...changes }
                  }, '更新社区投稿页面')
                }
              />
            )}

            {activePage.mode === 'custom' ? (
              <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2.5">
                <div className="text-xs font-semibold">整页自定义 .tsx 代码</div>
                <p className="text-[11px] text-muted-foreground">
                  在安全沙箱中运行自定义 React 组件，并通过 window.vtsuru 读取频道实时数据。
                </p>
                <Button
                  variant="brand"
                  className="w-full"
                  onClick={onOpenCustomPageCode}
                >
                  <Code2 className="size-3.5" />
                  打开 Monaco 代码编辑器
                </Button>
              </div>
            ) : null}

            <Separator />

            <FormField label="页面标题 (SEO Title)">
              <Input
                value={activePage.title ?? ''}
                placeholder="显示在导航栏与分享卡片"
                onChange={(e) =>
                  onUpdateActivePage((page) => {
                    page.title = e.target.value
                  })
                }
              />
            </FormField>

            <FormField label="页面摘要 (SEO Description)">
              <Textarea
                rows={3}
                value={activePage.description ?? ''}
                placeholder="用于搜索引擎与社交媒体预览"
                onChange={(e) =>
                  onUpdateActivePage((page) => {
                    page.description = e.target.value
                  })
                }
              />
            </FormField>

            <FileAssetField
              label="分享封面图 (OG Image)"
              description="建议 1200×630 横图；留空时默认使用主播头像"
              kind={FileKind.Image}
              fileValue={activePage.ogImageFile}
              urlValue={activePage.ogImageUrl ?? ''}
              onFileChange={(f) =>
                onUpdateActivePage((page) => {
                  page.ogImageFile = f ? { path: f.path } : null
                })
              }
              onUrlChange={(url) =>
                onUpdateActivePage((page) => {
                  page.ogImageUrl = url
                })
              }
            />

            <SettingRow
              variant="compact"
              title="在整站导航中展示"
            >
              <Switch
                size="sm"
                checked={activePage.navVisible !== false}
                onCheckedChange={(checked) =>
                  onUpdateActivePage((page) => {
                    page.navVisible = checked
                  })
                }
              />
            </SettingRow>

            <FormField label="导航排序权重">
              <NumberField
                min={0}
                max={99}
                value={activePage.navOrder ?? 0}
                onValueChange={(v) => {
                  if (typeof v === 'number') {
                    onUpdateActivePage((page) => {
                      page.navOrder = v
                    })
                  }
                }}
              />
            </FormField>
          </TabsContent>
        </ScrollArea>
      </Tabs>
    </aside>
  )
}
