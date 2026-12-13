import {
  ALL_FORMATS,
  type AudioCodec,
  AudioSample,
  AudioSampleSink,
  BlobSource,
  BufferTarget,
  canEncodeAudio,
  canEncodeVideo,
  CanvasSink,
  Conversion,
  Input,
  Mp4OutputFormat,
  OggOutputFormat,
  Output,
  Quality,
} from 'mediabunny'

export type PreviewMediaKind = 'audio' | 'video'

export interface InspectedMediaInfo {
  kind: PreviewMediaKind
  duration: number
  width: number | null
  height: number | null
  hasAudio: boolean
  size: number
}

export interface MediaClipOptions {
  file: File
  kind: PreviewMediaKind
  startSec: number
  endSec: number
  fadeInSec?: number
  fadeOutSec?: number
  maxBytes?: number
  maxVideoWidth?: number
  onProgress?: (progress: number) => void
}

export interface MediaClipResult {
  file: File
  durationSec: number
  engine: 'webcodecs' | 'ffmpeg'
}

export interface ParsedBiliInput {
  bvid: string
  page: number
  startTime: number | null
}

const AUDIO_EXT_RE = /\.(?:mp3|wav|ogg|aac|flac|m4a|m4b|m4p|opus)$/i
const VIDEO_EXT_RE = /\.(?:mp4|webm|mov|avi|mkv|m4v)$/i
const BVID_RE = /BV[0-9A-Za-z]{10}/
const AAC_STANDARD_BITRATES = [96_000, 128_000, 160_000, 192_000]

export const PREVIEW_MAX_BYTES = 20 * 1024 * 1024
export const PREVIEW_AUDIO_ACCEPT = '.mp3,.wav,.ogg,.aac,.flac,.m4a,.opus,audio/*'
export const PREVIEW_VIDEO_ACCEPT = '.mp4,.webm,.mov,.mkv,.m4v,video/*'
export const PREVIEW_ALL_ACCEPT = `${PREVIEW_AUDIO_ACCEPT},${PREVIEW_VIDEO_ACCEPT}`

export function detectMediaKindFromFile(file: File): PreviewMediaKind | null {
  if (file.type.startsWith('video/')) return 'video'
  if (file.type.startsWith('audio/')) return 'audio'
  if (VIDEO_EXT_RE.test(file.name)) return 'video'
  if (AUDIO_EXT_RE.test(file.name)) return 'audio'
  return null
}

export function parseBiliPreviewInput(raw: string): ParsedBiliInput | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const match = BVID_RE.exec(trimmed)
  if (!match) return null

  let page = 1
  let startTime: number | null = null
  try {
    const parsedUrl = new URL(trimmed)
    const p = Number(parsedUrl.searchParams.get('p'))
    if (Number.isFinite(p) && p >= 1) {
      page = Math.min(999, Math.floor(p))
    }
    const t = Number(parsedUrl.searchParams.get('t'))
    if (Number.isFinite(t) && t > 0) {
      startTime = Math.min(86400, Math.floor(t))
    }
  } catch {
    // 允许直接输入裸 BV 号
  }
  return { bvid: match[0], page, startTime }
}

export function formatClockTime(seconds: number, withDecimals = false): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0)
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  if (withDecimals) {
    return `${mins}:${secs.toFixed(1).padStart(4, '0')}`
  }
  return `${mins}:${String(Math.floor(secs)).padStart(2, '0')}`
}

function readDurationViaElement(file: File, kind: PreviewMediaKind): Promise<InspectedMediaInfo> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const el = document.createElement(kind === 'video' ? 'video' : 'audio')
    el.preload = 'metadata'
    el.onloadedmetadata = () => {
      const duration = Number.isFinite(el.duration) ? el.duration : 0
      const width = kind === 'video' ? (el as HTMLVideoElement).videoWidth || null : null
      const height = kind === 'video' ? (el as HTMLVideoElement).videoHeight || null : null
      URL.revokeObjectURL(url)
      resolve({
        kind,
        duration,
        width,
        height,
        hasAudio: true,
        size: file.size,
      })
    }
    el.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('无法读取媒体时长，请检查文件格式'))
    }
    el.src = url
  })
}

