import { useQuery } from '@tanstack/react-query'
import type {
  PostApiFanCardViewerWithdrawParams,
  SaveViewerFanCardTemplateRequest,
  ViewerFanCardOverviewResponse,
  ViewerFanCardTemplateDto,
  ViewerStreamerSubmissionDto,
  ViewerSuggestedStreamerDto,
} from '@vtsuru/api/generated'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Checkbox,
  Empty,
  FormField,
  Input,
  PageHeader,
  Popconfirm,
  SettingRow,
  SimpleTooltip,
  Spin,
  SurfaceCard,
  Switch,
  Textarea,
  toast,
  MonthDayPicker,
} from '@vtsuru/ui'
import {
  Cake,
  Crown,
  ExternalLink,
  Globe,
  IdCard,
  Lock,
  Pencil,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'

import { biliGet, biliPost } from '../../../auth/biliAuth'
import { useAccount } from '../../../auth/useAccount'
import { FanCardSubmitDialog, type TargetStreamerInfo } from './FanCardSubmitDialog'
import { extractErrorMessage } from './userCenterApi'
import { createDemoFanCardOverview } from './userDemoData'

function FanCardTemplateEditor({
  initialTemplate,
  biliName,
  submissionsCount,
  isDemoMode,
  hasStationSession,
  onDemoSaved,
  onSaved,
}: {
  initialTemplate: ViewerFanCardTemplateDto
  biliName?: string
  submissionsCount: number
  isDemoMode: boolean
  hasStationSession: boolean
  onDemoSaved: (payload: SaveViewerFanCardTemplateRequest) => void
  onSaved: () => Promise<void>
}) {
  const [preferredNickname, setPreferredNickname] = useState(
    initialTemplate.preferredNickname || '',
  )
  const [pronunciation, setPronunciation] = useState(initialTemplate.pronunciation || '')
  const [birthdayMonth, setBirthdayMonth] = useState<number | null>(
    initialTemplate.birthdayMonth ?? null,
  )
  const [birthdayDay, setBirthdayDay] = useState<number | null>(initialTemplate.birthdayDay ?? null)
  const [likes, setLikes] = useState(initialTemplate.likes || '')
  const [interactionPreference, setInteractionPreference] = useState(
    initialTemplate.interactionPreference || '',
  )
  const [bio, setBio] = useState(initialTemplate.bio || '')
  const [defaultShowCardPublicly, setDefaultShowCardPublicly] = useState(
    Boolean(initialTemplate.defaultShowCardPublicly),
  )
  const [defaultShowBirthdayPublicly, setDefaultShowBirthdayPublicly] = useState(
    Boolean(initialTemplate.defaultShowBirthdayPublicly),
  )
  const [syncExistingSubmissions, setSyncExistingSubmissions] = useState(false)
  const [savingTemplate, setSavingTemplate] = useState(false)

  const handleSaveTemplate = async () => {
    if (savingTemplate) return
    const payload: SaveViewerFanCardTemplateRequest = {
      preferredNickname: preferredNickname.trim(),
      pronunciation: pronunciation.trim(),
      birthdayMonth,
      birthdayDay,
      likes: likes.trim(),
      interactionPreference: interactionPreference.trim(),
      bio: bio.trim(),
      defaultShowCardPublicly,
      defaultShowBirthdayPublicly: defaultShowCardPublicly && defaultShowBirthdayPublicly,
      syncExistingSubmissions,
    }

    setSavingTemplate(true)
    try {
      if (isDemoMode) {
        onDemoSaved(payload)
        toast.success(
          syncExistingSubmissions ? '已保存模板并同步更新所有已递交名片' : '已保存默认粉丝名片模板',
        )
        setSyncExistingSubmissions(false)
        return
      }

      await biliPost<ViewerFanCardTemplateDto>(
        '/api/fan-card/viewer/template',
        payload satisfies SaveViewerFanCardTemplateRequest,
        undefined,
        hasStationSession,
      )
      toast.success(
        syncExistingSubmissions ? '已保存模板并同步更新所有已递交名片' : '已保存默认粉丝名片模板',
      )
      setSyncExistingSubmissions(false)
      await onSaved()
    } catch (err) {
      toast.error(`保存模板失败：${extractErrorMessage(err)}`)
    } finally {
      setSavingTemplate(false)
    }
  }

  return (
    <SurfaceCard
      padding="md"
      className="space-y-4"
    >
      <div className="flex-between gap-2 pb-3 border-b border-border/60">
        <div>
          <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
            <IdCard className="size-4 text-brand" />
            默认名片模板
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            向任意主播递交名片时会自动预填以下内容，也可针对单个主播单独定制。
          </p>
        </div>
        {biliName ? <Badge variant="secondary">{biliName}</Badge> : null}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField label="希望怎么称呼我（选填）">
          <Input
            value={preferredNickname}
            maxLength={40}
            onChange={(e) => setPreferredNickname(e.target.value)}
            placeholder="例如：阿白 / 小林"
          />
        </FormField>
        <FormField label="名字读音 / 注音（选填）">
          <Input
            value={pronunciation}
            maxLength={60}
            onChange={(e) => setPronunciation(e.target.value)}
            placeholder="生僻字或外文 ID 读法"
          />
        </FormField>
      </div>

      <FormField
        label="生日（选填，仅月/日）"
        description="不收集出生年份；递交给某位主播后该主播始终可读，不想让主播知道留空即可"
      >
        <MonthDayPicker
          month={birthdayMonth}
          day={birthdayDay}
          onChange={({ month, day }) => {
            setBirthdayMonth(month)
            setBirthdayDay(day)
          }}
        />
      </FormField>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField label="常看内容 / 喜好（选填）">
          <Input
            value={likes}
            maxLength={120}
            onChange={(e) => setLikes(e.target.value)}
            placeholder="例如：歌回、恐怖游戏"
          />
        </FormField>
        <FormField label="互动偏好（选填）">
          <Input
            value={interactionPreference}
            maxLength={120}
            onChange={(e) => setInteractionPreference(e.target.value)}
            placeholder="例如：潜水听歌党 / 欢迎玩梗"
          />
        </FormField>
      </div>

      <FormField label="自我介绍 / 入坑契机（选填）">
        <Textarea
          rows={2}
          maxLength={200}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="写一句想让主播记住你的契机（请勿填写手机号或住址）"
        />
      </FormField>

      <div className="space-y-1.5 pt-1">
        <div className="text-xs font-medium text-foreground flex items-center gap-1.5">
          <ShieldCheck className="size-3.5 text-emerald-500" />
          默认对其他观众的公开范围
        </div>

        <SettingRow
          title="默认允许在主播公开主页展示我的名片"
          description="关闭时仅你投递的主播本人可读，其他观众不可见"
          variant="line"
        >
          <Switch
            checked={defaultShowCardPublicly}
            onCheckedChange={setDefaultShowCardPublicly}
          />
        </SettingRow>

        {defaultShowCardPublicly && birthdayMonth && birthdayDay ? (
          <SettingRow
            title="公开名片中默认展示我的生日"
            description="关闭时其他观众看不到生日，但已投递的主播本人仍可读取"
            variant="none"
          >
            <Switch
              checked={defaultShowBirthdayPublicly}
              onCheckedChange={setDefaultShowBirthdayPublicly}
            />
          </SettingRow>
        ) : null}
      </div>

      <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-3">
        {submissionsCount > 0 ? (
          <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
            <Checkbox
              checked={syncExistingSubmissions}
              onCheckedChange={(v) => setSyncExistingSubmissions(Boolean(v))}
            />
            <span>同步覆盖已递交的 {submissionsCount} 份名片</span>
          </label>
        ) : (
          <span />
        )}

        <Button
          variant="brand"
          disabled={savingTemplate}
          onClick={() => void handleSaveTemplate()}
        >
          <Save className="size-3.5" />
          {savingTemplate ? '保存中...' : '保存默认模板'}
        </Button>
      </div>
    </SurfaceCard>
  )
}

export function UserFanCardPage() {
  const { account, biliAuth, isDemoMode } = useAccount()
  const hasStationSession = Boolean(account?.id)

  const [demoOverview, setDemoOverview] =
    useState<ViewerFanCardOverviewResponse>(createDemoFanCardOverview)

  const overviewQuery = useQuery({
    queryKey: ['user-center', 'fan-card-overview', account?.id ?? 0, biliAuth?.id ?? 0, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return demoOverview
      return biliGet<ViewerFanCardOverviewResponse>(
        '/api/fan-card/viewer/overview',
        undefined,
        hasStationSession,
      )
    },
    staleTime: 20_000,
  })

  const overview = isDemoMode ? demoOverview : (overviewQuery.data ?? null)

  const [submitDialogOpen, setSubmitDialogOpen] = useState(false)
  const [targetStreamer, setTargetStreamer] = useState<TargetStreamerInfo | null>(null)

  const openEditSubmission = (sub: ViewerStreamerSubmissionDto) => {
    setTargetStreamer({
      id: sub.streamerId,
      name: sub.streamerName,
      avatar: sub.streamerAvatar,
      prompt: sub.selfCardPrompt,
    })
    setSubmitDialogOpen(true)
  }

  const openSubmitSuggested = (st: ViewerSuggestedStreamerDto) => {
    setTargetStreamer({
      id: st.streamerId,
      name: st.streamerName,
      avatar: st.streamerAvatar,
    })
    setSubmitDialogOpen(true)
  }

  const handleWithdraw = async (streamerId: number) => {
    try {
      if (isDemoMode) {
        setDemoOverview((prev) => ({
          ...prev,
          submissions: prev.submissions.filter((s) => s.streamerId !== streamerId),
          suggestedStreamers: prev.suggestedStreamers.map((s) =>
            s.streamerId === streamerId ? { ...s, hasSubmitted: false } : s,
          ),
        }))
        toast.success('已撤回在该主播处的名片')
        return
      }
      await biliPost<boolean>(
        '/api/fan-card/viewer/withdraw',
        undefined,
        { params: { streamerId } satisfies PostApiFanCardViewerWithdrawParams },
        hasStationSession,
      )
      toast.success('已撤回在该主播处的名片')
      await overviewQuery.refetch()
    } catch (err) {
      toast.error(`撤回失败：${extractErrorMessage(err)}`)
    }
  }

  const handleDialogSubmitted = (saved: ViewerStreamerSubmissionDto, savedAsTemplate: boolean) => {
    if (isDemoMode) {
      setDemoOverview((prev) => {
        const idx = prev.submissions.findIndex((s) => s.streamerId === saved.streamerId)
        const nextSubs =
          idx >= 0
            ? prev.submissions.map((s, i) => (i === idx ? saved : s))
            : [saved, ...prev.submissions]
        return {
          ...prev,
          template: savedAsTemplate
            ? {
                preferredNickname: saved.preferredNickname,
                pronunciation: saved.pronunciation,
                birthdayMonth: saved.birthdayMonth,
                birthdayDay: saved.birthdayDay,
                likes: saved.likes,
                interactionPreference: saved.interactionPreference,
                bio: saved.bio,
                defaultShowCardPublicly: saved.showCardPublicly,
                defaultShowBirthdayPublicly: saved.showBirthdayPublicly,
                updatedAt: saved.updatedAt,
              }
            : prev.template,
          submissions: nextSubs,
          suggestedStreamers: prev.suggestedStreamers.map((s) =>
            s.streamerId === saved.streamerId ? { ...s, hasSubmitted: true } : s,
          ),
        }
      })
      return
    }
    void overviewQuery.refetch()
  }

  const handleDialogWithdrawn = (streamerId: number) => {
    if (isDemoMode) {
      setDemoOverview((prev) => ({
        ...prev,
        submissions: prev.submissions.filter((s) => s.streamerId !== streamerId),
        suggestedStreamers: prev.suggestedStreamers.map((s) =>
          s.streamerId === streamerId ? { ...s, hasSubmitted: false } : s,
        ),
      }))
      return
    }
    void overviewQuery.refetch()
  }

  const defaultTemplate: ViewerFanCardTemplateDto = overview?.template ?? {
    preferredNickname: '',
    pronunciation: '',
    birthdayMonth: null,
    birthdayDay: null,
    likes: '',
    interactionPreference: '',
    bio: '',
    defaultShowBirthdayPublicly: false,
    defaultShowCardPublicly: false,
    updatedAt: null,
  }

  const pendingSuggested = (overview?.suggestedStreamers ?? []).filter((s) => !s.hasSubmitted)
  const demoExistingSubmission = targetStreamer
    ? overview?.submissions.find((s) => s.streamerId === targetStreamer.id)
    : undefined

  return (
    <div className="space-y-4">
      <PageHeader
        title="我的粉丝名片"
        description="保存个人名片模板（生日、称呼读音、互动偏好），按主播主动投递，不跨直播间自动共享。"
        actions={
          <Button
            variant="outline"
            disabled={overviewQuery.isFetching}
            onClick={() => void overviewQuery.refetch()}
          >
            <RefreshCw className={`size-3.5 ${overviewQuery.isFetching ? 'animate-spin' : ''}`} />
            刷新
          </Button>
        }
      />

      {overviewQuery.isPending && !overview ? (
        <div className="py-16 flex-center">
          <Spin label="正在加载粉丝名片..." />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-4 items-start">
          <FanCardTemplateEditor
            key={defaultTemplate.updatedAt ?? 'default'}
            initialTemplate={defaultTemplate}
            biliName={overview?.biliName}
            submissionsCount={overview?.submissions.length ?? 0}
            isDemoMode={isDemoMode}
            hasStationSession={hasStationSession}
            onDemoSaved={(payload) => {
              setDemoOverview((prev) => ({
                ...prev,
                template: {
                  preferredNickname: payload.preferredNickname ?? '',
                  pronunciation: payload.pronunciation ?? '',
                  birthdayMonth: payload.birthdayMonth,
                  birthdayDay: payload.birthdayDay,
                  likes: payload.likes ?? '',
                  interactionPreference: payload.interactionPreference ?? '',
                  bio: payload.bio ?? '',
                  defaultShowCardPublicly: payload.defaultShowCardPublicly,
                  defaultShowBirthdayPublicly: payload.defaultShowBirthdayPublicly,
                  updatedAt: new Date().toISOString(),
                },
                submissions: payload.syncExistingSubmissions
                  ? prev.submissions.map((sub) => ({
                      ...sub,
                      preferredNickname: payload.preferredNickname ?? '',
                      pronunciation: payload.pronunciation ?? '',
                      birthdayMonth: payload.birthdayMonth,
                      birthdayDay: payload.birthdayDay,
                      likes: payload.likes ?? '',
                      interactionPreference: payload.interactionPreference ?? '',
                      bio: payload.bio ?? '',
                      showCardPublicly: payload.defaultShowCardPublicly,
                      showBirthdayPublicly: payload.defaultShowBirthdayPublicly,
                      updatedAt: new Date().toISOString(),
                    }))
                  : prev.submissions,
              }))
            }}
            onSaved={async () => {
              await overviewQuery.refetch()
            }}
          />

          <div className="space-y-4">
            <SurfaceCard
              padding="md"
              className="space-y-3"
            >
              <div className="flex-between">
                <h2 className="text-sm font-semibold text-foreground">
                  已递交的主播（{overview?.submissions.length ?? 0}）
                </h2>
              </div>

              {overview?.submissions.length ? (
                <div className="divide-y divide-border rounded-md border border-border">
                  {overview.submissions.map((sub) => (
                    <div
                      key={sub.streamerId}
                      className="p-3 space-y-1.5 text-xs"
                    >
                      <div className="flex-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar className="size-7 border border-border shrink-0">
                            <AvatarImage src={sub.streamerAvatar ?? undefined} />
                            <AvatarFallback>{sub.streamerName.slice(0, 1)}</AvatarFallback>
                          </Avatar>
                          <Button
                            variant="link"
                            size="xs"
                            className="h-auto p-0 font-semibold truncate"
                            onClick={() =>
                              window.open(
                                `/@${encodeURIComponent(sub.streamerName)}`,
                                '_blank',
                                'noopener,noreferrer',
                              )
                            }
                          >
                            <span>{sub.streamerName}</span>
                            <ExternalLink className="size-3 text-muted-foreground shrink-0" />
                          </Button>
                          <Badge
                            variant="outline"
                            className="gap-1"
                          >
                            {sub.showCardPublicly ? (
                              <Globe className="size-3 text-emerald-500" />
                            ) : (
                              <Lock className="size-3 text-muted-foreground" />
                            )}
                            {sub.showCardPublicly ? '主页公开' : '仅主播可见'}
                          </Badge>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() => openEditSubmission(sub)}
                          >
                            <Pencil className="size-3" />
                            修改
                          </Button>
                          <Popconfirm
                            title="确定撤回向该主播递交的名片吗？"
                            confirmText="确认撤回"
                            destructive
                            onConfirm={() => handleWithdraw(sub.streamerId)}
                          >
                            <SimpleTooltip content="撤回名片">
                              <Button
                                size="icon-xs"
                                variant="ghost"
                                aria-label="撤回名片"
                                className="text-muted-foreground hover:text-destructive"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </SimpleTooltip>
                          </Popconfirm>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {sub.preferredNickname ? <span>称呼：{sub.preferredNickname}</span> : null}
                        {sub.pronunciation ? <span>[{sub.pronunciation}]</span> : null}
                        {sub.birthdayMonth && sub.birthdayDay ? (
                          <span className="inline-flex items-center gap-1 text-foreground">
                            <Cake className="size-3 text-amber-500" />
                            {sub.birthdayMonth}月{sub.birthdayDay}日
                            <span className="text-muted-foreground">
                              (
                              {sub.showCardPublicly && sub.showBirthdayPublicly
                                ? '生日公开'
                                : '仅主播可读'}
                              )
                            </span>
                          </span>
                        ) : null}
                        {sub.updatedAt ? (
                          <span className="ml-auto tabular-nums">
                            更新于 {sub.updatedAt.slice(0, 10)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <Empty
                  icon={<IdCard className="size-7" />}
                  title="尚未向任何主播递交过粉丝名片"
                />
              )}
            </SurfaceCard>

            {pendingSuggested.length > 0 ? (
              <SurfaceCard
                padding="md"
                className="space-y-3"
              >
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    快捷递交（互动过的频道）
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    根据你的大航海与打卡积分记录整理，点击即可按模板一键递交。
                  </p>
                </div>

                <div className="divide-y divide-border rounded-md border border-border">
                  {pendingSuggested.map((st) => (
                    <div
                      key={st.streamerId}
                      className="px-3 py-2.5 flex-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar className="size-7 border border-border shrink-0">
                          <AvatarImage src={st.streamerAvatar ?? undefined} />
                          <AvatarFallback>{st.streamerName.slice(0, 1)}</AvatarFallback>
                        </Avatar>
                        <span className="font-medium text-foreground truncate">
                          {st.streamerName}
                        </span>
                        {st.isActiveGuard ? (
                          <Badge
                            variant="secondary"
                            className="gap-1"
                          >
                            <Crown className="size-3 text-amber-500" />
                            在舰
                          </Badge>
                        ) : null}
                      </div>

                      <Button
                        size="xs"
                        variant="secondary"
                        disabled={!st.enableSelfCard}
                        onClick={() => openSubmitSuggested(st)}
                      >
                        <Send className="size-3" />
                        {st.enableSelfCard ? '递交名片' : '暂未开放'}
                      </Button>
                    </div>
                  ))}
                </div>
              </SurfaceCard>
            ) : null}
          </div>
        </div>
      )}

      <FanCardSubmitDialog
        open={submitDialogOpen}
        onOpenChange={setSubmitDialogOpen}
        targetStreamer={targetStreamer}
        demoTemplate={defaultTemplate}
        demoExisting={demoExistingSubmission}
        onSubmitted={handleDialogSubmitted}
        onWithdrawn={handleDialogWithdrawn}
      />
    </div>
  )
}
