import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { usePlatform } from '@vtsuru/platform'
import { Alert, AlertDescription, Button, StatusBadge } from '@vtsuru/ui'
import { RefreshCw } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'

import {
  biliAccountStore,
  useBiliAccountStore,
  type BiliAccountItem,
} from '../stores/biliAccountStore'
import { useDanmakuClientStore } from '../stores/danmakuClientStore'
import { useDesktopAuth } from '../stores/desktopAuthStore'
import { obsStore, useObsStore } from '../stores/obsStore'
import { useDesktopSettings } from '../stores/settingsStore'
import { transcriptionStore, useTranscriptionStore } from '../stores/transcriptionStore'
import { useVtsStore } from '../stores/vtsStore'
import { useWebFetcherStore } from '../stores/webFetcherStore'
import { isTauriRuntime } from '../tauri/runtime'
import {
  buildLivePreflightChecks,
  type LivePreflightCheck,
  type PreflightTarget,
} from './livePreflight'
import { SectionCard } from './SectionCard'

const toneLabels = { danger: '需处理', warning: '注意', info: '提示', success: '通过' }
const targetLabels = {
  accounts: '账号与凭据',
  binding: '绑定直播间',
  live: '直播设置',
  fetcher: '采集设置',
  obs: 'OBS 设置',
  vts: 'VTube Studio',
  transcription: '转写设置',
}

async function refreshChecks(
  mainAccountId: string | undefined,
  obsConnected: boolean,
  checkFfmpeg: boolean,
) {
  const [login, obs, ffmpeg] = await Promise.allSettled([
    mainAccountId ? biliAccountStore.getState().checkAccount(mainAccountId) : undefined,
    obsConnected ? obsStore.getState().inspectPreflight() : undefined,
    checkFfmpeg ? transcriptionStore.getState().checkFfmpeg() : undefined,
  ])
  const errors: string[] = []
  if (login.status === 'rejected' || login.value === null) errors.push('B 站登录状态检查失败')
  if (obs.status === 'rejected') errors.push('OBS 推流设置或场景列表读取失败')
  if (ffmpeg.status === 'rejected') errors.push('FFmpeg 状态读取失败')
  return {
    errors,
    obs: obs.status === 'fulfilled' ? obs.value : undefined,
    ffmpegChecked: checkFfmpeg && ffmpeg.status === 'fulfilled',
  }
}

interface LivePreflightInputs {
  mainAccount: BiliAccountItem | null
  roomId: number
  areaId: number
  title: string
  hasStreamKey: boolean
}

function useLivePreflight({
  mainAccount,
  roomId,
  areaId,
  title,
  hasStreamKey,
}: LivePreflightInputs) {
  const accountLoaded = useBiliAccountStore((state) => state.loaded)
  const boundRoomId = useDesktopAuth((state) => state.account?.biliRoomId ?? 0)
  const demo = useDesktopAuth((state) => state.isDemoMode)
  const fetcherEnabled = useDesktopSettings((state) => state.settings.autoStartFetcher)
  const fetcherConnected = useWebFetcherStore((state) => state.state === 'connected')
  const danmakuConnected = useDanmakuClientStore((state) => state.phase === 'connected')
  const obs = useObsStore(
    useShallow(({ currentProfile, connected, connecting, error, sceneConfig }) => ({
      currentProfile,
      connected,
      connecting,
      error,
      sceneConfig,
    })),
  )
  const vts = useVtsStore(
    useShallow(({ instances, connecting, connected, faceFound, currentModelName }) => ({
      instances,
      connecting,
      connected,
      faceFound,
      currentModelName,
    })),
  )
  const transcription = useTranscriptionStore(
    useShallow(({ running, ffmpegAvailable }) => ({ running, ffmpegAvailable })),
  )
  const canInspectFfmpeg = isTauriRuntime() || demo
  const report = useQuery({
    queryKey: [
      'desktop-live-preflight',
      mainAccount?.id,
      obs.connected,
      obs.currentProfile,
      canInspectFfmpeg,
    ],
    queryFn: () => refreshChecks(mainAccount?.id, obs.connected, canInspectFfmpeg),
    enabled: accountLoaded,
    refetchOnWindowFocus: false,
  })
  const snapshot = report.isFetching ? undefined : report.data
  const checks = buildLivePreflightChecks({
    login: accountLoaded ? Boolean(mainAccount?.isValid) : null,
    roomId: roomId || boundRoomId,
    areaId,
    title,
    hasStreamKey,
    fetcherEnabled,
    fetcherConnected,
    danmakuConnected,
    obs: {
      enabled:
        obs.connected || obs.connecting || Boolean(obs.error) || obs.sceneConfig.autoSwitchEnabled,
      connected: obs.connected,
      streamReady: snapshot?.obs?.streamReady,
      startScene: obs.sceneConfig.autoSwitchEnabled ? obs.sceneConfig.startScene : null,
      scenes: snapshot?.obs?.scenes,
    },
    vtsConfigured: vts.connecting || vts.instances.some(({ authToken }) => Boolean(authToken)),
    vtsConnected: vts.connected,
    vtsFaceFound: vts.faceFound,
    vtsModelName: vts.currentModelName,
    transcriptionRunning: transcription.running,
    ffmpegAvailable: snapshot?.ffmpegChecked ? transcription.ffmpegAvailable : undefined,
  })
  return { accountLoaded, checks, report }
}

