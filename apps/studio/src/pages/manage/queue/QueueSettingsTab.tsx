import {
  KeywordMatchType,
  QueueGiftFilterType,
  QueueSortType,
  type SettingQueue,
} from '@vtsuru/api/generated'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  DraftSaveBar,
  FormField,
  Input,
  NumberField,
  SettingRow,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
} from '@vtsuru/ui'
import { useState } from 'react'

const SORT_OPTIONS: Array<{ label: string; value: QueueSortType }> = [
  { label: '按时间', value: QueueSortType.TimeFirst },
  { label: '按付费', value: QueueSortType.PaymentFist },
  { label: '按舰长', value: QueueSortType.GuardFirst },
  { label: '按粉丝牌', value: QueueSortType.FansMedalFirst },
]

function parseGiftNames(val: string): string[] {
  return val
    .split(/[,，\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function QueueSettingsTab({
  draft,
  isDirty,
  isSaving,
  canEdit,
  warnAutoClose,
  onWarnAutoCloseChange,
  onUpdateDraft,
  onSave,
  onReset,
}: {
  draft: SettingQueue
  isDirty: boolean
  isSaving: boolean
  canEdit: boolean
  warnAutoClose: boolean
  onWarnAutoCloseChange: (checked: boolean) => void
  onUpdateDraft: (recipe: (d: SettingQueue) => void) => void
  onSave: () => Promise<boolean> | void
  onReset: () => void
}) {
  const [giftNamesText, setGiftNamesText] = useState(() => (draft.giftNames ?? []).join(', '))
  const [prevGiftKey, setPrevGiftKey] = useState(() => JSON.stringify(draft.giftNames ?? []))

  const currentGiftKey = JSON.stringify(draft.giftNames ?? [])
  if (currentGiftKey !== prevGiftKey) {
    setPrevGiftKey(currentGiftKey)
    if (JSON.stringify(parseGiftNames(giftNamesText)) !== currentGiftKey) {
      setGiftNamesText((draft.giftNames ?? []).join(', '))
    }
  }

  const teamSizeValue = draft.teamSize ?? 1

  return (
    <div className="space-y-4">
      <DraftSaveBar
        isDirty={isDirty}
        isSaving={isSaving}
        onSave={onSave}
        onReset={onReset}
      />

      {/* 1. 组队开黑与场次流转 */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">组队开黑与场次流转</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <FormField
              label="每车 / 每队坑位数（1 为单人模式，2~20 为组队模式）"
              description="例如英雄联盟五排（主播+4名观众）可设为 4，支持一键整队上车与换人补位"
            >
              <div className="flex items-center gap-2">
                <NumberField
                  value={teamSizeValue}
                  min={1}
                  max={20}
                  disabled={!canEdit}
                  className="w-28 shrink-0"
                  onValueChange={(v) => {
                    if (v !== null) {
                      onUpdateDraft((d) => {
                        d.teamSize = Math.max(1, Math.min(20, Math.round(v)))
                      })
                    }
                  }}
                />
                <ToggleGroup
                  value={[1, 2, 3, 4, 5].includes(teamSizeValue) ? [String(teamSizeValue)] : []}
                  disabled={!canEdit}
                  onValueChange={(vals) => {
                    const next = vals[0]
                    if (next) {
                      onUpdateDraft((d) => {
                        d.teamSize = Number(next)
                      })
                    }
                  }}
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <ToggleGroupItem
                      key={n}
                      value={String(n)}
                      variant="outline"
                      size="sm"
                    >
                      {n}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
            </FormField>

            <FormField
              label="弹幕自助退队关键词（留空禁用）"
              description="等待中的观众发送该指令可自动撤回排队并退还积分"
            >
              <Input
                value={draft.leaveKeyword ?? ''}
                placeholder="例如：退队"
                disabled={!canEdit}
                onChange={(e) =>
                  onUpdateDraft((d) => {
                    d.leaveKeyword = e.target.value
                  })
                }
              />
            </FormField>

            <FormField
              label="单场直播每人最多上车次数（0 为不限）"
              description="仅统计本场直播中已完成或进行中的记录，取消不计入"
            >
              <NumberField
                value={draft.maxJoinPerLive ?? 0}
                min={0}
                max={50}
                disabled={!canEdit}
                onValueChange={(v) =>
                  onUpdateDraft((d) => {
                    d.maxJoinPerLive = Math.max(0, v ?? 0)
                  })
                }
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <SettingRow
              variant="card"
              title="本场直播内防重复上车"
              description="开启后，本场直播已完成过一次排队的观众不可再次加入，避免长期霸位"
            >
              <Switch
                checked={Boolean(draft.preventSameLiveRepeat)}
                disabled={!canEdit}
                onCheckedChange={(v) =>
                  onUpdateDraft((d) => {
                    d.preventSameLiveRepeat = v
                  })
                }
              />
            </SettingRow>
            <SettingRow
              variant="card"
              title="开播时自动清空上次遗留队列"
              description="检测到直播间开播时自动取消上一场未处理的排队记录"
            >
              <Switch
                checked={Boolean(draft.autoClearOnLiveStart)}
                disabled={!canEdit}
                onCheckedChange={(v) =>
                  onUpdateDraft((d) => {
                    d.autoClearOnLiveStart = v
                  })
                }
              />
            </SettingRow>
          </div>
        </CardContent>
      </Card>

      {/* 2. 加入规则与权限 */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">加入关键词、资格与默认排序</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <FormField label="弹幕触发关键词（留空禁用弹幕加入）">
              <Input
                value={draft.keyword ?? ''}
                placeholder="例如：排队"
                disabled={!canEdit}
                onChange={(e) =>
                  onUpdateDraft((d) => {
                    d.keyword = e.target.value
                  })
                }
              />
            </FormField>

            <FormField
              label="匹配方式"
              description="前缀匹配自动将关键词后的文本存为游戏 ID / 备注"
            >
              <ToggleGroup
                value={[String(draft.matchType)]}
                disabled={!canEdit}
                onValueChange={(vals) => {
                  const next = vals[0]
                  if (next !== undefined) {
                    onUpdateDraft((d) => {
                      d.matchType = Number(next) as KeywordMatchType
                    })
                  }
                }}
              >
                <ToggleGroupItem
                  value={String(KeywordMatchType.Full)}
                  variant="outline"
                  size="sm"
                >
                  完全匹配
                </ToggleGroupItem>
                <ToggleGroupItem
                  value={String(KeywordMatchType.Prefix)}
                  variant="outline"
                  size="sm"
                >
                  前缀匹配
                </ToggleGroupItem>
                <ToggleGroupItem
                  value={String(KeywordMatchType.Contains)}
                  variant="outline"
                  size="sm"
                >
                  包含
                </ToggleGroupItem>
                <ToggleGroupItem
                  value={String(KeywordMatchType.Regex)}
                  variant="outline"
                  size="sm"
                >
                  正则
                </ToggleGroupItem>
              </ToggleGroup>
            </FormField>

            <FormField label="最大队列长度 (0 为不限)">
              <NumberField
                value={draft.queueMaxSize ?? 0}
                min={0}
                max={1000}
                disabled={!canEdit}
                onValueChange={(v) =>
                  onUpdateDraft((d) => {
                    d.queueMaxSize = Math.max(0, v ?? 0)
                  })
                }
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <SettingRow
              variant="card"
              title="仅在直播时允许加入"
              description="未开播时拒绝新增排队请求"
            >
              <Switch
                checked={Boolean(draft.enableOnStreaming)}
                disabled={!canEdit}
                onCheckedChange={(v) =>
                  onUpdateDraft((d) => {
                    d.enableOnStreaming = v
                  })
                }
              />
            </SettingRow>
            <SettingRow
              variant="card"
              title="允许观众从公开排队页自助加入"
              description="开放个人主页 /@ID/queue 页面，支持观众登录 B 站网页排队与插队"
            >
              <Switch
                checked={Boolean(draft.allowFromWeb)}
                disabled={!canEdit}
                onCheckedChange={(v) =>
                  onUpdateDraft((d) => {
                    d.allowFromWeb = v
                  })
                }
              />
            </SettingRow>
          </div>

          <div className="rounded-lg border border-border/70 bg-muted/20 p-3 flex-between gap-3 flex-wrap text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-medium text-foreground">默认排序规则:</span>
              <ToggleGroup
                value={[String(draft.sortType)]}
                disabled={!canEdit}
                onValueChange={(vals) => {
                  const next = vals[0]
                  if (next !== undefined) {
                    onUpdateDraft((d) => {
                      d.sortType = Number(next) as QueueSortType
                    })
                  }
                }}
              >
                {SORT_OPTIONS.map((opt) => (
                  <ToggleGroupItem
                    key={opt.value}
                    value={String(opt.value)}
                    variant="outline"
                    size="sm"
                  >
                    {opt.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>

            <label className="flex items-center gap-1.5 cursor-pointer select-none">
              <Checkbox
                checked={Boolean(draft.isReverse)}
                disabled={!canEdit}
                onCheckedChange={(v) =>
                  onUpdateDraft((d) => {
                    d.isReverse = Boolean(v)
                  })
                }
              />
              <span>队列倒序展示</span>
            </label>
          </div>

          <SettingRow
            variant="card"
            title="允许所有用户通过弹幕加入"
            description="关闭后需佩戴主播粉丝牌，并可叠加最低等级或大航海要求"
          >
            <Switch
              checked={Boolean(draft.allowAllDanmaku)}
              disabled={!canEdit}
              onCheckedChange={(v) =>
                onUpdateDraft((d) => {
                  d.allowAllDanmaku = v
                })
              }
            />
          </SettingRow>

          {!draft.allowAllDanmaku ? (
            <div className="rounded-lg border border-border/70 bg-muted/20 p-3 space-y-3 text-xs">
              <div className="flex items-center gap-4 flex-wrap">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={Boolean(draft.needJianzhang)}
                    disabled={!canEdit}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.needJianzhang = Boolean(v)
                      })
                    }
                  />
                  <span>需要舰长</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={Boolean(draft.needTidu)}
                    disabled={!canEdit}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.needTidu = Boolean(v)
                      })
                    }
                  />
                  <span>需要提督</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={Boolean(draft.needZongdu)}
                    disabled={!canEdit}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.needZongdu = Boolean(v)
                      })
                    }
                  />
                  <span>需要总督</span>
                </label>
              </div>

              <FormField
                label="最低粉丝牌等级 (需佩戴粉丝牌)"
                className="max-w-xs"
              >
                <NumberField
                  value={draft.fanMedalMinLevel ?? 0}
                  min={0}
                  max={40}
                  disabled={!canEdit}
                  onValueChange={(v) =>
                    onUpdateDraft((d) => {
                      d.fanMedalMinLevel = Math.max(0, v ?? 0)
                    })
                  }
                />
              </FormField>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* 3. 礼物加入与付费叠加 */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">礼物排队与付费叠加规则</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <SettingRow
            variant="card"
            title="允许通过发送指定礼物加入队列"
            description="支持指定礼物名称、最低价值及赠送后自动/指令加入"
          >
            <Switch
              checked={Boolean(draft.allowGift)}
              disabled={!canEdit}
              onCheckedChange={(v) =>
                onUpdateDraft((d) => {
                  d.allowGift = v
                })
              }
            />
          </SettingRow>

          {draft.allowGift ? (
            <div className="rounded-lg border border-border/70 bg-muted/20 p-3 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <FormField label="最低礼物价值 (元)">
                  <NumberField
                    value={draft.minGiftPrice ?? 0}
                    min={0}
                    step={0.1}
                    disabled={!canEdit}
                    onValueChange={(v) =>
                      onUpdateDraft((d) => {
                        d.minGiftPrice = Math.max(0, v ?? 0)
                      })
                    }
                  />
                </FormField>

                <FormField label="指定礼物名称 (逗号分隔，留空不限)">
                  <Input
                    value={giftNamesText}
                    placeholder="例如：小心心, 小花花"
                    disabled={!canEdit}
                    onChange={(e) => {
                      const val = e.target.value
                      setGiftNamesText(val)
                      onUpdateDraft((d) => {
                        d.giftNames = parseGiftNames(val)
                      })
                    }}
                  />
                </FormField>
              </div>

              <FormField label="条件匹配关系">
                <ToggleGroup
                  value={[String(draft.giftFilterType)]}
                  disabled={!canEdit}
                  onValueChange={(vals) => {
                    const next = vals[0]
                    if (next !== undefined) {
                      onUpdateDraft((d) => {
                        d.giftFilterType = Number(next) as QueueGiftFilterType
                      })
                    }
                  }}
                >
                  <ToggleGroupItem
                    value={String(QueueGiftFilterType.Or)}
                    variant="outline"
                    size="sm"
                  >
                    满足名称或价值之一
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value={String(QueueGiftFilterType.And)}
                    variant="outline"
                    size="sm"
                  >
                    同时满足名称与价值
                  </ToggleGroupItem>
                </ToggleGroup>
              </FormField>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <SettingRow
                  variant="card"
                  title="送礼后直接自动入队"
                  description="关闭后用户送礼后还需发送排队关键词才会入队"
                >
                  <Switch
                    checked={Boolean(draft.sendGiftDirectJoin)}
                    disabled={!canEdit}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.sendGiftDirectJoin = v
                      })
                    }
                  />
                </SettingRow>
                <SettingRow
                  variant="card"
                  title="礼物排队忽略门槛限制"
                  description="无视粉丝牌、大航海限制（仍遵守冷却与队列上限）"
                >
                  <Switch
                    checked={Boolean(draft.sendGiftIgnoreLimit)}
                    disabled={!canEdit}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.sendGiftIgnoreLimit = v
                      })
                    }
                  />
                </SettingRow>
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <SettingRow
              variant="card"
              title="允许送礼累计队列付费金额"
              description="在队列中的观众继续送礼时自动累加金额，用于「按付费排序」"
            >
              <Switch
                checked={Boolean(draft.allowIncreasePaymentBySendGift)}
                disabled={!canEdit}
                onCheckedChange={(v) =>
                  onUpdateDraft((d) => {
                    d.allowIncreasePaymentBySendGift = v
                  })
                }
              />
            </SettingRow>
            {draft.allowIncreasePaymentBySendGift ? (
              <SettingRow
                variant="card"
                title="任意付费礼物均可累加金额"
                description="关闭时仅符合上述条件清单的礼物才计入累计金额"
              >
                <Switch
                  checked={Boolean(draft.allowIncreaseByAnyPayment)}
                  disabled={!canEdit}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.allowIncreaseByAnyPayment = v
                    })
                  }
                />
              </SettingRow>
            ) : null}
          </div>

          <div className="pt-2 border-t border-border/60 space-y-2.5">
            <SettingRow
              variant="card"
              title="允许通过醒目留言 (SC) 直接排队"
              description="发送达到金额门槛的 SC 自动加入队列，并提取 SC 正文作为备注 / 游戏 ID"
            >
              <Switch
                checked={Boolean(draft.allowSC)}
                disabled={!canEdit}
                onCheckedChange={(v) =>
                  onUpdateDraft((d) => {
                    d.allowSC = v
                  })
                }
              />
            </SettingRow>

            {draft.allowSC ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-lg border border-border/70 bg-muted/20 p-3 items-center">
                <FormField label="SC 最低金额 (元，0 为不限)">
                  <NumberField
                    value={draft.minSCPrice ?? 0}
                    min={0}
                    step={1}
                    disabled={!canEdit}
                    onValueChange={(v) =>
                      onUpdateDraft((d) => {
                        d.minSCPrice = Math.max(0, v ?? 0)
                      })
                    }
                  />
                </FormField>
                <SettingRow
                  variant="card"
                  title="SC 排队忽略粉丝牌与大航海门槛"
                >
                  <Switch
                    checked={Boolean(draft.scIgnoreLimit)}
                    disabled={!canEdit}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.scIgnoreLimit = v
                      })
                    }
                  />
                </SettingRow>
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* 4. 冷却时间 */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">冷却时间（秒）</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <SettingRow
            variant="card"
            title="启用排队冷却限制"
            description="同一观众在冷却窗口期内无法重复加入队列"
          >
            <Switch
              checked={Boolean(draft.enableCooldown)}
              disabled={!canEdit}
              onCheckedChange={(v) =>
                onUpdateDraft((d) => {
                  d.enableCooldown = v
                })
              }
            />
          </SettingRow>

          {draft.enableCooldown ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <FormField label="普通观众 (秒)">
                <NumberField
                  value={draft.cooldownSecond ?? 0}
                  min={0}
                  disabled={!canEdit}
                  onValueChange={(v) =>
                    onUpdateDraft((d) => {
                      d.cooldownSecond = Math.max(0, v ?? 0)
                    })
                  }
                />
              </FormField>
              <FormField label="舰长 (秒)">
                <NumberField
                  value={draft.jianzhangCooldownSecond ?? 0}
                  min={0}
                  disabled={!canEdit}
                  onValueChange={(v) =>
                    onUpdateDraft((d) => {
                      d.jianzhangCooldownSecond = Math.max(0, v ?? 0)
                    })
                  }
                />
              </FormField>
              <FormField label="提督 (秒)">
                <NumberField
                  value={draft.tiduCooldownSecond ?? 0}
                  min={0}
                  disabled={!canEdit}
                  onValueChange={(v) =>
                    onUpdateDraft((d) => {
                      d.tiduCooldownSecond = Math.max(0, v ?? 0)
                    })
                  }
                />
              </FormField>
              <FormField label="总督 (秒)">
                <NumberField
                  value={draft.zongduCooldownSecond ?? 0}
                  min={0}
                  disabled={!canEdit}
                  onValueChange={(v) =>
                    onUpdateDraft((d) => {
                      d.zongduCooldownSecond = Math.max(0, v ?? 0)
                    })
                  }
                />
              </FormField>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* 5. OBS 展示与积分联动 */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">OBS 展示与积分排队/插队</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <SettingRow
              variant="card"
              title="OBS 显示底部排队条件"
            >
              <Switch
                checked={Boolean(draft.showRequireInfo)}
                disabled={!canEdit}
                onCheckedChange={(v) =>
                  onUpdateDraft((d) => {
                    d.showRequireInfo = v
                  })
                }
              />
            </SettingRow>
            <SettingRow
              variant="card"
              title="显示付费/礼物金额"
            >
              <Switch
                checked={Boolean(draft.showPayment)}
                disabled={!canEdit}
                onCheckedChange={(v) =>
                  onUpdateDraft((d) => {
                    d.showPayment = v
                  })
                }
              />
            </SettingRow>
            <SettingRow
              variant="card"
              title="显示观众粉丝牌"
            >
              <Switch
                checked={Boolean(draft.showFanMadelInfo)}
                disabled={!canEdit}
                onCheckedChange={(v) =>
                  onUpdateDraft((d) => {
                    d.showFanMadelInfo = v
                  })
                }
              />
            </SettingRow>
            <SettingRow
              variant="card"
              title="OBS 显示观众备注 / 游戏 ID"
            >
              <Switch
                checked={Boolean(draft.showContent)}
                disabled={!canEdit}
                onCheckedChange={(v) =>
                  onUpdateDraft((d) => {
                    d.showContent = v
                  })
                }
              />
            </SettingRow>
            <SettingRow
              variant="card"
              title="OBS 队列为空时自动隐藏"
              description="无正在进行且无等待观众时自动隐身"
            >
              <Switch
                checked={Boolean(draft.hideWhenEmpty)}
                disabled={!canEdit}
                onCheckedChange={(v) =>
                  onUpdateDraft((d) => {
                    d.hideWhenEmpty = v
                  })
                }
              />
            </SettingRow>
          </div>

          <div className="pt-2 border-t border-border/60 space-y-2.5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <SettingRow
                variant="card"
                title="启用积分排队（弹幕与网页生效）"
                description="开启后观众排队将扣除指定积分"
              >
                <Switch
                  checked={Boolean(draft.enablePointJoin)}
                  disabled={!canEdit}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.enablePointJoin = v
                    })
                  }
                />
              </SettingRow>
              {draft.enablePointJoin ? (
                <SettingRow
                  variant="card"
                  title="积分排队忽略门槛与冷却"
                >
                  <Switch
                    checked={Boolean(draft.pointIgnoreLimit)}
                    disabled={!canEdit}
                    onCheckedChange={(v) =>
                      onUpdateDraft((d) => {
                        d.pointIgnoreLimit = v
                      })
                    }
                  />
                </SettingRow>
              ) : null}
            </div>

            {draft.enablePointJoin ? (
              <FormField
                label="每次排队消耗积分"
                className="max-w-xs"
              >
                <NumberField
                  value={draft.pointJoinCost ?? 0}
                  min={0}
                  disabled={!canEdit}
                  onValueChange={(v) =>
                    onUpdateDraft((d) => {
                      d.pointJoinCost = Math.max(0, v ?? 0)
                    })
                  }
                />
              </FormField>
            ) : null}

            <SettingRow
              variant="card"
              title="允许观众使用积分插队"
              description="观众在队列中发送插队关键词或在公开排队页点击插队即可提升顺位"
            >
              <Switch
                checked={Boolean(draft.allowPointPriority)}
                disabled={!canEdit}
                onCheckedChange={(v) =>
                  onUpdateDraft((d) => {
                    d.allowPointPriority = v
                  })
                }
              />
            </SettingRow>

            {draft.allowPointPriority ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <FormField label="弹幕插队触发关键词">
                  <Input
                    value={draft.pointPriorityKeyword ?? ''}
                    placeholder="例如：插队"
                    disabled={!canEdit}
                    onChange={(e) =>
                      onUpdateDraft((d) => {
                        d.pointPriorityKeyword = e.target.value
                      })
                    }
                  />
                </FormField>
                <FormField label="每次插队消耗积分">
                  <NumberField
                    value={draft.pointPriorityCost ?? 0}
                    min={0}
                    disabled={!canEdit}
                    onValueChange={(v) =>
                      onUpdateDraft((d) => {
                        d.pointPriorityCost = Math.max(0, v ?? 0)
                      })
                    }
                  />
                </FormField>
              </div>
            ) : null}
          </div>

          <div className="pt-2 border-t border-border/60">
            <SettingRow
              variant="compact"
              title="自动关闭排队失败提醒通知"
              description="仅保存在当前浏览器本地，3 秒后自动收起"
            >
              <Switch
                checked={warnAutoClose}
                onCheckedChange={onWarnAutoCloseChange}
              />
            </SettingRow>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