export async function inspectMediaFile(file: File): Promise<InspectedMediaInfo> {
  const fallbackKind = detectMediaKindFromFile(file) ?? 'audio'
  const input = new Input({
    source: new BlobSource(file),
    formats: ALL_FORMATS,
  })
  try {
    const [videoTrack, audioTrack, duration] = await Promise.all([
      input.getPrimaryVideoTrack(),
      input.getPrimaryAudioTrack(),
      input.computeDuration(),
    ])
    const kind: PreviewMediaKind = videoTrack ? 'video' : 'audio'
    const [width, height] = videoTrack
      ? await Promise.all([videoTrack.getDisplayWidth(), videoTrack.getDisplayHeight()])
      : [null, null]
    if (Number.isFinite(duration) && duration > 0) {
      return {
        kind,
        duration,
        width,
        height,
        hasAudio: Boolean(audioTrack),
        size: file.size,
      }
    }
    return await readDurationViaElement(file, kind)
  } catch {
    return await readDurationViaElement(file, fallbackKind)
  } finally {
    input.dispose()
  }
}

/**
 * 通过 mediabunny 稀疏采样音频峰值，支持数百 MB 无损长音频而不把整文件 PCM 解进内存。
 */
export async function extractAudioPeaks(file: File, barCount = 240): Promise<number[] | null> {
  const input = new Input({
    source: new BlobSource(file),
    formats: ALL_FORMATS,
  })
  try {
    const audioTrack = await input.getPrimaryAudioTrack()
    if (!audioTrack || !(await audioTrack.canDecode())) return null
    const duration = await audioTrack.computeDuration()
    if (!Number.isFinite(duration) || duration <= 0) return null

    const count = Math.max(32, Math.min(480, barCount))
    const step = duration / count
    const timestamps = Array.from({ length: count }, (_, i) => Math.min(duration - 0.01, (i + 0.5) * step))
    const sink = new AudioSampleSink(audioTrack)
    const peaks: number[] = []

    for await (const sample of sink.samplesAtTimestamps(timestamps)) {
      if (!sample) {
        peaks.push(0)
        continue
      }
      try {
        const frames = sample.numberOfFrames
        const buf = new Float32Array(frames)
        sample.copyTo(buf, { planeIndex: 0, format: 'f32-planar' })
        let peak = 0
        const stride = Math.max(1, Math.floor(frames / 128))
        for (let i = 0; i < frames; i += stride) {
          const amp = Math.abs(buf[i])
          if (amp > peak) peak = amp
        }
        peaks.push(peak)
      } finally {
        sample.close()
      }
    }

    if (!peaks.length) return null
    const maxPeak = Math.max(...peaks, 0.05)
    return peaks.map((v) => Number(Math.min(1, v / maxPeak).toFixed(3)))
  } catch {
    return null
  } finally {
    input.dispose()
  }
}

/**
 * 通过 mediabunny CanvasSink 按时间均匀抽取视频缩略图胶片条。
 */
export async function extractVideoFilmstrip(file: File, frameCount = 10, height = 56): Promise<string[]> {
  const input = new Input({
    source: new BlobSource(file),
    formats: ALL_FORMATS,
  })
  const frames: string[] = []
  try {
    const videoTrack = await input.getPrimaryVideoTrack()
    if (!videoTrack || !(await videoTrack.canDecode())) return []
    const duration = await videoTrack.computeDuration()
    if (!Number.isFinite(duration) || duration <= 0) return []

    const count = Math.max(4, Math.min(16, frameCount))
    const step = duration / count
    const timestamps = Array.from({ length: count }, (_, i) => Math.max(0, Math.min(duration - 0.05, (i + 0.5) * step)))
    const sink = new CanvasSink(videoTrack, { height })

    for await (const wrapped of sink.canvasesAtTimestamps(timestamps)) {
      if (!wrapped) continue
      const canvas = wrapped.canvas
      if (canvas instanceof HTMLCanvasElement) {
        frames.push(canvas.toDataURL('image/jpeg', 0.72))
      } else if (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas) {
        const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.72 })
        frames.push(URL.createObjectURL(blob))
      }
    }
    return frames
  } catch {
    for (const frame of frames) {
      if (frame.startsWith('blob:')) URL.revokeObjectURL(frame)
    }
    return []
  } finally {
    input.dispose()
  }
}

