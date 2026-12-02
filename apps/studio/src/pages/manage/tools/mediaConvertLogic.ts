export type OutputFormat = 'mp4' | 'webm' | 'gif' | 'mp3' | 'm4a' | 'ogg' | 'opus' | 'wav'
type OutputKind = 'video' | 'gif' | 'audio'
type ChannelMode = 'keep' | 'mono' | 'stereo'
type VideoCodec = 'h264' | 'h265'
type RateMode = 'crf' | 'targetSize'
export type Rotate = 0 | 90 | 180 | 270

export interface FormatDef {
  value: OutputFormat
  label: string
  kind: OutputKind
  mime: string
}

export const MEDIA_FORMATS: ReadonlyArray<FormatDef> = [
  { value: 'mp4', label: 'MP4 视频 (H.264/H.265)', kind: 'video', mime: 'video/mp4' },
  { value: 'webm', label: 'WebM 视频 (VP9/Opus)', kind: 'video', mime: 'video/webm' },
  { value: 'gif', label: 'GIF 动图', kind: 'gif', mime: 'image/gif' },
  { value: 'mp3', label: 'MP3 音频', kind: 'audio', mime: 'audio/mpeg' },
  { value: 'm4a', label: 'M4A 音频 (AAC)', kind: 'audio', mime: 'audio/mp4' },
  { value: 'ogg', label: 'OGG 音频 (Vorbis)', kind: 'audio', mime: 'audio/ogg' },
  { value: 'opus', label: 'Opus 音频', kind: 'audio', mime: 'audio/ogg' },
  { value: 'wav', label: 'WAV 音频 (无损)', kind: 'audio', mime: 'audio/wav' },
]

export const formatMap = new Map(MEDIA_FORMATS.map((f) => [f.value, f]))

export interface ConvertSettings {
  format: OutputFormat
  streamCopy: boolean
  videoCodec: VideoCodec
  videoPreset: string
  rateMode: RateMode
  videoCrf: number
  targetSizeMb: number
  videoMaxWidth: number | null
  videoFps: number | null
  rotate: Rotate
  flipH: boolean
  flipV: boolean
  brightness: number
  contrast: number
  saturation: number
  sharpen: boolean
  deinterlace: boolean
  speed: number
  videoFadeIn: number
  videoFadeOut: number
  audioBitrate: number
  sampleRate: number | null
  channelMode: ChannelMode
  volume: number
  loudnorm: boolean
  audioFadeIn: number
  audioFadeOut: number
  highpass: number | null
  lowpass: number | null
  gifFps: number
  gifWidth: number
  gifLoop: boolean
  keepMetadata: boolean
}

export function createDefaultConvertSettings(): ConvertSettings {
  return {
    format: 'mp4',
    streamCopy: false,
    videoCodec: 'h264',
    videoPreset: 'veryfast',
    rateMode: 'crf',
    videoCrf: 28,
    targetSizeMb: 10,
    videoMaxWidth: 1280,
    videoFps: null,
    rotate: 0,
    flipH: false,
    flipV: false,
    brightness: 0,
    contrast: 1,
    saturation: 1,
    sharpen: false,
    deinterlace: false,
    speed: 1,
    videoFadeIn: 0,
    videoFadeOut: 0,
    audioBitrate: 128,
    sampleRate: null,
    channelMode: 'keep',
    volume: 100,
    loudnorm: false,
    audioFadeIn: 0,
    audioFadeOut: 0,
    highpass: null,
    lowpass: null,
    gifFps: 15,
    gifWidth: 480,
    gifLoop: true,
    keepMetadata: false,
  }
}

