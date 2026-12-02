import {
  DEFAULT_CUSTOM_TSX_TEMPLATE,
  normalizeCustomTsxProps,
  type BlockNode,
  type UserPageConfig,
  type UserPageRenderMode,
} from '@vtsuru/scene-core/user-page'
import {
  Badge,
  Button,
  FormField,
  Input,
  NumberField,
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
import { Code2, Plus, Trash2 } from 'lucide-react'

import { BLOCK_CATALOG_MAP, generateBlockId } from './blockCatalog'
import { RichTextEditor } from './RichTextEditor'
import { HOME_PAGE_KEY } from './useUserPageBuilder'

interface BlockInspectorProps {
  activePageKey: string
  activePage: UserPageConfig
  selectedBlock: BlockNode | null
  onUpdateActivePage: (updater: (page: UserPageConfig) => void, label?: string) => void
  onUpdateBlock: (blockId: string, updater: (block: BlockNode) => void, label?: string) => void
  onDeleteBlock: (blockId: string) => void
  onOpenCustomPageCode: () => void
  onOpenCustomBlockCode: (block: BlockNode) => void
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

export function BlockInspector({
  activePageKey,
  activePage,
  selectedBlock,
  onUpdateActivePage,
  onUpdateBlock,
  onDeleteBlock,
  onOpenCustomPageCode,
  onOpenCustomBlockCode,
}: BlockInspectorProps) {
  const setProp = (key: string, value: unknown) => {
    if (!selectedBlock) return
    onUpdateBlock(selectedBlock.id, (draft) => {
      draft.props[key] = value
    })
  }

  const renderBlockFields = (block: BlockNode) => {
    switch (block.type) {
      case 'richText':
        return (
          <FormField label="富文本正文 (Tiptap)">
            <RichTextEditor
              value={asString(block.props.html)}
              onChange={(html) => setProp('html', html)}
            />
          </FormField>
        )

      case 'customHtml': {
        const customProps = normalizeCustomTsxProps(block.props)
        return (
          <div className="space-y-3">
            <Button
              variant="brand"
              className="w-full"
              onClick={() => onOpenCustomBlockCode(block)}
            >
              <Code2 className="size-3.5" />
              打开 Monaco 编辑 .tsx / CSS
            </Button>
            <FormField label="容器高度模式">
              <Select
                value={customProps.heightMode}
                onValueChange={(val) => {
                  if (val === 'auto' || val === 'fixed' || val === 'viewport') {
                    setProp('heightMode', val)
                  }
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">自适应内容高度</SelectItem>
                  <SelectItem value="fixed">固定高度 (px)</SelectItem>
                  <SelectItem value="viewport">视口铺满</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            {customProps.heightMode === 'fixed' ? (
              <FormField label="固定高度 (px)">
                <NumberField
                  min={120}
                  max={2400}
                  value={customProps.height}
                  onValueChange={(v) => {
                    if (typeof v === 'number') setProp('height', v)
                  }}
                />
              </FormField>
            ) : null}
            <SettingRow
              variant="compact"
              title="显示外框容器"
            >
              <Switch
                size="sm"
                checked={customProps.framed}
                onCheckedChange={(checked) => setProp('framed', checked)}
              />
            </SettingRow>
            <SettingRow
              variant="compact"
              title="继承卡片背景"
            >
              <Switch
                size="sm"
                checked={customProps.backgrounded}
                onCheckedChange={(checked) => setProp('backgrounded', checked)}
              />
            </SettingRow>
          </div>
        )
      }

      case 'profile':
        return (
          <div className="space-y-3">
            <FormField label="主播昵称">
              <Input
                value={asString(block.props.name)}
                onChange={(e) => setProp('name', e.target.value)}
              />
            </FormField>
            <FormField label="副标题 / 标语">
              <Input
                value={asString(block.props.subtitle)}
                onChange={(e) => setProp('subtitle', e.target.value)}
              />
            </FormField>
            <FormField label="个人简介">
              <Textarea
                rows={3}
                value={asString(block.props.bio)}
                onChange={(e) => setProp('bio', e.target.value)}
              />
            </FormField>
            <FormField label="头像 URL">
              <Input
                value={asString(block.props.avatarUrl)}
                placeholder="https://..."
                onChange={(e) => setProp('avatarUrl', e.target.value)}
              />
            </FormField>
            <SettingRow
              variant="compact"
              title="显示开播状态标签"
            >
              <Switch
                size="sm"
                checked={block.props.showLiveBadge !== false}
                onCheckedChange={(checked) => setProp('showLiveBadge', checked)}
              />
            </SettingRow>
          </div>
        )

      case 'heading':
        return (
          <div className="space-y-3">
            <FormField label="主标题">
              <Input
                value={asString(block.props.text)}
                onChange={(e) => setProp('text', e.target.value)}
              />
            </FormField>
            <FormField label="副标题">
              <Input
                value={asString(block.props.subtext)}
                onChange={(e) => setProp('subtext', e.target.value)}
              />
            </FormField>
            <FormField label="对齐方式">
              <Select
                value={asString(block.props.align, 'left')}
                onValueChange={(v) => {
                  if (v) setProp('align', v)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="left">左对齐</SelectItem>
                  <SelectItem value="center">居中</SelectItem>
                  <SelectItem value="right">右对齐</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>
        )

      case 'text':
        return (
          <div className="space-y-3">
            <FormField label="文本内容">
              <Textarea
                rows={5}
                value={asString(block.props.content)}
                onChange={(e) => setProp('content', e.target.value)}
              />
            </FormField>
            <FormField label="对齐方式">
              <Select
                value={asString(block.props.align, 'left')}
                onValueChange={(v) => {
                  if (v) setProp('align', v)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="left">左对齐</SelectItem>
                  <SelectItem value="center">居中</SelectItem>
                  <SelectItem value="right">右对齐</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>
        )

      case 'alert':
        return (
          <div className="space-y-3">
            <FormField label="公告标题">
              <Input
                value={asString(block.props.title)}
                onChange={(e) => setProp('title', e.target.value)}
              />
            </FormField>
            <FormField label="公告正文">
              <Textarea
                rows={3}
                value={asString(block.props.content)}
                onChange={(e) => setProp('content', e.target.value)}
              />
            </FormField>
            <FormField label="提示样式">
              <Select
                value={asString(block.props.tone, 'info')}
                onValueChange={(v) => {
                  if (v) setProp('tone', v)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="info">通知</SelectItem>
                  <SelectItem value="success">成功</SelectItem>
                  <SelectItem value="warning">提醒</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>
        )

      case 'links': {
        const items = asArray<{ id?: string; label: string; url: string; description?: string }>(
          block.props.items,
        )
        return (
          <div className="space-y-3">
            <FormField label="区块标题">
              <Input
                value={asString(block.props.title)}
                onChange={(e) => setProp('title', e.target.value)}
              />
            </FormField>
            <div className="flex-between">
              <span className="text-xs font-medium">链接项 ({items.length})</span>
              <Button
                variant="outline"
                size="xs"
                onClick={() =>
                  setProp('items', [
                    ...items,
                    {
                      id: generateBlockId('lnk'),
                      label: '新链接',
                      url: 'https://',
                      description: '',
                    },
                  ])
                }
              >
                <Plus className="size-3" />
                添加
              </Button>
            </div>
            <div className="space-y-2">
              {items.map((item, idx) => (
                <div
                  key={item.id ?? `${item.label}::${item.url}`}
                  className="rounded-md border border-border p-2 space-y-1.5"
                >
                  <div className="flex items-center gap-1.5">
                    <Input
                      value={item.label}
                      placeholder="名称"
                      onChange={(e) => {
                        const next = items.map((x, i) =>
                          i === idx ? { ...x, label: e.target.value } : x,
                        )
                        setProp('items', next)
                      }}
                    />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() =>
                        setProp(
                          'items',
                          items.filter((_, i) => i !== idx),
                        )
                      }
                      aria-label="删除链接"
                    >
                      <Trash2 className="size-3.5 text-destructive" />
                    </Button>
                  </div>
                  <Input
                    value={item.url}
                    placeholder="https://..."
                    onChange={(e) => {
                      const next = items.map((x, i) =>
                        i === idx ? { ...x, url: e.target.value } : x,
                      )
                      setProp('items', next)
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        )
      }

      case 'tags': {
        const items = asArray<string>(block.props.items)
        return (
          <div className="space-y-3">
            <FormField label="区块标题">
              <Input
                value={asString(block.props.title)}
                onChange={(e) => setProp('title', e.target.value)}
              />
            </FormField>
            <FormField label="标签列表（每行一个）">
              <Textarea
                rows={5}
                value={items.join('\n')}
                onChange={(e) =>
                  setProp(
                    'items',
                    e.target.value
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  )
                }
              />
            </FormField>
          </div>
        )
      }

      case 'image':
        return (
          <div className="space-y-3">
            <FormField label="图片 URL">
              <Input
                value={asString(block.props.url)}
                placeholder="https://..."
                onChange={(e) => setProp('url', e.target.value)}
              />
            </FormField>
            <FormField label="图片图注">
              <Input
                value={asString(block.props.caption)}
                onChange={(e) => setProp('caption', e.target.value)}
              />
            </FormField>
          </div>
        )

      case 'button':
        return (
          <div className="space-y-3">
            <FormField label="按钮文案">
              <Input
                value={asString(block.props.label)}
                onChange={(e) => setProp('label', e.target.value)}
              />
            </FormField>
            <FormField label="跳转链接">
              <Input
                value={asString(block.props.url)}
                onChange={(e) => setProp('url', e.target.value)}
              />
            </FormField>
          </div>
        )

      case 'spacer':
        return (
          <FormField label="留白高度 (px)">
            <NumberField
              min={8}
              max={240}
              step={8}
              value={asNumber(block.props.height, 32)}
              onValueChange={(v) => {
                if (typeof v === 'number') setProp('height', v)
              }}
            />
          </FormField>
        )

      case 'divider':
        return (
          <FormField label="分割线文字（可选）">
            <Input
              value={asString(block.props.label)}
              placeholder="留空为纯横线"
              onChange={(e) => setProp('label', e.target.value)}
            />
          </FormField>
        )

      case 'quote':
        return (
          <div className="space-y-3">
            <FormField label="语录正文">
              <Textarea
                rows={3}
                value={asString(block.props.text)}
                onChange={(e) => setProp('text', e.target.value)}
              />
            </FormField>
            <FormField label="出处 / 署名">
              <Input
                value={asString(block.props.author)}
                onChange={(e) => setProp('author', e.target.value)}
              />
            </FormField>
          </div>
        )

      case 'countdown':
        return (
          <div className="space-y-3">
            <FormField label="事件标题">
              <Input
                value={asString(block.props.title)}
                onChange={(e) => setProp('title', e.target.value)}
              />
            </FormField>
            <FormField label="目标时间 (ISO)">
              <Input
                value={asString(block.props.targetDate)}
                placeholder="2026-12-31T20:00:00"
                onChange={(e) => setProp('targetDate', e.target.value)}
              />
            </FormField>
          </div>
        )

      case 'footer':
        return (
          <FormField label="页脚文字">
            <Input
              value={asString(block.props.text)}
              onChange={(e) => setProp('text', e.target.value)}
            />
          </FormField>
        )

      default:
        return (
          <div className="space-y-3">
            <FormField label="区块标题">
              <Input
                value={asString(block.props.title, BLOCK_CATALOG_MAP[block.type]?.label ?? '')}
                onChange={(e) => setProp('title', e.target.value)}
              />
            </FormField>
            <FormField label="说明文案">
              <Textarea
                rows={3}
                value={asString(block.props.description)}
                onChange={(e) => setProp('description', e.target.value)}
              />
            </FormField>
            {'limit' in block.props ? (
              <FormField label="显示条数上限">
                <NumberField
                  min={1}
                  max={50}
                  value={asNumber(block.props.limit, 6)}
                  onValueChange={(v) => {
                    if (typeof v === 'number') setProp('limit', v)
                  }}
                />
              </FormField>
            ) : null}
          </div>
        )
    }
  }

  return (
    <aside className="w-80 shrink-0 border-l border-border bg-card flex flex-col overflow-hidden">
      <Tabs
        defaultValue="block"
        className="flex-1 min-h-0 flex flex-col"
      >
        <div className="p-2.5 border-b border-border">
          <TabsList className="w-full">
            <TabsTrigger value="block">区块属性</TabsTrigger>
            <TabsTrigger value="page">页面与 SEO</TabsTrigger>
          </TabsList>
        </div>

        <ScrollArea className="flex-1 min-h-0">
          {/* 区块属性面板 */}
          <TabsContent
            value="block"
            className="m-0 p-3 space-y-4"
          >
            {!selectedBlock ? (
              <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                在左侧树或画布中点击任意区块，即可在此编辑其属性与内容。
              </div>
            ) : (
              <>
                <div className="flex-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">
                      {BLOCK_CATALOG_MAP[selectedBlock.type]?.label ?? selectedBlock.type}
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

                <Separator />

                {renderBlockFields(selectedBlock)}

                <Separator />

                <div className="space-y-2.5">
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
                </div>
              </>
            )}
          </TabsContent>

          {/* 页面与 SEO 设置 */}
          <TabsContent
            value="page"
            className="m-0 p-3 space-y-3"
          >
            <FormField label="当前页面路径">
              <Input
                readOnly
                value={activePageKey === HOME_PAGE_KEY ? '/ (首页)' : `/${activePageKey}`}
                className="font-mono text-xs"
              />
            </FormField>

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
                  <SelectItem value="legacy">经典档案主页</SelectItem>
                  <SelectItem value="contrib">社区投稿展示</SelectItem>
                  <SelectItem value="custom">自定义代码 (.tsx)</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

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

            <FormField label="分享封面图 URL (OG Image)">
              <Input
                value={activePage.ogImageUrl ?? ''}
                placeholder="https://..."
                onChange={(e) =>
                  onUpdateActivePage((page) => {
                    page.ogImageUrl = e.target.value
                  })
                }
              />
            </FormField>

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