function applyFadeEnvelope(
  sample: AudioSample,
  clipDurationSec: number,
  fadeInSec: number,
  fadeOutSec: number,
): AudioSample {
  if (fadeInSec <= 0 && fadeOutSec <= 0) return sample
  const t0 = sample.timestamp
  const t1 = t0 + sample.duration
  const inFadeIn = fadeInSec > 0 && t0 < fadeInSec
  const inFadeOut = fadeOutSec > 0 && t1 > clipDurationSec - fadeOutSec
  if (!inFadeIn && !inFadeOut) return sample

  const channels = sample.numberOfChannels
  const frames = sample.numberOfFrames
  const sampleRate = sample.sampleRate
  const planar = new Float32Array(channels * frames)

  for (let ch = 0; ch < channels; ch++) {
    const slice = planar.subarray(ch * frames, (ch + 1) * frames)
    sample.copyTo(slice, { planeIndex: ch, format: 'f32-planar' })
    for (let i = 0; i < frames; i++) {
      const t = t0 + i / sampleRate
      let gain = 1
      if (fadeInSec > 0 && t < fadeInSec) {
        const ratio = Math.max(0, Math.min(1, t / fadeInSec))
        gain *= 0.5 - 0.5 * Math.cos(Math.PI * ratio)
      }
      if (fadeOutSec > 0 && t > clipDurationSec - fadeOutSec) {
        const rem = Math.max(0, Math.min(1, (clipDurationSec - t) / fadeOutSec))
        gain *= 0.5 - 0.5 * Math.cos(Math.PI * rem)
      }
      slice[i] *= gain
    }
  }

  sample.close()
  return new AudioSample({
    data: planar,
    format: 'f32-planar',
    numberOfChannels: channels,
    sampleRate,
    timestamp: t0,
  })
}

async function resolveAudioBitrateQuality(
  codec: AudioCodec,
  targetBps: number,
  numberOfChannels: number,
  sampleRate: number,
): Promise<Quality> {
  const direct = new Quality({ bitrate: targetBps })
  if (codec !== 'aac') return direct
  if (await canEncodeAudio('aac', { numberOfChannels, sampleRate, quality: direct })) {
    return direct
  }
  const sorted = AAC_STANDARD_BITRATES.toSorted((a, b) => Math.abs(a - targetBps) - Math.abs(b - targetBps))
  for (const bps of sorted) {
    const candidate = new Quality({ bitrate: bps })
    if (await canEncodeAudio('aac', { numberOfChannels, sampleRate, quality: candidate })) {
      return candidate
    }
  }
  return direct
}

function buildClipFileName(originalName: string, ext: string): string {
  const stem = originalName.replace(/\.[^.]+$/, '').slice(0, 48) || 'preview'
  return `${stem}_preview.${ext}`
}

