import {
  Badge,
  Button,
  Checkbox,
  Empty,
  FormField,
  Input,
  NumberField,
  Popconfirm,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  SimpleTooltip,
  Slider,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Pin,
  Play,
  Plus,
  RefreshCw,
  ShieldBan,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'

import { SectionCard } from '../SectionCard'
import {
  CONDITION_FIELDS,
  CONDITION_OPS,
  DEFAULT_TEMPLATES,
  EVENT_ITEMS,
  templateConstants,
  type QueueItem,
  type RejectedRecord,
  type SpeechEventKey,
  type SpeechSettings,
  type SpokenRecord,
  type TemplateRule,
} from './types'

interface SettingsPanelProps {
  settings: SpeechSettings
  onUpdateSettings: (updater: (prev: SpeechSettings) => SpeechSettings) => void
}

export function TemplateSettingsPanel({
  settings,
  onUpdateSettings,
  onMockEvent,
}: SettingsPanelProps & { onMockEvent: (eventKey: SpeechEventKey) => void }) {
  const [newBroadcastLine, setNewBroadcastLine] = useState('')

  const copyVariable = (words: string) => {
    void navigator.clipboard.writeText(words).then(
      () => toast.success(`已复制占位符 ${words}`),
      () => toast.info(`占位符为 ${words}`),
    )
  }

  const updateEventRules = (eventKey: SpeechEventKey, rules: TemplateRule[]) => {
    onUpdateSettings((prev) => ({
      ...prev,
      templates: {
        ...prev.templates,
        [eventKey]: { rules },
      },
    }))
  }

  const handleAddBroadcastLine = () => {
    const trimmed = newBroadcastLine.trim()
    if (!trimmed) return
    onUpdateSettings((prev) => ({
      ...prev,
      timedBroadcast: {
        ...prev.timedBroadcast,
        texts: [...prev.timedBroadcast.texts, trimmed],
      },
    }))
    setNewBroadcastLine('')
  }

  return (
    <div className="space-y-4">
      <SectionCard
        title="可用模板占位符"
        description="点击任意变量即可复制到剪贴板，用于拼接朗读模板"
      >
        <div className="flex flex-wrap gap-1.5">
          {Object.values(templateConstants).map((item) => (
            <Button
              key={item.words}
              variant="outline"
              onClick={() => copyVariable(item.words)}
            >
              <Copy className="size-3" />
              <span className="font-mono">{item.words}</span>
              <span className="text-muted-foreground">{item.name}</span>
            </Button>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        title="模拟事件测试"
        description="向当前播报队列注入模拟直播事件，用于校验规则与过滤效果"
      >
        <div className="flex flex-wrap gap-2">
          {EVENT_ITEMS.map((ev) => (
            <Button
              key={ev.key}
              variant="outline"
              onClick={() => onMockEvent(ev.key)}
            >
              <Sparkles className="size-3.5" />
              模拟{ev.label}
            </Button>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        title="事件朗读开关与条件模板"
        description="每个事件可配置多条规则：满足条件的规则优先命中，无条件规则随机抽取"
      >
        <div className="space-y-4">
          {EVENT_ITEMS.map((ev) => {
            const enabled = settings.enabledEvents[ev.key]
            const rules = settings.templates[ev.key]?.rules ?? []

            return (
              <div
                key={ev.key}
                className="rounded-lg border border-border p-3 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={enabled}
                      onCheckedChange={(val) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          enabledEvents: { ...prev.enabledEvents, [ev.key]: val },
                        }))
                      }
                    />
                    <span className="text-sm font-medium">{ev.label}</span>
                    <Badge variant={enabled ? 'default' : 'secondary'}>
                      {enabled ? '已启用' : '已关闭'}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      onClick={() =>
                        updateEventRules(ev.key, structuredClone(DEFAULT_TEMPLATES[ev.key].rules))
                      }
                    >
                      恢复默认
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() =>
                        updateEventRules(ev.key, [...rules, { template: '', conditions: [] }])
                      }
                    >
                      <Plus className="size-3.5" />
                      添加规则
                    </Button>
                  </div>
                </div>

                {rules.length === 0 ? (
                  <p className="text-xs text-muted-foreground">暂无规则，此事件不会被朗读</p>
                ) : (
                  <div className="space-y-2.5">
                    {rules.map((rule, ruleIdx) => (
                      <div
                        key={ruleIdx}
                        className="rounded-md bg-muted/30 border border-border/70 p-2.5 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">规则 {ruleIdx + 1}</Badge>
                          <Input
                            value={rule.template}
                            onChange={(e) => {
                              const next = rules.map((r, i) =>
                                i === ruleIdx ? { ...r, template: e.target.value } : r,
                              )
                              updateEventRules(ev.key, next)
                            }}
                            placeholder="输入朗读文本模板..."
                          />
                          <Button
                            variant="outline"
                            onClick={() => {
                              const next = rules.map((r, i) =>
                                i === ruleIdx
                                  ? {
                                      ...r,
                                      conditions: [
                                        ...r.conditions,
                                        { field: 'price' as const, op: '>=' as const, value: 10 },
                                      ],
                                    }
                                  : r,
                              )
                              updateEventRules(ev.key, next)
                            }}
                          >
                            <Plus className="size-3.5" />
                            条件
                          </Button>
                          <SimpleTooltip content="删除此规则">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-destructive shrink-0"
                              onClick={() => {
                                updateEventRules(
                                  ev.key,
                                  rules.filter((_, i) => i !== ruleIdx),
                                )
                              }}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </SimpleTooltip>
                        </div>

                        {rule.conditions.length > 0 && (
                          <div className="pl-2 space-y-1.5 border-l-2 border-primary/30">
                            {rule.conditions.map((cond, condIdx) => (
                              <div
                                key={condIdx}
                                className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center"
                              >
                                <div className="sm:col-span-4">
                                  <Select
                                    value={cond.field}
                                    onValueChange={(v) => {
                                      const next = rules.map((r, i) =>
                                        i === ruleIdx
                                          ? {
                                              ...r,
                                              conditions: r.conditions.map((c, j) =>
                                                j === condIdx
                                                  ? {
                                                      ...c,
                                                      field: (v as typeof cond.field) ?? 'price',
                                                    }
                                                  : c,
                                              ),
                                            }
                                          : r,
                                      )
                                      updateEventRules(ev.key, next)
                                    }}
                                  >
                                    <SelectTrigger className="w-full">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {CONDITION_FIELDS.map((f) => (
                                        <SelectItem
                                          key={f.value}
                                          value={f.value}
                                        >
                                          {f.label}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>

                                <div className="sm:col-span-3">
                                  <Select
                                    value={cond.op}
                                    onValueChange={(v) => {
                                      const next = rules.map((r, i) =>
                                        i === ruleIdx
                                          ? {
                                              ...r,
                                              conditions: r.conditions.map((c, j) =>
                                                j === condIdx
                                                  ? { ...c, op: (v as typeof cond.op) ?? '>=' }
                                                  : c,
                                              ),
                                            }
                                          : r,
                                      )
                                      updateEventRules(ev.key, next)
                                    }}
                                  >
                                    <SelectTrigger className="w-full">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {CONDITION_OPS.map((op) => (
                                        <SelectItem
                                          key={op.value}
                                          value={op.value}
                                        >
                                          {op.label}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>

                                <div className="sm:col-span-4">
                                  <Input
                                    value={String(cond.value)}
                                    onChange={(e) => {
                                      const next = rules.map((r, i) =>
                                        i === ruleIdx
                                          ? {
                                              ...r,
                                              conditions: r.conditions.map((c, j) =>
                                                j === condIdx ? { ...c, value: e.target.value } : c,
                                              ),
                                            }
                                          : r,
                                      )
                                      updateEventRules(ev.key, next)
                                    }}
                                    placeholder="匹配值"
                                  />
                                </div>

                                <div className="sm:col-span-1 flex justify-end">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => {
                                      const next = rules.map((r, i) =>
                                        i === ruleIdx
                                          ? {
                                              ...r,
                                              conditions: r.conditions.filter(
                                                (_, j) => j !== condIdx,
                                              ),
                                            }
                                          : r,
                                      )
                                      updateEventRules(ev.key, next)
                                    }}
                                  >
                                    <X className="size-3.5" />
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </SectionCard>

      <SectionCard
        title="定时语音播报"
        description="按固定间隔自动轮播设定好的口播词（例如求关注、直播安排提示）"
      >
        <div className="space-y-3">
          <SettingRow title="启用定时播报">
            <Switch
              checked={settings.timedBroadcast.enabled}
              onCheckedChange={(val) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  timedBroadcast: { ...prev.timedBroadcast, enabled: val },
                }))
              }
            />
          </SettingRow>

          <FormField label="播报间隔 (分钟)">
            <NumberField
              value={settings.timedBroadcast.intervalMinutes}
              min={1}
              max={180}
              onValueChange={(val) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  timedBroadcast: {
                    ...prev.timedBroadcast,
                    intervalMinutes: Math.max(1, val ?? 10),
                  },
                }))
              }
            />
          </FormField>

          <FormField label="轮播台词列表">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Input
                  value={newBroadcastLine}
                  onChange={(e) => setNewBroadcastLine(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddBroadcastLine()
                  }}
                  placeholder="输入一条轮播台词后回车添加"
                />
                <Button
                  variant="outline"
                  onClick={handleAddBroadcastLine}
                >
                  <Plus className="size-3.5" />
                  添加
                </Button>
              </div>

              {settings.timedBroadcast.texts.length === 0 ? (
                <p className="text-xs text-muted-foreground">尚未添加轮播台词</p>
              ) : (
                <div className="space-y-1.5">
                  {settings.timedBroadcast.texts.map((line, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 rounded-md border border-border/70 bg-muted/20 px-2.5 py-1.5 text-xs"
                    >
                      <Badge variant="outline">{idx + 1}</Badge>
                      <span className="flex-1 truncate">{line}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            timedBroadcast: {
                              ...prev.timedBroadcast,
                              texts: prev.timedBroadcast.texts.filter((_, i) => i !== idx),
                            },
                          }))
                        }
                      >
                        <X className="size-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </FormField>
        </div>
      </SectionCard>
    </div>
  )
}

export function FilterSettingsPanel({ settings, onUpdateSettings }: SettingsPanelProps) {
  const [userDraft, setUserDraft] = useState('')
  const [keywordDraft, setKeywordDraft] = useState('')
  const [replacePattern, setReplacePattern] = useState('')
  const [replaceTarget, setReplaceTarget] = useState('')
  const [replaceIsRegex, setReplaceIsRegex] = useState(false)

  const addBlacklistUser = () => {
    const val = userDraft.trim()
    if (!val) return
    if (!settings.blacklistUsers.includes(val)) {
      onUpdateSettings((prev) => ({
        ...prev,
        blacklistUsers: [...prev.blacklistUsers, val],
      }))
    }
    setUserDraft('')
  }

  const addBlacklistKeyword = () => {
    const val = keywordDraft.trim()
    if (!val) return
    if (!settings.blacklistKeywords.includes(val)) {
      onUpdateSettings((prev) => ({
        ...prev,
        blacklistKeywords: [...prev.blacklistKeywords, val],
      }))
    }
    setKeywordDraft('')
  }

  const addReplacement = () => {
    if (!replacePattern.trim()) {
      toast.warning('请填写待替换词或正则')
      return
    }
    onUpdateSettings((prev) => ({
      ...prev,
      textReplacements: [
        ...prev.textReplacements,
        {
          pattern: replacePattern,
          replacement: replaceTarget,
          isRegex: replaceIsRegex,
        },
      ],
    }))
    setReplacePattern('')
    setReplaceTarget('')
    setReplaceIsRegex(false)
  }

  return (
    <div className="space-y-4">
      <SectionCard
        title="基础屏蔽与防刷屏"
        description="命中用户或关键词黑名单的事件会被跳过，并在历史记录的拦截栏留痕"
      >
        <div className="space-y-4">
          <FormField label="屏蔽用户名单">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Input
                  value={userDraft}
                  onChange={(e) => setUserDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addBlacklistUser()
                  }}
                  placeholder="输入观众昵称回车添加"
                />
                <Button
                  variant="outline"
                  onClick={addBlacklistUser}
                >
                  添加
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {settings.blacklistUsers.map((u) => (
                  <Badge
                    key={u}
                    variant="secondary"
                    className="gap-1 pr-1"
                  >
                    {u}
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          blacklistUsers: prev.blacklistUsers.filter((item) => item !== u),
                        }))
                      }
                    >
                      <X className="size-3" />
                    </Button>
                  </Badge>
                ))}
              </div>
            </div>
          </FormField>

          <FormField label="屏蔽关键词">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Input
                  value={keywordDraft}
                  onChange={(e) => setKeywordDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addBlacklistKeyword()
                  }}
                  placeholder="输入屏蔽关键词回车添加"
                />
                <Button
                  variant="outline"
                  onClick={addBlacklistKeyword}
                >
                  添加
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {settings.blacklistKeywords.map((kw) => (
                  <Badge
                    key={kw}
                    variant="secondary"
                    className="gap-1 pr-1"
                  >
                    {kw}
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          blacklistKeywords: prev.blacklistKeywords.filter((item) => item !== kw),
                        }))
                      }
                    >
                      <X className="size-3" />
                    </Button>
                  </Badge>
                ))}
              </div>
            </div>
          </FormField>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-border">
            <FormField
              label="单条最大播报字数"
              description="0 表示不限制长度；超出部分自动截断"
            >
              <NumberField
                value={settings.maxTextLength}
                min={0}
                max={500}
                onValueChange={(val) =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    maxTextLength: Math.max(0, val ?? 0),
                  }))
                }
              />
            </FormField>

            <FormField
              label="同用户防刷屏间隔 (秒)"
              description="0 表示关闭冷却；开启后同一用户短时间内仅播报一次"
            >
              <NumberField
                value={settings.antiSpamInterval}
                min={0}
                max={300}
                onValueChange={(val) =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    antiSpamInterval: Math.max(0, val ?? 0),
                  }))
                }
              />
            </FormField>
          </div>

          <SettingRow
            title="连续相同内容去重"
            description="跳过近期刚刚播报过的完全相同文本"
          >
            <Switch
              checked={settings.deduplicateIdentical}
              onCheckedChange={(val) =>
                onUpdateSettings((prev) => ({ ...prev, deduplicateIdentical: val }))
              }
            />
          </SettingRow>
        </div>
      </SectionCard>

      <SectionCard
        title="发音纠正与文本替换"
        description="按从上到下的顺序对渲染后的朗读文本执行替换（支持正则表达式）"
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <div className="sm:col-span-4">
              <Input
                value={replacePattern}
                onChange={(e) => setReplacePattern(e.target.value)}
                placeholder="原文本 / 正则"
              />
            </div>
            <div className="sm:col-span-4">
              <Input
                value={replaceTarget}
                onChange={(e) => setReplaceTarget(e.target.value)}
                placeholder="替换为（留空则删除）"
              />
            </div>
            <div className="sm:col-span-2 flex items-center gap-1.5 text-xs">
              <Checkbox
                checked={replaceIsRegex}
                onCheckedChange={(v) => setReplaceIsRegex(Boolean(v))}
              />
              <span>正则</span>
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <Button
                variant="outline"
                className="w-full"
                onClick={addReplacement}
              >
                <Plus className="size-3.5" />
                添加
              </Button>
            </div>
          </div>

          {settings.textReplacements.length === 0 ? (
            <Empty description="暂无文本替换规则" />
          ) : (
            <div className="space-y-1.5">
              {settings.textReplacements.map((rule, idx) => (
                <div
                  key={`${rule.pattern}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-md border border-border/70 bg-muted/20 px-2.5 py-1.5 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Badge variant="outline">{rule.isRegex ? '正则' : '文本'}</Badge>
                    <code className="font-mono text-foreground truncate">{rule.pattern}</code>
                    <span className="text-muted-foreground">-&gt;</span>
                    <code className="font-mono text-foreground truncate">
                      {rule.replacement || '(删除)'}
                    </code>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={idx === 0}
                      onClick={() =>
                        onUpdateSettings((prev) => {
                          const next = [...prev.textReplacements]
                          const [moved] = next.splice(idx, 1)
                          if (moved) next.splice(idx - 1, 0, moved)
                          return { ...prev, textReplacements: next }
                        })
                      }
                    >
                      <ArrowUp className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={idx === settings.textReplacements.length - 1}
                      onClick={() =>
                        onUpdateSettings((prev) => {
                          const next = [...prev.textReplacements]
                          const [moved] = next.splice(idx, 1)
                          if (moved) next.splice(idx + 1, 0, moved)
                          return { ...prev, textReplacements: next }
                        })
                      }
                    >
                      <ArrowDown className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive"
                      onClick={() =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          textReplacements: prev.textReplacements.filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </SectionCard>
    </div>
  )
}

export function AdvancedSettingsPanel({ settings, onUpdateSettings }: SettingsPanelProps) {
  const [devices, setDevices] = useState<Array<{ deviceId: string; label: string }>>([])

  const refreshAudioDevices = async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return
      const all = await navigator.mediaDevices.enumerateDevices()
      const outputs = all
        .filter((d) => d.kind === 'audiooutput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `音频输出设备 ${idx + 1}`,
        }))
      setDevices(outputs)
    } catch {
      toast.error('无法枚举音频输出设备')
    }
  }

  useEffect(() => {
    let active = true
    if (!navigator.mediaDevices?.enumerateDevices) return
    void navigator.mediaDevices
      .enumerateDevices()
      .then((all) => {
        if (!active) return
        setDevices(
          all
            .filter((d) => d.kind === 'audiooutput')
            .map((d, idx) => ({
              deviceId: d.deviceId,
              label: d.label || `音频输出设备 ${idx + 1}`,
            })),
        )
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const toggleInList = (list: string[], key: string, checked: boolean) =>
    checked ? (list.includes(key) ? list : [...list, key]) : list.filter((k) => k !== key)

  return (
    <div className="space-y-4">
      <SectionCard
        title="音频输出与队列策略"
        action={
          <Button
            variant="outline"
            onClick={() => void refreshAudioDevices()}
          >
            <RefreshCw className="size-3.5" />
            刷新设备
          </Button>
        }
      >
        <div className="space-y-4">
          <FormField
            label="音频输出设备"
            description="仅对云端音频渠道生效；本地浏览器语音取决于操作系统默认输出"
          >
            <Select
              value={settings.outputDeviceId || 'default'}
              onValueChange={(v) =>
                onUpdateSettings((prev) => ({ ...prev, outputDeviceId: v ?? 'default' }))
              }
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">跟随系统默认输出</SelectItem>
                {devices.map((d) => (
                  <SelectItem
                    key={d.deviceId}
                    value={d.deviceId}
                  >
                    {d.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <FormField
              label="连续礼物合并窗口 (秒)"
              description="0 表示不合并；合并同一用户短时连续送礼"
            >
              <NumberField
                value={settings.combineGiftDelay ?? 0}
                min={0}
                max={30}
                onValueChange={(v) =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    combineGiftDelay: Math.max(0, v ?? 0),
                  }))
                }
              />
            </FormField>

            <FormField label="最大排队条数">
              <NumberField
                value={settings.maxQueueSize}
                min={5}
                max={500}
                onValueChange={(v) =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    maxQueueSize: Math.max(5, v ?? 50),
                  }))
                }
              />
            </FormField>

            <FormField label="队列满时策略">
              <Select
                value={settings.queueFullStrategy}
                onValueChange={(v) =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    queueFullStrategy: (v as 'drop-oldest' | 'reject-new') ?? 'drop-oldest',
                  }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="drop-oldest">丢弃最早一条</SelectItem>
                  <SelectItem value="reject-new">拒绝新事件入队</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="插队优先级与播前提示音"
        description="优先事件将直接排在普通弹幕之前播报"
      >
        <div className="space-y-4">
          <FormField label="优先插队事件类型">
            <div className="flex flex-wrap gap-3">
              {EVENT_ITEMS.map((ev) => (
                <label
                  key={ev.key}
                  className="flex items-center gap-1.5 text-xs cursor-pointer"
                >
                  <Checkbox
                    checked={settings.priorityEvents.includes(ev.key)}
                    onCheckedChange={(checked) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        priorityEvents: toggleInList(prev.priorityEvents, ev.key, Boolean(checked)),
                      }))
                    }
                  />
                  <span>{ev.label}</span>
                </label>
              ))}
            </div>
          </FormField>

          <SettingRow
            title="播报前播放提示音"
            description="使用浏览器内置提示音在朗读重点事件前提醒主播"
          >
            <Switch
              checked={settings.notificationSound.enabled}
              onCheckedChange={(val) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  notificationSound: { ...prev.notificationSound, enabled: val },
                }))
              }
            />
          </SettingRow>

          {settings.notificationSound.enabled && (
            <div className="space-y-3 pl-3 border-l-2 border-border">
              <FormField label="触发提示音的事件">
                <div className="flex flex-wrap gap-3">
                  {EVENT_ITEMS.map((ev) => (
                    <label
                      key={ev.key}
                      className="flex items-center gap-1.5 text-xs cursor-pointer"
                    >
                      <Checkbox
                        checked={settings.notificationSound.events.includes(ev.key)}
                        onCheckedChange={(checked) =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            notificationSound: {
                              ...prev.notificationSound,
                              events: toggleInList(
                                prev.notificationSound.events,
                                ev.key,
                                Boolean(checked),
                              ),
                            },
                          }))
                        }
                      />
                      <span>{ev.label}</span>
                    </label>
                  ))}
                </div>
              </FormField>

              <FormField
                label={`提示音音量 (${Math.round(settings.notificationSound.volume * 100)}%)`}
              >
                <Slider
                  value={[settings.notificationSound.volume]}
                  min={0.05}
                  max={1}
                  step={0.05}
                  onValueChange={(v) => {
                    const val = Array.isArray(v) ? (v[0] ?? 0.5) : v
                    onUpdateSettings((prev) => ({
                      ...prev,
                      notificationSound: { ...prev.notificationSound, volume: val },
                    }))
                  }}
                />
              </FormField>
            </div>
          )}
        </div>
      </SectionCard>

      <SectionCard title="快捷键说明">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <div className="rounded-md border border-border/70 px-3 py-2 flex items-center justify-between">
            <span className="text-muted-foreground">暂停 / 恢复播报</span>
            <Badge variant="outline">Ctrl + Space</Badge>
          </div>
          <div className="rounded-md border border-border/70 px-3 py-2 flex items-center justify-between">
            <span className="text-muted-foreground">跳过当前语音</span>
            <Badge variant="outline">Ctrl + N</Badge>
          </div>
          <div className="rounded-md border border-border/70 px-3 py-2 flex items-center justify-between">
            <span className="text-muted-foreground">清空待播队列</span>
            <Badge variant="outline">Ctrl + Q</Badge>
          </div>
        </div>
      </SectionCard>
    </div>
  )
}

export function QueueAndHistoryPanel(props: {
  queue: QueueItem[]
  spokenHistory: SpokenRecord[]
  rejectedHistory: RejectedRecord[]
  onPinQueueItem: (index: number) => void
  onMoveQueueItem: (index: number, delta: -1 | 1) => void
  onForceSpeakQueueItem: (item: QueueItem) => void
  onRemoveQueueItem: (id: string) => void
  onClearQueue: () => void
  onClearSpoken: () => void
  onClearRejected: () => void
}) {
  const {
    queue,
    spokenHistory,
    rejectedHistory,
    onPinQueueItem,
    onMoveQueueItem,
    onForceSpeakQueueItem,
    onRemoveQueueItem,
    onClearQueue,
    onClearSpoken,
    onClearRejected,
  } = props

  return (
    <SectionCard className="h-full">
      <Tabs defaultValue="queue">
        <TabsList className="w-full grid grid-cols-3">
          <TabsTrigger value="queue">待播队列 ({queue.length})</TabsTrigger>
          <TabsTrigger value="spoken">已播记录 ({spokenHistory.length})</TabsTrigger>
          <TabsTrigger value="rejected">已拦截 ({rejectedHistory.length})</TabsTrigger>
        </TabsList>

        <TabsContent
          value="queue"
          className="mt-3 space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>最多保留近期队列条目，可置顶或立即插播</span>
            {queue.length > 0 && (
              <Popconfirm
                title="清空队列"
                description="确定清空全部待播队列吗？"
                destructive
                onConfirm={onClearQueue}
              >
                <Button variant="ghost">清空队列</Button>
              </Popconfirm>
            )}
          </div>

          {queue.length === 0 ? (
            <Empty description="当前队列为空" />
          ) : (
            <div className="space-y-1.5 max-h-[540px] overflow-y-auto scrollbar-thin pr-1">
              {queue.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-md border border-border/70 bg-muted/20 p-2 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Badge variant="outline">{item.eventKey ?? 'event'}</Badge>
                      <span className="font-medium truncate">{item.data.uname}</span>
                      {(item.combineCount ?? 1) > 1 && (
                        <Badge variant="secondary">x{item.combineCount}</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <SimpleTooltip content="立即插播">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => onForceSpeakQueueItem(item)}
                        >
                          <Play className="size-3" />
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content="置顶">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          disabled={idx === 0}
                          onClick={() => onPinQueueItem(idx)}
                        >
                          <Pin className="size-3" />
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content="上移">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          disabled={idx === 0}
                          onClick={() => onMoveQueueItem(idx, -1)}
                        >
                          <ArrowUp className="size-3" />
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content="下移">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          disabled={idx === queue.length - 1}
                          onClick={() => onMoveQueueItem(idx, 1)}
                        >
                          <ArrowDown className="size-3" />
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content="移出队列">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          className="text-destructive"
                          onClick={() => onRemoveQueueItem(item.id)}
                        >
                          <X className="size-3" />
                        </Button>
                      </SimpleTooltip>
                    </div>
                  </div>
                  {item.data.msg && (
                    <p className="text-muted-foreground line-clamp-2">{item.data.msg}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent
          value="spoken"
          className="mt-3 space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>保留最近 100 条已播报内容</span>
            {spokenHistory.length > 0 && (
              <Button
                variant="ghost"
                onClick={onClearSpoken}
              >
                清空
              </Button>
            )}
          </div>
          {spokenHistory.length === 0 ? (
            <Empty description="暂无播报记录" />
          ) : (
            <div className="space-y-1.5 max-h-[540px] overflow-y-auto scrollbar-thin pr-1">
              {spokenHistory.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-md border border-border/70 p-2 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-muted-foreground">
                    <span className="font-medium text-foreground truncate">{rec.uname}</span>
                    <span>{new Date(rec.timestamp).toLocaleTimeString()}</span>
                  </div>
                  <p className="text-foreground break-words">{rec.text}</p>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent
          value="rejected"
          className="mt-3 space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>记录命中过滤或播报失败的事件</span>
            {rejectedHistory.length > 0 && (
              <Button
                variant="ghost"
                onClick={onClearRejected}
              >
                清空
              </Button>
            )}
          </div>
          {rejectedHistory.length === 0 ? (
            <Empty description="暂无拦截记录" />
          ) : (
            <div className="space-y-1.5 max-h-[540px] overflow-y-auto scrollbar-thin pr-1">
              {rejectedHistory.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-md border border-border/70 p-2 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <ShieldBan className="size-3.5 text-amber-500 shrink-0" />
                      <span className="font-medium truncate">{rec.uname}</span>
                    </div>
                    <Badge variant="outline">{rec.reason}</Badge>
                  </div>
                  {rec.preview && (
                    <p className="text-muted-foreground line-clamp-2">{rec.preview}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </SectionCard>
  )
}
