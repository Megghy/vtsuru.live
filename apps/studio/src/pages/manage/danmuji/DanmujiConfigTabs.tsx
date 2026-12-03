import {
  Badge,
  Button,
  Card,
  CardContent,
  Checkbox,
  ColorPicker,
  confirm,
  CopyButton,
  Empty,
  FormField,
  GoogleFontPicker,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SettingRow,
  Slider,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'

import type {
  DanmujiAnimation,
  DanmujiFullConfig,
  DanmujiPreset,
  DanmujiShadow,
  PronunciationMode,
} from './types'

export function DanmujiConfigTabs({
  draft,
  obsUrl,
  onUpdateDraft,
  onResetDefaults,
}: {
  draft: DanmujiFullConfig
  obsUrl: string
  onUpdateDraft: (updater: (d: DanmujiFullConfig) => void) => void
  onResetDefaults: () => void
}) {
  const fontSizeId = useId()
  const [tab, setTab] = useState('style')
  const [emoteKeyword, setEmoteKeyword] = useState('')
  const [emoteUrl, setEmoteUrl] = useState('')

  const handleAddEmote = () => {
    const kw = emoteKeyword.trim()
    const url = emoteUrl.trim()
    if (!kw || !url) {
      toast.warning('请填写表情关键词与图片地址')
      return
    }
    onUpdateDraft((d) => {
      d.emoticons = [...d.emoticons.filter((e) => e.keyword !== kw), { keyword: kw, url }]
    })
    setEmoteKeyword('')
    setEmoteUrl('')
  }

  const handleResetAll = async () => {
    const ok = await confirm({
      title: '恢复弹幕机默认配置？',
      description: '将重置全部外观参数与消息过滤规则为出厂默认。',
      confirmText: '确认恢复',
      destructive: true,
    })
    if (ok) onResetDefaults()
  }

  return (
    <Card>
      <CardContent className="p-4 space-y-4">
        <Tabs
          value={tab}
          onValueChange={(v) => setTab(String(v))}
        >
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="style">外观与排版</TabsTrigger>
            <TabsTrigger value="rules">消息与过滤</TabsTrigger>
            <TabsTrigger value="advanced">CSS 与表情</TabsTrigger>
          </TabsList>

          {/* Tab 1: 外观与排版 */}
          <TabsContent
            value="style"
            className="pt-3 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="外观预设">
                <Select
                  value={draft.style.preset}
                  onValueChange={(v) => {
                    if (v)
                      onUpdateDraft((d) => {
                        d.style.preset = v as DanmujiPreset
                      })
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="classic">经典列表 (classic)</SelectItem>
                    <SelectItem value="bubble">气泡卡片 (bubble)</SelectItem>
                    <SelectItem value="minimal">极简纯字 (minimal)</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              <FormField label="入场动画">
                <Select
                  value={draft.style.animation}
                  onValueChange={(v) => {
                    if (v)
                      onUpdateDraft((d) => {
                        d.style.animation = v as DanmujiAnimation
                      })
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="slide">向上滑入 (slide)</SelectItem>
                    <SelectItem value="fade">淡入显现 (fade)</SelectItem>
                    <SelectItem value="none">无动画 (none)</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            <FormField
              label="弹幕字体"
              description="基于 Google Fonts 动态加载，留空则跟随系统默认字体"
            >
              <GoogleFontPicker
                value={draft.style.fontFamily}
                onChange={(family) =>
                  onUpdateDraft((d) => {
                    d.style.fontFamily = family
                  })
                }
              />
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                label="基础字号 (px)"
                htmlFor={fontSizeId}
                extra={`${draft.style.fontSize}px`}
              >
                <div className="flex items-center gap-2">
                  <Slider
                    min={10}
                    max={48}
                    value={draft.style.fontSize}
                    className="flex-1"
                    onValueChange={(val) => {
                      const n = Array.isArray(val) ? (val[0] ?? 16) : val
                      onUpdateDraft((d) => {
                        d.style.fontSize = n
                      })
                    }}
                  />
                  <NumberField
                    id={fontSizeId}
                    min={10}
                    max={72}
                    value={draft.style.fontSize}
                    className="w-20"
                    onValueChange={(v) => {
                      if (v !== null)
                        onUpdateDraft((d) => {
                          d.style.fontSize = v
                        })
                    }}
                  />
                </div>
              </FormField>

              <FormField
                label="整体不透明度"
                extra={`${Math.round(draft.style.opacity * 100)}%`}
              >
                <div className="flex items-center gap-2">
                  <Slider
                    min={10}
                    max={100}
                    value={Math.round(draft.style.opacity * 100)}
                    className="flex-1"
                    onValueChange={(val) => {
                      const pct = Array.isArray(val) ? (val[0] ?? 96) : val
                      onUpdateDraft((d) => {
                        d.style.opacity = Math.round(pct) / 100
                      })
                    }}
                  />
                  <NumberField
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={draft.style.opacity}
                    className="w-20"
                    onValueChange={(v) => {
                      if (v !== null)
                        onUpdateDraft((d) => {
                          d.style.opacity = v
                        })
                    }}
                  />
                </div>
              </FormField>
            </div>

            <Separator />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <FormField label="正文颜色">
                <ColorPicker
                  value={draft.style.textColor}
                  onChange={(val) =>
                    onUpdateDraft((d) => {
                      d.style.textColor = val
                    })
                  }
                />
              </FormField>
              <FormField label="昵称颜色">
                <ColorPicker
                  value={draft.style.nameColor}
                  onChange={(val) =>
                    onUpdateDraft((d) => {
                      d.style.nameColor = val
                    })
                  }
                />
              </FormField>
              <FormField label="气泡底色">
                <ColorPicker
                  value={draft.style.bubbleColor}
                  onChange={(val) =>
                    onUpdateDraft((d) => {
                      d.style.bubbleColor = val
                    })
                  }
                />
              </FormField>
              <FormField label="边框颜色">
                <ColorPicker
                  value={draft.style.borderColor}
                  onChange={(val) =>
                    onUpdateDraft((d) => {
                      d.style.borderColor = val
                    })
                  }
                />
              </FormField>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <FormField label="底色透明 (%)">
                <NumberField
                  min={0}
                  max={100}
                  step={5}
                  value={draft.style.bubbleOpacity}
                  onValueChange={(v) => {
                    if (v !== null)
                      onUpdateDraft((d) => {
                        d.style.bubbleOpacity = v
                      })
                  }}
                />
              </FormField>
              <FormField label="边框宽度 (px)">
                <NumberField
                  min={0}
                  max={8}
                  value={draft.style.borderWidth}
                  onValueChange={(v) => {
                    if (v !== null)
                      onUpdateDraft((d) => {
                        d.style.borderWidth = v
                      })
                  }}
                />
              </FormField>
              <FormField label="圆角 (px)">
                <NumberField
                  min={0}
                  max={32}
                  value={draft.style.borderRadius}
                  onValueChange={(v) => {
                    if (v !== null)
                      onUpdateDraft((d) => {
                        d.style.borderRadius = v
                      })
                  }}
                />
              </FormField>
              <FormField label="阴影强度">
                <Select
                  value={draft.style.shadow}
                  onValueChange={(v) => {
                    if (v)
                      onUpdateDraft((d) => {
                        d.style.shadow = v as DanmujiShadow
                      })
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">无阴影</SelectItem>
                    <SelectItem value="soft">柔和</SelectItem>
                    <SelectItem value="strong">明显</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            <Separator />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                label="消息保留秒数"
                description="设为 0 表示常驻不自动隐藏"
              >
                <NumberField
                  min={0}
                  max={3600}
                  step={5}
                  value={draft.style.autoHide}
                  onValueChange={(v) => {
                    if (v !== null)
                      onUpdateDraft((d) => {
                        d.style.autoHide = v
                      })
                  }}
                />
              </FormField>
              <FormField
                label="置顶礼物 / SC 最低金额 (元)"
                description="达到该金额的 SC 将固定显示在顶部置顶栏"
              >
                <NumberField
                  min={0}
                  max={100000}
                  value={draft.style.pinnedMinPrice}
                  disabled={!draft.style.pinned}
                  onValueChange={(v) => {
                    if (v !== null)
                      onUpdateDraft((d) => {
                        d.style.pinnedMinPrice = v
                      })
                  }}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <SettingRow
                title="新消息在顶部 (倒序滚动)"
                description="关闭时新消息固定在底部往上推"
                variant="compact"
              >
                <Switch
                  checked={draft.style.reverse}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.style.reverse = v
                    })
                  }
                />
              </SettingRow>
              <SettingRow
                title="显示 SC / 高价礼物置顶栏"
                variant="compact"
              >
                <Switch
                  checked={draft.style.pinned}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.style.pinned = v
                    })
                  }
                />
              </SettingRow>
              <SettingRow
                title="文字描边阴影"
                description="纯透明背景时提升弹幕可读性"
                variant="compact"
              >
                <Switch
                  checked={draft.style.textOutline}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.style.textOutline = v
                    })
                  }
                />
              </SettingRow>
              <SettingRow
                title="显示发送时间戳"
                variant="compact"
              >
                <Switch
                  checked={draft.showTime}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.showTime = v
                    })
                  }
                />
              </SettingRow>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 text-xs">
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <Checkbox
                  checked={draft.showAvatar}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.showAvatar = Boolean(v)
                    })
                  }
                />
                <span>显示头像</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <Checkbox
                  checked={draft.showGuard}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.showGuard = Boolean(v)
                    })
                  }
                />
                <span>大航海徽章</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <Checkbox
                  checked={draft.showMedal}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.showMedal = Boolean(v)
                    })
                  }
                />
                <span>粉丝勋章</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <Checkbox
                  checked={draft.showEmoji}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.showEmoji = Boolean(v)
                    })
                  }
                />
                <span>表情渲染</span>
              </label>
            </div>
          </TabsContent>

          {/* Tab 2: 消息与过滤 */}
          <TabsContent
            value="rules"
            className="pt-3 space-y-4"
          >
            <div className="space-y-2">
              <div className="text-xs font-semibold text-foreground">消息类型显隐</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <SettingRow
                  title="普通弹幕"
                  variant="compact"
                >
                  <Switch
                    checked={draft.showDanmaku}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.showDanmaku = v
                      })
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="礼物消息"
                  variant="compact"
                >
                  <Switch
                    checked={draft.showGift}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.showGift = v
                      })
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="醒目留言 (SC)"
                  variant="compact"
                >
                  <Switch
                    checked={draft.showSc}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.showSc = v
                      })
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="大航海开通"
                  variant="compact"
                >
                  <Switch
                    checked={draft.showGuardEvent}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.showGuardEvent = v
                      })
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="观众进房提示"
                  variant="compact"
                >
                  <Switch
                    checked={draft.showEnter}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.showEnter = v
                      })
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="显示礼物名称"
                  variant="compact"
                >
                  <Switch
                    checked={draft.showGiftName}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.showGiftName = v
                      })
                    }
                  />
                </SettingRow>
              </div>
            </div>

            <Separator />

            <div className="space-y-2">
              <div className="text-xs font-semibold text-foreground">合并与阈值限制</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <SettingRow
                  title="合并相似刷屏弹幕"
                  description="连续相同内容叠加 ×N 计数"
                  variant="compact"
                >
                  <Switch
                    checked={draft.mergeSimilarDanmaku}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.mergeSimilarDanmaku = v
                      })
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="合并连续礼物连击"
                  description="同观众连续投喂同礼物自动累加"
                  variant="compact"
                >
                  <Switch
                    checked={draft.mergeGift}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.mergeGift = v
                      })
                    }
                  />
                </SettingRow>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <FormField label="最大消息保留数">
                  <NumberField
                    min={10}
                    max={300}
                    step={10}
                    value={draft.maxNumber}
                    onValueChange={(v) => {
                      if (v !== null)
                        onUpdateDraft((d) => {
                          d.maxNumber = v
                        })
                    }}
                  />
                </FormField>
                <FormField label="最低礼物价值 (元)">
                  <NumberField
                    min={0}
                    max={10000}
                    step={0.1}
                    value={draft.minGiftPrice}
                    onValueChange={(v) => {
                      if (v !== null)
                        onUpdateDraft((d) => {
                          d.minGiftPrice = v
                        })
                    }}
                  />
                </FormField>
                <FormField label="礼物用户名注音">
                  <Select
                    value={draft.giftUsernamePronunciation || '__none__'}
                    onValueChange={(v) =>
                      onUpdateDraft((d) => {
                        d.giftUsernamePronunciation =
                          v === 'pinyin' || v === 'kana' ? (v as PronunciationMode) : ''
                      })
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">关闭注音</SelectItem>
                      <SelectItem value="pinyin">中文拼音</SelectItem>
                      <SelectItem value="kana">日语假名</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>
            </div>

            <Separator />

            <div className="space-y-3">
              <div className="text-xs font-semibold text-foreground">屏蔽与过滤规则</div>
              <FormField label="最低粉丝牌等级拦截 (0 为不限制)">
                <NumberField
                  min={0}
                  max={40}
                  value={draft.blockMedalLevel}
                  onValueChange={(v) => {
                    if (v !== null)
                      onUpdateDraft((d) => {
                        d.blockMedalLevel = v
                      })
                  }}
                />
              </FormField>
              <FormField
                label="屏蔽用户名（每行一个）"
                description="匹配到列表中的用户名时，不在弹幕机显示（可在右侧测试区即时验证）"
              >
                <Textarea
                  rows={3}
                  value={draft.blockUsers}
                  onChange={(e) =>
                    onUpdateDraft((d) => {
                      d.blockUsers = e.target.value
                    })
                  }
                  placeholder="输入要屏蔽的用户名，一行一个"
                />
              </FormField>
              <FormField
                label="屏蔽关键词（每行一个）"
                description="弹幕正文包含任意屏蔽词时自动过滤"
              >
                <Textarea
                  rows={3}
                  value={draft.blockKeywords}
                  onChange={(e) =>
                    onUpdateDraft((d) => {
                      d.blockKeywords = e.target.value
                    })
                  }
                  placeholder="输入要屏蔽的关键词，一行一个"
                />
              </FormField>

              <div className="flex justify-end pt-1">
                <Button
                  variant="outline"
                  onClick={() => void handleResetAll()}
                >
                  <RotateCcw className="size-3.5" />
                  恢复默认规则
                </Button>
              </div>
            </div>
          </TabsContent>

          {/* Tab 3: CSS 与表情 */}
          <TabsContent
            value="advanced"
            className="pt-3 space-y-4"
          >
            <FormField
              label="OBS 浏览器源地址"
              description="直接复制到 OBS「浏览器」来源 URL，建议宽高 400 × 800"
            >
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={obsUrl}
                  className="font-mono"
                />
                <CopyButton
                  text={obsUrl}
                  toastMessage="OBS 弹幕机地址已复制"
                />
              </div>
            </FormField>

            <Separator />

            <div className="space-y-2">
              <div className="flex-between">
                <span className="text-xs font-semibold text-foreground">自定义覆盖 CSS</span>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="xs"
                    variant="ghost"
                    className="text-muted-foreground hover:text-destructive"
                    disabled={!draft.style.customCss}
                    onClick={() =>
                      onUpdateDraft((d) => {
                        d.style.customCss = ''
                      })
                    }
                  >
                    清空
                  </Button>
                  <CopyButton
                    text={draft.style.customCss}
                    label="复制 CSS"
                    toastMessage="自定义 CSS 已复制"
                  />
                </div>
              </div>
              <Textarea
                rows={7}
                value={draft.style.customCss}
                onChange={(e) =>
                  onUpdateDraft((d) => {
                    d.style.customCss = e.target.value
                  })
                }
                placeholder="/* 可在此填写自定义 CSS 覆盖规则 */"
                className="font-mono"
              />
            </div>

            <Separator />

            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-foreground">自定义文字替换表情</div>
              <div className="grid grid-cols-1 sm:grid-cols-[140px_minmax(0,1fr)_auto] gap-2">
                <Input
                  value={emoteKeyword}
                  onChange={(e) => setEmoteKeyword(e.target.value)}
                  placeholder="触发词如 [打call]"
                />
                <Input
                  value={emoteUrl}
                  onChange={(e) => setEmoteUrl(e.target.value)}
                  placeholder="表情图片 URL (https://...)"
                />
                <Button
                  variant="outline"
                  onClick={handleAddEmote}
                >
                  <Plus className="size-3.5" />
                  添加
                </Button>
              </div>

              {draft.emoticons.length === 0 ? (
                <Empty
                  title="暂未配置自定义表情"
                  className="py-4"
                />
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto scrollbar-thin">
                  {draft.emoticons.map((item) => (
                    <div
                      key={item.keyword}
                      className="flex-between gap-2 rounded-md border border-border px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge variant="outline">{item.keyword}</Badge>
                        <span className="truncate text-muted-foreground font-mono">{item.url}</span>
                      </div>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label="移除表情规则"
                        onClick={() =>
                          onUpdateDraft((d) => {
                            d.emoticons = d.emoticons.filter((e) => e.keyword !== item.keyword)
                          })
                        }
                      >
                        <Trash2 className="size-3.5 text-destructive" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