async function clipWithWebCodecs(options: MediaClipOptions): Promise<MediaClipResult | null> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioDecoder === 'undefined') return null
  if (options.kind === 'video' && (typeof VideoEncoder === 'undefined' || typeof VideoDecoder === 'undefined')) {
    return null
  }

  const clipDuration = Math.max(0.5, options.endSec - options.startSec)
  const fadeIn = Math.min(options.fadeInSec ?? 0, clipDuration * 0.45)
  const fadeOut = Math.min(options.fadeOutSec ?? 0, clipDuration * 0.45)
  const maxBytes = options.maxBytes ?? PREVIEW_MAX_BYTES
  const targetBytes = Math.floor(maxBytes * 0.88)

  const input = new Input({
    source: new BlobSource(options.file),
    formats: ALL_FORMATS,
  })

  try {
    const audioTrack = await input.getPrimaryAudioTrack()
    const videoTrack = options.kind === 'video' ? await input.getPrimaryVideoTrack() : null
    if (options.kind === 'video' && !videoTrack) return null
    if (options.kind === 'audio' && !audioTrack) return null

    const hasFade = fadeIn > 0 || fadeOut > 0
    const channels = audioTrack?.numberOfChannels ?? 2
    const sampleRate = audioTrack?.sampleRate ?? 48_000

    let outputFormat: Mp4OutputFormat | OggOutputFormat
    let audioCodec: AudioCodec
    let ext: string
    let mime: string

    if (options.kind === 'video') {
      outputFormat = new Mp4OutputFormat({ fastStart: 'in-memory' })
      audioCodec = 'aac'
      ext = 'mp4'
      mime = 'video/mp4'
    } else if (await canEncodeAudio('aac', { numberOfChannels: channels, sampleRate, quality: new Quality({ bitrate: 128_000 }) })) {
      outputFormat = new Mp4OutputFormat({ fastStart: 'in-memory' })
      audioCodec = 'aac'
      ext = 'm4a'
      mime = 'audio/mp4'
    } else if (await canEncodeAudio('opus', { numberOfChannels: channels, sampleRate, quality: new Quality({ bitrate: 128_000 }) })) {
      outputFormat = new OggOutputFormat()
      audioCodec = 'opus'
      ext = 'ogg'
      mime = 'audio/ogg'
    } else {
      return null
    }

    // 按目标上限与时长自适应音频码率（ASMR 优先保证 128–192kbps 音质）
    const audioTargetBps =
      options.kind === 'audio'
        ? Math.max(64_000, Math.min(192_000, Math.floor((targetBytes * 8) / clipDuration)))
        : 128_000

    const target = new BufferTarget()
    const output = new Output({ format: outputFormat, target })

    const conversion = await Conversion.init({
      input,
      output,
      tracks: 'primary',
      trim: {
        start: options.startSec,
        end: options.endSec,
      },
      tags: {},
      video:
        options.kind === 'audio'
          ? { discard: true }
          : async (track) => {
              const [displayW, displayH] = await Promise.all([track.getDisplayWidth(), track.getDisplayHeight()])
              const maxWidth = options.maxVideoWidth ?? 1280
              const width = displayW > maxWidth ? Math.max(2, Math.floor(maxWidth / 2) * 2) : Math.max(2, Math.floor(displayW / 2) * 2)
              const height = Math.max(2, Math.floor(((displayH * width) / Math.max(1, displayW)) / 2) * 2)
              const totalBps = Math.floor((targetBytes * 8) / clipDuration)
              const videoBps = Math.max(350_000, Math.min(3_500_000, totalBps - audioTargetBps))
              const bitrateQuality = new Quality({ bitrate: videoBps })
              const hwOk = await canEncodeVideo('avc', {
                width,
                height,
                bitrate: videoBps,
                hardwareAcceleration: 'prefer-hardware',
              })
              return {
                codec: 'avc',
                width: displayW > maxWidth ? width : undefined,
                bitrate: bitrateQuality,
                hardwareAcceleration: hwOk ? 'prefer-hardware' : 'no-preference',
              }
            },
      audio: audioTrack
        ? async (track) => {
            const quality = await resolveAudioBitrateQuality(
              audioCodec,
              audioTargetBps,
              track.numberOfChannels,
              track.sampleRate,
            )
            return {
              codec: audioCodec,
              bitrate: quality,
              process: hasFade ? (sample) => applyFadeEnvelope(sample, clipDuration, fadeIn, fadeOut) : undefined,
            }
          }
        : { discard: true },
      showWarnings: false,
    })

    if (!conversion.isValid) return null
    conversion.onProgress = (p) => options.onProgress?.(Math.min(0.99, Math.max(0, p)))
    await conversion.execute()
    if (!target.buffer) return null

    const blob = new Blob([target.buffer], { type: mime })
    return {
      file: new File([blob], buildClipFileName(options.file.name, ext), { type: mime }),
      durationSec: Math.max(1, Math.round(clipDuration)),
      engine: 'webcodecs',
    }
  } catch (err) {
    console.warn('[mediaClipEngine] WebCodecs 裁剪失败，准备回退 FFmpeg:', err)
    return null
  } finally {
    input.dispose()
  }
}

