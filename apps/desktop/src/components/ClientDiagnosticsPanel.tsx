import { Alert, AlertDescription, Badge, Button, Empty, Spin, toast } from '@vtsuru/ui'
import { Download, FolderOpen, RefreshCw, RotateCw } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'

import {
  exportClientDiagnostics,
  readClientDiagnostics,
  type ClientDiagnosticsInfo,
} from '../tauri/diagnostics'
import { isTauriRuntime, strictInvoke } from '../tauri/runtime'
import { SectionCard } from './SectionCard'

const ffmpegSources = {
  custom: '自定义路径',
  local: '客户端内置',
  system: '系统 PATH',
  none: '未检测到',
} satisfies Record<ClientDiagnosticsInfo['ffmpeg']['source'], string>

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 ** 2).toFixed(2)} MB`
}

function MetricList({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="contents"
        >
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-right wrap-anywhere tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function RpcStatus({ info }: { info: ClientDiagnosticsInfo }) {
  const { rpc } = info
  return (
    <SectionCard
      title="本地 RPC 服务"
      actions={
        <Badge variant={rpc.running ? 'success' : 'secondary'}>
          {rpc.running ? '运行中' : '已停止'}
        </Badge>
      }
    >
      <MetricList
        rows={[
          ['本地地址', `127.0.0.1:${rpc.port}`],
          ['活跃连接数', rpc.connectionCount],
          ['运行环境', `v${info.version} (${info.os}/${info.arch})`],
          ['启动方式', info.autostartLaunch ? '开机自启' : '手动启动'],
        ]}
      />
      {rpc.lastError && (
        <Alert
          variant="destructive"
          className="mt-3"
        >
          <AlertDescription className="wrap-anywhere">{rpc.lastError}</AlertDescription>
        </Alert>
      )}
    </SectionCard>
  )
}

function HeartbeatStatus({ heartbeat }: { heartbeat: ClientDiagnosticsInfo['heartbeat'] }) {
  return (
    <SectionCard
      title="前端心跳看门狗"
      actions={
        <Badge variant={heartbeat.isMonitoring ? 'success' : 'secondary'}>
          {heartbeat.isMonitoring ? '监控中' : '未启动'}
        </Badge>
      }
    >
      <MetricList
        rows={[
          [
            '距上次心跳',
            heartbeat.elapsedSeconds === null ? '等待中' : `${heartbeat.elapsedSeconds} 秒`,
          ],
          ['超时阈值', `${heartbeat.timeoutSeconds} 秒`],
          ['累计超时次数', heartbeat.timeoutCount],
          ['超时自动重载', heartbeat.autoReloadEnabled ? '已开启' : '未开启'],
        ]}
      />
    </SectionCard>
  )
}

function ResourceStatus({ info }: { info: ClientDiagnosticsInfo }) {
  const { ffmpeg, memoryTotal, memoryFree } = info
  const memoryUsed = Math.max(0, memoryTotal - memoryFree)
  const gibibyte = 1024 ** 3
  const memory =
    memoryTotal > 0
      ? `${(memoryUsed / gibibyte).toFixed(1)} GB / ${(memoryTotal / gibibyte).toFixed(1)} GB`
      : '暂无数据'
  let ffmpegLabel = ffmpeg.available ? 'FFmpeg 就绪' : 'FFmpeg 未安装'
  if (ffmpeg.downloading) ffmpegLabel = 'FFmpeg 下载中'

  return (
    <SectionCard
      title="媒体与系统资源"
      actions={<Badge variant={ffmpeg.available ? 'success' : 'secondary'}>{ffmpegLabel}</Badge>}
    >
      <MetricList
        rows={[
          ['FFmpeg 来源', ffmpegSources[ffmpeg.source]],
          ['FFmpeg 版本', ffmpeg.version ?? '暂无数据'],
          ['活跃转写任务', info.activeFfmpegJobs],
          ['系统内存占用', memory],
        ]}
      />
    </SectionCard>
  )
}

function LogFiles({ logDir, logFiles }: Pick<ClientDiagnosticsInfo, 'logDir' | 'logFiles'>) {
  return (
    <SectionCard
      title={`日志文件 (${logFiles.length})`}
      description={<span className="wrap-anywhere">{logDir}</span>}
    >
      {logFiles.length === 0 ? (
        <Empty description="暂无日志文件" />
      ) : (
        <ul className="max-h-44 space-y-1 overflow-auto text-sm scrollbar-thin">
          {logFiles.map(({ name, modifiedAt, sizeBytes }) => (
            <li
              key={name}
              className="flex flex-wrap items-baseline justify-between gap-x-3"
            >
              <span className="min-w-0 wrap-anywhere font-mono">{name}</span>
              <span className="ml-auto text-muted-foreground tabular-nums">
                {modifiedAt !== null && `${new Date(modifiedAt * 1000).toLocaleString()} · `}
                {formatFileSize(sizeBytes)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}

async function runNativeAction(command: string, failure: string) {
  try {
    await strictInvoke(command)
  } catch (error) {
    toast.error(`${failure}：${String(error)}`)
  }
}

type DiagnosticsState =
  | { status: 'loading' }
  | { status: 'ready'; info: ClientDiagnosticsInfo }
  | { status: 'error'; message: string }

function DiagnosticsActions({ loading, onRefresh }: { loading: boolean; onRefresh: () => void }) {
  const [exporting, setExporting] = useState(false)

  async function exportBundle() {
    setExporting(true)
    try {
      if (await exportClientDiagnostics()) toast.success('脱敏诊断包已导出')
    } catch (error) {
      toast.error(`导出诊断包失败：${String(error)}`)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        disabled={loading}
        onClick={onRefresh}
      >
        <RefreshCw />
        刷新状态
      </Button>
      <Button
        variant="outline"
        onClick={() => void runNativeAction('open_log_dir', '打开日志目录失败')}
      >
        <FolderOpen />
        打开日志目录
      </Button>
      <Button
        variant="outline"
        onClick={() => void runNativeAction('reload_main_window', '重载主界面失败')}
      >
        <RotateCw />
        重载主界面
      </Button>
      <Button
        disabled={exporting}
        onClick={() => void exportBundle()}
      >
        <Download />
        导出脱敏诊断包
      </Button>
    </div>
  )
}

export function ClientDiagnosticsPanel() {
  const native = isTauriRuntime()
  const [state, setState] = useState<DiagnosticsState>({ status: 'loading' })

  const load = useCallback(() => {
    void readClientDiagnostics().then(
      (info) => setState({ status: 'ready', info }),
      (error: unknown) =>
        setState({
          status: 'error',
          message: error instanceof Error ? error.message : String(error),
        }),
    )
  }, [])

  useEffect(() => {
    if (native) load()
  }, [native, load])

  if (!native) {
    return (
      <Alert>
        <AlertDescription>原生诊断与日志功能仅在桌面客户端中可用。</AlertDescription>
      </Alert>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <DiagnosticsActions
        loading={state.status === 'loading'}
        onRefresh={() => {
          setState({ status: 'loading' })
          load()
        }}
      />
      {state.status === 'loading' && (
        <div role="status">
          <Spin label="正在读取诊断状态" />
        </div>
      )}
      {state.status === 'error' && (
        <Alert variant="destructive">
          <AlertDescription>读取诊断状态失败：{state.message}</AlertDescription>
        </Alert>
      )}
      {state.status === 'ready' && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <RpcStatus info={state.info} />
          <HeartbeatStatus heartbeat={state.info.heartbeat} />
          <ResourceStatus info={state.info} />
          <LogFiles
            logDir={state.info.logDir}
            logFiles={state.info.logFiles}
          />
        </div>
      )}
    </div>
  )
}
