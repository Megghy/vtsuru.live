import { VoteMultiMode, VoteResultMode, type VoteConfig } from '@vtsuru/api/generated'
import {
  Button,
  Card,
  CardContent,
  ColorPicker,
  DraftSaveBar,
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
  ToggleGroup,
  ToggleGroupItem,
} from '@vtsuru/ui'
import { RotateCcw } from 'lucide-react'
import { useState } from 'react'

import { VOTE_MULTI_MODE_OPTIONS } from './types'

export function VoteSettingsPanel({
  draft,
  isDirty,
  isSaving,
  onUpdateDraft,
  onSave,
  onReset,
}: {
  draft: VoteConfig
  isDirty: boolean
  isSaving: boolean
  onUpdateDraft: (recipe: (d: VoteConfig) => void) => void
  onSave: () => Promise<boolean> | void
  onReset: () => void
}) {
  const [subTab, setSubTab] = useState('rules')
  const [defaultOptionsText, setDefaultOptionsText] = useState(() =>
    (draft.defaultOptions ?? []).join('\n'),
  )
  const [prevOptionsKey, setPrevOptionsKey] = useState(() =>
    JSON.stringify(draft.defaultOptions ?? []),
  )

  const currentOptionsKey = JSON.stringify(draft.defaultOptions ?? [])
  if (currentOptionsKey !== prevOptionsKey) {
    setPrevOptionsKey(currentOptionsKey)
    setDefaultOptionsText((draft.defaultOptions ?? []).join('\n'))
  }

  return (
    <div className="space-y-4">
      <DraftSaveBar
        isDirty={isDirty}
        isSaving={isSaving}
        onSave={onSave}
        onReset={onReset}
      />

      <Card>
        <CardContent className="p-4">
          <Tabs
            value={subTab}
            onValueChange={(v) => setSubTab(String(v))}
          >
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="rules">规则与指令</TabsTrigger>
              <TabsTrigger value="eligibility">门槛与加权</TabsTrigger>
              <TabsTrigger value="appearance">OBS 外观</TabsTrigger>
            </TabsList>

            {/* Sub-tab 1: 规则与指令 */}
            <TabsContent
              value="rules"
              className="pt-4 space-y-3"
            >
              <SettingRow
                variant="compact"
                title="启用弹幕投票功能"
                description="关闭后不再接收弹幕与礼物计票"
              >
                <Switch
                  checked={draft.isEnabled}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.isEnabled = v
                    })
                  }
                />
              </SettingRow>

              <SettingRow
                variant="compact"
                title="OBS 实时显示各选项票数"
                description="关闭时开启防从众保护：投票结束前隐藏明细与排行，结算时统一揭晓"
              >
                <Switch
                  checked={draft.showResults}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.showResults = v
                    })
                  }
                />
              </SettingRow>

              <SettingRow
                variant="compact"
                title="允许直接发送序号或选项投票"
                description="开启后观众无需带命令前缀，直接发序号或选项文本即可计票"
              >
                <Switch
                  checked={draft.allowDirectVote}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.allowDirectVote = v
                    })
                  }
                />
              </SettingRow>

              <SettingRow
                variant="compact"
                title="允许观众自由提名新选项"
                description="观众发送「命令词 + 新内容」时自动新增选项"
              >
                <Switch
                  checked={draft.allowCustomOptions}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.allowCustomOptions = v
                    })
                  }
                />
              </SettingRow>

              {draft.allowCustomOptions ? (
                <FormField
                  label="自定义提名选项上限"
                  description="防止刷屏导致选项无限膨胀（2 ~ 50）"
                >
                  <NumberField
                    value={draft.maxCustomOptions}
                    min={2}
                    max={50}
                    onValueChange={(v) =>
                      onUpdateDraft((d) => {
                        d.maxCustomOptions = Math.max(2, Math.min(50, v ?? 12))
                      })
                    }
                  />
                </FormField>
              ) : null}

              <SettingRow
                variant="compact"
                title="卡片底部显示最新投票人"
                description="实时轻提示刚参与投票的观众昵称（防从众模式下不暴露所投选项）"
              >
                <Switch
                  checked={draft.showRecentVoter}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.showRecentVoter = v
                    })
                  }
                />
              </SettingRow>

              <Separator />

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField
                  label="弹幕投票命令前缀"
                  description={
                    draft.allowDirectVote
                      ? '带前缀投票或自由提名新选项时使用（如「投票 1」）'
                      : '已关闭直接投票，观众必须发送「前缀 + 序号/选项」才计票'
                  }
                >
                  <Input
                    value={draft.voteCommand}
                    maxLength={20}
                    placeholder="投票"
                    onChange={(e) =>
                      onUpdateDraft((d) => {
                        d.voteCommand = e.target.value
                      })
                    }
                  />
                </FormField>

                <FormField
                  label="主播弹幕结束命令"
                  description="主播在直播间发送此弹幕立即结算"
                >
                  <Input
                    value={draft.voteEndCommand}
                    maxLength={20}
                    placeholder="结束投票"
                    onChange={(e) =>
                      onUpdateDraft((d) => {
                        d.voteEndCommand = e.target.value
                      })
                    }
                  />
                </FormField>

                <FormField label="默认投票标题">
                  <Input
                    value={draft.voteTitle}
                    maxLength={50}
                    placeholder="观众投票"
                    onChange={(e) =>
                      onUpdateDraft((d) => {
                        d.voteTitle = e.target.value
                      })
                    }
                  />
                </FormField>

                <FormField
                  label="默认持续时长（秒）"
                  description="0 表示不限时"
                >
                  <NumberField
                    value={draft.voteDurationSeconds}
                    min={0}
                    max={3600}
                    step={30}
                    onValueChange={(v) =>
                      onUpdateDraft((d) => {
                        d.voteDurationSeconds = Math.max(0, v ?? 60)
                      })
                    }
                  />
                </FormField>

                <FormField label="默认投票模式">
                  <Select
                    value={String(draft.multiVoteMode)}
                    onValueChange={(v) => {
                      if (v !== null) {
                        const mode = Number(v) as VoteMultiMode
                        onUpdateDraft((d) => {
                          d.multiVoteMode = mode
                          d.allowMultipleVotes =
                            mode === VoteMultiMode.MultiOncePerOption ||
                            mode === VoteMultiMode.MultiUnlimited
                        })
                      }
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {VOTE_MULTI_MODE_OPTIONS.map((opt) => (
                        <SelectItem
                          key={opt.value}
                          value={String(opt.value)}
                        >
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField
                  label="结算画面停留时长（秒）"
                  description="投票结束后在 OBS 保留展示的时间（5~300s）"
                >
                  <NumberField
                    value={draft.resultHoldSeconds}
                    min={5}
                    max={300}
                    step={5}
                    onValueChange={(v) =>
                      onUpdateDraft((d) => {
                        d.resultHoldSeconds = Math.max(5, Math.min(300, v ?? 30))
                      })
                    }
                  />
                </FormField>
              </div>

              <FormField
                label="默认选项列表"
                description="每行一个选项，新建投票表单默认带入"
              >
                <Textarea
                  value={defaultOptionsText}
                  rows={3}
                  placeholder={'选项1\n选项2'}
                  onChange={(e) => {
                    const val = e.target.value
                    setDefaultOptionsText(val)
                    const lines = val
                      .split(/\r?\n/)
                      .map((l) => l.trim())
                      .filter(Boolean)
                    onUpdateDraft((d) => {
                      d.defaultOptions = lines.length >= 2 ? lines : ['选项1', '选项2']
                    })
                  }}
                />
              </FormField>
            </TabsContent>

            {/* Sub-tab 2: 门槛与加权 */}
            <TabsContent
              value="eligibility"
              className="pt-4 space-y-3"
            >
              <div className="text-xs font-semibold text-foreground">观众参与门槛</div>

              <SettingRow
                variant="compact"
                title="仅限大航海成员参与"
                description="仅舰长、提督、总督的弹幕或礼物计入投票"
              >
                <Switch
                  checked={draft.requireGuard}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.requireGuard = v
                    })
                  }
                />
              </SettingRow>

              <SettingRow
                variant="compact"
                title="仅限拥有粉丝牌的观众"
                description="未持有粉丝牌的观众弹幕将被忽略"
              >
                <Switch
                  checked={draft.requireFansMedal}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.requireFansMedal = v
                    })
                  }
                />
              </SettingRow>

              <div className="grid gap-3 sm:grid-cols-2">
                <SettingRow
                  variant="compact"
                  title="需当前佩戴粉丝牌"
                  description="检查粉丝牌点亮/佩戴状态"
                >
                  <Switch
                    checked={draft.requireWearingFansMedal}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.requireWearingFansMedal = v
                      })
                    }
                  />
                </SettingRow>

                <FormField
                  label="最低粉丝牌等级"
                  description="0 表示不限等级"
                >
                  <NumberField
                    value={draft.minFansMedalLevel}
                    min={0}
                    max={60}
                    onValueChange={(v) =>
                      onUpdateDraft((d) => {
                        d.minFansMedalLevel = Math.max(0, v ?? 0)
                      })
                    }
                  />
                </FormField>
              </div>

              <Separator />

              <div className="text-xs font-semibold text-foreground">
                大航海票数加权（1 = 不加权）
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField label="舰长权重（票）">
                  <NumberField
                    value={draft.guardWeightJianzhang}
                    min={1}
                    max={100}
                    onValueChange={(v) =>
                      onUpdateDraft((d) => {
                        d.guardWeightJianzhang = Math.max(1, v ?? 1)
                      })
                    }
                  />
                </FormField>
                <FormField label="提督权重（票）">
                  <NumberField
                    value={draft.guardWeightTidu}
                    min={1}
                    max={100}
                    onValueChange={(v) =>
                      onUpdateDraft((d) => {
                        d.guardWeightTidu = Math.max(1, v ?? 1)
                      })
                    }
                  />
                </FormField>
                <FormField label="总督权重（票）">
                  <NumberField
                    value={draft.guardWeightZongdu}
                    min={1}
                    max={100}
                    onValueChange={(v) =>
                      onUpdateDraft((d) => {
                        d.guardWeightZongdu = Math.max(1, v ?? 1)
                      })
                    }
                  />
                </FormField>
              </div>

              <Separator />

              <div className="text-xs font-semibold text-foreground">礼物与醒目留言 (SC) 投票</div>

              <SettingRow
                variant="compact"
                title="开启礼物 / SC 投票"
                description="允许通过送礼或 SC 为选项加票或累加贡献"
              >
                <Switch
                  checked={draft.allowGiftVoting}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.allowGiftVoting = v
                    })
                  }
                />
              </SettingRow>

              {draft.allowGiftVoting ? (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField
                      label="最低触发金额（元）"
                      description="低于此金额的礼物不触发计票"
                    >
                      <NumberField
                        value={draft.minGiftPrice ?? 1}
                        min={0.1}
                        max={10000}
                        step={1}
                        onValueChange={(v) =>
                          onUpdateDraft((d) => {
                            d.minGiftPrice = v ?? 1
                          })
                        }
                      />
                    </FormField>

                    <FormField
                      label="每满多少元折算 1 票"
                      description="例如填 10 表示 ¥30 礼物折算 3 票（至少 1 票）"
                    >
                      <NumberField
                        value={draft.giftVoteStep}
                        min={0.1}
                        max={10000}
                        step={1}
                        onValueChange={(v) =>
                          onUpdateDraft((d) => {
                            d.giftVoteStep = Math.max(0.1, v ?? 1)
                          })
                        }
                      />
                    </FormField>
                  </div>

                  <FormField
                    label="计票与胜负排序口径"
                    description="「按贡献金额」模式下，进度条、领先提示与胜出均按累计金额统计"
                  >
                    <ToggleGroup
                      value={[String(draft.voteResultMode)]}
                      onValueChange={(vals) => {
                        const next = vals[0]
                        if (next !== undefined) {
                          onUpdateDraft((d) => {
                            d.voteResultMode = Number(next) as VoteResultMode
                          })
                        }
                      }}
                    >
                      <ToggleGroupItem
                        value={String(VoteResultMode.ByCount)}
                        variant="outline"
                        size="sm"
                      >
                        按票数统计
                      </ToggleGroupItem>
                      <ToggleGroupItem
                        value={String(VoteResultMode.ByContribution)}
                        variant="outline"
                        size="sm"
                      >
                        按贡献金额统计
                      </ToggleGroupItem>
                    </ToggleGroup>
                  </FormField>
                </div>
              ) : null}
            </TabsContent>

            {/* Sub-tab 3: OBS 外观 */}
            <TabsContent
              value="appearance"
              className="pt-4 space-y-3"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="默认卡片主题">
                  <Select
                    value={draft.theme}
                    onValueChange={(v) => {
                      if (v !== null) {
                        onUpdateDraft((d) => {
                          d.theme = String(v)
                        })
                      }
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="glass">毛玻璃 (Glass)</SelectItem>
                      <SelectItem value="duel">红蓝对决 (Duel)</SelectItem>
                      <SelectItem value="minimal">极简深色 (Minimal)</SelectItem>
                      <SelectItem value="light">浅色通透 (Light)</SelectItem>
                      <SelectItem value="transparent">透明无底 (Transparent)</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField label="默认停靠位置">
                  <Select
                    value={draft.displayPosition}
                    onValueChange={(v) => {
                      if (v !== null) {
                        onUpdateDraft((d) => {
                          d.displayPosition = String(v)
                        })
                      }
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="top-left">左上</SelectItem>
                      <SelectItem value="top-center">顶部居中</SelectItem>
                      <SelectItem value="top-right">右上</SelectItem>
                      <SelectItem value="center-left">左中</SelectItem>
                      <SelectItem value="center">正中</SelectItem>
                      <SelectItem value="center-right">右中</SelectItem>
                      <SelectItem value="bottom-left">左下</SelectItem>
                      <SelectItem value="bottom-center">底部居中</SelectItem>
                      <SelectItem value="bottom-right">右下</SelectItem>
                      <SelectItem value="fill">铺满容器</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>

              <FormField
                label="卡片字体"
                description="支持全站 Google Fonts 字体库"
              >
                <GoogleFontPicker
                  value={draft.fontFamily}
                  placeholder="默认系统字体"
                  onChange={(family) =>
                    onUpdateDraft((d) => {
                      d.fontFamily = family
                    })
                  }
                />
              </FormField>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField
                  label="字号缩放"
                  extra={`${Math.round(draft.fontScale * 100)}%`}
                >
                  <Slider
                    value={[Math.round(draft.fontScale * 100)]}
                    min={75}
                    max={150}
                    step={5}
                    onValueChange={(val) => {
                      const n = Array.isArray(val) ? (val[0] ?? 100) : val
                      onUpdateDraft((d) => {
                        d.fontScale = Number((n / 100).toFixed(2))
                      })
                    }}
                  />
                </FormField>

                <FormField
                  label="卡片圆角"
                  extra={draft.borderRadius === 0 ? '直角' : `${draft.borderRadius}px`}
                >
                  <Slider
                    value={[draft.borderRadius]}
                    min={0}
                    max={32}
                    step={2}
                    onValueChange={(val) => {
                      const n = Array.isArray(val) ? (val[0] ?? 20) : val
                      onUpdateDraft((d) => {
                        d.borderRadius = n
                        d.roundedCorners = n > 0
                      })
                    }}
                  />
                </FormField>

                <FormField
                  label="卡片背景不透明度"
                  extra={`${Math.round(draft.cardOpacity * 100)}%`}
                >
                  <Slider
                    value={[Math.round(draft.cardOpacity * 100)]}
                    min={15}
                    max={100}
                    step={2}
                    onValueChange={(val) => {
                      const n = Array.isArray(val) ? (val[0] ?? 88) : val
                      onUpdateDraft((d) => {
                        d.cardOpacity = Number((n / 100).toFixed(2))
                      })
                    }}
                  />
                </FormField>

                <FormField
                  label="毛玻璃模糊半径"
                  extra={`${draft.backdropBlur}px`}
                >
                  <Slider
                    value={[draft.backdropBlur]}
                    min={0}
                    max={40}
                    step={2}
                    onValueChange={(val) => {
                      const n = Array.isArray(val) ? (val[0] ?? 24) : val
                      onUpdateDraft((d) => {
                        d.backdropBlur = n
                      })
                    }}
                  />
                </FormField>
              </div>

              <Separator />

              <div className="flex-between">
                <span className="text-xs font-semibold text-foreground">
                  自定义配色（留空沿用主题默认）
                </span>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() =>
                    onUpdateDraft((d) => {
                      d.accentColor = ''
                      d.leadingColor = ''
                      d.duelLeftColor = ''
                      d.duelRightColor = ''
                    })
                  }
                >
                  <RotateCcw className="size-3" />
                  恢复默认配色
                </Button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="常规进度条主色">
                  <ColorPicker
                    value={draft.accentColor}
                    onChange={(hex) =>
                      onUpdateDraft((d) => {
                        d.accentColor = hex
                      })
                    }
                  />
                </FormField>
                <FormField label="领先 / 胜出高亮色">
                  <ColorPicker
                    value={draft.leadingColor}
                    onChange={(hex) =>
                      onUpdateDraft((d) => {
                        d.leadingColor = hex
                      })
                    }
                  />
                </FormField>
                <FormField label="对决左侧配色">
                  <ColorPicker
                    value={draft.duelLeftColor}
                    onChange={(hex) =>
                      onUpdateDraft((d) => {
                        d.duelLeftColor = hex
                      })
                    }
                  />
                </FormField>
                <FormField label="对决右侧配色">
                  <ColorPicker
                    value={draft.duelRightColor}
                    onChange={(hex) =>
                      onUpdateDraft((d) => {
                        d.duelRightColor = hex
                      })
                    }
                  />
                </FormField>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}