export const MEDIA_PRESETS: ReadonlyArray<{
  key: string
  label: string
  desc: string
  videoOnly?: boolean
  patch: Partial<ConvertSettings>
}> = [
  {
    key: 'compress',
    label: '压到最小',
    desc: 'H.264 高压缩，限制 720p',
    videoOnly: true,
    patch: {
      format: 'mp4',
      streamCopy: false,
      videoCrf: 30,
      videoMaxWidth: 1280,
      videoFps: 30,
      audioBitrate: 96,
    },
  },
  {
    key: 'remux',
    label: '无损快剪',
    desc: '不重编码流拷贝，秒速截取片段',
    videoOnly: true,
    patch: {
      format: 'mp4',
      streamCopy: true,
      videoMaxWidth: null,
      videoFps: null,
      rotate: 0,
      flipH: false,
      flipV: false,
      brightness: 0,
      contrast: 1,
      saturation: 1,
      sharpen: false,
      deinterlace: false,
      speed: 1,
      videoFadeIn: 0,
      videoFadeOut: 0,
      sampleRate: null,
      channelMode: 'keep',
      volume: 100,
      loudnorm: false,
      audioFadeIn: 0,
      audioFadeOut: 0,
      highpass: null,
      lowpass: null,
    },
  },
  {
    key: 'mp3',
    label: '提取 MP3',
    desc: '从视频/音频提取 192k 音轨',
    patch: { format: 'mp3', streamCopy: false, audioBitrate: 192, keepMetadata: true },
  },
  {
    key: 'gif',
    label: '转 GIF',
    desc: '480px / 15fps 动图',
    videoOnly: true,
    patch: { format: 'gif', streamCopy: false, gifWidth: 480, gifFps: 15, gifLoop: true },
  },
  {
    key: 'normalize',
    label: '响度标准化',
    desc: '统一音量，转 M4A',
    patch: { format: 'm4a', streamCopy: false, loudnorm: true, volume: 100, audioBitrate: 192 },
  },
]

export interface TrimRange {
  start: number | null
  end: number | null
}

export type ConvertEngine = 'webcodecs-hw' | 'webcodecs-sw' | 'webcodecs-copy' | 'ffmpeg'
export type AccelerationCapability = 'hardware' | 'software' | 'none'

function positive(value: number | null): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0
}

function effectiveDuration(srcDuration: number, trim: TrimRange, speed: number): number {
  const start = positive(trim.start)
  const end = positive(trim.end)
  const span = end > start ? end - start : Math.max(0.1, srcDuration - start)
  return Math.max(0.1, span / (speed || 1))
}

function hasVideoFilters(s: ConvertSettings): boolean {
  return (
    s.videoMaxWidth !== null ||
    s.videoFps !== null ||
    s.rotate !== 0 ||
    s.flipH ||
    s.flipV ||
    s.brightness !== 0 ||
    s.contrast !== 1 ||
    s.saturation !== 1 ||
    s.sharpen ||
    s.deinterlace ||
    s.speed !== 1 ||
    s.videoFadeIn > 0 ||
    s.videoFadeOut > 0
  )
}

function hasAudioFilters(s: ConvertSettings): boolean {
  return (
    s.speed !== 1 ||
    s.sampleRate !== null ||
    s.channelMode !== 'keep' ||
    s.loudnorm ||
    s.volume !== 100 ||
    s.audioFadeIn > 0 ||
    s.audioFadeOut > 0 ||
    s.highpass !== null ||
    s.lowpass !== null
  )
}

export function canStreamCopy(s: ConvertSettings): boolean {
  if (!s.streamCopy) return false
  const fmt = formatMap.get(s.format)
  if (!fmt || fmt.kind !== 'video') return false
  return !hasVideoFilters(s) && !hasAudioFilters(s)
}

function targetVideoBitrate(s: ConvertSettings, outDuration: number): number {
  const totalKbit = s.targetSizeMb * 8192
  const audioKbit = s.format === 'wav' ? 0 : s.audioBitrate * outDuration
  const videoKbit = (totalKbit - audioKbit) * 0.97
  return Math.max(64, Math.round(videoKbit / Math.max(0.1, outDuration)))
}

function atempoChain(speed: number): string[] {
  const steps: string[] = []
  let remaining = speed
  while (remaining > 2) {
    steps.push('atempo=2.0')
    remaining /= 2
  }
  while (remaining < 0.5) {
    steps.push('atempo=0.5')
    remaining *= 2
  }
  if (Math.abs(remaining - 1) > 0.001) steps.push(`atempo=${remaining.toFixed(3)}`)
  return steps
}

function audioFilterChain(s: ConvertSettings, outDuration: number): string[] {
  const f: string[] = []
  if (s.speed !== 1) f.push(...atempoChain(s.speed))
  if (s.highpass) f.push(`highpass=f=${s.highpass}`)
  if (s.lowpass) f.push(`lowpass=f=${s.lowpass}`)
  if (s.loudnorm) f.push('loudnorm')
  else if (s.volume !== 100) f.push(`volume=${(s.volume / 100).toFixed(2)}`)
  if (s.audioFadeIn > 0) f.push(`afade=t=in:st=0:d=${s.audioFadeIn}`)
  if (s.audioFadeOut > 0) {
    f.push(
      `afade=t=out:st=${Math.max(0, outDuration - s.audioFadeOut).toFixed(2)}:d=${s.audioFadeOut}`,
    )
  }
  return f
}

