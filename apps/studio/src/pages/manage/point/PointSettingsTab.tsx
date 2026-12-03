import { useSettingDraft } from '@vtsuru/api'
import { GiftPointType } from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DraftSaveBar,
  Empty,
  FormField,
  Input,
  NumberField,
  Popconfirm,
  Separator,
  SettingRow,
  SimpleTooltip,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from '@vtsuru/ui'
import { Info, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { AssistantTrigger } from '../../../assistant/AssistantHost'
import {
  createDefaultSettingPoint,
  saveAccountSetting,
  updateEnableFunctions,
} from '../../../auth/account'
import { useAccount } from '../../../auth/useAccount'
import { EventDataTypes, type SettingPoint } from './types'

function normalizeSettingPoint(raw?: Partial<SettingPoint> | null): SettingPoint {
  const base = createDefaultSettingPoint()
  return {
    ...base,
    ...raw,
    allowType: [...(raw?.allowType ?? base.allowType)],
    giftPercentMap: { ...(raw?.giftPercentMap ?? base.giftPercentMap) },
  }
}

export function PointSettingsTab() {
  const { account, isDemoMode, patchLocalSettings } = useAccount()

  const savedReceiveOrder = Boolean(account?.settings.sendEmail.receiveOrder)
  const [receiveOrderOverride, setReceiveOrderOverride] = useState<boolean | null>(null)
  const receiveOrderDraft = receiveOrderOverride ?? savedReceiveOrder

  const [isSavingExtra, setIsSavingExtra] = useState(false)
  const [isSavingPublicRanking, setIsSavingPublicRanking] = useState(false)

  const [giftSearch, setGiftSearch] = useState('')
  const [showAddGiftModal, setShowAddGiftModal] = useState(false)
  const [newGiftName, setNewGiftName] = useState('')
  const [newGiftPoint, setNewGiftPoint] = useState(1)
  const [newGiftError, setNewGiftError] = useState('')

  const {
    draft,
    isDirty: isPointDirty,
    isSaving: isSavingPoint,
    updateDraft,
    resetDraft: resetPointDraft,
    saveDraft: savePointDraft,
  } = useSettingDraft({
    source: account?.settings.point,
    normalize: normalizeSettingPoint,
    onSave: async (normalized) => {
      await saveAccountSetting('Point', normalized, isDemoMode)
      patchLocalSettings('point', normalized)
      return true
    },
  })

  const isEmailDirty = receiveOrderDraft !== savedReceiveOrder
  const isDirty = isPointDirty || isEmailDirty
  const isSaving = isSavingPoint || isSavingExtra

  const enabledFunctions = account?.settings.enableFunctions ?? []
  const isCheckInRankingPublic = enabledFunctions.includes('CheckInRanking')

  const handleSaveAll = async () => {
    setIsSavingExtra(true)
    try {
      if (isPointDirty) {
        const ok = await savePointDraft()
        if (!ok) return false
      }
      if (isEmailDirty && account) {
        const nextEmail = {
          ...account.settings.sendEmail,
          receiveOrder: receiveOrderDraft,
        }
        await saveAccountSetting('SendEmail', nextEmail, isDemoMode)
        patchLocalSettings('sendEmail', nextEmail)
        setReceiveOrderOverride(null)
      }
      toast.success('积分规则已保存')
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存设置失败')
      return false
    } finally {
      setIsSavingExtra(false)
    }
  }

  const handleResetAll = () => {
    resetPointDraft()
    setReceiveOrderOverride(null)
  }

  const toggleCheckInRankingPublic = async (enabled: boolean) => {
    if (isSavingPublicRanking) return
    setIsSavingPublicRanking(true)
    try {
      const next = enabled
        ? Array.from(new Set([...enabledFunctions, 'CheckInRanking']))
        : enabledFunctions.filter((item) => item !== 'CheckInRanking')
      await updateEnableFunctions(next, isDemoMode)
      patchLocalSettings('enableFunctions', next)
      toast.success(enabled ? '已开启公开签到排行榜' : '已关闭公开签到排行榜')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '切换失败')
    } finally {
      setIsSavingPublicRanking(false)
    }
  }

  const toggleAllowType = (type: EventDataTypes, checked: boolean) => {
    updateDraft((d) => {
      const set = new Set(d.allowType)
      if (checked) set.add(type)
      else set.delete(type)
      d.allowType = Array.from(set)
    })
  }

  const calcCheckInPoints = (day: number) => {
    const base = Number(draft.baseCheckInPoints ?? 0)
    if (!draft.enableConsecutiveBonus || day <= 1) return base
    const perDay = Number(draft.bonusPointsPerDay ?? 0)
    const cap = Number(draft.maxBonusPoints ?? 0)
    const bonus = Math.min(perDay * (day - 1), cap)
    return base + bonus
  }

  const customGiftEntries = useMemo(() => {
    const kw = giftSearch.trim().toLowerCase()
    const entries = Object.entries(draft.giftPercentMap ?? {})
    return kw ? entries.filter(([name]) => name.toLowerCase().includes(kw)) : entries
  }, [draft.giftPercentMap, giftSearch])

  const totalGiftCount = Object.keys(draft.giftPercentMap ?? {}).length

  const handleAddCustomGift = () => {
    const trimmed = newGiftName.trim()
    if (!trimmed) {
      setNewGiftError('请输入礼物名称')
      return
    }
    if (draft.giftPercentMap[trimmed] !== undefined) {
      setNewGiftError('此礼物名称已存在')
      return
    }
    if (!newGiftPoint || newGiftPoint <= 0) {
      setNewGiftError('积分必须大于 0')
      return
    }
    updateDraft((d) => {
      d.giftPercentMap[trimmed] = newGiftPoint
    })
    setNewGiftName('')
    setNewGiftPoint(1)
    setNewGiftError('')
    setShowAddGiftModal(false)
    toast.success(`已添加自定义礼物「${trimmed}」，请记得保存设置`)
  }

  const defaultCarryOverPercent = Math.round((draft.defaultCarryOverRate ?? 0.2) * 100)
  const nextSeasonDateInput = (() => {
    const ts = draft.nextResetAt
    if (!ts || ts <= 0) return ''
    const d = new Date(ts)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  })()

  return (
    <div className="space-y-4 pb-8">
      <Alert className="bg-muted/40 border-border/80">
        <AlertDescription className="text-muted-foreground">
          所有规则修改后统一点击「保存设置」生效；积分计算最多保留两位小数（四舍五入）。
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 p-3.5 pb-2">
          <CardTitle className="text-xs font-semibold">通用与兑换设置</CardTitle>
          <AssistantTrigger
            label="AI 配积分规则"
            docked
            entity={{ entityType: 'setting', entityId: 'point', entityLabel: '积分规则' }}
            prompt="请先读取我当前的积分规则（point），我想按下面的需求批量修改："
          />
        </CardHeader>
        <CardContent className="p-3.5 pt-1 space-y-2">
          <SettingRow
            title="新兑换邮件提醒"
            description="当有观众成功兑换积分礼物时发送邮件通知"
          >
            <Switch
              checked={receiveOrderDraft}
              onCheckedChange={(v) => setReceiveOrderOverride(Boolean(v))}
            />
          </SettingRow>
          <SettingRow
            title="礼物售罄自动下架"
            description="库存（含全部款式库存）归零后自动将礼物设为已下架"
          >
            <Switch
              checked={draft.shouldDiscontinueWhenSoldOut}
              onCheckedChange={(v) =>
                updateDraft((d) => {
                  d.shouldDiscontinueWhenSoldOut = Boolean(v)
                })
              }
            />
          </SettingRow>
          <SettingRow
            title="仅允许已认证用户签到"
            description="开启后观众需先完成 B 站账号认证，弹幕签到才会生效"
          >
            <Switch
              checked={draft.requireAuth}
              onCheckedChange={(v) =>
                updateDraft((d) => {
                  d.requireAuth = Boolean(v)
                })
              }
            />
          </SettingRow>
        </CardContent>
      </Card>

      <Card id="point-source-settings">
        <CardHeader className="p-3.5 pb-2 flex-row items-center justify-between flex-wrap gap-2 space-y-0">
          <CardTitle className="text-xs font-semibold">积分来源与转换倍率</CardTitle>
          <div className="flex items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <Checkbox
                checked={draft.allowType.includes(EventDataTypes.Guard)}
                onCheckedChange={(v) => toggleAllowType(EventDataTypes.Guard, Boolean(v))}
              />
              <span>上舰</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <Checkbox
                checked={draft.allowType.includes(EventDataTypes.SC)}
                onCheckedChange={(v) => toggleAllowType(EventDataTypes.SC, Boolean(v))}
              />
              <span>Superchat</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <Checkbox
                checked={draft.allowType.includes(EventDataTypes.Gift)}
                onCheckedChange={(v) => toggleAllowType(EventDataTypes.Gift, Boolean(v))}
              />
              <span>礼物</span>
            </label>
          </div>
        </CardHeader>

        <CardContent className="p-3.5 pt-2 space-y-4 text-xs">
          {draft.allowType.length === 0 && (
            <Empty
              description="当前未勾选任何付费事件来源，仅可通过签到、每日首互动或手动发放获取积分"
              className="py-4"
            />
          )}

          {draft.allowType.includes(EventDataTypes.Guard) && (
            <div className="space-y-2 rounded-lg border border-border/70 p-3 bg-muted/20">
              <span className="font-medium text-foreground block">上舰固定积分</span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="flex items-center gap-2 p-2 rounded-md border border-border/70 bg-background">
                  <span className="text-muted-foreground w-10 shrink-0">舰长</span>
                  <NumberField
                    min={0}
                    className="flex-1"
                    value={draft.jianzhangPoint}
                    onValueChange={(v) =>
                      updateDraft((d) => {
                        d.jianzhangPoint = v ?? 0
                      })
                    }
                  />
                </div>
                <div className="flex items-center gap-2 p-2 rounded-md border border-border/70 bg-background">
                  <span className="text-muted-foreground w-10 shrink-0">提督</span>
                  <NumberField
                    min={0}
                    className="flex-1"
                    value={draft.tiduPoint}
                    onValueChange={(v) =>
                      updateDraft((d) => {
                        d.tiduPoint = v ?? 0
                      })
                    }
                  />
                </div>
                <div className="flex items-center gap-2 p-2 rounded-md border border-border/70 bg-background">
                  <span className="text-muted-foreground w-10 shrink-0">总督</span>
                  <NumberField
                    min={0}
                    className="flex-1"
                    value={draft.zongduPoint}
                    onValueChange={(v) =>
                      updateDraft((d) => {
                        d.zongduPoint = v ?? 0
                      })
                    }
                  />
                </div>
              </div>
            </div>
          )}

          {draft.allowType.includes(EventDataTypes.SC) && (
            <SettingRow
              title="Superchat 转换倍率 (0 ~ 1)"
              description={`例：30 元 SC 可获得 ${Number((30 * (draft.scPointPercent ?? 0)).toFixed(2))} 积分`}
            >
              <NumberField
                min={0}
                max={1}
                step={0.01}
                className="w-28"
                value={draft.scPointPercent ?? 0}
                onValueChange={(v) =>
                  updateDraft((d) => {
                    d.scPointPercent = v ?? 0
                  })
                }
              />
            </SettingRow>
          )}

          {draft.allowType.includes(EventDataTypes.Gift) && (
            <div className="space-y-3 rounded-lg border border-border/70 p-3 bg-muted/20">
              <div className="flex-between flex-wrap gap-2">
                <span className="font-medium text-foreground">礼物积分策略</span>
                <ToggleGroup
                  value={[String(draft.giftAllowType)]}
                  onValueChange={(vals) => {
                    const v = vals[vals.length - 1]
                    if (v !== undefined) {
                      updateDraft((d) => {
                        d.giftAllowType = Number(v) as GiftPointType
                      })
                    }
                  }}
                >
                  <ToggleGroupItem value={String(GiftPointType.All)}>包含所有礼物</ToggleGroupItem>
                  <ToggleGroupItem value={String(GiftPointType.WhiteList)}>
                    仅自定义白名单
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>

              {draft.giftAllowType === GiftPointType.All && (
                <SettingRow
                  variant="compact"
                  title="默认礼物转换倍率 (0 ~ 1)"
                  description={`未命中下方自定义列表的付费礼物按此比例计算（10 元礼物得 ${Number((10 * (draft.giftPointPercent ?? 0)).toFixed(2))} 分）`}
                >
                  <NumberField
                    min={0}
                    max={1}
                    step={0.01}
                    className="w-28"
                    value={draft.giftPointPercent}
                    onValueChange={(v) =>
                      updateDraft((d) => {
                        d.giftPointPercent = v ?? 0
                      })
                    }
                  />
                </SettingRow>
              )}

              <Separator />

              <div className="space-y-2.5">
                <div className="flex-between flex-wrap gap-2">
                  <div className="flex items-center gap-1.5 font-medium text-foreground">
                    <span>自定义礼物固定积分</span>
                    {totalGiftCount > 0 && (
                      <Badge
                        variant="secondary"
                        size="xs"
                      >
                        {totalGiftCount}
                      </Badge>
                    )}
                    <SimpleTooltip content="此处填写的是收到该礼物时直接赠送的固定积分，而非比例">
                      <Info className="size-3.5 text-muted-foreground cursor-help" />
                    </SimpleTooltip>
                  </div>
                  <div className="flex items-center gap-2">
                    {totalGiftCount > 5 && (
                      <div className="relative w-44">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                        <Input
                          value={giftSearch}
                          onChange={(e) => setGiftSearch(e.target.value)}
                          placeholder="筛选礼物名称"
                          className="pl-8"
                        />
                      </div>
                    )}
                    <Button
                      variant="outline"
                      onClick={() => {
                        setNewGiftName('')
                        setNewGiftPoint(1)
                        setNewGiftError('')
                        setShowAddGiftModal(true)
                      }}
                    >
                      <Plus className="size-3.5" />
                      添加礼物
                    </Button>
                  </div>
                </div>

                {customGiftEntries.length === 0 ? (
                  <Empty
                    description={giftSearch ? '没有匹配的自定义礼物' : '暂无自定义礼物'}
                    className="py-5"
                  />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {customGiftEntries.map(([giftName, pointVal]) => (
                      <SettingRow
                        key={giftName}
                        title={giftName}
                        description={`固定 ${pointVal} 积分`}
                        className="bg-background"
                      >
                        <div className="flex items-center gap-1.5 shrink-0">
                          <NumberField
                            min={0}
                            className="w-24"
                            value={pointVal}
                            onValueChange={(v) =>
                              updateDraft((d) => {
                                d.giftPercentMap[giftName] = v ?? 0
                              })
                            }
                          />
                          <Popconfirm
                            title={`确定删除「${giftName}」的积分配置吗？`}
                            confirmText="删除"
                            destructive
                            onConfirm={() => {
                              updateDraft((d) => {
                                delete d.giftPercentMap[giftName]
                              })
                            }}
                          >
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              aria-label={`删除 ${giftName}`}
                              className="text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </Popconfirm>
                        </div>
                      </SettingRow>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-3.5 pb-2">
          <CardTitle className="text-xs font-semibold">弹幕签到配置</CardTitle>
        </CardHeader>
        <CardContent className="p-3.5 pt-1 space-y-2.5 text-xs">
          <SettingRow
            title="启用签到功能"
            description="观众在直播间发送指定关键词即可完成每日签到"
          >
            <Switch
              checked={draft.enableCheckIn}
              onCheckedChange={(v) =>
                updateDraft((d) => {
                  d.enableCheckIn = Boolean(v)
                })
              }
            />
          </SettingRow>

          {draft.enableCheckIn && (
            <div className="rounded-lg border border-border/70 p-3 bg-muted/20 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <FormField label="签到关键词">
                  <Input
                    value={draft.checkInKeyword}
                    placeholder="默认: 签到"
                    onChange={(e) =>
                      updateDraft((d) => {
                        d.checkInKeyword = e.target.value
                      })
                    }
                  />
                </FormField>
                <div className="flex items-center gap-4 flex-wrap pt-4 sm:pt-5">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <Checkbox
                      checked={draft.checkInOnlyOnStreaming}
                      onCheckedChange={(v) =>
                        updateDraft((d) => {
                          d.checkInOnlyOnStreaming = Boolean(v)
                        })
                      }
                    />
                    <span>仅开播时允许签到</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <Checkbox
                      checked={draft.allowSelfCheckIn}
                      onCheckedChange={(v) =>
                        updateDraft((d) => {
                          d.allowSelfCheckIn = Boolean(v)
                        })
                      }
                    />
                    <span>允许主播自己签到</span>
                  </label>
                </div>
              </div>

              <Separator />

              <SettingRow
                variant="none"
                title="签到奖励积分"
                description="开启后观众签到时自动发放积分"
              >
                <Switch
                  checked={draft.givePointsForCheckIn}
                  onCheckedChange={(v) =>
                    updateDraft((d) => {
                      d.givePointsForCheckIn = Boolean(v)
                    })
                  }
                />
              </SettingRow>

              {draft.givePointsForCheckIn && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <FormField label="基础积分">
                      <NumberField
                        min={0}
                        value={draft.baseCheckInPoints}
                        onValueChange={(v) =>
                          updateDraft((d) => {
                            d.baseCheckInPoints = v ?? 0
                          })
                        }
                      />
                    </FormField>
                    {draft.enableConsecutiveBonus && (
                      <>
                        <FormField label="每日递增">
                          <NumberField
                            min={0}
                            value={draft.bonusPointsPerDay}
                            onValueChange={(v) =>
                              updateDraft((d) => {
                                d.bonusPointsPerDay = v ?? 0
                              })
                            }
                          />
                        </FormField>
                        <FormField label="额外奖励封顶">
                          <NumberField
                            min={0}
                            value={draft.maxBonusPoints ?? 0}
                            onValueChange={(v) =>
                              updateDraft((d) => {
                                d.maxBonusPoints = v ?? 0
                              })
                            }
                          />
                        </FormField>
                      </>
                    )}
                  </div>

                  <div className="flex-between flex-wrap gap-2">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <Checkbox
                        checked={draft.enableConsecutiveBonus}
                        onCheckedChange={(v) =>
                          updateDraft((d) => {
                            d.enableConsecutiveBonus = Boolean(v)
                          })
                        }
                      />
                      <span>启用连续签到递增奖励</span>
                    </label>
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-mono">
                      <span>预览:</span>
                      <Badge
                        variant="outline"
                        size="xs"
                      >
                        D1 {calcCheckInPoints(1)}
                      </Badge>
                      <Badge
                        variant="outline"
                        size="xs"
                      >
                        D3 {calcCheckInPoints(3)}
                      </Badge>
                      <Badge
                        variant="outline"
                        size="xs"
                      >
                        D7 {calcCheckInPoints(7)}
                      </Badge>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <SettingRow
            title="公开签到排行榜"
            description="开启后观众可在展示页查看今日及连续签到排行榜"
          >
            <Switch
              checked={isCheckInRankingPublic}
              disabled={isSavingPublicRanking}
              onCheckedChange={(v) => void toggleCheckInRankingPublic(Boolean(v))}
            />
          </SettingRow>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-3.5 pb-2">
          <CardTitle className="text-xs font-semibold">赛季周期与积分结转</CardTitle>
        </CardHeader>
        <CardContent className="p-3.5 pt-1 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <FormField
            label="当前赛季名称"
            description="将在结算日志与提示中展示"
          >
            <Input
              value={draft.seasonName ?? ''}
              placeholder="例如: 2026 S1"
              maxLength={64}
              onChange={(e) =>
                updateDraft((d) => {
                  d.seasonName = e.target.value ? e.target.value : null
                })
              }
            />
          </FormField>

          <FormField
            label="默认结转比例 (%)"
            description="赛季结算时默认保留的积分百分比"
          >
            <NumberField
              min={0}
              max={100}
              value={defaultCarryOverPercent}
              onValueChange={(v) => {
                const clamped = Math.max(0, Math.min(100, Number(v ?? 0)))
                updateDraft((d) => {
                  d.defaultCarryOverRate = Number((clamped / 100).toFixed(4))
                })
              }}
            />
          </FormField>

          <FormField
            label="计划结算日期"
            description="可选，仅作计划提醒与展示"
          >
            <Input
              type="date"
              value={nextSeasonDateInput}
              onChange={(e) =>
                updateDraft((d) => {
                  d.nextResetAt = e.target.value
                    ? new Date(`${e.target.value}T00:00:00`).getTime()
                    : null
                })
              }
            />
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-3.5 pb-2 flex-row items-center justify-between space-y-0">
          <CardTitle className="text-xs font-semibold">每日首次互动奖励</CardTitle>
          <label className="flex items-center gap-1.5 cursor-pointer text-xs">
            <Checkbox
              checked={draft.dailyFirstOnlyOnStreaming}
              onCheckedChange={(v) =>
                updateDraft((d) => {
                  d.dailyFirstOnlyOnStreaming = Boolean(v)
                })
              }
            />
            <span>仅开播时生效</span>
          </label>
        </CardHeader>
        <CardContent className="p-3.5 pt-1 space-y-2.5 text-xs">
          <SettingRow
            title="每日首次弹幕奖励"
            description="每位观众每天首次发送弹幕给予固定积分"
          >
            <Switch
              checked={draft.enableDailyFirstDanmaku}
              onCheckedChange={(v) =>
                updateDraft((d) => {
                  d.enableDailyFirstDanmaku = Boolean(v)
                })
              }
            />
          </SettingRow>
          {draft.enableDailyFirstDanmaku && (
            <div className="pl-3 border-l-2 border-primary/30">
              <FormField
                label="首条弹幕奖励积分"
                className="max-w-xs"
              >
                <NumberField
                  min={0}
                  value={draft.dailyFirstDanmakuPoints}
                  onValueChange={(v) =>
                    updateDraft((d) => {
                      d.dailyFirstDanmakuPoints = v ?? 0
                    })
                  }
                />
              </FormField>
            </div>
          )}

          <SettingRow
            title="每日首次礼物奖励"
            description="每位观众每天首次送出礼物给予额外积分"
          >
            <Switch
              checked={draft.enableDailyFirstGift}
              onCheckedChange={(v) =>
                updateDraft((d) => {
                  d.enableDailyFirstGift = Boolean(v)
                })
              }
            />
          </SettingRow>
          {draft.enableDailyFirstGift && (
            <div className="pl-3 border-l-2 border-primary/30 space-y-2.5">
              <ToggleGroup
                value={[draft.useDailyFirstGiftPercent ? 'percent' : 'fixed']}
                onValueChange={(vals) => {
                  const v = vals[vals.length - 1]
                  if (v) {
                    updateDraft((d) => {
                      d.useDailyFirstGiftPercent = v === 'percent'
                    })
                  }
                }}
              >
                <ToggleGroupItem value="fixed">固定积分</ToggleGroupItem>
                <ToggleGroupItem value="percent">按礼物价值比例</ToggleGroupItem>
              </ToggleGroup>

              <FormField
                label={draft.useDailyFirstGiftPercent ? '首礼价值比例 (0 ~ 1)' : '首礼奖励积分'}
                className="max-w-xs"
              >
                {draft.useDailyFirstGiftPercent ? (
                  <NumberField
                    min={0}
                    max={1}
                    step={0.01}
                    value={draft.dailyFirstGiftPercent}
                    onValueChange={(v) =>
                      updateDraft((d) => {
                        d.dailyFirstGiftPercent = v ?? 0
                      })
                    }
                  />
                ) : (
                  <NumberField
                    min={0}
                    value={draft.dailyFirstGiftPoints}
                    onValueChange={(v) =>
                      updateDraft((d) => {
                        d.dailyFirstGiftPoints = v ?? 0
                      })
                    }
                  />
                )}
              </FormField>
            </div>
          )}
        </CardContent>
      </Card>

      <DraftSaveBar
        isDirty={isDirty}
        isSaving={isSaving}
        onSave={() => void handleSaveAll()}
        onReset={handleResetAll}
      />

      <Dialog
        open={showAddGiftModal}
        onOpenChange={setShowAddGiftModal}
      >
        <DialogContent className="sm:max-w-md p-4 space-y-3">
          <DialogHeader className="pb-2 border-b border-border/60">
            <DialogTitle className="text-sm font-semibold">添加自定义礼物</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <FormField
              label="礼物名称"
              required
              error={newGiftError || undefined}
            >
              <Input
                value={newGiftName}
                onChange={(e) => {
                  setNewGiftName(e.target.value)
                  setNewGiftError('')
                }}
                placeholder="请输入礼物名称（如：小花花）"
              />
            </FormField>
            <FormField
              label="给予积分"
              required
            >
              <NumberField
                min={1}
                value={newGiftPoint}
                onValueChange={(v) => setNewGiftPoint(v ?? 1)}
              />
            </FormField>
          </div>
          <DialogFooter className="pt-2 border-t border-border/60">
            <Button
              variant="outline"
              onClick={() => setShowAddGiftModal(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={!newGiftName.trim() || newGiftPoint <= 0}
              onClick={handleAddCustomGift}
            >
              添加
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
