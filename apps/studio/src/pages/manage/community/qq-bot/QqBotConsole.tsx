import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getDefaultApiClient, unwrapOk } from '@vtsuru/api'
import type {
  QqBotUnbindRequest,
  QqBotBindCodeModel,
  QqBotGroupModel,
  QqBotGroupNotifyModel,
  QqBotNotifyRequest,
  QqBotStatusModel,
  ResponseResult,
  ResponseResultOfListOfQqBotGroupModel,
  ResponseResultOfQqBotBindCodeModel,
  ResponseResultOfQqBotStatusModel,
} from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  CopyButton,
  Empty,
  PageHeader,
  Popconfirm,
  Spin,
  Switch,
  toast,
} from '@vtsuru/ui'
import { Bot, CheckCircle2, RefreshCw, ShieldAlert, Trash2, Unplug } from 'lucide-react'
import { useState } from 'react'

import { useAccountDemoMode } from '../../../../auth/useAccount'
import { SectionCard } from '../SectionCard'

type NotifyKey = keyof QqBotGroupNotifyModel

const NOTIFY_ITEMS: ReadonlyArray<{ key: NotifyKey; label: string }> = [
  { key: 'liveStart', label: '开播推送' },
  { key: 'liveStop', label: '下播汇总' },
  { key: 'schedule', label: '日程推送' },
  { key: 'lottery', label: '抽奖提醒' },
  { key: 'vote', label: '投票开启' },
  { key: 'superChat', label: '醒目留言' },
  { key: 'biliDynamic', label: '动态推送' },
  { key: 'biliVideo', label: '投稿推送' },
]

function createDemoStatus(): QqBotStatusModel {
  return {
    configured: true,
    ready: true,
  }
}

function createDemoGroups(): QqBotGroupModel[] {
  const now = Date.now()
  return [
    {
      id: 1,
      groupOpenId: 'demo-group-open-1',
      groupHint: '4829',
      boundAt: new Date(now - 14 * 86_400_000).toISOString(),
      todayPushCount: 3,
      notify: {
        liveStart: true,
        liveStop: false,
        schedule: true,
        lottery: true,
        vote: false,
        superChat: false,
        biliDynamic: true,
        biliVideo: true,
      },
    },
    {
      id: 2,
      groupOpenId: 'demo-group-open-2',
      groupHint: '9103',
      boundAt: new Date(now - 3 * 86_400_000).toISOString(),
      todayPushCount: 0,
      notify: {
        liveStart: true,
        liveStop: false,
        schedule: false,
        lottery: false,
        vote: false,
        superChat: false,
        biliDynamic: false,
        biliVideo: false,
      },
    },
  ]
}

