import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getDefaultApiClient, useSettingDraft, type APIRoot } from '@vtsuru/api'
import type {
  GetApiVoteHistoryParams,
  PostApiVoteDeleteParams,
  PostApiVoteEndParams,
  RequestCreateBulletVote,
  RequestExtendVote,
  RequestMergeVoteOption,
  RequestProcessVoteEvent,
  RequestRemoveVoteOption,
  RequestTiebreakDraw,
  RequestTiebreakOvertime,
} from '@vtsuru/api/generated'
import {
  VoteMultiMode,
  type ResponseVoteSession,
  type VoteConfig,
  type VoteTemplateItem,
} from '@vtsuru/api/generated'
import {
  Button,
  CopyButton,
  PageHeader,
  StatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import { ExternalLink, History, MonitorPlay, PlusCircle, Radio, Settings2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { studioGet, studioPost } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { toBackendEventModel, useStudioDanmakuBridge } from '../../realtime/useStudioDanmakuBridge'
import { buildObsUrl } from './_helpers'
import {
  createDefaultVoteConfig,
  createDemoActiveVote,
  createDemoVoteHistory,
  isPotentialVoteMessage,
  mergeCloudAndLocalTemplates,
  normalizeVoteConfig,
  readLocalVoteTemplates,
  writeLocalVoteTemplates,
  type CreateVotePayload,
} from './vote/types'
import { VoteActivePanel } from './vote/VoteActivePanel'
import { VoteCreatePanel, type ReuseVotePayload } from './vote/VoteCreatePanel'
import { VoteHistoryPanel } from './vote/VoteHistoryPanel'
import { VotePreviewPanel } from './vote/VotePreviewPanel'
import { VoteSettingsPanel } from './vote/VoteSettingsPanel'

const HISTORY_PAGE_SIZE = 20

export default function VoteManagePage() {
  const queryClient = useQueryClient()
  const { account, isDemoMode } = useAccount()
  const accountId = account?.id ?? 0
  const danmakuBridge = useStudioDanmakuBridge({ autoConnect: false })

  const [activeTab, setActiveTab] = useState('vote')
  const [busy, setBusy] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const [historyKeyword, setHistoryKeyword] = useState('')
  const [historyExtra, setHistoryExtra] = useState<ResponseVoteSession[]>([])
  const [historyHasMore, setHistoryHasMore] = useState(false)
  const [reusePayload, setReusePayload] = useState<ReuseVotePayload | null>(null)
  const reuseSeqRef = useRef(0)

  // Demo 状态
  const [demoConfig, setDemoConfig] = useState<VoteConfig>(createDefaultVoteConfig)
  const [demoActiveSession, setDemoActiveSession] = useState<ResponseVoteSession | null>(
    createDemoActiveVote,
  )
  const [demoHistory, setDemoHistory] = useState<ResponseVoteSession[]>(createDemoVoteHistory)
  const [localTemplates, setLocalTemplates] = useState<VoteTemplateItem[]>(readLocalVoteTemplates)

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 500)
    return () => window.clearInterval(timer)
  }, [])

  const configQuery = useQuery({
    queryKey: ['vote', 'config', accountId],
    queryFn: async () => {
      const raw = await studioGet<VoteConfig>('/api/vote/get-config')
      return normalizeVoteConfig(raw)
    },
    enabled: !isDemoMode && accountId > 0,
    staleTime: 60_000,
  })

  const activeVoteQuery = useQuery({
    queryKey: ['vote', 'active', accountId],
    queryFn: async () => {
      const data = await studioGet<ResponseVoteSession | null>('/api/vote/get-active')
      return data ?? null
    },
    enabled: !isDemoMode && accountId > 0,
    refetchInterval: 2000,
  })

  const historyQuery = useQuery({
    queryKey: ['vote', 'history', accountId, historyKeyword.trim()],
    queryFn: async () => {
      const list = await studioGet<ResponseVoteSession[]>('/api/vote/history', {
        params: {
          limit: HISTORY_PAGE_SIZE,
          offset: 0,
          ...(historyKeyword.trim() ? { keyword: historyKeyword.trim() } : {}),
        } satisfies GetApiVoteHistoryParams,
      })
      const items = Array.isArray(list) ? list : []
      setHistoryExtra([])
      setHistoryHasMore(items.length >= HISTORY_PAGE_SIZE)
      return items
    },
    enabled: !isDemoMode && accountId > 0,
    staleTime: 15_000,
  })

  const config = useMemo(
    () => (isDemoMode ? demoConfig : (configQuery.data ?? createDefaultVoteConfig())),
    [configQuery.data, demoConfig, isDemoMode],
  )

  const activeSession = isDemoMode ? demoActiveSession : (activeVoteQuery.data ?? null)

  const mergedTemplates = useMemo(
    () => mergeCloudAndLocalTemplates(config.templates, localTemplates),
    [config.templates, localTemplates],
  )

  const historyList = useMemo(() => {
    if (isDemoMode) {
      const kw = historyKeyword.trim().toLowerCase()
      return kw ? demoHistory.filter((h) => h.title.toLowerCase().includes(kw)) : demoHistory
    }
    const base = historyQuery.data ?? []
    const seen = new Set(base.map((b) => b.id))
    return [...base, ...historyExtra.filter((e) => !seen.has(e.id))]
  }, [demoHistory, historyExtra, historyKeyword, historyQuery.data, isDemoMode])

  const { draft, isDirty, isSaving, updateDraft, resetDraft, saveDraft } =
    useSettingDraft<VoteConfig>({
      source: config,
      normalize: normalizeVoteConfig,
      onSave: async (normalized) => {
        const payload = { ...normalized, templates: mergedTemplates }
        if (isDemoMode) {
          setDemoConfig(payload)
        } else {
          await studioPost('/api/vote/save-config', payload satisfies VoteConfig)
          queryClient.setQueryData(['vote', 'config', accountId], payload)
        }
        toast.success('投票配置已保存并同步')
        return true
      },
    })

  // 演示模式下倒计时自动结束（在定时器回调内推进）
  useEffect(() => {
    if (!isDemoMode) return
    const timer = window.setInterval(() => {
      const now = Date.now()
      setDemoActiveSession((prev) => {
        if (!prev || prev.isPaused || prev.isUnlimited || !prev.endTime || now < prev.endTime) {
          return prev
        }
        setDemoHistory((hist) => [{ ...prev, isActive: false }, ...hist])
        toast.info('当前投票倒计时结束，已归档至历史记录')
        return null
      })
    }, 500)
    return () => window.clearInterval(timer)
  }, [isDemoMode])

  // 弹幕桥接上报投票事件
  useEffect(() => {
    return danmakuBridge.onEvent((event) => {
      if (isDemoMode || danmakuBridge.isServerFetcherOnline) return
      if (!activeSession?.isActive || !config.isEnabled) return

      if (event.kind === 'danmaku') {
        if (!isPotentialVoteMessage(event.msg ?? '', activeSession, config)) return
      } else if (event.kind === 'gift' || event.kind === 'sc') {
        if (activeSession.isPaused || !config.allowGiftVoting) return
        if ((event.price ?? 0) <= 0) return
        if (config.minGiftPrice != null && (event.price ?? 0) < config.minGiftPrice) return
      } else {
        return
      }

      const backendEvent = toBackendEventModel(event)
      void (async () => {
        try {
          const res = await getDefaultApiClient().request<APIRoot<ResponseVoteSession | null>>(
            '/api/vote/try-vote',
            {
              method: 'POST',
              body: {
                type: backendEvent.type,
                uname: backendEvent.uname,
                uid: (backendEvent.uid ?? 0) > 0 ? backendEvent.uid : undefined,
                open_id: backendEvent.open_id || undefined,
                msg: backendEvent.msg,
                time: backendEvent.time,
                num: Math.max(1, backendEvent.num || 1),
                price: backendEvent.price,
                guard_level: backendEvent.guard_level ?? 0,
                fans_medal_level: backendEvent.fans_medal_level ?? 0,
                fans_medal_name: backendEvent.fans_medal_name ?? '',
                fans_medal_wearing_status: Boolean(backendEvent.fans_medal_wearing_status),
              } satisfies RequestProcessVoteEvent,
            },
          )
          if (res.code !== 200) return
          if (res.message === 'ended') {
            queryClient.setQueryData(['vote', 'active', accountId], null)
            void queryClient.invalidateQueries({ queryKey: ['vote', 'history', accountId] })
          } else if (res.data) {
            queryClient.setQueryData(['vote', 'active', accountId], res.data)
          }
        } catch {
          // 忽略单次上报异常
        }
      })()
    })
  }, [accountId, activeSession, config, danmakuBridge, isDemoMode, queryClient])

  const setActiveSessionCache = useCallback(
    (next: ResponseVoteSession | null) => {
      if (isDemoMode) {
        setDemoActiveSession(next)
      } else {
        queryClient.setQueryData(['vote', 'active', accountId], next)
      }
    },
    [accountId, isDemoMode, queryClient],
  )

  const handleCreateVote = async (payload: CreateVotePayload) => {
    setBusy(true)
    try {
      if (isDemoMode) {
        const now = Date.now()
        if (demoActiveSession) {
          setDemoHistory((prev) => [{ ...demoActiveSession, isActive: false }, ...prev])
        }
        const created: ResponseVoteSession = {
          id: now,
          title: payload.title,
          isActive: true,
          isPaused: false,
          isUnlimited: !payload.durationSeconds || payload.durationSeconds <= 0,
          allowMultipleVotes:
            payload.multiVoteMode === VoteMultiMode.MultiOncePerOption ||
            payload.multiVoteMode === VoteMultiMode.MultiUnlimited,
          multiVoteMode: payload.multiVoteMode,
          startTime: Math.floor(now / 1000),
          endTime:
            payload.durationSeconds && payload.durationSeconds > 0
              ? now + payload.durationSeconds * 1000
              : null,
          totalVotes: 0,
          totalContribution: 0,
          options: payload.options.map((text) => ({
            text,
            count: 0,
            contribution: 0,
            voters: [],
            voterDetails: [],
          })),
        }
        setDemoActiveSession(created)
        toast.success('弹幕投票已发起')
        return
      }

      const created = await studioPost<ResponseVoteSession>('/api/vote/create', {
        title: payload.title,
        options: payload.options,
        allowMultipleVotes:
          payload.multiVoteMode === VoteMultiMode.MultiOncePerOption ||
          payload.multiVoteMode === VoteMultiMode.MultiUnlimited,
        multiVoteMode: payload.multiVoteMode,
        durationSeconds:
          payload.durationSeconds && payload.durationSeconds > 0 ? payload.durationSeconds : null,
      } satisfies RequestCreateBulletVote)
      setActiveSessionCache(created)
      toast.success('弹幕投票已发起')
      void queryClient.invalidateQueries({ queryKey: ['vote', 'history', accountId] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '发起投票失败')
    } finally {
      setBusy(false)
    }
  }

  const handleExtend = async (seconds: number) => {
    if (!activeSession) return
    setBusy(true)
    try {
      if (isDemoMode) {
        setDemoActiveSession((prev) =>
          prev
            ? {
                ...prev,
                isUnlimited: false,
                endTime:
                  (prev.endTime && prev.endTime > Date.now() ? prev.endTime : Date.now()) +
                  seconds * 1000,
              }
            : null,
        )
        toast.success(`已延长 ${seconds} 秒`)
        return
      }
      const updated = await studioPost<ResponseVoteSession>('/api/vote/extend', {
        seconds,
      } satisfies RequestExtendVote)
      setActiveSessionCache(updated)
      toast.success(`已延长 ${seconds} 秒`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '延长投票失败')
    } finally {
      setBusy(false)
    }
  }

  const handlePause = async () => {
    if (!activeSession) return
    setBusy(true)
    try {
      if (isDemoMode) {
        const rem = activeSession.endTime
          ? Math.max(1, Math.ceil((activeSession.endTime - Date.now()) / 1000))
          : null
        setDemoActiveSession((prev) =>
          prev ? { ...prev, isPaused: true, pausedRemainingSeconds: rem } : null,
        )
        toast.success('投票已暂停')
        return
      }
      const updated = await studioPost<ResponseVoteSession>('/api/vote/pause')
      setActiveSessionCache(updated)
      toast.success('投票已暂停')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '暂停投票失败')
    } finally {
      setBusy(false)
    }
  }

  const handleResume = async () => {
    if (!activeSession) return
    setBusy(true)
    try {
      if (isDemoMode) {
        const rem = activeSession.pausedRemainingSeconds ?? 60
        setDemoActiveSession((prev) =>
          prev
            ? {
                ...prev,
                isPaused: false,
                pausedRemainingSeconds: null,
                endTime: prev.isUnlimited ? null : Date.now() + rem * 1000,
              }
            : null,
        )
        toast.success('投票已恢复继续')
        return
      }
      const updated = await studioPost<ResponseVoteSession>('/api/vote/resume')
      setActiveSessionCache(updated)
      toast.success('投票已恢复继续')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '恢复投票失败')
    } finally {
      setBusy(false)
    }
  }

  const handleEnd = async (id: number) => {
    setBusy(true)
    try {
      if (isDemoMode) {
        if (demoActiveSession?.id === id) {
          setDemoHistory((prev) => [{ ...demoActiveSession, isActive: false }, ...prev])
          setDemoActiveSession(null)
        }
        toast.success('投票已结束，OBS 正在展示结算结果')
        return
      }
      await studioPost<ResponseVoteSession>('/api/vote/end', undefined, {
        params: { id } satisfies PostApiVoteEndParams,
      })
      setActiveSessionCache(null)
      toast.success('投票已结束，OBS 正在展示结算结果')
      void queryClient.invalidateQueries({ queryKey: ['vote', 'history', accountId] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '结束投票失败')
    } finally {
      setBusy(false)
    }
  }

  const handleRemoveOption = async (optionText: string) => {
    setBusy(true)
    try {
      if (isDemoMode) {
        setDemoActiveSession((prev) => {
          if (!prev) return null
          const nextOpts = prev.options.filter((o) => o.text !== optionText)
          return {
            ...prev,
            options: nextOpts,
            totalVotes: nextOpts.reduce((s, o) => s + o.count, 0),
            totalContribution: nextOpts.reduce((s, o) => s + (o.contribution ?? 0), 0),
          }
        })
        toast.success(`已移除选项「${optionText}」`)
        return
      }
      const updated = await studioPost<ResponseVoteSession>('/api/vote/remove-option', {
        optionText,
      } satisfies RequestRemoveVoteOption)
      setActiveSessionCache(updated)
      toast.success(`已移除选项「${optionText}」`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除选项失败')
    } finally {
      setBusy(false)
    }
  }

  const handleMergeOption = async (sourceOptionText: string, targetOptionText: string) => {
    setBusy(true)
    try {
      if (isDemoMode) {
        setDemoActiveSession((prev) => {
          if (!prev) return null
          const src = prev.options.find((o) => o.text === sourceOptionText)
          if (!src) return prev
          const nextOpts = prev.options
            .filter((o) => o.text !== sourceOptionText)
            .map((o) =>
              o.text === targetOptionText
                ? {
                    ...o,
                    count: o.count + src.count,
                    contribution: (o.contribution ?? 0) + (src.contribution ?? 0),
                  }
                : o,
            )
          return { ...prev, options: nextOpts }
        })
        toast.success(`已将「${sourceOptionText}」并入「${targetOptionText}」`)
        return
      }
      const updated = await studioPost<ResponseVoteSession>('/api/vote/merge-option', {
        sourceOptionText,
        targetOptionText,
      } satisfies RequestMergeVoteOption)
      setActiveSessionCache(updated)
      toast.success(`已将「${sourceOptionText}」并入「${targetOptionText}」`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '合并选项失败')
    } finally {
      setBusy(false)
    }
  }

  const handleTiebreakDraw = async (sessionId: number) => {
    setBusy(true)
    try {
      if (isDemoMode) {
        const target =
          demoActiveSession?.id === sessionId
            ? demoActiveSession
            : demoHistory.find((h) => h.id === sessionId)
        if (!target) return
        const maxVotes = Math.max(...target.options.map((o) => o.count))
        const tied = target.options.filter((o) => o.count === maxVotes)
        const picked = tied[Math.floor(Math.random() * tied.length)]?.text ?? ''
        const updated: ResponseVoteSession = { ...target, isActive: false, winnerOverride: picked }
        if (demoActiveSession?.id === sessionId) {
          setDemoActiveSession(null)
          setDemoHistory((prev) => [updated, ...prev])
        } else {
          setDemoHistory((prev) => prev.map((h) => (h.id === sessionId ? updated : h)))
        }
        toast.success(`抽签结果：「${picked}」胜出`)
        return
      }

      const res = await getDefaultApiClient().request<APIRoot<ResponseVoteSession>>(
        '/api/vote/tiebreak-draw',
        { method: 'POST', body: { sessionId } satisfies RequestTiebreakDraw },
      )
      if (res.code !== 200 || !res.data) {
        throw new Error(res.message || '平票抽签失败')
      }
      if (activeSession?.id === sessionId) {
        setActiveSessionCache(null)
      }
      const winner = res.message || res.data.winnerOverride || ''
      toast.success(winner ? `抽签结果：「${winner}」胜出` : '平票抽签已完成')
      void queryClient.invalidateQueries({ queryKey: ['vote', 'history', accountId] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '平票抽签失败')
    } finally {
      setBusy(false)
    }
  }

  const handleTiebreakOvertime = async (seconds: number) => {
    if (!activeSession) return
    setBusy(true)
    try {
      if (isDemoMode) {
        const maxVotes = Math.max(...activeSession.options.map((o) => o.count))
        const tiedOpts = activeSession.options.filter((o) => o.count === maxVotes)
        setDemoActiveSession({
          ...activeSession,
          title: `${activeSession.title}（加时赛）`,
          options: tiedOpts.map((o) => ({
            ...o,
            count: 0,
            contribution: 0,
            voters: [],
            voterDetails: [],
          })),
          totalVotes: 0,
          totalContribution: 0,
          isUnlimited: false,
          isPaused: false,
          endTime: Date.now() + seconds * 1000,
        })
        toast.success(`已开启 ${seconds} 秒平票加时赛`)
        return
      }
      const next = await studioPost<ResponseVoteSession>('/api/vote/tiebreak-overtime', {
        seconds,
      } satisfies RequestTiebreakOvertime)
      setActiveSessionCache(next)
      toast.success(`已开启 ${seconds} 秒平票加时赛`)
      void queryClient.invalidateQueries({ queryKey: ['vote', 'history', accountId] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '开启平票加时失败')
    } finally {
      setBusy(false)
    }
  }

  const handlePatchVisualConfig = async (patch: Partial<VoteConfig>) => {
    const next = normalizeVoteConfig({ ...config, ...patch, templates: mergedTemplates })
    try {
      if (isDemoMode) {
        setDemoConfig(next)
      } else {
        await studioPost('/api/vote/save-config', next satisfies VoteConfig)
        queryClient.setQueryData(['vote', 'config', accountId], next)
      }
      toast.success('已更新默认 OBS 主题与位置')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存失败')
    }
  }

  const handleSaveTemplate = async (template: VoteTemplateItem) => {
    const nextTemplates = [
      template,
      ...mergedTemplates.filter((t) => t.name.toLowerCase() !== template.name.toLowerCase()),
    ].slice(0, 50)
    setLocalTemplates(nextTemplates)
    writeLocalVoteTemplates(nextTemplates)

    const nextCfg = normalizeVoteConfig({ ...config, templates: nextTemplates })
    if (isDemoMode) {
      setDemoConfig(nextCfg)
      toast.success(`模板「${template.name}」已保存`)
      return
    }
    try {
      await studioPost('/api/vote/save-config', nextCfg satisfies VoteConfig)
      queryClient.setQueryData(['vote', 'config', accountId], nextCfg)
      toast.success(`模板「${template.name}」已保存并同步云端`)
    } catch {
      toast.warning('模板已保存本地，云端同步稍后重试')
    }
  }

  const handleDeleteTemplate = async (templateId: string) => {
    const nextTemplates = mergedTemplates.filter((t) => t.id !== templateId)
    setLocalTemplates(nextTemplates)
    writeLocalVoteTemplates(nextTemplates)

    const nextCfg = normalizeVoteConfig({ ...config, templates: nextTemplates })
    if (isDemoMode) {
      setDemoConfig(nextCfg)
      toast.success('模板已删除')
      return
    }
    try {
      await studioPost('/api/vote/save-config', nextCfg satisfies VoteConfig)
      queryClient.setQueryData(['vote', 'config', accountId], nextCfg)
      toast.success('模板已删除')
    } catch {
      toast.warning('模板已从本地移除，云端同步失败')
    }
  }

  const handleDeleteHistory = async (id: number) => {
    setBusy(true)
    try {
      if (isDemoMode) {
        setDemoHistory((prev) => prev.filter((item) => item.id !== id))
        toast.success('已删除历史记录')
        return
      }
      await studioPost('/api/vote/delete', undefined, {
        params: { id } satisfies PostApiVoteDeleteParams,
      })
      setHistoryExtra((prev) => prev.filter((item) => item.id !== id))
      void queryClient.invalidateQueries({ queryKey: ['vote', 'history', accountId] })
      toast.success('已删除历史记录')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败')
    } finally {
      setBusy(false)
    }
  }

  const handleLoadMoreHistory = async () => {
    if (isDemoMode) return
    const offset = historyList.length
    const list = await studioGet<ResponseVoteSession[]>('/api/vote/history', {
      params: {
        limit: HISTORY_PAGE_SIZE,
        offset,
        ...(historyKeyword.trim() ? { keyword: historyKeyword.trim() } : {}),
      } satisfies GetApiVoteHistoryParams,
    })
    const items = Array.isArray(list) ? list : []
    setHistoryExtra((prev) => [...prev, ...items])
    setHistoryHasMore(items.length >= HISTORY_PAGE_SIZE)
  }

  const obsUrl = buildObsUrl('/obs/danmaku-vote', {
    id: accountId || 10001,
    theme: config.theme || 'glass',
    position: config.displayPosition || 'center',
  })

  const channelStatus: { label: string; tone: 'online' | 'web' | 'offline' } =
    danmakuBridge.isServerFetcherOnline
      ? { label: 'EventFetcher 在线收票', tone: 'online' }
      : danmakuBridge.status === 'connected'
        ? { label: '网页弹幕桥接收票中', tone: 'web' }
        : { label: '未连接弹幕源', tone: 'offline' }

  return (
    <div className="space-y-4">
      <PageHeader
        title="弹幕投票控制台"
        description="支持单选改票、多选防刷、大航海加权、粉丝牌门槛、礼物贡献 PK、平票破局与 OBS 自定义样式。"
        badge={
          <StatusBadge
            tone={activeSession ? (activeSession.isPaused ? 'warning' : 'success') : 'neutral'}
            pulse={Boolean(activeSession && !activeSession.isPaused)}
          >
            {activeSession
              ? activeSession.isPaused
                ? '投票已暂停'
                : '投票进行中'
              : '暂无进行中投票'}
          </StatusBadge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!danmakuBridge.isServerFetcherOnline ? (
              <Button
                variant={danmakuBridge.status === 'connected' ? 'secondary' : 'outline'}
                onClick={() =>
                  danmakuBridge.status === 'connected'
                    ? danmakuBridge.disconnect()
                    : void danmakuBridge.connect()
                }
              >
                <Radio className="size-3.5" />
                {danmakuBridge.status === 'connected' ? '断开弹幕源' : '连接弹幕源'}
              </Button>
            ) : null}
            <CopyButton
              text={obsUrl}
              label="复制 OBS 链接"
              toastMessage="已复制 OBS 投票链接"
            />
            <Button
              variant="outline"
              onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink className="size-3.5" />
              预览 OBS
            </Button>
            <Button
              variant="secondary"
              onClick={() => setActiveTab('settings')}
            >
              <Settings2 className="size-3.5" />
              全局与外观设置
            </Button>
          </div>
        }
      />

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(String(v))}
      >
        <TabsList>
          <TabsTrigger
            value="vote"
            className="gap-1.5"
          >
            <PlusCircle className="size-3.5" />
            发起与控场
          </TabsTrigger>
          <TabsTrigger
            value="preview"
            className="gap-1.5"
          >
            <MonitorPlay className="size-3.5" />
            OBS 预览与调试
          </TabsTrigger>
          <TabsTrigger
            value="history"
            className="gap-1.5"
          >
            <History className="size-3.5" />
            历史与复盘
          </TabsTrigger>
          <TabsTrigger
            value="settings"
            className="gap-1.5"
          >
            <Settings2 className="size-3.5" />
            全局设置
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="vote"
          className="pt-2 space-y-4"
        >
          {activeSession ? (
            <VoteActivePanel
              session={activeSession}
              config={config}
              nowMs={nowMs}
              busy={busy}
              isDemoMode={isDemoMode}
              channelStatus={channelStatus}
              onExtend={(s) => void handleExtend(s)}
              onPause={() => void handlePause()}
              onResume={() => void handleResume()}
              onEnd={(id) => void handleEnd(id)}
              onRemoveOption={(opt) => void handleRemoveOption(opt)}
              onMergeOption={(src, tgt) => void handleMergeOption(src, tgt)}
              onTiebreakDraw={(id) => void handleTiebreakDraw(id)}
              onTiebreakOvertime={(s) => void handleTiebreakOvertime(s)}
              onDemoAddVote={(optText) => {
                setDemoActiveSession((prev) =>
                  prev
                    ? {
                        ...prev,
                        totalVotes: prev.totalVotes + 1,
                        options: prev.options.map((o) =>
                          o.text === optText ? { ...o, count: o.count + 1 } : o,
                        ),
                      }
                    : null,
                )
              }}
            />
          ) : null}

          <VoteCreatePanel
            config={config}
            templates={mergedTemplates}
            hasActiveVote={Boolean(activeSession)}
            busy={busy}
            reusePayload={reusePayload}
            onCreate={(payload) => void handleCreateVote(payload)}
            onSaveTemplate={(tpl) => void handleSaveTemplate(tpl)}
            onDeleteTemplate={(id) => void handleDeleteTemplate(id)}
          />
        </TabsContent>

        <TabsContent
          value="preview"
          className="pt-2"
        >
          <VotePreviewPanel
            config={config}
            activeSession={activeSession}
            nowMs={nowMs}
            userId={accountId}
            savingConfig={isSaving}
            onApplyVisualToConfig={(patch) => void handlePatchVisualConfig(patch)}
          />
        </TabsContent>

        <TabsContent
          value="history"
          className="pt-2"
        >
          <VoteHistoryPanel
            items={historyList}
            loading={!isDemoMode && historyQuery.isLoading}
            hasMore={!isDemoMode && historyHasMore}
            keyword={historyKeyword}
            resultMode={config.voteResultMode}
            onKeywordChange={setHistoryKeyword}
            onSearch={() =>
              void queryClient.invalidateQueries({ queryKey: ['vote', 'history', accountId] })
            }
            onLoadMore={() => void handleLoadMoreHistory()}
            onReuse={(session) => {
              reuseSeqRef.current += 1
              setReusePayload({
                seq: reuseSeqRef.current,
                title: session.title,
                options: (session.options ?? []).map((o) => o.text),
                multiVoteMode: session.multiVoteMode,
              })
              setActiveTab('vote')
              toast.success('已回填历史投票内容，可直接修改发起')
            }}
            onDelete={(id) => void handleDeleteHistory(id)}
            onTiebreakDraw={(id) => void handleTiebreakDraw(id)}
          />
        </TabsContent>

        <TabsContent
          value="settings"
          className="pt-2"
        >
          <VoteSettingsPanel
            draft={draft}
            isDirty={isDirty}
            isSaving={isSaving}
            onUpdateDraft={updateDraft}
            onSave={saveDraft}
            onReset={() => {
              resetDraft()
              toast.info('已还原未保存的更改')
            }}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