function videoFilterChain(
  s: ConvertSettings,
  width: number | null,
  fps: number | null,
  outDuration: number,
): string[] {
  const f: string[] = []
  if (s.deinterlace) f.push('yadif')
  if (width) f.push(`scale='min(${width},iw)':-2`)
  if (fps) f.push(`fps=${fps}`)
  if (s.speed !== 1) f.push(`setpts=${(1 / s.speed).toFixed(4)}*PTS`)
  if (s.rotate === 90) f.push('transpose=1')
  else if (s.rotate === 270) f.push('transpose=2')
  else if (s.rotate === 180) f.push('transpose=1,transpose=1')
  if (s.flipH) f.push('hflip')
  if (s.flipV) f.push('vflip')
  if (s.brightness !== 0 || s.contrast !== 1 || s.saturation !== 1) {
    f.push(`eq=brightness=${s.brightness}:contrast=${s.contrast}:saturation=${s.saturation}`)
  }
  if (s.sharpen) f.push('unsharp=5:5:1.0')
  if (s.videoFadeIn > 0) f.push(`fade=t=in:st=0:d=${s.videoFadeIn}`)
  if (s.videoFadeOut > 0) {
    f.push(
      `fade=t=out:st=${Math.max(0, outDuration - s.videoFadeOut).toFixed(2)}:d=${s.videoFadeOut}`,
    )
  }
  return f
}

export function buildFfmpegCommands(
  input: string,
  output: string,
  s: ConvertSettings,
  trim: TrimRange,
  srcDuration: number,
): Array<{ args: string[] }> {
  const fmt = formatMap.get(s.format)
  if (!fmt) return []
  const start = positive(trim.start)
  const end = positive(trim.end)
  const pre = start ? ['-ss', String(start)] : []
  const post = end > start ? ['-t', String(end - start)] : []
  const meta = s.keepMetadata ? [] : ['-map_metadata', '-1']
  const outDuration = effectiveDuration(srcDuration, trim, s.speed)

  if (fmt.kind === 'gif') {
    const extra = videoFilterChain(
      { ...s, videoFadeIn: 0, videoFadeOut: 0 },
      null,
      null,
      outDuration,
    ).filter((x) => !x.startsWith('scale') && !x.startsWith('fps'))
    const base = `fps=${s.gifFps},scale=${s.gifWidth}:-1:flags=lanczos`
    const chain = [base, ...extra].join(',')
    const palette = 'palette.png'
    return [
      {
        args: [
          ...pre,
          '-i',
          input,
          ...post,
          '-vf',
          `${chain},palettegen=stats_mode=diff`,
          '-y',
          palette,
        ],
      },
      {
        args: [
          ...pre,
          '-i',
          input,
          ...post,
          '-i',
          palette,
          '-lavfi',
          `${chain}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3`,
          '-loop',
          s.gifLoop ? '0' : '-1',
          '-y',
          output,
        ],
      },
    ]
  }

  const args = [...pre, '-i', input, ...post, ...meta]
  if (fmt.kind === 'audio') {
    args.push('-vn')
  } else if (canStreamCopy(s)) {
    args.push('-map', '0:v:0', '-map', '0:a?', '-c', 'copy')
    if (s.format === 'mp4') args.push('-movflags', '+faststart')
    args.push('-y', output)
    return [{ args }]
  } else {
    args.push('-map', '0:v:0', '-map', '0:a?')
    const vf = videoFilterChain(s, s.videoMaxWidth, s.videoFps, outDuration)
    if (vf.length) args.push('-vf', vf.join(','))
    if (s.format === 'webm') {
      args.push('-c:v', 'libvpx-vp9', '-deadline', 'good', '-cpu-used', '4', '-row-mt', '1')
      if (s.rateMode === 'targetSize') args.push('-b:v', `${targetVideoBitrate(s, outDuration)}k`)
      else args.push('-crf', String(s.videoCrf), '-b:v', '0')
    } else {
      args.push(
        '-c:v',
        s.videoCodec === 'h265' ? 'libx265' : 'libx264',
        '-preset',
        s.videoPreset,
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
      )
      if (s.rateMode === 'targetSize') args.push('-b:v', `${targetVideoBitrate(s, outDuration)}k`)
      else args.push('-crf', String(s.videoCrf))
    }
  }

  if (s.format === 'mp3') args.push('-c:a', 'libmp3lame')
  else if (s.format === 'm4a' || s.format === 'mp4') args.push('-c:a', 'aac')
  else if (s.format === 'ogg') args.push('-c:a', 'libvorbis')
  else if (s.format === 'opus' || s.format === 'webm') args.push('-c:a', 'libopus')
  else if (s.format === 'wav') args.push('-c:a', 'pcm_s16le')

  if (s.format !== 'wav') args.push('-b:a', `${s.audioBitrate}k`)
  if (s.sampleRate) args.push('-ar', String(s.sampleRate))
  if (s.channelMode === 'mono') args.push('-ac', '1')
  if (s.channelMode === 'stereo') args.push('-ac', '2')
  const af = audioFilterChain(s, outDuration)
  if (af.length) args.push('-af', af.join(','))

  args.push('-y', output)
  return [{ args }]
}