export function QqBotConsole() {
  const isDemoMode = useAccountDemoMode()
  const queryClient = useQueryClient()

  const [demoGroups, setDemoGroups] = useState<QqBotGroupModel[]>(createDemoGroups)
  const [bindCode, setBindCode] = useState<QqBotBindCodeModel | null>(null)
  const [creatingCode, setCreatingCode] = useState(false)
  const [updatingKey, setUpdatingKey] = useState<string | null>(null)

  const statusQuery = useQuery({
    queryKey: ['qq-bot', 'status', isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return createDemoStatus()
      const res = await getDefaultApiClient().request<ResponseResultOfQqBotStatusModel>(
        '/api/qq-bot/status',
        { method: 'GET' },
      )
      return unwrapOk(res)
    },
  })

  const groupsQuery = useQuery({
    queryKey: ['qq-bot', 'groups', isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return demoGroups
      const res = await getDefaultApiClient().request<ResponseResultOfListOfQqBotGroupModel>(
        '/api/qq-bot/groups',
        { method: 'GET' },
      )
      return unwrapOk(res) ?? []
    },
  })

  const status = statusQuery.data
  const groups = isDemoMode ? demoGroups : (groupsQuery.data ?? [])
  const canCreateCode = isDemoMode || Boolean(status?.ready)

  const handleRefresh = async () => {
    if (isDemoMode) {
      toast.success('演示状态已刷新')
      return
    }
    await Promise.all([statusQuery.refetch(), groupsQuery.refetch()])
  }

  const handleCreateCode = async () => {
    setCreatingCode(true)
    try {
      if (isDemoMode) {
        const nextCode = String(Math.floor(100_000 + Math.random() * 899_999))
        setBindCode({
          code: nextCode,
          expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
          instruction: `/绑定 ${nextCode}`,
        })
        toast.success('已生成演示绑定码，10 分钟内有效')
        return
      }
      const res = await getDefaultApiClient().request<ResponseResultOfQqBotBindCodeModel>(
        '/api/qq-bot/bind-code',
        { method: 'POST' },
      )
      const data = unwrapOk(res)
      if (data) {
        setBindCode(data)
        toast.success('已生成绑定码，10 分钟内有效')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '生成绑定码失败')
    } finally {
      setCreatingCode(false)
    }
  }

  const handleToggleNotify = async (group: QqBotGroupModel, key: NotifyKey, value: boolean) => {
    const nextNotify: QqBotGroupNotifyModel = {
      ...group.notify,
      [key]: value,
    }
    const opKey = `${group.groupOpenId}:${key}`
    setUpdatingKey(opKey)
    try {
      if (isDemoMode) {
        setDemoGroups((prev) =>
          prev.map((item) =>
            item.groupOpenId === group.groupOpenId ? { ...item, notify: nextNotify } : item,
          ),
        )
        toast.success('已更新通知配置')
        return
      }
      const payload: QqBotNotifyRequest & QqBotGroupNotifyModel = {
        groupOpenId: group.groupOpenId,
        ...nextNotify,
      }
      const res = await getDefaultApiClient().request<ResponseResult>('/api/qq-bot/groups/notify', {
        method: 'POST',
        body: payload satisfies QqBotNotifyRequest,
      })
      unwrapOk(res)
      queryClient.setQueryData<QqBotGroupModel[]>(['qq-bot', 'groups', isDemoMode], (old) =>
        (old ?? []).map((item) =>
          item.groupOpenId === group.groupOpenId ? { ...item, notify: nextNotify } : item,
        ),
      )
      toast.success('已更新通知配置')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新推送配置失败')
    } finally {
      setUpdatingKey(null)
    }
  }

  const handleUnbind = async (group: QqBotGroupModel) => {
    try {
      if (isDemoMode) {
        setDemoGroups((prev) => prev.filter((item) => item.groupOpenId !== group.groupOpenId))
        toast.success('已解除绑定（演示）')
        return
      }
      const res = await getDefaultApiClient().request<ResponseResult>('/api/qq-bot/groups/unbind', {
        method: 'POST',
        body: { groupOpenId: group.groupOpenId } satisfies QqBotUnbindRequest,
      })
      unwrapOk(res)
      queryClient.setQueryData<QqBotGroupModel[]>(['qq-bot', 'groups', isDemoMode], (old) =>
        (old ?? []).filter((item) => item.groupOpenId !== group.groupOpenId),
      )
      toast.success('已解除绑定')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '解除绑定失败')
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="QQ 群机器人"
        description="把官方机器人拉进粉丝群，用绑定码把群绑到当前账号。群成员输入 / 即可查询直播状态和主页链接"
        actions={
          <Button
            variant="outline"
            onClick={() => void handleRefresh()}
            disabled={statusQuery.isFetching || groupsQuery.isFetching}
          >
            <RefreshCw className="size-3.5" />
            刷新状态
          </Button>
        }
      />

      {!isDemoMode && (
        <Alert>
          <ShieldAlert className="size-4" />
          <AlertTitle>功能预览说明</AlertTitle>
          <AlertDescription>
            功能仍在开发中，暂不支持新绑定，已绑定群可管理通知开关
          </AlertDescription>
        </Alert>
      )}

      {status && !status.configured && (
        <Alert variant="destructive">
          <ShieldAlert className="size-4" />
          <AlertTitle>机器人未配置</AlertTitle>
          <AlertDescription>
            后端尚未填写 QQ 机器人 AppId / Secret，Webhook 不会启动。
          </AlertDescription>
        </Alert>
      )}

      {status && status.configured && !status.ready && (
        <Alert>
          <Unplug className="size-4" />
          <AlertTitle>Webhook 尚未握手</AlertTitle>
          <AlertDescription>配置已就绪。QQ 开放平台完成首次回调后才会显示已连接。</AlertDescription>
        </Alert>
      )}

      {status?.configured && status.ready && (
        <Alert>
          <CheckCircle2 className="size-4 text-emerald-500" />
          <AlertTitle>机器人已连接{isDemoMode ? '（演示模式）' : ''}</AlertTitle>
          <AlertDescription>当前服务状态正常，已绑定的 QQ 群可接收实时推送通知。</AlertDescription>
        </Alert>
      )}

      <SectionCard
        title="绑定群"
        description="按以下步骤将官方机器人接入你的粉丝群"
      >
        <div className="space-y-3">
          <ol className="list-decimal pl-4 space-y-1 text-xs text-muted-foreground leading-relaxed">
            <li>把官方机器人拉进粉丝群</li>
            <li>生成绑定码（10 分钟内有效）</li>
            <li>群主或管理员输入 / 打开菜单，或直接发送「/绑定 验证码」</li>
          </ol>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="brand"
              disabled={!canCreateCode || creatingCode}
              onClick={() => void handleCreateCode()}
            >
              <Bot className="size-3.5" />
              {creatingCode ? '生成中...' : '生成绑定码'}
            </Button>

            {bindCode && (
              <>
                <CopyButton
                  text={bindCode.code}
                  label="复制绑定码"
                  toastMessage="已复制绑定码"
                  variant="outline"
                />
                <CopyButton
                  text={bindCode.instruction}
                  label="复制指令"
                  toastMessage="已复制绑定指令"
                  variant="outline"
                />
              </>
            )}
          </div>

          {bindCode && (
            <div className="p-3 rounded-lg bg-muted/40 border border-border flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-xl tracking-wider font-bold text-foreground">
                  {bindCode.code}
                </span>
                <span className="text-xs text-muted-foreground">
                  指令：<code className="font-mono text-foreground">{bindCode.instruction}</code>
                </span>
              </div>
              <span className="text-xs text-muted-foreground">
                有效至 {new Date(bindCode.expiresAt).toLocaleString()}
              </span>
            </div>
          )}
        </div>
      </SectionCard>

      <SectionCard
        title="已绑定的群"
        description="为每个已绑定群单独开关开播、动态、投稿与互动通知"
        action={<Badge variant="secondary">共 {groups.length} 个群</Badge>}
      >
        {groupsQuery.isLoading ? (
          <div className="py-8 flex items-center justify-center">
            <Spin label="正在加载已绑定群..." />
          </div>
        ) : groups.length === 0 ? (
          <Empty description="还没有绑定任何群" />
        ) : (
          <div className="divide-y divide-border">
            {groups.map((group) => (
              <div
                key={group.groupOpenId}
                className="py-3 first:pt-0 last:pb-0 space-y-3"
              >
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-foreground">
                        群 …{group.groupHint}
                      </span>
                      <Badge variant="outline">今日推送 {group.todayPushCount}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      绑定时间：{new Date(group.boundAt).toLocaleString()} · OpenID：
                      {group.groupOpenId}
                    </p>
                  </div>

                  <Popconfirm
                    title="解绑确认"
                    description={`确定解除「群 …${group.groupHint}」的绑定？解绑后将停止向该群推送所有消息。`}
                    destructive
                    confirmText="确定解绑"
                    onConfirm={() => void handleUnbind(group)}
                  >
                    <Button
                      variant="ghost"
                      className="text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="size-3.5" />
                      解绑
                    </Button>
                  </Popconfirm>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {NOTIFY_ITEMS.map((item) => {
                    const checked = Boolean(group.notify[item.key])
                    const busy = updatingKey === `${group.groupOpenId}:${item.key}`
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-2 rounded-md border border-border/70 bg-muted/20 px-2.5 py-2"
                      >
                        <span className="text-xs text-foreground">{item.label}</span>
                        <Switch
                          checked={checked}
                          disabled={busy}
                          onCheckedChange={(val) => void handleToggleNotify(group, item.key, val)}
                        />
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  )
}
