import { Link, useLocation } from '@tanstack/react-router'
import { resolveObsSyncChannel } from '@vtsuru/danmaku/engines'
import { PngtuberPanel } from '@vtsuru/obs-controls/pngtuber'
import { buildObsSourceUrl, useObsStoreSync } from '@vtsuru/obs-controls/sync'
import {
  Alert,
  AlertDescription,
  Button,
  buttonVariants,
  CopyButton,
  PageHeader,
  Spin,
} from '@vtsuru/ui'
import { ArrowLeft, Save } from 'lucide-react'

import { useDesktopAuth } from '../stores/desktopAuthStore'

function ModelWorkspace({
  userId,
  channel,
  isDemoMode,
}: {
  userId: string
  channel: string
  isDemoMode: boolean
}) {
  const { state, loading, syncing, loadFailed, updateLocal, pushState, sendAction } =
    useObsStoreSync({
      widgetId: 'pngtuber',
      userId,
      channel,
      isDemoMode,
    })
  const source = buildObsSourceUrl('pngtuber', userId, channel, {
    demo: isDemoMode ? 1 : undefined,
  })
  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="PNGtuber 模型"
        description={`同步通道 ${channel}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to="/pngtuber"
              search={{ channel }}
              className={buttonVariants({ variant: 'outline' })}
            >
              <ArrowLeft /> 返回音频驱动
            </Link>
            <CopyButton
              text={source}
              label="复制 OBS 链接"
            />
            <Button
              disabled={loading || syncing}
              onClick={() => void pushState()}
            >
              <Save /> {syncing ? '推送中…' : '推送同步到 OBS'}
            </Button>
          </div>
        }
      />
      {loadFailed && (
        <Alert variant="destructive">
          <AlertDescription>云端配置加载失败，推送时会重新读取。</AlertDescription>
        </Alert>
      )}
      <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_minmax(18rem,30rem)]">
        <div className="min-w-0 rounded-lg border bg-card p-4">
          {loading ? (
            <Spin />
          ) : (
            <PngtuberPanel
              state={state}
              userId={userId}
              channel={channel}
              isDemoMode={isDemoMode}
              showRoomControls={false}
              patchState={(patch) => updateLocal((previous) => ({ ...previous, ...patch }))}
              sendAction={sendAction}
            />
          )}
        </div>
        <iframe
          title="PNGtuber 模型预览"
          src={source}
          className="aspect-video w-full rounded-lg border border-border bg-muted 2xl:sticky 2xl:top-4"
        />
      </div>
    </div>
  )
}

export function ClientPngtuberModelPage() {
  const account = useDesktopAuth((s) => s.account)
  const isDemoMode = useDesktopAuth((s) => s.isDemoMode)
  const channel = useLocation({
    select: ({ search }) =>
      resolveObsSyncChannel(typeof search.channel === 'string' ? search.channel : undefined),
  })
  if (!account) return null
  return (
    <ModelWorkspace
      key={`${account.id}:${channel}:${isDemoMode}`}
      userId={String(account.id)}
      channel={channel}
      isDemoMode={isDemoMode}
    />
  )
}