export function getWebCodecsFallbackReason(s: ConvertSettings): string | null {
  if (typeof VideoEncoder === 'undefined' || typeof VideoDecoder === 'undefined') {
    return '当前浏览器不支持 WebCodecs'
  }
  if (s.format === 'gif') return 'GIF 调色板编码由 FFmpeg 处理'
  if (s.format === 'mp3') return 'MP3 编码由 FFmpeg 处理'
  if (s.speed !== 1) return '倍速音画同步由 FFmpeg 处理'
  if (s.brightness !== 0 || s.contrast !== 1 || s.saturation !== 1) return '画面调色由 FFmpeg 处理'
  if (s.sharpen || s.deinterlace) return '锐化/去隔行滤镜由 FFmpeg 处理'
  if (s.videoFadeIn > 0 || s.videoFadeOut > 0) return '画面淡入淡出由 FFmpeg 处理'
  if (s.loudnorm || s.volume !== 100 || s.audioFadeIn > 0 || s.audioFadeOut > 0) {
    return '音频增益/淡入淡出由 FFmpeg 处理'
  }
  if (s.highpass !== null || s.lowpass !== null) return '音频滤波由 FFmpeg 处理'
  return null
}

export async function detectAccelerationCapability(): Promise<AccelerationCapability> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoDecoder === 'undefined') return 'none'
  try {
    const mb = await import('mediabunny')
    const probe = { width: 1280, height: 720, quality: new mb.Quality(0.5) }
    if (await mb.canEncodeVideo('avc', { ...probe, hardwareAcceleration: 'prefer-hardware' })) {
      return 'hardware'
    }
    if (await mb.canEncodeVideo('avc', { ...probe, hardwareAcceleration: 'no-preference' })) {
      return 'software'
    }
    return 'none'
  } catch {
    return 'none'
  }
}

