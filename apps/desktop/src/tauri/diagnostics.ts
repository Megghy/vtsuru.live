import { save } from '@tauri-apps/plugin-dialog'
import { writeFile } from '@tauri-apps/plugin-fs'
import JSZip from 'jszip'

import { danmakuClientStore } from '../stores/danmakuClientStore'
import { obsStore } from '../stores/obsStore'
import { vtsStore } from '../stores/vtsStore'
import { webFetcherStore } from '../stores/webFetcherStore'
import { strictInvoke } from './runtime'

export interface ClientDiagnosticsInfo {
  version: string
  os: string
  arch: string
  autostartLaunch: boolean
  logDir: string
  logFiles: { name: string; sizeBytes: number; modifiedAt: number | null }[]
  rpc: {
    running: boolean
    port: number
    connectionCount: number
    lastError: string | null
  }
  heartbeat: {
    lastHeartbeat: string | null
    elapsedSeconds: number | null
    timeoutSeconds: number
    isMonitoring: boolean
    timeoutCount: number
    autoReloadEnabled: boolean
  }
  ffmpeg: {
    available: boolean
    path: string | null
    source: 'custom' | 'local' | 'system' | 'none'
    version: string | null
    customPath: string | null
    canAutoDownload: boolean
    downloading: boolean
  }
  activeFfmpegJobs: number
  memoryTotal: number
  memoryFree: number
}

interface DiagnosticLogFile {
  name: string
  truncated: boolean
  content: string
}

export function readClientDiagnostics() {
  return strictInvoke<ClientDiagnosticsInfo>('get_diagnostics_info')
}

export async function exportClientDiagnostics() {
  const exportedAt = new Date().toISOString()
  const targetPath = await save({
    title: '导出脱敏诊断包',
    defaultPath: `vtsuru-diagnostics-${exportedAt.slice(0, 19).replaceAll(':', '-')}.zip`,
    filters: [{ name: 'ZIP', extensions: ['zip'] }],
  })
  if (!targetPath) return false

  const [diagnostics, logs] = await Promise.all([
    readClientDiagnostics(),
    strictInvoke<DiagnosticLogFile[]>('read_diagnostic_logs', { maxBytesPerFile: 1024 * 1024 }),
  ])
  const { phase: danmakuPhase, mode: danmakuMode } = danmakuClientStore.getState()
  const zip = new JSZip()
  const summary = {
    diagnostics,
    obsConnected: obsStore.getState().connected,
    vtsConnected: vtsStore.getState().connected,
    exportedAt,
    runtime: {
      userAgent: navigator.userAgent,
      danmakuPhase,
      danmakuMode,
      webFetcherState: webFetcherStore.getState().state,
    },
  }
  zip.file('diagnostics.json', JSON.stringify(summary, null, 2))
  for (const { name, truncated, content } of logs) {
    const header = truncated ? '[日志超过大小上限，仅包含已脱敏的末尾部分]\n\n' : ''
    zip.file(`logs/${name}`, `${header}${content}`)
  }
  await writeFile(
    targetPath,
    await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }),
  )
  return true
}
