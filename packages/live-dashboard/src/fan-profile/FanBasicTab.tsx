import { unwrapOk } from '@vtsuru/api'
import { type FanCustomFieldItem, type FanDetailResponse } from '@vtsuru/api/generated'
import { postApiFanProfileMerge, postApiFanProfileSave } from '@vtsuru/api/generated/fan-profile'
import {
  Badge,
  Button,
  FormField,
  Input,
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
import {
  Check,
  GitMerge,
  History,
  Link2,
  Loader2,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { MonthDayPicker } from './MonthDayPicker'
import { FAN_RELATION_STAGES, normalizeFanDetail } from './types'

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
  isDemoMode,
  privacyMode,
  onTogglePrivacy,
  onRefreshed,
  onDirtyChange,
}: {
  detail: FanDetailResponse
  isDemoMode: boolean
  privacyMode: boolean
  onTogglePrivacy: () => void
  onRefreshed: (nextDetail: FanDetailResponse) => void
  onDirtyChange: (dirty: boolean) => void
}) {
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
    const next = updater(form)
    setForm(next)
    onDirtyChange(serializeBasicState(next) !== savedSnapshot)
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