export async function tryWebCodecsConvert(options: {
  file: File
  settings: ConvertSettings
  trim: TrimRange
  srcDuration: number
  onProgress?: (progress: number) => void
  signal?: AbortSignal
}): Promise<{ blob: Blob; engine: Exclude<ConvertEngine, 'ffmpeg'> } | null> {
  const { file, settings, trim, srcDuration, onProgress, signal } = options
  if (getWebCodecsFallbackReason(settings) !== null) return null
  const fmt = formatMap.get(settings.format)
  if (!fmt) return null

  const mb = await import('mediabunny')
  const createOutFmt = () => {
    switch (settings.format) {
      case 'mp4':
      case 'm4a':
        return new mb.Mp4OutputFormat({ fastStart: 'in-memory' })
      case 'webm':
        return new mb.WebMOutputFormat()
      case 'ogg':
      case 'opus':
        return new mb.OggOutputFormat()
      case 'wav':
        return new mb.WavOutputFormat()
      default:
        return null
    }
  }
  const outFmt = createOutFmt()
  if (!outFmt) return null

  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS })
  let activeConv: Awaited<ReturnType<typeof mb.Conversion.init>> | null = null
  const abortHandler = () => {
    void activeConv?.cancel()
  }
  signal?.addEventListener('abort', abortHandler)

  try {
    const start = positive(trim.start)
    const end = positive(trim.end)
    const trimOpt =
      start || end > start
        ? { start: start || undefined, end: end > start ? end : undefined }
        : undefined
    const tagsOpt = settings.keepMetadata ? undefined : {}

    if (canStreamCopy(settings)) {
      const target = new mb.BufferTarget()
      const copyOutFmt = createOutFmt()!
      const copyConv = await mb.Conversion.init({
        input,
        output: new mb.Output({ format: copyOutFmt, target }),
        tracks: 'primary',
        trim: trimOpt,
        tags: tagsOpt,
        copy: { mode: 'forced' },
        showWarnings: false,
      })
      if (copyConv.isValid && copyConv.discardedTracks.length === 0) {
        activeConv = copyConv
        copyConv.onProgress = (p) => onProgress?.(p)
        await copyConv.execute()
        if (target.buffer) {
          return {
            blob: new Blob([target.buffer], { type: fmt.mime }),
            engine: 'webcodecs-copy',
          }
        }
      }
    }

    const outDuration = effectiveDuration(srcDuration, trim, settings.speed)
    let usedHw = false
    let encodedVideo = false
    const toEven = (n: number) => Math.max(2, Math.floor(n / 2) * 2)
    const crfToQuality = (crf: number) =>
      Math.max(0.05, Math.min(0.95, 0.85 - ((crf - 18) / 18) * 0.8))

    const videoOption =
      fmt.kind === 'audio'
        ? { discard: true as const }
        : async (track: import('mediabunny').InputVideoTrack) => {
            const codec =
              settings.format === 'webm'
                ? ('vp9' as const)
                : settings.videoCodec === 'h265'
                  ? ('hevc' as const)
                  : ('avc' as const)
            const rotate = (
              settings.flipV ? (settings.rotate + 180) % 360 : settings.rotate
            ) as import('mediabunny').Rotation
            const flip = settings.flipV ? !settings.flipH : settings.flipH
            const [dw, dh] = await Promise.all([track.getDisplayWidth(), track.getDisplayHeight()])
            const swapped = rotate === 90 || rotate === 270
            const baseW = swapped ? dh : dw
            const baseH = swapped ? dw : dh
            const shouldScale = settings.videoMaxWidth !== null && baseW > settings.videoMaxWidth
            const width = shouldScale
              ? toEven(settings.videoMaxWidth!)
              : baseW % 2 !== 0
                ? toEven(baseW)
                : undefined
            const probeW = width ?? toEven(baseW)
            const probeH = width ? toEven((baseH * width) / baseW) : toEven(baseH)
            const quality =
              settings.rateMode === 'targetSize'
                ? new mb.Quality({ bitrate: targetVideoBitrate(settings, outDuration) * 1000 })
                : new mb.Quality(crfToQuality(settings.videoCrf))
            const hw = await mb.canEncodeVideo(codec, {
              width: probeW,
              height: probeH,
              quality,
              frameRate: settings.videoFps ?? undefined,
              hardwareAcceleration: 'prefer-hardware',
            })
            encodedVideo = true
            usedHw = hw
            return {
              codec,
              width,
              frameRate: settings.videoFps ?? undefined,
              rotate,
              flip,
              allowTransformationMetadata: false,
              quality,
              hardwareAcceleration: hw ? ('prefer-hardware' as const) : ('no-preference' as const),
              forceTranscode: true,
            }
          }

    const audioOption = async () => {
      const codec =
        settings.format === 'mp4' || settings.format === 'm4a'
          ? ('aac' as const)
          : settings.format === 'webm' || settings.format === 'opus'
            ? ('opus' as const)
            : settings.format === 'ogg'
              ? ('vorbis' as const)
              : ('pcm-s16' as const)
      const numberOfChannels =
        settings.channelMode === 'mono' ? 1 : settings.channelMode === 'stereo' ? 2 : undefined
      const quality =
        codec === 'pcm-s16' ? undefined : new mb.Quality({ bitrate: settings.audioBitrate * 1000 })
      return {
        codec,
        numberOfChannels,
        sampleRate: settings.sampleRate ?? undefined,
        quality,
        forceTranscode: codec === 'pcm-s16' || quality !== undefined,
      }
    }

    const target = new mb.BufferTarget()
    const conv = await mb.Conversion.init({
      input,
      output: new mb.Output({ format: createOutFmt()!, target }),
      tracks: 'primary',
      video: videoOption,
      audio: audioOption,
      trim: trimOpt,
      tags: tagsOpt,
      showWarnings: false,
    })

    if (!conv.isValid) return null
    activeConv = conv
    conv.onProgress = (p) => onProgress?.(p)
    await conv.execute()
    if (!target.buffer) return null

    return {
      blob: new Blob([target.buffer], { type: fmt.mime }),
      engine: encodedVideo && usedHw ? 'webcodecs-hw' : 'webcodecs-sw',
    }
  } catch (err) {
    if (signal?.aborted) throw err
    return null
  } finally {
    signal?.removeEventListener('abort', abortHandler)
    input.dispose()
  }
}