function PreflightRow({
  check,
  open,
}: {
  check: LivePreflightCheck
  open: (target: PreflightTarget) => void
}) {
  const { target } = check
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border py-2.5">
      <StatusBadge tone={check.tone}>{toneLabels[check.tone]}</StatusBadge>
      <div className="min-w-32 flex-1">
        <div className="text-sm font-medium">{check.label}</div>
        <p className="text-xs text-muted-foreground wrap-anywhere">{check.detail}</p>
      </div>
      {target && check.tone !== 'success' && (
        <Button
          variant="ghost"
          onClick={() => open(target)}
        >
          {targetLabels[target]}
        </Button>
      )}
    </li>
  )
}

export function LivePreflightPanel({
  onOpenTab,
  ...inputs
}: LivePreflightInputs & { onOpenTab: (tab: 'obs' | 'live') => void }) {
  const navigate = useNavigate()
  const platform = usePlatform()
  const { accountLoaded, checks, report } = useLivePreflight(inputs)
  const errors = report.data?.errors ?? []
  const blockers = checks.filter(({ tone }) => tone === 'danger').length
  const warnings = checks.filter(({ tone }) => tone === 'warning').length

  function open(target: PreflightTarget) {
    if (target === 'binding') {
      void platform.openExternal('https://vtsuru.live/manage')
    } else if (target === 'live' || target === 'obs') {
      onOpenTab(target)
    } else {
      void navigate({ to: `/${target}` })
    }
  }

  return (
    <SectionCard
      title="开播前检查"
      actions={
        <Button
          variant="outline"
          disabled={!accountLoaded || report.isFetching}
          onClick={() => void report.refetch()}
        >
          <RefreshCw />
          刷新检查
        </Button>
      }
    >
      <p
        role="status"
        className="text-xs text-muted-foreground"
      >
        {report.isFetching || !accountLoaded
          ? '正在检查…'
          : `${blockers} 项需处理 · ${warnings} 项注意`}
        {!report.isFetching &&
          report.dataUpdatedAt > 0 &&
          ` · 上次检查 ${new Date(report.dataUpdatedAt).toLocaleTimeString()}`}
      </p>
      {!report.isFetching && errors.length > 0 && (
        <Alert
          variant="destructive"
          className="mt-3"
        >
          <AlertDescription>{errors.join('；')}</AlertDescription>
        </Alert>
      )}
      <ul
        aria-busy={report.isFetching}
        className="mt-1 grid grid-cols-1 gap-x-5 xl:grid-cols-2"
      >
        {checks.map((check) => (
          <PreflightRow
            key={check.id}
            check={check}
            open={open}
          />
        ))}
      </ul>
    </SectionCard>
  )
}