async function clipWithFfmpegFallback(options: MediaClipOptions): Promise<MediaClipResult> {
  const [{ FFmpeg }, { fetchFile }] = await Promise.all([import('@ffmpeg/ffmpeg'), import('@ffmpeg/util')])
  const ffmpeg = new FFmpeg()
  const ffmpegCoreBaseURL = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm'
  const clipDuration = Math.max(0.5, options.endSec - options.startSec)
  const fadeIn = Math.min(options.fadeInSec ?? 0, clipDuration * 0.45)
  const fadeOut = Math.min(options.fadeOutSec ?? 0, clipDuration * 0.45)
  const inExt = options.file.name.split('.').pop()?.toLowerCase() || (options.kind === 'video' ? 'mp4' : 'mp3')
  const inName = `input.${inExt}`
  const outExt = options.kind === 'video' ? 'mp4' : 'm4a'
  const outName = `output.${outExt}`

  try {
    ffmpeg.on('progress', ({ progress }) => {
      if (Number.isFinite(progress)) {
        options.onProgress?.(Math.min(0.99, Math.max(0, progress)))
      }
    })
    await ffmpeg.load({
      coreURL: `${ffmpegCoreBaseURL}/ffmpeg-core.js`,
      wasmURL: `${ffmpegCoreBaseURL}/ffmpeg-core.wasm`,
    })

    await ffmpeg.writeFile(inName, await fetchFile(options.file))

    const afParts: string[] = []
    if (fadeIn > 0) afParts.push(`afade=t=in:st=0:d=${fadeIn.toFixed(2)}`)
    if (fadeOut > 0) afParts.push(`afade=t=out:st=${Math.max(0, clipDuration - fadeOut).toFixed(2)}:d=${fadeOut.toFixed(2)}`)

    const args: string[] = [
      '-ss',
      options.startSec.toFixed(2),
      '-t',
      clipDuration.toFixed(2),
      '-i',
      inName,
    ]

    if (options.kind === 'video') {
      args.push('-vf', `scale='min(${options.maxVideoWidth ?? 1280},iw)':-2`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26')
      if (afParts.length) args.push('-af', afParts.join(','))
      args.push('-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', outName)
    } else {
      args.push('-vn')
      if (afParts.length) args.push('-af', afParts.join(','))
      args.push('-c:a', 'aac', '-b:a', '160k', outName)
    }

    await ffmpeg.exec(args)
    const data = (await ffmpeg.readFile(outName)) as Uint8Array
    const mime = options.kind === 'video' ? 'video/mp4' : 'audio/mp4'
    const blob = new Blob([new Uint8Array(data)], { type: mime })
    return {
      file: new File([blob], buildClipFileName(options.file.name, outExt), { type: mime }),
      durationSec: Math.max(1, Math.round(clipDuration)),
      engine: 'ffmpeg',
    }
  } finally {
    try {
      await ffmpeg.deleteFile(inName)
      await ffmpeg.deleteFile(outName)
    } catch {
      // 忽略清理异常
    }
    ffmpeg.terminate()
  }
}

export async function clipMediaFile(options: MediaClipOptions): Promise<MediaClipResult> {
  const webcodecs = await clipWithWebCodecs(options)
  if (webcodecs) {
    options.onProgress?.(1)
    return webcodecs
  }
  const fallback = await clipWithFfmpegFallback(options)
  options.onProgress?.(1)
  return fallback
}
