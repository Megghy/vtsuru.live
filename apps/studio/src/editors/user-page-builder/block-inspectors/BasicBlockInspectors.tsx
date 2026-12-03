import { FileKind } from '@vtsuru/api/generated'
import { CUSTOM_TSX_LIMITS, normalizeCustomTsxProps } from '@vtsuru/scene-core/user-page'
import {
  Badge,
  Button,
  FormField,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Switch,
  Textarea,
} from '@vtsuru/ui'
import { RichTextEditor } from '@vtsuru/ui/rich-text-editor'
import { Code2, Plus } from 'lucide-react'

import { generateBlockId } from '../blockCatalog'
import {
  asArr,
  asBool,
  asNum,
  asStr,
  type BlockEditorProps,
  FileAssetField,
  ListItemShell,
  moveArrayItem,
  TextAppearanceFields,
  withRowKeys,
} from './inspectorShared'

export function renderBasicBlockInspector({
  block,
  setProp,
  onOpenCustomBlockCode,
}: BlockEditorProps) {
  const p = block.props

  switch (block.type) {
    case 'profile':
      return (
        <div className="space-y-3">
          <FormField label="主播昵称">
            <Input
              value={asStr(p.displayName) || asStr(p.name)}
              placeholder="留空则显示账号名"
              onChange={(e) => {
                setProp('displayName', e.target.value)
                setProp('name', e.target.value)
              }}
            />
          </FormField>
          <FormField label="副标题 / 标语">
            <Input
              value={asStr(p.subtitle)}
              onChange={(e) => setProp('subtitle', e.target.value)}
            />
          </FormField>
          <FormField label="个人简介">
            <Textarea
              rows={3}
              value={asStr(p.bio)}
              onChange={(e) => setProp('bio', e.target.value)}
            />
          </FormField>
          <FileAssetField
            label="头像图片"
            kind={FileKind.Image}
            fileValue={p.avatarFile as { id?: number; path?: string; name?: string } | null}
            urlValue={asStr(p.avatarUrl)}
            onFileChange={(f) => setProp('avatarFile', f ?? undefined)}
            onUrlChange={(url) => setProp('avatarUrl', url)}
          />
          <FileAssetField
            label="名片头图横幅（可选）"
            kind={FileKind.Image}
            fileValue={p.bannerFile as { id?: number; path?: string; name?: string } | null}
            urlValue={asStr(p.bannerUrl)}
            onFileChange={(f) => setProp('bannerFile', f ?? undefined)}
            onUrlChange={(url) => setProp('bannerUrl', url)}
          />
          <FormField label="排版对齐">
            <Select
              value={asStr(p.align, 'left')}
              onValueChange={(v) => {
                if (v) setProp('align', v)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="left">左右排布（默认）</SelectItem>
                <SelectItem value="center">居中居上</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <SettingRow
            variant="compact"
            title="显示开播状态标签"
          >
            <Switch
              size="sm"
              checked={p.showLiveBadge !== false}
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
              value={asStr(p.text)}
              onChange={(e) => setProp('text', e.target.value)}
            />
          </FormField>
          <FormField label="副标题（可选）">
            <Input
              value={asStr(p.subtitle) || asStr(p.subtext)}
              onChange={(e) => {
                setProp('subtitle', e.target.value)
                setProp('subtext', e.target.value)
              }}
            />
          </FormField>
          <FormField label="标题级别 (H1–H3)">
            <NumberField
              min={1}
              max={3}
              value={asNum(p.level, 2)}
              onValueChange={(v) => {
                if (typeof v === 'number') setProp('level', v)
              }}
            />
          </FormField>
          <TextAppearanceFields
            propsObj={p}
            setProp={setProp}
          />
        </div>
      )

    case 'text':
      return (
        <div className="space-y-3">
          <FormField label="文本内容">
            <Textarea
              rows={5}
              value={asStr(p.content) || asStr(p.text)}
              onChange={(e) => {
                setProp('content', e.target.value)
                setProp('text', e.target.value)
              }}
            />
          </FormField>
          <TextAppearanceFields
            propsObj={p}
            setProp={setProp}
          />
        </div>
      )

    case 'richText':
      return (
        <FormField label="富文本正文 (Tiptap)">
          <RichTextEditor
            value={asStr(p.html) || asStr(p.content)}
            onChange={(html) => setProp('html', html)}
          />
        </FormField>
      )

    case 'customHtml': {
      const custom = normalizeCustomTsxProps(p)
      return (
        <div className="space-y-3">
          <Button
            variant="brand"
            className="w-full"
            onClick={() => onOpenCustomBlockCode(block)}
          >
            <Code2 className="size-3.5" />
            打开 TSX 沙箱代码编辑器
          </Button>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
            <Badge variant="outline">{custom.tsxSource.length} 字符 TSX</Badge>
            <Badge variant="outline">{custom.assets.length} 个绑定资源</Badge>
          </div>
          <FormField label="容器高度模式">
            <Select
              value={custom.heightMode}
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
          {custom.heightMode === 'fixed' ? (
            <FormField label="固定高度 (px)">
              <NumberField
                min={120}
                max={2400}
                step={20}
                value={custom.height}
                onValueChange={(v) => {
                  if (typeof v === 'number') setProp('height', v)
                }}
              />
            </FormField>
          ) : (
            <FormField label="最大高度上限 (px)">
              <NumberField
                min={160}
                max={CUSTOM_TSX_LIMITS.maxAssets * 40}
                step={40}
                value={custom.maxHeight}
                onValueChange={(v) => {
                  if (typeof v === 'number') setProp('maxHeight', v)
                }}
              />
            </FormField>
          )}
          <SettingRow
            variant="compact"
            title="沉浸全屏铺满（隐藏外框）"
          >
            <Switch
              size="sm"
              checked={custom.immersive}
              onCheckedChange={(checked) => setProp('immersive', checked)}
            />
          </SettingRow>
        </div>
      )
    }

    case 'alert':
      return (
        <div className="space-y-3">
          <FormField label="提示样式">
            <Select
              value={asStr(p.variant || p.tone || p.type, 'info')}
              onValueChange={(v) => {
                if (v) {
                  setProp('variant', v)
                  setProp('type', v)
                }
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="info">通知 (Info)</SelectItem>
                <SelectItem value="success">成功 (Success)</SelectItem>
                <SelectItem value="warning">提醒 (Warning)</SelectItem>
                <SelectItem value="error">警告 (Error)</SelectItem>
                <SelectItem value="default">中性默认</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="公告标题">
            <Input
              value={asStr(p.title)}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <FormField label="公告正文">
            <Textarea
              rows={3}
              value={asStr(p.content) || asStr(p.text)}
              onChange={(e) => {
                setProp('content', e.target.value)
                setProp('text', e.target.value)
              }}
            />
          </FormField>
          <SettingRow
            variant="compact"
            title="显示提示图标"
          >
            <Switch
              size="sm"
              checked={p.showIcon !== false}
              onCheckedChange={(checked) => setProp('showIcon', checked)}
            />
          </SettingRow>
        </div>
      )

    case 'cardList': {
      const items = asArr<Record<string, unknown>>(p.items)
      return (
        <div className="space-y-3">
          <FormField label="区块标题（可选）">
            <Input
              value={asStr(p.title)}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="排版方式">
              <Select
                value={asStr(p.layout, 'grid')}
                onValueChange={(v) => {
                  if (v) setProp('layout', v)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="grid">网格</SelectItem>
                  <SelectItem value="list">单列列表</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            {asStr(p.layout, 'grid') === 'grid' ? (
              <FormField label="每行列数">
                <NumberField
                  min={1}
                  max={4}
                  value={asNum(p.columns, 3)}
                  onValueChange={(v) => {
                    if (typeof v === 'number') setProp('columns', v)
                  }}
                />
              </FormField>
            ) : null}
          </div>

          <div className="flex-between">
            <span className="text-xs font-medium">卡片列表 ({items.length})</span>
            <Button
              variant="outline"
              size="xs"
              onClick={() =>
                setProp('items', [
                  ...items,
                  {
                    id: generateBlockId('crd'),
                    title: `卡片 ${items.length + 1}`,
                    subtitle: '',
                    description: '',
                    badge: '',
                    url: '',
                  },
                ])
              }
            >
              <Plus className="size-3" />
              添加卡片
            </Button>
          </div>

          <div className="space-y-2">
            {items.map((item, idx) => (
              <ListItemShell
                key={asStr(item.id, `crd-${idx}`)}
                title={asStr(item.title, `卡片 ${idx + 1}`)}
                index={idx}
                total={items.length}
                onMoveUp={() => setProp('items', moveArrayItem(items, idx, -1))}
                onMoveDown={() => setProp('items', moveArrayItem(items, idx, 1))}
                onDelete={() =>
                  setProp(
                    'items',
                    items.filter((_, i) => i !== idx),
                  )
                }
              >
                <Input
                  value={asStr(item.title)}
                  placeholder="标题"
                  onChange={(e) => {
                    const next = items.map((x, i) =>
                      i === idx ? { ...x, title: e.target.value } : x,
                    )
                    setProp('items', next)
                  }}
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <Input
                    value={asStr(item.subtitle)}
                    placeholder="副标题"
                    onChange={(e) => {
                      const next = items.map((x, i) =>
                        i === idx ? { ...x, subtitle: e.target.value } : x,
                      )
                      setProp('items', next)
                    }}
                  />
                  <Input
                    value={asStr(item.badge)}
                    placeholder="角标"
                    onChange={(e) => {
                      const next = items.map((x, i) =>
                        i === idx ? { ...x, badge: e.target.value } : x,
                      )
                      setProp('items', next)
                    }}
                  />
                </div>
                <Textarea
                  rows={2}
                  value={asStr(item.description) || asStr(item.body)}
                  placeholder="说明内容..."
                  onChange={(e) => {
                    const next = items.map((x, i) =>
                      i === idx ? { ...x, description: e.target.value, body: e.target.value } : x,
                    )
                    setProp('items', next)
                  }}
                />
                <FileAssetField
                  label="封面图"
                  kind={FileKind.Image}
                  fileValue={item.coverFile as { id?: number; path?: string; name?: string } | null}
                  urlValue={asStr(item.coverUrl)}
                  onFileChange={(f) => {
                    const next = items.map((x, i) =>
                      i === idx ? { ...x, coverFile: f ?? undefined } : x,
                    )
                    setProp('items', next)
                  }}
                  onUrlChange={(url) => {
                    const next = items.map((x, i) => (i === idx ? { ...x, coverUrl: url } : x))
                    setProp('items', next)
                  }}
                />
                <Input
                  value={asStr(item.url)}
                  placeholder="点击跳转链接 (https://...)"
                  onChange={(e) => {
                    const next = items.map((x, i) =>
                      i === idx ? { ...x, url: e.target.value } : x,
                    )
                    setProp('items', next)
                  }}
                />
              </ListItemShell>
            ))}
          </div>
        </div>
      )
    }

    case 'tags': {
      const rawItems = asArr<unknown>(p.items)
      const lines = rawItems.map((it) =>
        typeof it === 'string' ? it : asStr((it as Record<string, unknown>)?.text),
      )
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title)}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <FormField label="标签列表（每行一个）">
            <Textarea
              rows={5}
              value={lines.filter(Boolean).join('\n')}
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

    case 'milestone': {
      const items = asArr<Record<string, unknown>>(p.items)
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, '里程碑')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <div className="flex-between">
            <span className="text-xs font-medium">节点列表 ({items.length})</span>
            <Button
              variant="outline"
              size="xs"
              onClick={() =>
                setProp('items', [
                  ...items,
                  { date: '', title: `节点 ${items.length + 1}`, description: '' },
                ])
              }
            >
              <Plus className="size-3" />
              添加节点
            </Button>
          </div>
          <div className="space-y-2">
            {withRowKeys(items, 'ms').map(({ item, rowKey, pos: idx }) => (
              <ListItemShell
                key={rowKey}
                title={asStr(item.title, `节点 ${idx + 1}`)}
                index={idx}
                total={items.length}
                onMoveUp={() => setProp('items', moveArrayItem(items, idx, -1))}
                onMoveDown={() => setProp('items', moveArrayItem(items, idx, 1))}
                onDelete={() =>
                  setProp(
                    'items',
                    items.filter((_, i) => i !== idx),
                  )
                }
              >
                <div className="grid grid-cols-2 gap-1.5">
                  <Input
                    value={asStr(item.date)}
                    placeholder="日期如 2025-05-01"
                    onChange={(e) => {
                      const next = items.map((x, i) =>
                        i === idx ? { ...x, date: e.target.value } : x,
                      )
                      setProp('items', next)
                    }}
                  />
                  <Input
                    value={asStr(item.title)}
                    placeholder="事件标题"
                    onChange={(e) => {
                      const next = items.map((x, i) =>
                        i === idx ? { ...x, title: e.target.value } : x,
                      )
                      setProp('items', next)
                    }}
                  />
                </div>
                <Textarea
                  rows={2}
                  value={asStr(item.description)}
                  placeholder="补充描述..."
                  onChange={(e) => {
                    const next = items.map((x, i) =>
                      i === idx ? { ...x, description: e.target.value } : x,
                    )
                    setProp('items', next)
                  }}
                />
              </ListItemShell>
            ))}
          </div>
        </div>
      )
    }

    case 'faq': {
      const items = asArr<Record<string, unknown>>(p.items)
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, '常见问题')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <div className="flex-between">
            <span className="text-xs font-medium">问答条目 ({items.length})</span>
            <Button
              variant="outline"
              size="xs"
              onClick={() => setProp('items', [...items, { q: '新问题', a: '' }])}
            >
              <Plus className="size-3" />
              添加问答
            </Button>
          </div>
          <div className="space-y-2">
            {withRowKeys(items, 'faq').map(({ item, rowKey, pos: idx }) => (
              <ListItemShell
                key={rowKey}
                title={asStr(item.q || item.question, `问题 ${idx + 1}`)}
                index={idx}
                total={items.length}
                onMoveUp={() => setProp('items', moveArrayItem(items, idx, -1))}
                onMoveDown={() => setProp('items', moveArrayItem(items, idx, 1))}
                onDelete={() =>
                  setProp(
                    'items',
                    items.filter((_, i) => i !== idx),
                  )
                }
              >
                <Input
                  value={asStr(item.q || item.question)}
                  placeholder="问题"
                  onChange={(e) => {
                    const next = items.map((x, i) =>
                      i === idx ? { ...x, q: e.target.value, question: e.target.value } : x,
                    )
                    setProp('items', next)
                  }}
                />
                <Textarea
                  rows={2}
                  value={asStr(item.a || item.answer)}
                  placeholder="回答"
                  onChange={(e) => {
                    const next = items.map((x, i) =>
                      i === idx ? { ...x, a: e.target.value, answer: e.target.value } : x,
                    )
                    setProp('items', next)
                  }}
                />
              </ListItemShell>
            ))}
          </div>
        </div>
      )
    }

    case 'quote':
      return (
        <div className="space-y-3">
          <FormField label="语录正文">
            <Textarea
              rows={3}
              value={asStr(p.text) || asStr(p.content)}
              onChange={(e) => {
                setProp('text', e.target.value)
                setProp('content', e.target.value)
              }}
            />
          </FormField>
          <FormField label="出处 / 署名">
            <Input
              value={asStr(p.author)}
              onChange={(e) => setProp('author', e.target.value)}
            />
          </FormField>
          <TextAppearanceFields
            propsObj={p}
            setProp={setProp}
          />
        </div>
      )

    case 'marquee': {
      const items = asArr<unknown>(p.items).map((it) =>
        typeof it === 'string' ? it : asStr((it as Record<string, unknown>)?.text),
      )
      const joined = items.length > 0 ? items.join('\n') : asStr(p.text)
      return (
        <div className="space-y-3">
          <FormField label="滚动标语列表（每行一条）">
            <Textarea
              rows={4}
              value={joined}
              onChange={(e) => {
                const lines = e.target.value
                  .split('\n')
                  .map((s) => s.trim())
                  .filter(Boolean)
                setProp('items', lines)
                setProp('text', lines[0] ?? '')
              }}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="滚动方向">
              <Select
                value={asStr(p.direction, 'left')}
                onValueChange={(v) => {
                  if (v) setProp('direction', v)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="left">向左</SelectItem>
                  <SelectItem value="right">向右</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="滚动周期 (秒)">
              <NumberField
                min={4}
                max={120}
                value={asNum(p.durationSec, 18)}
                onValueChange={(v) => {
                  if (typeof v === 'number') setProp('durationSec', v)
                }}
              />
            </FormField>
          </div>
          <SettingRow
            variant="compact"
            title="鼠标悬停时暂停"
          >
            <Switch
              size="sm"
              checked={asBool(p.pauseOnHover, true)}
              onCheckedChange={(checked) => setProp('pauseOnHover', checked)}
            />
          </SettingRow>
        </div>
      )
    }

    case 'countdown':
      return (
        <div className="space-y-3">
          <FormField label="事件标题">
            <Input
              value={asStr(p.title)}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <FormField label="目标时间 (ISO / YYYY-MM-DDTHH:mm)">
            <Input
              value={asStr(p.targetDate) || asStr(p.target)}
              placeholder="2026-12-31T20:00:00"
              onChange={(e) => {
                setProp('targetDate', e.target.value)
                setProp('target', e.target.value)
              }}
            />
          </FormField>
          <FormField label="到达后提示文案">
            <Input
              value={asStr(p.completedText, '目标时间已到达')}
              onChange={(e) => setProp('completedText', e.target.value)}
            />
          </FormField>
        </div>
      )

    case 'divider':
      return (
        <div className="space-y-3">
          <FormField label="分割线文字（可选）">
            <Input
              value={asStr(p.label) || asStr(p.text)}
              placeholder="留空为纯横线"
              onChange={(e) => {
                setProp('label', e.target.value)
                setProp('text', e.target.value)
              }}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="上边距 (px)">
              <NumberField
                min={0}
                max={80}
                value={asNum(p.marginTop, 8)}
                onValueChange={(v) => {
                  if (typeof v === 'number') setProp('marginTop', v)
                }}
              />
            </FormField>
            <FormField label="下边距 (px)">
              <NumberField
                min={0}
                max={80}
                value={asNum(p.marginBottom, 8)}
                onValueChange={(v) => {
                  if (typeof v === 'number') setProp('marginBottom', v)
                }}
              />
            </FormField>
          </div>
        </div>
      )

    case 'spacer':
      return (
        <FormField label="留白高度 (px)">
          <NumberField
            min={8}
            max={240}
            step={8}
            value={asNum(p.height, 32)}
            onValueChange={(v) => {
              if (typeof v === 'number') setProp('height', v)
            }}
          />
        </FormField>
      )

    case 'footer':
      return (
        <div className="space-y-3">
          <FormField label="页脚主文案">
            <Input
              value={asStr(p.text)}
              onChange={(e) => setProp('text', e.target.value)}
            />
          </FormField>
          <FormField label="附加副文案（可选）">
            <Input
              value={asStr(p.subtext)}
              onChange={(e) => setProp('subtext', e.target.value)}
            />
          </FormField>
        </div>
      )

    default:
      return null
  }
}
