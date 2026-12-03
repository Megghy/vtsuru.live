import { strictInvoke } from './runtime'

interface FfmpegJobStatus {
  id: string
  state: 'running' | 'stopped' | 'failed'
  message?: string
  exitCode?: number | null
}

interface FfmpegJob {
  job: FfmpegJobStatus
  token: string
  wsBaseUrl: string
}

export function spawnFfmpegJob(label: string, args: string[], stdout: 'null' | 'pipe' = 'null') {
  return strictInvoke<FfmpegJob>('spawn_ffmpeg_job', {
    request: { label, args, stdin: 'null', stdout, stderr: 'null' },
  })
}

export function stopFfmpegJob(id: string) {
  return strictInvoke<FfmpegJobStatus>('stop_ffmpeg_job', { id })
}

export function getFfmpegJob(id: string) {
  return strictInvoke<FfmpegJobStatus>('get_ffmpeg_job', { id })
}
