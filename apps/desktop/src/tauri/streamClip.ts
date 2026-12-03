import { appLocalDataDir, join, videoDir } from '@tauri-apps/api/path'
import {
  copyFile,
  exists,
  mkdir,
  readTextFile,
  remove,
  rename,
  stat,
  writeTextFile,
} from '@tauri-apps/plugin-fs'

import { getFfmpegJob, spawnFfmpegJob, stopFfmpegJob } from './ffmpeg'
import {
  clipBufferArgs,
  clipConcatManifest,
  clipExportArgs,
  selectClipSegments,
} from './streamClipFormat'

export interface ClipBuffer {
  id: string
  directory: string
  playlist: string
}

export async function startClipBuffer(
  source: string,
  bufferSeconds: number,
  segmentSeconds: number,
): Promise<ClipBuffer> {
  const directory = await join(await appLocalDataDir(), 'stream-clip-buffer', crypto.randomUUID())
  await mkdir(directory, { recursive: true })
  try {
    const [playlist, segmentPattern] = await Promise.all([
      join(directory, 'buffer.m3u8'),
      join(directory, 'segment_%08d.ts'),
    ])
    const { job } = await spawnFfmpegJob(
      'stream-clip-buffer',
      clipBufferArgs(source, segmentPattern, playlist, segmentSeconds, bufferSeconds),
    )
    return { id: job.id, directory, playlist }
  } catch (error) {
    await remove(directory, { recursive: true }).catch(() => undefined)
    throw error
  }
}

export async function releaseClipBuffer(buffer: ClipBuffer): Promise<void> {
  await stopFfmpegJob(buffer.id)
  await removeClipBufferFiles(buffer)
}

export function removeClipBufferFiles(buffer: ClipBuffer): Promise<void> {
  return remove(buffer.directory, { recursive: true })
}

async function waitForExport(id: string): Promise<void> {
  const deadline = Date.now() + 60_000
  do {
    const status = await getFfmpegJob(id)
    if (status.state !== 'running') {
      if (status.state === 'stopped' && status.exitCode === 0) return
      throw new Error(status.message || `FFmpeg 切片导出失败 (${status.exitCode ?? status.state})`)
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  } while (Date.now() < deadline)
  throw new Error('FFmpeg 切片导出超时')
}

export async function exportClip(
  buffer: ClipBuffer,
  label: string,
  seconds: number,
  outputDir: string,
) {
  if (!(await exists(buffer.playlist))) throw new Error('缓存尚未产生完整视频分片')
  const segments = selectClipSegments(await readTextFile(buffer.playlist), seconds)
  if (!segments.length) throw new Error('缓存尚未产生完整视频分片')

  const id = crypto.randomUUID()
  const directory = outputDir.trim() || (await join(await videoDir(), 'VTsuruClips'))
  const [staging, pending, path] = await Promise.all([
    join(buffer.directory, `export_${id}`),
    join(directory, `clip_${id}.part.mp4`),
    join(directory, `clip_${Date.now()}_${id}.mp4`),
  ])
  let jobId: string | undefined
  let published = false
  try {
    await mkdir(directory, { recursive: true })
    await mkdir(staging, { recursive: true })
    const manifest = await join(staging, 'segments.ffconcat')
    // HLS publishes the playlist only after the associated segment is complete.
    const copies = await Promise.allSettled(
      segments.map(async ({ name }) => {
        const [from, to] = await Promise.all([join(buffer.directory, name), join(staging, name)])
        await copyFile(from, to)
      }),
    )
    const failed = copies.find((copy) => copy.status === 'rejected')
    if (failed) throw failed.reason
    await writeTextFile(manifest, clipConcatManifest(segments))
    const { job } = await spawnFfmpegJob('stream-clip-export', clipExportArgs(manifest, pending))
    jobId = job.id
    await waitForExport(jobId)
    jobId = undefined
    const file = await stat(pending)
    if (!file.isFile || file.size === 0) throw new Error('FFmpeg 未生成可用的切片')
    await rename(pending, path)
    published = true
    return {
      id,
      label,
      path,
      durationSeconds: Math.round(segments.reduce((sum, segment) => sum + segment.duration, 0)),
      createdAt: Date.now(),
    }
  } finally {
    if (jobId) await stopFfmpegJob(jobId).catch(() => undefined)
    if (!published) await remove(pending).catch(() => undefined)
    await remove(staging, { recursive: true }).catch(() => undefined)
  }
}
