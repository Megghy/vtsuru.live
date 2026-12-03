import { useNavigate } from '@tanstack/react-router'
import { unwrapOk } from '@vtsuru/api'
import {
  EventDataTypes,
  type FanAnniversaryItem,
  type FanCustomFieldItem,
  type FanDanmakuItem,
  type FanDetailResponse,
  type FanMemoryItem,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Checkbox,
  Empty,
  FormField,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SimpleTooltip,
  Textarea,
  toast,
} from '@vtsuru/ui'
import type { EChartsCoreOption } from 'echarts'
import {
  AlertTriangle,
  ArrowRightCircle,
  BarChart3,
  BookmarkPlus,
  CalendarHeart,
  Check,
  Coins,
  ExternalLink,
  Gift,
  GitMerge,
  Heart,
  History,
  Link2,
  ListTodo,
  Loader2,
  MessageSquare,
  Music,
  Pencil,
  Plus,
  Save,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { useAccountDemoMode } from '../../../../auth/useAccount'
import { EChartBox } from '../../../../components/EChartBox'
import {
  getApiFanProfileDanmakus,
  getApiFanProfileDetail,
  postApiFanProfileAiSummarize,
  postApiFanProfileFactResolve,
  postApiFanProfileMemoryDelete,
  postApiFanProfileMemoryToTodo,
  postApiFanProfileMemoryUpdate,
  postApiFanProfileMerge,
  postApiFanProfileSave,
  postApiFanProfileSongDelete,
  postApiFanProfileSongUpsert,
  postApiFanProfileTodoDelete,
  postApiFanProfileTodoToggle,
  postApiFanProfileTodoUpsert,
} from './api'
import { MonthDayPicker } from './FanDialogs'
import { FAN_RELATION_STAGES, formatDateTime, normalizeFanDetail } from './types'

/* ── Tab 1: 基础档案 ───────────────────────────────────────────────────── */

interface BasicFormState {
  relationStage: string
  nickname: string
  pronunciation: string
  manualBdayMonth: number | null
  manualBdayDay: number | null
  tags: string[]
  likes: string
  taboos: string
  note: string
  customFields: FanCustomFieldItem[]
  nameHistory: string[]
}

function createInitialBasicState(d: FanDetailResponse): BasicFormState {
  const hasManualBday = d.birthdaySource === 'manual' && d.birthdayMonth && d.birthdayDay
  return {
    relationStage: d.relationStage || '__none__',
    nickname: d.nickname ?? '',
    pronunciation: d.pronunciation ?? '',
    manualBdayMonth: hasManualBday ? (d.birthdayMonth ?? null) : null,
    manualBdayDay: hasManualBday ? (d.birthdayDay ?? null) : null,
    tags: [...(d.tags ?? [])],
    likes: d.likes ?? '',
    taboos: d.taboos ?? '',
    note: d.note ?? '',
    customFields: (d.customFields ?? []).map((f) => ({ ...f })),
    nameHistory: [...(d.nameHistory ?? [])],
  }
}

function serializeBasicState(s: BasicFormState): string {
  return JSON.stringify({
    ...s,
    nickname: s.nickname.trim(),
    pronunciation: s.pronunciation.trim(),
    likes: s.likes.trim(),
    taboos: s.taboos.trim(),
    note: s.note.trim(),
  })
}

export function FanBasicTab({
  detail,
  privacyMode,
  onTogglePrivacy,
  onRefreshed,
  onDirtyChange,
}: {
  detail: FanDetailResponse
  privacyMode: boolean
  onTogglePrivacy: () => void
  onRefreshed: (nextDetail: FanDetailResponse) => void
  onDirtyChange: (dirty: boolean) => void
}) {
  const isDemoMode = useAccountDemoMode()
  const [form, setForm] = useState<BasicFormState>(() => createInitialBasicState(detail))
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    serializeBasicState(createInitialBasicState(detail)),
  )
  const [newTag, setNewTag] = useState('')
  const [newFieldKey, setNewFieldKey] = useState('')
  const [newFieldVal, setNewFieldVal] = useState('')
  const [newOldName, setNewOldName] = useState('')
  const [mergeInput, setMergeInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [merging, setMerging] = useState(false)

  const updateForm = (updater: (prev: BasicFormState) => BasicFormState) => {
    setForm((prev) => {
      const next = updater(prev)
      onDirtyChange(serializeBasicState(next) !== savedSnapshot)
      return next
    })
  }

  const isDirty = serializeBasicState(form) !== savedSnapshot

  const [nowMs] = useState(() => Date.now())
  const knownDays = useMemo(() => {
    if (!detail.firstActiveAt) return null
    const ms = nowMs - new Date(detail.firstActiveAt).getTime()
    return ms >= 0 ? Math.max(1, Math.floor(ms / 86_400_000) + 1) : null
  }, [detail.firstActiveAt, nowMs])

  const adoptSelfProfileToEmpty = () => {
    const sp = detail.selfProfile
    if (!sp) return
    let changed = 0
    updateForm((prev) => {
      const next = { ...prev }
      if (!next.nickname.trim() && sp.preferredNickname) {
        next.nickname = sp.preferredNickname
        changed++
      }
      if (!next.pronunciation.trim() && sp.pronunciation) {
        next.pronunciation = sp.pronunciation
        changed++
      }
      if (!next.manualBdayMonth && sp.birthdayMonth && sp.birthdayDay) {
        next.manualBdayMonth = sp.birthdayMonth
        next.manualBdayDay = sp.birthdayDay
        changed++
      }
      if (!next.likes.trim() && sp.likes) {
        next.likes = sp.likes
        changed++
      }
      if (!next.taboos.trim() && sp.interactionPreference) {
        next.taboos = sp.interactionPreference
        changed++
      }
      return next
    })
    if (changed > 0) {
      toast.info(`已填充 ${changed} 项空白字段，点击「保存档案」即可固化`)
    } else {
      toast.info('当前对应手写项均已有内容，未覆盖')
    }
  }

  const addTag = () => {
    const val = newTag.trim()
    if (!val) return
    updateForm((prev) => {
      if (prev.tags.includes(val) || prev.tags.length >= 20) return prev
      return { ...prev, tags: [...prev.tags, val] }
    })
    setNewTag('')
  }

  const addCustomField = () => {
    const k = newFieldKey.trim()
    const v = newFieldVal.trim()
    if (!k || !v) {
      toast.warning('请填写字段名与内容')
      return
    }
    updateForm((prev) => {
      const idx = prev.customFields.findIndex((f) => f.key.toLowerCase() === k.toLowerCase())
      if (idx >= 0) {
        return {
          ...prev,
          customFields: prev.customFields.map((f, i) => (i === idx ? { key: f.key, value: v } : f)),
        }
      }
      if (prev.customFields.length >= 20) return prev
      return { ...prev, customFields: [...prev.customFields, { key: k, value: v }] }
    })
    setNewFieldKey('')
    setNewFieldVal('')
  }

  const addOldName = () => {
    const n = newOldName.trim()
    if (!n) return
    updateForm((prev) => {
      if (prev.nameHistory.includes(n) || prev.nameHistory.length >= 30) return prev
      return { ...prev, nameHistory: [...prev.nameHistory, n] }
    })
    setNewOldName('')
  }

  const handleSave = async () => {
    if (saving) return
    setSaving(true)
    try {
      const stageValue = form.relationStage === '__none__' ? '' : form.relationStage
      const hasBday = Boolean(form.manualBdayMonth && form.manualBdayDay)
      let nextDetail: FanDetailResponse
      if (isDemoMode) {
        nextDetail = normalizeFanDetail({
          ...detail,
          relationStage: stageValue,
          nickname: form.nickname.trim(),
          pronunciation: form.pronunciation.trim(),
          birthdayMonth: hasBday
            ? form.manualBdayMonth
            : (detail.selfProfile?.birthdayMonth ?? null),
          birthdayDay: hasBday ? form.manualBdayDay : (detail.selfProfile?.birthdayDay ?? null),
          birthdaySource: hasBday ? 'manual' : detail.selfProfile?.birthdayMonth ? 'self' : null,
          tags: form.tags,
          likes: form.likes.trim(),
          taboos: form.taboos.trim(),
          note: form.note.trim(),
          customFields: form.customFields,
          nameHistory: form.nameHistory,
        })
      } else {
        const res = await postApiFanProfileSave({
          ouId: detail.canonicalOUId,
          uId: detail.uId ?? undefined,
          latestKnownName: detail.latestKnownName || undefined,
          isStarred: detail.isStarred,
          relationStage: stageValue,
          nickname: form.nickname.trim(),
          pronunciation: form.pronunciation.trim(),
          birthdayMonth: hasBday ? form.manualBdayMonth : null,
          birthdayDay: hasBday ? form.manualBdayDay : null,
          tags: form.tags,
          likes: form.likes.trim(),
          taboos: form.taboos.trim(),
          note: form.note.trim(),
          customFields: form.customFields,
          nameHistory: form.nameHistory,
        })
        nextDetail = normalizeFanDetail(unwrapOk(res))
      }
      const snap = serializeBasicState(form)
      setSavedSnapshot(snap)
      onDirtyChange(false)
      onRefreshed(nextDetail)
      toast.success('粉丝档案已保存')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const handleMerge = async () => {
    const raw = mergeInput.trim()
    if (!raw || merging) return
    const isNumericUid = /^\d+$/.test(raw)
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw)
    if (!isNumericUid && !isUuid) {
      toast.warning('请输入要合并的 B 站纯数字 UID 或 OpenId (UUID)')
      return
    }
    setMerging(true)
    try {
      let nextDetail: FanDetailResponse
      if (isDemoMode) {
        nextDetail = normalizeFanDetail({
          ...detail,
          aliasOUIds: detail.aliasOUIds.includes(raw)
            ? detail.aliasOUIds
            : [...detail.aliasOUIds, raw],
        })
      } else {
        const res = await postApiFanProfileMerge({
          targetOUId: detail.canonicalOUId,
          sourceUId: isNumericUid ? Number(raw) : undefined,
          sourceOUId: isUuid ? raw : undefined,
        })
        nextDetail = normalizeFanDetail(unwrapOk(res))
      }
      setMergeInput('')
      onRefreshed(nextDetail)
      toast.success('账号档案已合并，历史弹幕与统计将自动聚合')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '合并失败')
    } finally {
      setMerging(false)
    }
  }

  return (
    <div className="space-y-4 p-4">
      <div className="grid grid-cols-3 gap-2">
        <div className="min-w-0 rounded-md border border-border bg-muted/30 px-2.5 py-2">
          <div className="text-[11px] text-muted-foreground">相识天数</div>
          <div className="mt-0.5 truncate text-xs font-semibold tabular-nums">
            {knownDays ? `${knownDays} 天` : '暂无互动记录'}
          </div>
        </div>
        <div className="min-w-0 rounded-md border border-border bg-muted/30 px-2.5 py-2">
          <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <span>距离生日</span>
            {detail.birthdaySource === 'self' ? (
              <Badge
                variant="outline"
                size="xs"
              >
                自填
              </Badge>
            ) : null}
          </div>
          <div className="mt-0.5 truncate text-xs font-semibold tabular-nums">
            {detail.daysUntilBirthday !== null && detail.daysUntilBirthday !== undefined
              ? detail.daysUntilBirthday === 0
                ? '今天生日'
                : `${detail.daysUntilBirthday} 天后`
              : '未设置'}
          </div>
        </div>
        <div className="min-w-0 rounded-md border border-border bg-muted/30 px-2.5 py-2">
          <div className="text-[11px] text-muted-foreground">大航海 / 签到</div>
          <div className="mt-0.5 truncate text-xs font-semibold tabular-nums">
            {detail.guard?.accompanyDays
              ? `陪伴 ${detail.guard.accompanyDays} 天`
              : detail.point?.totalCheckInDays
                ? `签到 ${detail.point.totalCheckInDays} 天`
                : '未上舰'}
          </div>
        </div>
      </div>

      {detail.selfProfile ? (
        <div className="space-y-2 rounded-lg border border-brand/30 bg-brand-soft/30 p-3">
          <div className="flex-between flex-wrap gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <UserCheck className="size-3.5 text-[var(--brand)]" />
              <span>粉丝本人递交的名片</span>
              <Badge
                variant="outline"
                size="xs"
              >
                {detail.selfProfile.showCardPublicly ? '允许公开名片' : '仅主播可见'}
              </Badge>
              {detail.selfProfile.birthdayMonth ? (
                <Badge
                  variant="outline"
                  size="xs"
                >
                  {detail.selfProfile.showBirthdayPublicly ? '生日公开' : '生日仅主播可见'}
                </Badge>
              ) : null}
            </div>
            <Button
              size="xs"
              variant="secondary"
              onClick={adoptSelfProfileToEmpty}
            >
              <Check className="size-3" />
              填入空白手写项
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
            {detail.selfProfile.preferredNickname || detail.selfProfile.pronunciation ? (
              <div>
                <span className="text-muted-foreground">希望称呼：</span>
                <span className="font-medium">{detail.selfProfile.preferredNickname || '-'}</span>
                {detail.selfProfile.pronunciation ? (
                  <span className="ml-1 text-muted-foreground">
                    ({detail.selfProfile.pronunciation})
                  </span>
                ) : null}
              </div>
            ) : null}
            {detail.selfProfile.birthdayMonth && detail.selfProfile.birthdayDay ? (
              <div>
                <span className="text-muted-foreground">自填生日：</span>
                <span className="font-medium tabular-nums">
                  {privacyMode
                    ? '••月••日'
                    : `${detail.selfProfile.birthdayMonth}月${detail.selfProfile.birthdayDay}日`}
                </span>
              </div>
            ) : null}
            {detail.selfProfile.likes ? (
              <div className="sm:col-span-2">
                <span className="text-muted-foreground">喜好话题：</span>
                <span>{privacyMode ? '已开启防露屏遮罩' : detail.selfProfile.likes}</span>
              </div>
            ) : null}
            {detail.selfProfile.interactionPreference ? (
              <div className="sm:col-span-2">
                <span className="text-muted-foreground">互动偏好：</span>
                <span>
                  {privacyMode ? '已开启防露屏遮罩' : detail.selfProfile.interactionPreference}
                </span>
              </div>
            ) : null}
            {detail.selfProfile.bio ? (
              <div className="wrap-anywhere rounded bg-background/60 px-2 py-1 text-muted-foreground sm:col-span-2">
                {privacyMode ? '已开启防露屏遮罩' : detail.selfProfile.bio}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <FormField label="关系阶段">
          <Select
            value={form.relationStage}
            onValueChange={(v) => {
              if (v) updateForm((prev) => ({ ...prev, relationStage: v }))
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="未分级" />
            </SelectTrigger>
            <SelectContent>
              {FAN_RELATION_STAGES.map((s) => (
                <SelectItem
                  key={s.value || 'none'}
                  value={s.value || '__none__'}
                >
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>

        <FormField
          label="专属称呼"
          description="弹幕流优先显示"
        >
          <Input
            value={form.nickname}
            onChange={(e) => updateForm((prev) => ({ ...prev, nickname: e.target.value }))}
            placeholder={
              detail.selfProfile?.preferredNickname
                ? `自填：${detail.selfProfile.preferredNickname}`
                : '如：小张 / 狗哥'
            }
          />
        </FormField>

        <FormField
          label="读音注音"
          description="生僻字或外文念法"
        >
          <Input
            value={form.pronunciation}
            onChange={(e) => updateForm((prev) => ({ ...prev, pronunciation: e.target.value }))}
            placeholder={
              detail.selfProfile?.pronunciation
                ? `自填：${detail.selfProfile.pronunciation}`
                : '如：读作 mì'
            }
          />
        </FormField>
      </div>

      <FormField
        label="手写生日覆盖（月 / 日，默认打码保护）"
        description={
          detail.selfProfile?.birthdayMonth && !form.manualBdayMonth
            ? '当前未手写覆盖，自动采用粉丝自填生日并计入日程提醒'
            : undefined
        }
      >
        {privacyMode ? (
          <div className="flex-between rounded-md border border-dashed border-border bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
            <span>已开启防露屏模式：{detail.birthdayMonth ? '••月••日' : '未设置'}</span>
            <Button
              size="xs"
              variant="ghost"
              onClick={onTogglePrivacy}
            >
              临时关闭防露屏
            </Button>
          </div>
        ) : (
          <MonthDayPicker
            month={form.manualBdayMonth}
            day={form.manualBdayDay}
            onChange={(m, d) =>
              updateForm((prev) => ({ ...prev, manualBdayMonth: m, manualBdayDay: d }))
            }
          />
        )}
      </FormField>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <FormField
          label="喜好 / 常聊话题"
          description="置顶在卡片头部方便找话题"
        >
          {privacyMode ? (
            <div className="rounded-md border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              {form.likes ? '已开启防露屏遮罩（••••••）' : '未设置'}
            </div>
          ) : (
            <Input
              value={form.likes}
              onChange={(e) => updateForm((prev) => ({ ...prev, likes: e.target.value }))}
              placeholder="如：喜欢J-POP、打麻将、猫派"
            />
          )}
        </FormField>

        <FormField
          label="忌讳 / 注意事项"
          description="在中控台醒目高亮防踩雷"
        >
          {privacyMode ? (
            <div className="rounded-md border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              {form.taboos ? '已开启防露屏遮罩（••••••）' : '未设置'}
            </div>
          ) : (
            <Input
              value={form.taboos}
              onChange={(e) => updateForm((prev) => ({ ...prev, taboos: e.target.value }))}
              placeholder="如：社恐别单点名 / 不开年龄玩笑"
            />
          )}
        </FormField>
      </div>

      <FormField label="自定义标签">
        <div className="space-y-2">
          <div className="flex gap-1.5">
            <Input
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              placeholder="输入标签回车添加（如：画师、老舰长、歌单党）"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addTag()
                }
              }}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={addTag}
            >
              <Plus className="size-3.5" />
              添加
            </Button>
          </div>
          {form.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {form.tags.map((tag) => (
                <Badge
                  key={tag}
                  variant="secondary"
                  className="gap-1 pr-1"
                >
                  {tag}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="size-4 hover:text-destructive"
                    aria-label={`移除标签 ${tag}`}
                    onClick={() =>
                      updateForm((prev) => ({
                        ...prev,
                        tags: prev.tags.filter((t) => t !== tag),
                      }))
                    }
                  >
                    <X className="size-3" />
                  </Button>
                </Badge>
              ))}
            </div>
          ) : null}
        </div>
      </FormField>

      <div className="space-y-2 rounded-md border border-border bg-muted/20 p-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Sparkles className="size-3.5 text-primary" />
          自定义扩展属性（{form.customFields.length}）
        </div>
        {!privacyMode && form.customFields.length > 0 ? (
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {form.customFields.map((field, idx) => (
              <div
                key={field.key}
                className="flex-between min-w-0 gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs"
              >
                <div className="min-w-0 truncate">
                  <span className="text-muted-foreground">{field.key}：</span>
                  <span className="font-medium text-foreground">{field.value}</span>
                </div>
                <SimpleTooltip content="删除该字段">
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    aria-label="删除字段"
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() =>
                      updateForm((prev) => ({
                        ...prev,
                        customFields: prev.customFields.filter((_, i) => i !== idx),
                      }))
                    }
                  >
                    <Trash2 className="size-3" />
                  </Button>
                </SimpleTooltip>
              </div>
            ))}
          </div>
        ) : privacyMode && form.customFields.length > 0 ? (
          <div className="text-xs text-muted-foreground">
            已开启防露屏遮罩（已隐藏 {form.customFields.length} 项扩展属性）
          </div>
        ) : null}
        {!privacyMode ? (
          <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[120px_1fr_auto]">
            <Input
              value={newFieldKey}
              onChange={(e) => setNewFieldKey(e.target.value)}
              placeholder="属性名（如：游戏ID）"
            />
            <Input
              value={newFieldVal}
              onChange={(e) => setNewFieldVal(e.target.value)}
              placeholder="属性值"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addCustomField()
                }
              }}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={addCustomField}
            >
              <Plus className="size-3.5" />
              添加
            </Button>
          </div>
        ) : null}
      </div>

      <FormField label="自由备注">
        {privacyMode ? (
          <div className="min-h-[72px] rounded-md border border-dashed border-border bg-muted/40 p-3 text-xs text-muted-foreground">
            {form.note ? '已开启防露屏遮罩，关闭防露屏后可查看与编辑备注' : '暂无备注'}
          </div>
        ) : (
          <Textarea
            value={form.note}
            onChange={(e) => updateForm((prev) => ({ ...prev, note: e.target.value }))}
            rows={4}
            placeholder="记录这位粉丝的背景、舰礼偏好、聊过的话题等（AI 与粉丝自填均不会覆盖此区）"
          />
        )}
        <div className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
          <ShieldCheck className="size-3 shrink-0 text-emerald-500" />
          <span>手写档案仅主播本人可见，绝不透出到公开主页或 OBS。</span>
        </div>
      </FormField>

      <div className="flex-between gap-2">
        {isDirty ? (
          <span className="text-[11px] text-amber-600 dark:text-amber-400">有未保存的资料修改</span>
        ) : (
          <span />
        )}
        <Button
          disabled={saving}
          onClick={() => void handleSave()}
        >
          {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
          保存档案
        </Button>
      </div>

      <Separator />

      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <History className="size-3.5 text-muted-foreground" />
          曾用名记录（防改名失忆）
        </div>
        {form.nameHistory.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {form.nameHistory.map((n) => (
              <Badge
                key={n}
                variant="outline"
                className="gap-1 pr-1"
              >
                {n}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="size-3.5 hover:text-destructive"
                  aria-label={`移除曾用名 ${n}`}
                  onClick={() =>
                    updateForm((prev) => ({
                      ...prev,
                      nameHistory: prev.nameHistory.filter((x) => x !== n),
                    }))
                  }
                >
                  <X className="size-2.5" />
                </Button>
              </Badge>
            ))}
          </div>
        ) : null}
        <div className="flex gap-1.5">
          <Input
            value={newOldName}
            onChange={(e) => setNewOldName(e.target.value)}
            placeholder="手动补充以前的昵称，回车添加（保存档案后生效）"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addOldName()
              }
            }}
          />
          <Button
            type="button"
            variant="outline"
            onClick={addOldName}
          >
            添加
          </Button>
        </div>
      </div>

      <Separator />

      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <GitMerge className="size-3.5 text-muted-foreground" />
          合号 / 关联小号与 OpenId
        </div>
        <p className="text-[11px] text-muted-foreground">
          将同一位粉丝的小号 UID 或不同采集通道的 OpenId 合并到当前档案，弹幕与统计将自动合并显示。
        </p>
        <div className="flex gap-1.5">
          <Input
            value={mergeInput}
            onChange={(e) => setMergeInput(e.target.value)}
            placeholder="输入待合并的 B 站 UID 或 OpenId (UUID)"
          />
          <Button
            variant="outline"
            disabled={merging || !mergeInput.trim()}
            onClick={() => void handleMerge()}
          >
            {merging ? <Loader2 className="size-3.5 animate-spin" /> : null}
            合并
          </Button>
        </div>
        {detail.aliasOUIds.length > 0 ? (
          <div className="flex flex-wrap gap-1 pt-1">
            {detail.aliasOUIds.map((alias) => (
              <Badge
                key={alias}
                variant="outline"
                className="gap-1 font-mono"
              >
                <Link2 className="size-3" />
                {alias.slice(0, 12)}…
              </Badge>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}

/* ── Tab 2: 待办、纪念日与手记 ─────────────────────────────────────────── */

export function FanTodosAndNotesTab({
  detail,
  onRefreshed,
  onChanged,
  onOpenBooklet,
}: {
  detail: FanDetailResponse
  onRefreshed: (nextDetail: FanDetailResponse) => void
  onChanged: () => void
  onOpenBooklet: () => void
}) {
  const isDemoMode = useAccountDemoMode()
  const [newTodoText, setNewTodoText] = useState('')
  const [newTodoDue, setNewTodoDue] = useState('')
  const [addingTodo, setAddingTodo] = useState(false)
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null)
  const [editingTodoText, setEditingTodoText] = useState('')
  const [editingTodoDue, setEditingTodoDue] = useState('')

  const [newAnnTitle, setNewAnnTitle] = useState('')
  const [newAnnDate, setNewAnnDate] = useState('')
  const [newAnnRepeat, setNewAnnRepeat] = useState(true)
  const [newAnnRemindDays, setNewAnnRemindDays] = useState(3)
  const [savingAnn, setSavingAnn] = useState(false)

  const [memoryKeyword, setMemoryKeyword] = useState('')
  const [editingMemId, setEditingMemId] = useState<string | null>(null)
  const [editingMemContent, setEditingMemContent] = useState('')

  const filteredMemories = useMemo(() => {
    const kw = memoryKeyword.trim().toLowerCase()
    if (!kw) return detail.memories
    return detail.memories.filter(
      (m) => m.content.toLowerCase().includes(kw) || (m.context ?? '').toLowerCase().includes(kw),
    )
  }, [detail.memories, memoryKeyword])

  const handleAddTodo = async () => {
    const content = newTodoText.trim()
    if (!content || addingTodo) return
    setAddingTodo(true)
    try {
      const created = isDemoMode
        ? {
            id: `todo-${Date.now()}`,
            content,
            dueDate: newTodoDue || null,
            done: false,
            createdAt: new Date().toISOString(),
          }
        : unwrapOk(
            await postApiFanProfileTodoUpsert({
              ouId: detail.canonicalOUId,
              uId: detail.uId ?? undefined,
              latestKnownName: detail.latestKnownName || undefined,
              content,
              dueDate: newTodoDue || null,
            }),
          )
      onRefreshed({ ...detail, todos: [created, ...detail.todos] })
      setNewTodoText('')
      setNewTodoDue('')
      onChanged()
      toast.success('已添加待办约定')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '添加失败')
    } finally {
      setAddingTodo(false)
    }
  }

  const handleToggleTodo = async (todoId: string, done: boolean) => {
    try {
      const updated = isDemoMode
        ? {
            ...detail.todos.find((t) => t.id === todoId)!,
            done,
            doneAt: done ? new Date().toISOString() : null,
          }
        : unwrapOk(await postApiFanProfileTodoToggle({ ouId: detail.canonicalOUId, todoId, done }))
      onRefreshed({
        ...detail,
        todos: detail.todos.map((t) => (t.id === todoId ? updated : t)),
      })
      onChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新失败')
    }
  }

  const saveEditTodo = async () => {
    if (!editingTodoId || !editingTodoText.trim()) return
    try {
      const updated = isDemoMode
        ? {
            ...detail.todos.find((t) => t.id === editingTodoId)!,
            content: editingTodoText.trim(),
            dueDate: editingTodoDue || null,
          }
        : unwrapOk(
            await postApiFanProfileTodoUpsert({
              ouId: detail.canonicalOUId,
              todoId: editingTodoId,
              content: editingTodoText.trim(),
              dueDate: editingTodoDue || null,
            }),
          )
      onRefreshed({
        ...detail,
        todos: detail.todos.map((t) => (t.id === editingTodoId ? updated : t)),
      })
      setEditingTodoId(null)
      onChanged()
      toast.success('待办已更新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新失败')
    }
  }

  const handleDeleteTodo = async (todoId: string) => {
    try {
      if (!isDemoMode) {
        unwrapOk(await postApiFanProfileTodoDelete({ ouId: detail.canonicalOUId, todoId }))
      }
      onRefreshed({ ...detail, todos: detail.todos.filter((t) => t.id !== todoId) })
      onChanged()
      toast.success('已删除待办')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败')
    }
  }

  const persistAnniversaries = async (nextList: FanAnniversaryItem[]) => {
    setSavingAnn(true)
    try {
      const nextDetail = isDemoMode
        ? { ...detail, anniversaries: nextList }
        : normalizeFanDetail(
            unwrapOk(
              await postApiFanProfileSave({
                ouId: detail.canonicalOUId,
                uId: detail.uId ?? undefined,
                anniversaries: nextList,
              }),
            ),
          )
      onRefreshed(nextDetail)
      onChanged()
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存纪念日失败')
      return false
    } finally {
      setSavingAnn(false)
    }
  }

  const handleAddAnniversary = async () => {
    const date = newAnnDate.trim()
    if (!date) {
      toast.warning('请选择纪念日日期')
      return
    }
    const next: FanAnniversaryItem[] = [
      ...detail.anniversaries.map((a) => ({ ...a, date: a.date.slice(0, 10) })),
      {
        id: `ann_${Date.now().toString(36)}`,
        title: newAnnTitle.trim() || '纪念日',
        date,
        repeatYearly: newAnnRepeat,
        remindDaysBefore: Math.max(0, Math.min(60, newAnnRemindDays || 3)),
      },
    ]
    if (await persistAnniversaries(next)) {
      setNewAnnTitle('')
      setNewAnnDate('')
      toast.success('已添加纪念日')
    }
  }

  const handleRemoveAnniversary = async (id: string) => {
    const next = detail.anniversaries
      .filter((a) => a.id !== id)
      .map((a) => ({ ...a, date: a.date.slice(0, 10) }))
    if (await persistAnniversaries(next)) {
      toast.success('已删除纪念日')
    }
  }

  const startEditMemory = (m: FanMemoryItem) => {
    setEditingMemId(m.id)
    setEditingMemContent(m.content)
  }

  const saveEditMemory = async () => {
    if (!editingMemId || !editingMemContent.trim()) return
    try {
      const updated = isDemoMode
        ? {
            ...detail.memories.find((m) => m.id === editingMemId)!,
            content: editingMemContent.trim(),
            updatedAt: new Date().toISOString(),
          }
        : unwrapOk(
            await postApiFanProfileMemoryUpdate({
              ouId: detail.canonicalOUId,
              memoryId: editingMemId,
              content: editingMemContent.trim(),
            }),
          )
      onRefreshed({
        ...detail,
        memories: detail.memories.map((m) => (m.id === editingMemId ? updated : m)),
      })
      setEditingMemId(null)
      toast.success('记录已更新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新失败')
    }
  }

  const handleConvertMemoryToTodo = async (memoryId: string) => {
    const mem = detail.memories.find((m) => m.id === memoryId)
    if (!mem) return
    try {
      const created = isDemoMode
        ? {
            id: `todo-${Date.now()}`,
            content: mem.content,
            done: false,
            createdAt: new Date().toISOString(),
          }
        : unwrapOk(await postApiFanProfileMemoryToTodo({ ouId: detail.canonicalOUId, memoryId }))
      onRefreshed({ ...detail, todos: [created, ...detail.todos] })
      onChanged()
      toast.success('已转为待办事项')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '转换失败')
    }
  }

  const handleDeleteMemory = async (memoryId: string) => {
    try {
      if (!isDemoMode) {
        unwrapOk(await postApiFanProfileMemoryDelete({ ouId: detail.canonicalOUId, memoryId }))
      }
      onRefreshed({ ...detail, memories: detail.memories.filter((m) => m.id !== memoryId) })
      onChanged()
      toast.success('已移除记录')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '移除失败')
    }
  }

  return (
    <div className="space-y-4 p-4">
      <div className="space-y-2.5 rounded-lg border border-border bg-card p-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <ListTodo className="size-3.5 text-primary" />
          约定与待办（未完 {detail.todos.filter((t) => !t.done).length} / 共 {detail.todos.length}）
        </div>

        <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[1fr_140px_auto]">
          <Input
            value={newTodoText}
            onChange={(e) => setNewTodoText(e.target.value)}
            placeholder="记录答应过的事（如：学唱《晴天》、寄舰长明信片）"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void handleAddTodo()
              }
            }}
          />
          <Input
            type="date"
            value={newTodoDue}
            onChange={(e) => setNewTodoDue(e.target.value)}
          />
          <Button
            variant="secondary"
            disabled={addingTodo || !newTodoText.trim()}
            onClick={() => void handleAddTodo()}
          >
            <Plus className="size-3.5" />
            添加待办
          </Button>
        </div>

        {detail.todos.length > 0 ? (
          <div className="space-y-1.5 pt-1">
            {detail.todos.map((todo) => (
              <div
                key={todo.id}
                className={`flex items-start gap-2 rounded-md border border-border px-2.5 py-2 text-xs ${
                  todo.done ? 'bg-muted/30 opacity-65' : 'bg-background'
                }`}
              >
                <Checkbox
                  className="mt-0.5"
                  checked={todo.done}
                  onCheckedChange={(v) => void handleToggleTodo(todo.id, Boolean(v))}
                />

                {editingTodoId === todo.id ? (
                  <div className="grid min-w-0 flex-1 grid-cols-1 items-center gap-1.5 sm:grid-cols-[1fr_132px_auto_auto]">
                    <Input
                      value={editingTodoText}
                      onChange={(e) => setEditingTodoText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void saveEditTodo()
                        }
                      }}
                    />
                    <Input
                      type="date"
                      value={editingTodoDue}
                      onChange={(e) => setEditingTodoDue(e.target.value)}
                    />
                    <Button
                      size="xs"
                      onClick={() => void saveEditTodo()}
                    >
                      <Check className="size-3" />
                      保存
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => setEditingTodoId(null)}
                    >
                      取消
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p
                        className={`wrap-anywhere ${
                          todo.done
                            ? 'text-muted-foreground line-through'
                            : 'font-medium text-foreground'
                        }`}
                      >
                        {todo.content}
                      </p>
                      <div className="flex items-center gap-2 text-[11px] tabular-nums text-muted-foreground">
                        {todo.dueDate ? <span>截止 {todo.dueDate.slice(0, 10)}</span> : null}
                        <span>创建于 {formatDateTime(todo.createdAt)}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <SimpleTooltip content="编辑待办">
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label="编辑待办"
                          className="text-muted-foreground hover:text-foreground"
                          onClick={() => {
                            setEditingTodoId(todo.id)
                            setEditingTodoText(todo.content)
                            setEditingTodoDue(todo.dueDate ? todo.dueDate.slice(0, 10) : '')
                          }}
                        >
                          <Pencil className="size-3" />
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content="删除待办">
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label="删除待办"
                          className="text-muted-foreground hover:text-destructive"
                          onClick={() => void handleDeleteTodo(todo.id)}
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </SimpleTooltip>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        ) : (
          <Empty description="暂无约定与待办，底部输入栏勾选「记待办」也可快速录入" />
        )}
      </div>

      <div className="space-y-2.5 rounded-lg border border-border bg-card p-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <CalendarHeart className="size-3.5 text-primary" />
          纪念日提醒（{detail.anniversaries.length}）
        </div>

        {detail.anniversaries.length > 0 ? (
          <div className="space-y-1.5">
            {detail.anniversaries.map((ann) => (
              <div
                key={ann.id}
                className="flex-between gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="truncate font-medium">{ann.title}</span>
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {ann.date.slice(0, 10)}
                  </span>
                  {ann.repeatYearly ? (
                    <Badge
                      variant="secondary"
                      size="xs"
                    >
                      每年 · 提前 {ann.remindDaysBefore ?? 3} 天提醒
                    </Badge>
                  ) : null}
                </div>
                <SimpleTooltip content="删除纪念日">
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="删除纪念日"
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                    disabled={savingAnn}
                    onClick={() => void handleRemoveAnniversary(ann.id)}
                  >
                    <Trash2 className="size-3" />
                  </Button>
                </SimpleTooltip>
              </div>
            ))}
          </div>
        ) : null}

        <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[1fr_132px_92px_auto_auto]">
          <Input
            value={newAnnTitle}
            onChange={(e) => setNewAnnTitle(e.target.value)}
            placeholder="名称（如：初见 / 16级灯牌）"
          />
          <Input
            type="date"
            value={newAnnDate}
            onChange={(e) => setNewAnnDate(e.target.value)}
          />
          <SimpleTooltip content="提前提醒天数">
            <div className="min-w-0">
              <NumberField
                value={newAnnRemindDays}
                min={0}
                max={60}
                showButtons={false}
                onValueChange={(v) => {
                  if (v !== null) setNewAnnRemindDays(v)
                }}
              />
            </div>
          </SimpleTooltip>
          <label className="inline-flex cursor-pointer items-center gap-1.5 px-1 text-[11px] text-muted-foreground">
            <Checkbox
              checked={newAnnRepeat}
              onCheckedChange={(v) => setNewAnnRepeat(Boolean(v))}
            />
            <span>每年</span>
          </label>
          <Button
            variant="secondary"
            disabled={savingAnn}
            onClick={() => void handleAddAnniversary()}
          >
            <Plus className="size-3.5" />
            添加
          </Button>
        </div>
      </div>

      <div className="space-y-2.5">
        <div className="flex-between flex-wrap gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <BookmarkPlus className="size-3.5 text-[var(--brand)]" />
            关系手记 / 名场面（{detail.memories.length}）
          </div>
          {detail.memories.length > 2 ? (
            <div className="relative w-44">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={memoryKeyword}
                onChange={(e) => setMemoryKeyword(e.target.value)}
                className="pl-8"
                placeholder="搜索记录..."
              />
            </div>
          ) : null}
        </div>

        {filteredMemories.length > 0 ? (
          <div className="space-y-1.5">
            {filteredMemories.map((m) => (
              <div
                key={m.id}
                className="flex items-start justify-between gap-2 rounded-md border border-border bg-card p-2.5"
              >
                {editingMemId === m.id ? (
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <Input
                      value={editingMemContent}
                      onChange={(e) => setEditingMemContent(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void saveEditMemory()
                        }
                      }}
                    />
                    <Button
                      size="xs"
                      onClick={() => void saveEditMemory()}
                    >
                      保存
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => setEditingMemId(null)}
                    >
                      取消
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="wrap-anywhere text-xs text-foreground">{m.content}</p>
                      <div className="text-[11px] tabular-nums text-muted-foreground">
                        {formatDateTime(m.createdAt)}
                        {m.context ? <span> · {m.context}</span> : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <SimpleTooltip content="转为待办事项">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label="转为待办事项"
                          className="text-muted-foreground hover:text-primary"
                          onClick={() => void handleConvertMemoryToTodo(m.id)}
                        >
                          <ArrowRightCircle className="size-3.5" />
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content="编辑记录">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label="编辑记录"
                          className="text-muted-foreground hover:text-foreground"
                          onClick={() => startEditMemory(m)}
                        >
                          <Pencil className="size-3" />
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content="删除记录">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label="删除记录"
                          className="text-muted-foreground hover:text-destructive"
                          onClick={() => void handleDeleteMemory(m.id)}
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </SimpleTooltip>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        ) : (
          <Empty description="暂无手记记录，可在下方常驻输入栏随手回车记录" />
        )}
      </div>

      {detail.milestones && detail.milestones.length > 0 ? (
        <>
          <Separator />
          <div className="space-y-2">
            <div className="flex-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Sparkles className="size-3.5 text-primary" />
                一起经历的事（{detail.milestones.length}）
              </div>
              <Button
                size="xs"
                variant="ghost"
                onClick={onOpenBooklet}
              >
                生成纪念手册 →
              </Button>
            </div>
            <div className="space-y-2 border-l-2 border-primary/30 pl-3">
              {detail.milestones.map((ms) => (
                <div
                  key={ms.key}
                  className="relative text-xs"
                >
                  <span className="absolute top-1.5 -left-[17px] size-2 rounded-full bg-primary" />
                  <div className="flex-between gap-2">
                    <span className="font-medium text-foreground">{ms.title}</span>
                    <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                      {ms.date.slice(0, 10)}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">{ms.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}

/* ── Tab 3: 关联曲目与 AI 画像 ─────────────────────────────────────────── */

const SCENE_TAGS = ['常点', '代表曲', '学唱中', '进场']

export function FanSongsAndAiTab({
  detail,
  onRefreshed,
  onChanged,
}: {
  detail: FanDetailResponse
  onRefreshed: (nextDetail: FanDetailResponse) => void
  onChanged: () => void
}) {
  const isDemoMode = useAccountDemoMode()
  const [newSongName, setNewSongName] = useState('')
  const [newSongArtist, setNewSongArtist] = useState('')
  const [newSongScene, setNewSongScene] = useState('常点')
  const [addingSong, setAddingSong] = useState(false)
  const [summarizing, setSummarizing] = useState(false)

  const frequentRequestedSongs = useMemo(() => {
    const counts = new Map<string, number>()
    for (const s of detail.recentSongRequests) {
      const name = s.songName?.trim()
      if (!name) continue
      counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    const boundNames = new Set(detail.exclusiveSongs.map((s) => s.songName.toLowerCase()))
    return [...counts.entries()]
      .filter(([name]) => !boundNames.has(name.toLowerCase()))
      .toSorted((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([songName, count]) => ({ songName, count }))
  }, [detail.exclusiveSongs, detail.recentSongRequests])

  const handleAddSong = async (songNameOverride?: string) => {
    const name = (songNameOverride ?? newSongName).trim()
    if (!name || addingSong) return
    setAddingSong(true)
    try {
      const created = isDemoMode
        ? {
            id: `song-${Date.now()}`,
            songName: name,
            artist: songNameOverride ? null : newSongArtist.trim() || null,
            sceneTag: newSongScene,
            createdAt: new Date().toISOString(),
          }
        : unwrapOk(
            await postApiFanProfileSongUpsert({
              ouId: detail.canonicalOUId,
              uId: detail.uId ?? undefined,
              latestKnownName: detail.latestKnownName || undefined,
              songName: name,
              artist: songNameOverride ? undefined : newSongArtist.trim() || undefined,
              sceneTag: newSongScene,
            }),
          )
      const exists = detail.exclusiveSongs.some((s) => s.id === created.id)
      const nextSongs = exists
        ? detail.exclusiveSongs.map((s) => (s.id === created.id ? created : s))
        : [created, ...detail.exclusiveSongs]
      onRefreshed({ ...detail, exclusiveSongs: nextSongs })
      if (!songNameOverride) {
        setNewSongName('')
        setNewSongArtist('')
      }
      onChanged()
      toast.success('已关联曲目')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '关联失败')
    } finally {
      setAddingSong(false)
    }
  }

  const handleDeleteSong = async (songId: string) => {
    try {
      if (!isDemoMode) {
        unwrapOk(await postApiFanProfileSongDelete({ ouId: detail.canonicalOUId, songId }))
      }
      onRefreshed({
        ...detail,
        exclusiveSongs: detail.exclusiveSongs.filter((s) => s.id !== songId),
      })
      onChanged()
      toast.success('已移除关联曲目')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '移除失败')
    }
  }

  const handleSummarize = async () => {
    if (summarizing) return
    setSummarizing(true)
    try {
      const nextDetail = isDemoMode
        ? {
            ...detail,
            aiSummary:
              detail.aiSummary ||
              '稳定支持的忠实观众，善于在歌回中互动点歌，建议开播后主动问候并留意其喜欢的日系曲目。',
            aiStyle: detail.aiStyle || '温和长陪型',
            aiPersonaTags:
              detail.aiPersonaTags.length > 0 ? detail.aiPersonaTags : ['歌回常客', '高活跃'],
            aiUpdatedAt: new Date().toISOString(),
          }
        : normalizeFanDetail(
            unwrapOk(
              await postApiFanProfileAiSummarize({
                ouId: detail.canonicalOUId,
                uId: detail.uId ?? undefined,
                latestKnownName: detail.latestKnownName || undefined,
              }),
            ),
          )
      onRefreshed(nextDetail)
      toast.success('AI 粉丝画像已刷新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'AI 画像生成失败')
    } finally {
      setSummarizing(false)
    }
  }

  const handleResolveFact = async (factId: string, accept: boolean) => {
    try {
      let nextDetail: FanDetailResponse
      if (isDemoMode) {
        nextDetail = {
          ...detail,
          pendingFacts: detail.pendingFacts.filter((f) => f.id !== factId),
        }
      } else {
        unwrapOk(
          await postApiFanProfileFactResolve({
            ouId: detail.canonicalOUId,
            factId,
            accept,
          }),
        )
        nextDetail = normalizeFanDetail(
          unwrapOk(await getApiFanProfileDetail({ ouid: detail.canonicalOUId })),
        )
      }
      onRefreshed(nextDetail)
      onChanged()
      toast.success(accept ? '已采纳并写入档案' : '已忽略该条情报')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败')
    }
  }

  return (
    <div className="space-y-4 p-4">
      <div className="space-y-3 rounded-lg border border-border bg-card p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <Music className="size-3.5 text-primary" />
          专属关联曲目（{detail.exclusiveSongs.length}）
        </div>

        <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[1fr_110px_100px_auto]">
          <Input
            value={newSongName}
            onChange={(e) => setNewSongName(e.target.value)}
            placeholder="歌曲名称（如：下一个天亮）"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void handleAddSong()
              }
            }}
          />
          <Input
            value={newSongArtist}
            onChange={(e) => setNewSongArtist(e.target.value)}
            placeholder="歌手（选填）"
          />
          <Select
            value={newSongScene}
            onValueChange={(v) => {
              if (v) setNewSongScene(v)
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SCENE_TAGS.map((t) => (
                <SelectItem
                  key={t}
                  value={t}
                >
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="secondary"
            disabled={addingSong || !newSongName.trim()}
            onClick={() => void handleAddSong()}
          >
            <Plus className="size-3.5" />
            关联
          </Button>
        </div>

        {frequentRequestedSongs.length > 0 ? (
          <div className="space-y-1">
            <div className="text-[11px] text-muted-foreground">
              近期点过的歌（点击一键加入关联曲目）：
            </div>
            <div className="flex flex-wrap gap-1.5">
              {frequentRequestedSongs.map((item) => (
                <Button
                  key={item.songName}
                  size="xs"
                  variant="outline"
                  onClick={() => void handleAddSong(item.songName)}
                >
                  <Plus className="size-3 text-muted-foreground" />
                  {item.songName}
                  {item.count > 1 ? (
                    <span className="ml-1 text-[10px] tabular-nums text-muted-foreground">
                      ×{item.count}
                    </span>
                  ) : null}
                </Button>
              ))}
            </div>
          </div>
        ) : null}

        {detail.exclusiveSongs.length > 0 ? (
          <div className="space-y-1.5">
            {detail.exclusiveSongs.map((song) => (
              <div
                key={song.id}
                className="flex-between gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <Badge
                    variant="secondary"
                    size="xs"
                  >
                    {song.sceneTag}
                  </Badge>
                  <span className="truncate font-medium">{song.songName}</span>
                  {song.artist ? (
                    <span className="truncate text-[11px] text-muted-foreground">
                      {song.artist}
                    </span>
                  ) : null}
                </div>
                <SimpleTooltip content="移除关联">
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="移除关联曲目"
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => void handleDeleteSong(song.id)}
                  >
                    <Trash2 className="size-3" />
                  </Button>
                </SimpleTooltip>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-card p-3.5">
        <div className="flex-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Sparkles className="size-4 text-[var(--brand)]" />
            AI 粉丝画像归纳
          </div>
          <div className="flex items-center gap-2">
            {detail.aiUpdatedAt ? (
              <span className="text-[11px] tabular-nums text-muted-foreground">
                更新于 {formatDateTime(detail.aiUpdatedAt)}
              </span>
            ) : null}
            <Button
              size="xs"
              variant="secondary"
              disabled={summarizing}
              onClick={() => void handleSummarize()}
            >
              {summarizing ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Sparkles className="size-3 text-[var(--brand)]" />
              )}
              {detail.aiSummary ? '刷新画像' : '生成画像'}
            </Button>
          </div>
        </div>

        {detail.aiSummary ? (
          <>
            <p className="wrap-anywhere text-xs leading-relaxed text-foreground">
              {detail.aiSummary}
            </p>
            {detail.aiStyle ? (
              <div className="text-[11px] text-muted-foreground">
                互动风格：<span className="font-medium text-foreground">{detail.aiStyle}</span>
              </div>
            ) : null}
            {detail.aiPersonaTags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {detail.aiPersonaTags.map((t) => (
                  <Badge
                    key={t}
                    variant="secondary"
                  >
                    {t}
                  </Badge>
                ))}
              </div>
            ) : null}
            {detail.aiSharedMemes.length > 0 ? (
              <div className="space-y-1 border-t border-border pt-1">
                <div className="text-[11px] font-medium text-muted-foreground">
                  共同梗 / 常聊话题
                </div>
                <ul className="list-disc space-y-1 pl-4 text-xs text-foreground">
                  {detail.aiSharedMemes.map((meme) => (
                    <li key={meme}>{meme}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        ) : (
          <Empty description="点击右上角「生成画像」即可基于本直播间弹幕与自填名片自动归纳印象与共同话题" />
        )}
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <AlertTriangle className="size-3.5 text-amber-500" />
          待确认 AI 候选情报（{detail.pendingFacts.length}）
        </div>
        <p className="text-[11px] text-muted-foreground">
          AI 从弹幕/SC
          中提取出的可核实线索（生日、读音、喜好、约定待办、雷区），点击「采纳」后正式入档。
        </p>

        {detail.pendingFacts.length > 0 ? (
          <div className="space-y-2">
            {detail.pendingFacts.map((fact) => (
              <div
                key={fact.id}
                className="space-y-1.5 rounded-md border border-border bg-card p-3"
              >
                <div className="flex-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className="shrink-0"
                    >
                      {fact.label || fact.kind}
                    </Badge>
                    <span className="truncate text-xs font-medium text-foreground">
                      {fact.value}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => void handleResolveFact(fact.id, true)}
                    >
                      <Check className="size-3" />
                      采纳
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      className="text-muted-foreground"
                      onClick={() => void handleResolveFact(fact.id, false)}
                    >
                      忽略
                    </Button>
                  </div>
                </div>
                {fact.evidence ? (
                  <p className="wrap-anywhere rounded bg-muted/50 px-2 py-1 text-[11px] text-muted-foreground">
                    原话：「{fact.evidence}」
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <Empty description="暂无待审核的新情报" />
        )}
      </div>
    </div>
  )
}

/* ── Tab 4: 互动记录与趋势图表 ─────────────────────────────────────────── */

function eventTypeLabel(t: EventDataTypes): string {
  switch (t) {
    case EventDataTypes.Guard:
      return '上舰'
    case EventDataTypes.SC:
      return 'SC'
    case EventDataTypes.Gift:
      return '礼物'
    case EventDataTypes.Message:
      return '弹幕'
    case EventDataTypes.Enter:
      return '进场'
    case EventDataTypes.Follow:
      return '关注'
    case EventDataTypes.Like:
      return '点赞'
    default:
      return '互动'
  }
}

export function FanRecordsTab({
  detail,
  formatPrice,
}: {
  detail: FanDetailResponse
  formatPrice: (price: number) => string
}) {
  const navigate = useNavigate()
  const isDemoMode = useAccountDemoMode()
  const [dmFilterType, setDmFilterType] = useState<string>('all')
  const [dmList, setDmList] = useState<FanDanmakuItem[]>(() => [...(detail.recentDanmakus ?? [])])
  const [dmLoading, setDmLoading] = useState(false)
  const [dmHasMore, setDmHasMore] = useState(() => (detail.recentDanmakus?.length ?? 0) >= 60)

  const recentLivesChrono = useMemo(
    () => (detail.recentLives ?? []).slice(0, 12).toReversed(),
    [detail.recentLives],
  )

  const chartOption = useMemo<EChartsCoreOption | null>(() => {
    if (recentLivesChrono.length === 0) return null
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
      },
      grid: { left: 28, right: 12, top: 18, bottom: 26 },
      xAxis: {
        type: 'category',
        data: recentLivesChrono.map((l) => (l.startDate ? l.startDate.slice(5, 10) : '-')),
        axisLabel: { fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { fontSize: 10 },
        splitLine: { lineStyle: { opacity: 0.15 } },
      },
      series: [
        {
          name: '互动次数',
          type: 'bar',
          barMaxWidth: 26,
          itemStyle: { color: '#23ade5', borderRadius: [4, 4, 0, 0] },
          data: recentLivesChrono.map((l) => ({
            value: l.interactCount || l.danmakuCount || 0,
            liveId: l.liveId,
          })),
        },
      ],
    }
  }, [recentLivesChrono])

  const loadDanmakus = async (reset: boolean, nextType: string) => {
    if (dmLoading) return
    setDmLoading(true)
    try {
      const offset = reset ? 0 : dmList.length
      if (isDemoMode) {
        const typeNum = nextType === 'all' ? null : Number(nextType)
        const base = detail.recentDanmakus ?? []
        const filtered =
          typeNum === null ? base : base.filter((item) => item.type === (typeNum as EventDataTypes))
        setDmList(filtered)
        setDmHasMore(false)
      } else {
        const typeParam = nextType === 'all' ? undefined : (Number(nextType) as EventDataTypes)
        const res = await getApiFanProfileDanmakus({
          ouid: detail.canonicalOUId,
          type: typeParam,
          limit: 60,
          offset,
        })
        const data = unwrapOk(res) ?? []
        setDmList((prev) => (reset ? data : [...prev, ...data]))
        setDmHasMore(data.length >= 60)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载互动明细失败')
    } finally {
      setDmLoading(false)
    }
  }

  useEffect(() => {
    // Sync only when filter changes after mount is handled in onValueChange
  }, [])

  const handleFilterChange = (val: string | null) => {
    if (!val) return
    setDmFilterType(val)
    void loadDanmakus(true, val)
  }

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Coins className="size-3.5 text-amber-500" />
          {detail.point ? (
            <span>
              当前积分{' '}
              <strong className="tabular-nums text-foreground">
                {Math.round(detail.point.point)}
              </strong>{' '}
              · 累计签到{' '}
              <strong className="tabular-nums text-foreground">
                {detail.point.totalCheckInDays}
              </strong>{' '}
              天
            </span>
          ) : (
            <span>暂无积分签到记录</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            size="xs"
            variant="outline"
            onClick={() => void navigate({ to: '/manage/point' })}
          >
            积分与订单管理
          </Button>
          {detail.uId ? (
            <Button
              size="xs"
              variant="outline"
              onClick={() =>
                window.open(
                  `https://space.bilibili.com/${detail.uId}`,
                  '_blank',
                  'noopener,noreferrer',
                )
              }
            >
              <ExternalLink className="size-3" />
              B 站空间
            </Button>
          ) : null}
        </div>
      </div>

      {chartOption ? (
        <div className="space-y-2 rounded-lg border border-border bg-card p-3">
          <div className="flex-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <BarChart3 className="size-3.5 text-primary" />近 {recentLivesChrono.length}{' '}
              场互动趋势
            </div>
            <span className="text-[11px] tabular-nums text-muted-foreground">
              累计参与 {detail.liveCount} 场 · 共 {detail.interactCount} 次互动
            </span>
          </div>
          <EChartBox
            option={chartOption}
            heightClassName="h-44"
            onChartReady={(chart) => {
              chart.off('click')
              chart.on('click', (params: unknown) => {
                const liveId = (params as { data?: { liveId?: string } })?.data?.liveId
                if (liveId) {
                  void navigate({ to: '/manage/live/$id', params: { id: liveId } })
                }
              })
            }}
          />
        </div>
      ) : null}

      <div className="space-y-2">
        <div className="flex-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <MessageSquare className="size-3.5 text-[var(--brand)]" />
            历史互动明细
          </div>
          <Select
            value={dmFilterType}
            onValueChange={handleFilterChange}
          >
            <SelectTrigger className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部类型</SelectItem>
              <SelectItem value={String(EventDataTypes.Message)}>弹幕</SelectItem>
              <SelectItem value={String(EventDataTypes.SC)}>醒目留言</SelectItem>
              <SelectItem value={String(EventDataTypes.Gift)}>礼物</SelectItem>
              <SelectItem value={String(EventDataTypes.Guard)}>大航海</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {dmList.length > 0 ? (
          <div className="max-h-[280px] divide-y divide-border overflow-y-auto rounded-md border border-border scrollbar-thin">
            {dmList.map((dm, idx) => (
              <div
                key={`${dm.time}-${idx}`}
                className="flex items-start gap-2 px-2.5 py-1.5 text-xs"
              >
                <Badge
                  variant="secondary"
                  size="xs"
                  className="mt-0.5 shrink-0"
                >
                  {eventTypeLabel(dm.type)}
                </Badge>
                <div className="min-w-0 flex-1">
                  <span className="wrap-anywhere text-foreground">
                    {dm.message || (dm.mysteryBoxName ? `盲盒 ${dm.mysteryBoxName}` : '-')}
                  </span>
                  {dm.price > 0 ? (
                    <span className="ml-1.5 text-[11px] font-medium tabular-nums text-amber-600 dark:text-amber-400">
                      {formatPrice(dm.price)}
                    </span>
                  ) : null}
                </div>
                <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                  {formatDateTime(dm.time)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <Empty description="暂无匹配的历史互动明细" />
        )}

        {dmHasMore ? (
          <Button
            variant="outline"
            size="xs"
            className="w-full"
            disabled={dmLoading}
            onClick={() => void loadDanmakus(false, dmFilterType)}
          >
            {dmLoading ? '加载中...' : '加载更多历史弹幕'}
          </Button>
        ) : null}
      </div>

      {detail.recentLives.length > 0 ? (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Gift className="size-3.5 text-muted-foreground" />
            近期参与场次（{detail.recentLives.length}）
          </div>
          <div className="divide-y divide-border rounded-md border border-border">
            {detail.recentLives.slice(0, 12).map((live) => (
              <Button
                key={live.liveId}
                variant="ghost"
                className="h-auto w-full justify-between rounded-none px-2.5 py-2 text-left font-normal"
                onClick={() =>
                  void navigate({ to: '/manage/live/$id', params: { id: live.liveId } })
                }
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{live.title || '未命名直播'}</div>
                  <div className="text-[11px] tabular-nums text-muted-foreground">
                    {formatDateTime(live.startDate)}
                  </div>
                </div>
                <div className="shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">
                  <div>
                    弹幕 {live.danmakuCount} · 互动 {live.interactCount}
                  </div>
                  {live.totalPrice > 0 ? (
                    <div className="font-medium text-amber-600 dark:text-amber-400">
                      {formatPrice(live.totalPrice)}
                    </div>
                  ) : null}
                </div>
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      {detail.recentSongRequests.length > 0 ? (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Music className="size-3.5 text-muted-foreground" />
            点歌历史（{detail.recentSongRequests.length}）
          </div>
          <div className="flex flex-wrap gap-1.5">
            {detail.recentSongRequests.slice(0, 15).map((s) => (
              <Badge
                key={s.id}
                variant="secondary"
              >
                {s.songName}
              </Badge>
            ))}
          </div>
        </div>
      ) : null}

      {detail.recentOrders.length > 0 ? (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <ShoppingBag className="size-3.5 text-muted-foreground" />
            商城兑换 / 舰礼订单（{detail.recentOrders.length}）
          </div>
          <div className="divide-y divide-border rounded-md border border-border">
            {detail.recentOrders.map((o) => (
              <div
                key={o.id}
                className="flex-between gap-2 px-2.5 py-1.5 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-medium">
                    {o.goodsName} ×{o.count}
                  </span>
                  {o.remark ? (
                    <p className="truncate text-[11px] text-muted-foreground">备注：{o.remark}</p>
                  ) : null}
                </div>
                <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                  {formatDateTime(o.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {detail.recentQAs.length > 0 ? (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Heart className="size-3.5 text-muted-foreground" />
            非匿名提问箱记录（{detail.recentQAs.length}）
          </div>
          <div className="space-y-1.5">
            {detail.recentQAs.map((q) => (
              <div
                key={q.id}
                className="space-y-1 rounded-md border border-border bg-card p-2.5 text-xs"
              >
                <p className="wrap-anywhere text-foreground">Q: {q.question}</p>
                {q.answer ? (
                  <p className="wrap-anywhere text-muted-foreground">A: {q.answer}</p>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
