import { FileKind } from '@vtsuru/api/generated'
import { USER_FEATURE_DEFINITIONS } from '@vtsuru/scene-core/user-page'
import {
  Button,
  Checkbox,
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
import { ArrowDown, ArrowUp, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'

import { studioGet } from '../../../auth/account'
import { useAccount } from '../../../auth/useAccount'
import { generateBlockId, SOCIAL_PLATFORM_OPTIONS } from '../blockCatalog'
import {
  asArr,
  asBool,
  asNum,
  asStr,
  type BlockEditorProps,
  ButtonAppearanceFields,
  FileAssetField,
  ListItemShell,
  moveArrayItem,
  NavigationTargetFields,
  withRowKeys,
} from './inspectorShared'

function FeedbackBlockInspector({ block, setProp }: BlockEditorProps) {
  const { account, isDemoMode } = useAccount()
  const p = block.props
  const [tags, setTags] = useState<string[]>([])
  const embed = asBool(p.embed, false)
  const embedMode = asStr(p.embedMode, 'questionBox')

  useEffect(() => {
    if (!embed || embedMode !== 'questionBox') return
    if (isDemoMode) {
      queueMicrotask(() => setTags(['歌单建议', '日常提问', '树洞']))
      return
    }
    const userId = account?.id
    if (!userId) return
    let cancelled = false
    void studioGet<Array<string | { name?: string }>>('/api/qa/get-tags', {
      params: { id: String(userId) },
    })
      .then((res) => {
        if (cancelled || !Array.isArray(res)) return undefined
        setTags(res.map((v) => (typeof v === 'string' ? v : (v.name ?? ''))).filter(Boolean))
        return undefined
      })
      .catch(() => {
        if (!cancelled) setTags([])
      })
    return () => {
      cancelled = true
    }
  }, [account?.id, embed, embedMode, isDemoMode])

  return (
    <div className="space-y-3">
      <FormField label="区块标题">
        <Input
          value={asStr(p.title, '快速留言 / 提问')}
          onChange={(e) => setProp('title', e.target.value)}
        />
      </FormField>
      <FormField label="输入框占位提示">
        <Input
          value={asStr(p.placeholder, '写下想说的话或建议...')}
          onChange={(e) => setProp('placeholder', e.target.value)}
        />
      </FormField>
      <FormField label="提交按钮文案">
        <Input
          value={asStr(p.buttonText, '提交留言')}
          onChange={(e) => setProp('buttonText', e.target.value)}
        />
      </FormField>
      <SettingRow
        variant="compact"
        title="开启高级内嵌模式"
      >
        <Switch
          size="sm"
          checked={embed}
          onCheckedChange={(checked) => setProp('embed', checked)}
        />
      </SettingRow>
      {embed ? (
        <>
          <FormField label="内嵌类型">
            <Select
              value={embedMode}
              onValueChange={(v) => {
                if (v) setProp('embedMode', v)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="questionBox">站内提问箱</SelectItem>
                <SelectItem value="iframe">站外表单 iframe</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          {embedMode === 'questionBox' ? (
            <>
              <FormField label="默认提问话题">
                <Select
                  value={asStr(p.defaultTag, '__none__')}
                  onValueChange={(v) => setProp('defaultTag', v === '__none__' ? '' : (v ?? ''))}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">不预设话题</SelectItem>
                    {tags.map((tag) => (
                      <SelectItem
                        key={tag}
                        value={tag}
                      >
                        {tag}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <SettingRow
                variant="compact"
                title="同时显示已公开回复"
              >
                <Switch
                  size="sm"
                  checked={asBool(p.showPublicQuestions, false)}
                  onCheckedChange={(checked) => setProp('showPublicQuestions', checked)}
                />
              </SettingRow>
            </>
          ) : (
            <>
              <FormField label="外部表单 URL (HTTPS)">
                <Input
                  value={asStr(p.url)}
                  placeholder="https://..."
                  onChange={(e) => setProp('url', e.target.value)}
                />
              </FormField>
              <FormField label="内嵌高度 (px)">
                <NumberField
                  min={200}
                  max={1200}
                  step={20}
                  value={asNum(p.height, 520)}
                  onValueChange={(v) => {
                    if (typeof v === 'number') setProp('height', v)
                  }}
                />
              </FormField>
            </>
          )}
        </>
      ) : null}
    </div>
  )
}

export function InteractionLayoutInspectorRouter(props: BlockEditorProps) {
  const { block, setProp, internalPages } = props
  const p = block.props

  switch (block.type) {
    case 'feedback':
      return <FeedbackBlockInspector {...props} />

    case 'links': {
      const items = asArr<Record<string, unknown>>(p.items)
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title)}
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
              <ListItemShell
                key={asStr(item.id, `lnk-${idx}`)}
                title={asStr(item.label, `链接 ${idx + 1}`)}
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
                  value={asStr(item.label)}
                  placeholder="标题"
                  onChange={(e) => {
                    const next = items.map((x, i) =>
                      i === idx ? { ...x, label: e.target.value } : x,
                    )
                    setProp('items', next)
                  }}
                />
                <Input
                  value={asStr(item.description)}
                  placeholder="副标题说明（可选）"
                  onChange={(e) => {
                    const next = items.map((x, i) =>
                      i === idx ? { ...x, description: e.target.value } : x,
                    )
                    setProp('items', next)
                  }}
                />
                <Input
                  value={asStr(item.url)}
                  placeholder="https://... 或站内路径如 song-list"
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

    case 'socialLinks': {
      const items = asArr<Record<string, unknown>>(p.items)
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, '社交平台')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="图标尺寸">
              <Select
                value={asStr(p.size, 'md')}
                onValueChange={(v) => {
                  if (v) setProp('size', v)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sm">小 (sm)</SelectItem>
                  <SelectItem value="md">中 (md)</SelectItem>
                  <SelectItem value="lg">大 (lg)</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="外观形状">
              <Select
                value={asStr(p.variant, 'round')}
                onValueChange={(v) => {
                  if (v) setProp('variant', v)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="round">圆形</SelectItem>
                  <SelectItem value="square">圆角方形</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>
          <SettingRow
            variant="compact"
            title="显示平台名称文字"
          >
            <Switch
              size="sm"
              checked={p.showLabel !== false}
              onCheckedChange={(checked) => setProp('showLabel', checked)}
            />
          </SettingRow>

          <div className="flex-between">
            <span className="text-xs font-medium">社交平台 ({items.length})</span>
            <Button
              variant="outline"
              size="xs"
              onClick={() =>
                setProp('items', [
                  ...items,
                  {
                    id: generateBlockId('soc'),
                    platform: 'bilibili',
                    label: '哔哩哔哩',
                    url: 'https://space.bilibili.com',
                  },
                ])
              }
            >
              <Plus className="size-3" />
              添加平台
            </Button>
          </div>

          <div className="space-y-2">
            {items.map((item, idx) => (
              <ListItemShell
                key={asStr(item.id, `soc-${idx}`)}
                title={asStr(item.label || item.platform, `平台 ${idx + 1}`)}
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
                  <Select
                    value={asStr(item.platform, 'bilibili')}
                    onValueChange={(v) => {
                      if (!v) return
                      const found = SOCIAL_PLATFORM_OPTIONS.find((opt) => opt.value === v)
                      const next = items.map((x, i) =>
                        i === idx
                          ? { ...x, platform: v, label: asStr(x.label) || found?.label || v }
                          : x,
                      )
                      setProp('items', next)
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SOCIAL_PLATFORM_OPTIONS.map((opt) => (
                        <SelectItem
                          key={opt.value}
                          value={opt.value}
                        >
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    value={asStr(item.label)}
                    placeholder="显示名称 / 账号名"
                    onChange={(e) => {
                      const next = items.map((x, i) =>
                        i === idx ? { ...x, label: e.target.value } : x,
                      )
                      setProp('items', next)
                    }}
                  />
                </div>
                <Input
                  value={asStr(item.url)}
                  placeholder="https://..."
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

    case 'button':
      return (
        <div className="space-y-3">
          <FormField label="按钮文案">
            <Input
              value={asStr(p.label)}
              onChange={(e) => setProp('label', e.target.value)}
            />
          </FormField>
          <NavigationTargetFields
            item={p}
            internalPages={internalPages}
            onPatch={(patch) => {
              for (const [k, v] of Object.entries(patch)) {
                setProp(k, v)
              }
            }}
          />
          <ButtonAppearanceFields
            propsObj={p}
            setProp={setProp}
          />
        </div>
      )

    case 'buttons': {
      const items = asArr<Record<string, unknown>>(Array.isArray(p.items) ? p.items : p.buttons)
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <FormField label="排列方向">
              <Select
                value={asStr(p.direction, 'horizontal')}
                onValueChange={(v) => {
                  if (v) setProp('direction', v)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="horizontal">横向自动换行</SelectItem>
                  <SelectItem value="vertical">竖向堆叠</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="按钮间距 (px)">
              <NumberField
                min={0}
                max={32}
                value={asNum(p.gap, 8)}
                onValueChange={(v) => {
                  if (typeof v === 'number') setProp('gap', v)
                }}
              />
            </FormField>
          </div>

          <ButtonAppearanceFields
            propsObj={p}
            setProp={setProp}
            isGroup
          />

          <div className="flex-between">
            <span className="text-xs font-medium">按钮列表 ({items.length})</span>
            <Button
              variant="outline"
              size="xs"
              onClick={() => {
                const next = [...items, { label: `按钮 ${items.length + 1}`, url: 'https://' }]
                setProp('items', next)
                setProp('buttons', next)
              }}
            >
              <Plus className="size-3" />
              添加按钮
            </Button>
          </div>
          <div className="space-y-2">
            {withRowKeys(items, 'btn').map(({ item, rowKey, pos: idx }) => (
              <ListItemShell
                key={rowKey}
                title={asStr(item.label, `按钮 ${idx + 1}`)}
                index={idx}
                total={items.length}
                onMoveUp={() => {
                  const next = moveArrayItem(items, idx, -1)
                  setProp('items', next)
                  setProp('buttons', next)
                }}
                onMoveDown={() => {
                  const next = moveArrayItem(items, idx, 1)
                  setProp('items', next)
                  setProp('buttons', next)
                }}
                onDelete={() => {
                  const next = items.filter((_, i) => i !== idx)
                  setProp('items', next)
                  setProp('buttons', next)
                }}
              >
                <Input
                  value={asStr(item.label)}
                  placeholder="按钮文案"
                  onChange={(e) => {
                    const next = items.map((x, i) =>
                      i === idx ? { ...x, label: e.target.value } : x,
                    )
                    setProp('items', next)
                    setProp('buttons', next)
                  }}
                />
                <NavigationTargetFields
                  item={item}
                  internalPages={internalPages}
                  onPatch={(patch) => {
                    const next = items.map((x, i) => (i === idx ? { ...x, ...patch } : x))
                    setProp('items', next)
                    setProp('buttons', next)
                  }}
                />
              </ListItemShell>
            ))}
          </div>
        </div>
      )
    }

    case 'featureNav': {
      const configured = asArr<{ key: string; hidden?: boolean }>(p.items)
      const activeDefs = USER_FEATURE_DEFINITIONS.filter((f) => f.showInDefaultNav)
      const mergedItems: Array<{ key: string; hidden?: boolean }> =
        configured.length > 0
          ? [
              ...configured.filter((it) => activeDefs.some((d) => d.key === it.key)),
              ...activeDefs
                .filter((d) => !configured.some((it) => it.key === d.key))
                .map((d) => ({ key: d.key, hidden: undefined })),
            ]
          : activeDefs.map((d) => ({ key: d.key, hidden: undefined }))

      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, '频道功能入口')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <FormField label="功能顺序与显隐">
            <div className="space-y-1.5">
              {mergedItems.map((item, idx) => {
                const def = activeDefs.find((d) => d.key === item.key)
                if (!def) return null
                return (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-2 rounded-md border border-border px-2.5 py-1.5 text-xs"
                  >
                    <span className="truncate font-medium">{def.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        disabled={idx === 0}
                        onClick={() => setProp('items', moveArrayItem(mergedItems, idx, -1))}
                        aria-label="上移"
                      >
                        <ArrowUp className="size-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        disabled={idx >= mergedItems.length - 1}
                        onClick={() => setProp('items', moveArrayItem(mergedItems, idx, 1))}
                        aria-label="下移"
                      >
                        <ArrowDown className="size-3" />
                      </Button>
                      <Switch
                        size="sm"
                        checked={item.hidden !== true}
                        onCheckedChange={(checked) => {
                          const next = mergedItems.map((x, i) =>
                            i === idx ? { ...x, hidden: checked ? undefined : true } : x,
                          )
                          setProp('items', next)
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </FormField>
        </div>
      )
    }

    case 'sectionNav': {
      const levels = asArr<number>(p.levels)
      const toggleLevel = (lv: number) => {
        const next = levels.includes(lv)
          ? levels.filter((x) => x !== lv)
          : [...levels, lv].toSorted()
        setProp('levels', next.length > 0 ? next : [2])
      }
      return (
        <div className="space-y-3">
          <FormField label="目录标题">
            <Input
              value={asStr(p.title, '页面目录')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <FormField label="排列方向">
            <Select
              value={asStr(p.layout, 'horizontal')}
              onValueChange={(v) => {
                if (v) setProp('layout', v)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="horizontal">横向标签条</SelectItem>
                <SelectItem value="vertical">纵向目录</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="收录标题级别">
            <div className="flex items-center gap-4 pt-1">
              {[1, 2, 3].map((lv) => (
                <div
                  key={lv}
                  onClick={() => toggleLevel(lv)}
                  className="flex items-center gap-1.5 text-xs cursor-pointer"
                >
                  <Checkbox checked={levels.includes(lv)} />
                  <span>H{lv}</span>
                </div>
              ))}
            </div>
          </FormField>
          <SettingRow
            variant="compact"
            title="显示目录序号"
          >
            <Switch
              size="sm"
              checked={asBool(p.showNumbers, false)}
              onCheckedChange={(checked) => setProp('showNumbers', checked)}
            />
          </SettingRow>
        </div>
      )
    }

    case 'supporter': {
      const items = asArr<Record<string, unknown>>(p.items)
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, '鸣谢与支持')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <FormField label="引导说明">
            <Textarea
              rows={2}
              value={asStr(p.description)}
              onChange={(e) => setProp('description', e.target.value)}
            />
          </FormField>
          <div className="flex-between">
            <span className="text-xs font-medium">支持 / 制作名单 ({items.length})</span>
            <Button
              variant="outline"
              size="xs"
              onClick={() =>
                setProp('items', [
                  ...items,
                  { name: '新支持者', tier: '感谢支持', platform: 'afdian', url: 'https://' },
                ])
              }
            >
              <Plus className="size-3" />
              添加
            </Button>
          </div>
          <div className="space-y-2">
            {withRowKeys(items, 'sup').map(({ item, rowKey, pos: idx }) => (
              <ListItemShell
                key={rowKey}
                title={asStr(item.name || item.label, `条目 ${idx + 1}`)}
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
                    value={asStr(item.name || item.label)}
                    placeholder="名称"
                    onChange={(e) => {
                      const next = items.map((x, i) =>
                        i === idx ? { ...x, name: e.target.value, label: e.target.value } : x,
                      )
                      setProp('items', next)
                    }}
                  />
                  <Input
                    value={asStr(item.tier)}
                    placeholder="角色 / 档位"
                    onChange={(e) => {
                      const next = items.map((x, i) =>
                        i === idx ? { ...x, tier: e.target.value } : x,
                      )
                      setProp('items', next)
                    }}
                  />
                </div>
                <Input
                  value={asStr(item.url)}
                  placeholder="主页或赞助链接 (https://...)"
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

    case 'commission': {
      const items = asArr<Record<string, unknown>>(p.items)
      return (
        <div className="space-y-3">
          <FormField label="区块标题">
            <Input
              value={asStr(p.title, '约稿 / 委托价目表')}
              onChange={(e) => setProp('title', e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="接稿状态">
              <Select
                value={asStr(p.status, 'open')}
                onValueChange={(v) => {
                  if (v) setProp('status', v)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="open">开放接稿</SelectItem>
                  <SelectItem value="waitlist">排单中</SelectItem>
                  <SelectItem value="closed">暂不接稿</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="工期说明">
              <Input
                value={asStr(p.turnaround)}
                placeholder="如 7-14 天"
                onChange={(e) => setProp('turnaround', e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="约稿须知">
            <Textarea
              rows={2}
              value={asStr(p.notice)}
              placeholder="商稿倍率、排单规则..."
              onChange={(e) => setProp('notice', e.target.value)}
            />
          </FormField>
          <FormField label="联系方式">
            <Input
              value={asStr(p.contact) || asStr(p.contactCopyText)}
              placeholder="邮箱 / QQ / 米画师主页..."
              onChange={(e) => {
                setProp('contact', e.target.value)
                setProp('contactCopyText', e.target.value)
              }}
            />
          </FormField>

          <div className="flex-between">
            <span className="text-xs font-medium">价目档位 ({items.length}/12)</span>
            <Button
              variant="outline"
              size="xs"
              disabled={items.length >= 12}
              onClick={() =>
                setProp('items', [
                  ...items,
                  { name: '头像 / 胸像', price: '¥200 起', description: '', featured: false },
                ])
              }
            >
              <Plus className="size-3" />
              添加档位
            </Button>
          </div>
          <div className="space-y-2">
            {withRowKeys(items, 'com').map(({ item, rowKey, pos: idx }) => (
              <ListItemShell
                key={rowKey}
                title={`${asStr(item.name, `档位 ${idx + 1}`)}${asStr(item.price) ? ` · ${asStr(item.price)}` : ''}`}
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
                    value={asStr(item.name)}
                    placeholder="档位名称"
                    onChange={(e) => {
                      const next = items.map((x, i) =>
                        i === idx ? { ...x, name: e.target.value } : x,
                      )
                      setProp('items', next)
                    }}
                  />
                  <Input
                    value={asStr(item.price)}
                    placeholder="价格"
                    onChange={(e) => {
                      const next = items.map((x, i) =>
                        i === idx ? { ...x, price: e.target.value } : x,
                      )
                      setProp('items', next)
                    }}
                  />
                </div>
                <Textarea
                  rows={2}
                  value={asStr(item.description)}
                  placeholder="档位包含内容说明"
                  onChange={(e) => {
                    const next = items.map((x, i) =>
                      i === idx ? { ...x, description: e.target.value } : x,
                    )
                    setProp('items', next)
                  }}
                />
                <FileAssetField
                  label="例图（可选）"
                  kind={FileKind.Image}
                  fileValue={item.imageFile as { id?: number; path?: string; name?: string } | null}
                  onFileChange={(f) => {
                    const next = items.map((x, i) =>
                      i === idx ? { ...x, imageFile: f ?? undefined } : x,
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

    case 'layout': {
      const direction = asStr(p.direction || p.layout, 'grid')
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <FormField label="容器排版方式">
              <Select
                value={direction}
                onValueChange={(v) => {
                  if (v) {
                    setProp('direction', v)
                    setProp('layout', v)
                  }
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="grid">Grid 多列网格</SelectItem>
                  <SelectItem value="row">Row 横向弹性</SelectItem>
                  <SelectItem value="column">Column 纵向堆叠</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            {direction === 'grid' ? (
              <FormField label="网格列数">
                <NumberField
                  min={1}
                  max={4}
                  value={asNum(p.columns, 2)}
                  onValueChange={(v) => {
                    if (typeof v === 'number') setProp('columns', v)
                  }}
                />
              </FormField>
            ) : (
              <FormField label="子项间距 (px)">
                <NumberField
                  min={4}
                  max={48}
                  step={4}
                  value={asNum(p.gap, 16)}
                  onValueChange={(v) => {
                    if (typeof v === 'number') setProp('gap', v)
                  }}
                />
              </FormField>
            )}
          </div>
          {direction === 'grid' ? (
            <FormField label="网格间距 (px)">
              <NumberField
                min={4}
                max={48}
                step={4}
                value={asNum(p.gap, 16)}
                onValueChange={(v) => {
                  if (typeof v === 'number') setProp('gap', v)
                }}
              />
            </FormField>
          ) : null}
          {direction === 'row' ? (
            <SettingRow
              variant="compact"
              title="允许自动换行 (flex-wrap)"
            >
              <Switch
                size="sm"
                checked={asBool(p.wrap, true)}
                onCheckedChange={(checked) => setProp('wrap', checked)}
              />
            </SettingRow>
          ) : null}
          <FormField label="分组边框标题（可选）">
            <Input
              value={asStr(p.borderTitle)}
              placeholder="填写后在容器顶部线条嵌入标题"
              onChange={(e) => setProp('borderTitle', e.target.value)}
            />
          </FormField>
        </div>
      )
    }

    default:
      return null
  }
}
