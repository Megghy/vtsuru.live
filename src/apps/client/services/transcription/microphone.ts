export interface MicrophoneDevice {
  deviceId: string
  label: string
}

export interface MicrophoneAudioJob {
  deviceId: string
  deviceLabel: string
  stop: () => Promise<void>
}

export interface StartMicrophoneOptions {
  deviceId?: string
  sampleRate: number
  onAudio: (chunk: Uint8Array) => void
  onError: (error: Error) => void
  onFallbackToDefault?: () => void
}

const WORKLET_PROCESSOR_NAME = 'vtsuru-transcription-mic'
const WORKLET_CODE = `
class TranscriptionMicProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this._buf = new Float32Array(1024)
    this._offset = 0
  }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0]
    if (!channel || !channel.length) return true
    let offset = 0
    while (offset < channel.length) {
      const space = this._buf.length - this._offset
      const take = Math.min(space, channel.length - offset)
      this._buf.set(channel.subarray(offset, offset + take), this._offset)
      this._offset += take
      offset += take
      if (this._offset >= this._buf.length) {
        const chunk = this._buf
        this._buf = new Float32Array(1024)
        this._offset = 0
        this.port.postMessage(chunk, [chunk.buffer])
      }
    }
    return true
  }
}
registerProcessor('${WORKLET_PROCESSOR_NAME}', TranscriptionMicProcessor)
`

export function isMicrophoneSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof AudioContext !== 'undefined'
  )
}

export interface MicrophoneProbeResult {
  devices: MicrophoneDevice[]
  hasAudioInput: boolean
}

export async function probeMicrophoneDevices(): Promise<MicrophoneProbeResult> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return { devices: [], hasAudioInput: false }
  }
  const devices = await navigator.mediaDevices.enumerateDevices()
  const seen = new Set<string>()
  const result: MicrophoneDevice[] = []
  let hasAudioInput = false
  let unnamedIndex = 1
  for (const item of devices) {
    if (item.kind !== 'audioinput') continue
    hasAudioInput = true
    if (!item.deviceId || item.deviceId === 'default' || seen.has(item.deviceId)) continue
    seen.add(item.deviceId)
    result.push({
      deviceId: item.deviceId,
      label: item.label?.trim() || `麦克风 ${unnamedIndex++}`,
    })
  }
  return { devices: result, hasAudioInput }
}

export async function listMicrophoneDevices(): Promise<MicrophoneDevice[]> {
  return (await probeMicrophoneDevices()).devices
}

function clampToInt16(sample: number): number {
  const clamped = Math.max(-1, Math.min(1, sample))
  return clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff)
}

export class Pcm16Resampler {
  private readonly ratio: number
  private position = 0
  private lastSample = 0

  constructor(
    private readonly sourceSampleRate: number,
    private readonly targetSampleRate: number,
  ) {
    this.ratio = sourceSampleRate / targetSampleRate
  }

  process(input: Float32Array): Uint8Array {
    if (input.length === 0) return new Uint8Array(0)

    if (this.sourceSampleRate === this.targetSampleRate) {
      const pcm = new Int16Array(input.length)
      for (let i = 0; i < input.length; i++) {
        pcm[i] = clampToInt16(input[i])
      }
      return new Uint8Array(pcm.buffer)
    }

    const out: number[] = []
    let pos = this.position

    while (pos < input.length) {
      const index = Math.floor(pos)
      const frac = pos - index
      const s0 = index < 0 ? this.lastSample : input[index]
      const nextIndex = index + 1
      if (nextIndex >= input.length) break
      const s1 = input[nextIndex]
      out.push(clampToInt16(s0 + (s1 - s0) * frac))
      pos += this.ratio
    }

    this.lastSample = input[input.length - 1]
    this.position = pos - input.length

    const pcm = Int16Array.from(out)
    return new Uint8Array(pcm.buffer)
  }
}

function formatMicrophoneError(error: unknown): Error {
  const name = error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return new Error('未授予本地麦克风访问权限，请在系统或客户端设置中允许麦克风权限')
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return new Error('未检测到可用的本地麦克风设备（请检查系统录音设备，或切换为直播间音频流）')
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return new Error('本地麦克风无法读取，可能已被其他应用独占')
  }
  return error instanceof Error ? error : new Error(String(error))
}

function isConstraintOrNotFoundError(error: unknown): boolean {
  const name = error instanceof Error ? error.name : ''
  return name === 'OverconstrainedError' || name === 'NotFoundError' || name === 'DevicesNotFoundError'
}

async function acquireMicrophoneStream(deviceId?: string): Promise<{ stream: MediaStream; fellBack: boolean }> {
  const hasSpecificDevice = Boolean(deviceId && deviceId !== 'default')

  const requestWithProcessing = (target?: string) =>
    navigator.mediaDevices.getUserMedia({
      audio: {
        ...(target && target !== 'default' ? { deviceId: { exact: target } } : {}),
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    })

  // 1. 优先带回声消除/降噪约束请求指定或默认设备（不强限 channelCount，避免双声道声卡/虚拟麦被拒）
  try {
    return { stream: await requestWithProcessing(deviceId), fellBack: false }
  } catch (error) {
    if (!isConstraintOrNotFoundError(error)) throw error
  }

  // 2. 若指定了具体设备，尝试去掉音频处理约束再试同一设备
  if (hasSpecificDevice) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: { exact: deviceId } },
        video: false,
      })
      return { stream, fellBack: false }
    } catch (error) {
      if (!isConstraintOrNotFoundError(error)) throw error
    }
  }

  // 3. 回退到最宽松的系统默认麦克风请求
  return {
    stream: await navigator.mediaDevices.getUserMedia({ audio: true, video: false }),
    fellBack: hasSpecificDevice,
  }
}

export async function startMicrophoneCapture(options: StartMicrophoneOptions): Promise<MicrophoneAudioJob> {
  if (!isMicrophoneSupported()) {
    throw new Error('当前环境不支持本地麦克风采集')
  }

  let stream: MediaStream
  let fellBack = false
  try {
    const acquired = await acquireMicrophoneStream(options.deviceId)
    stream = acquired.stream
    fellBack = acquired.fellBack
  } catch (error) {
    throw formatMicrophoneError(error)
  }

  if (fellBack) {
    options.onFallbackToDefault?.()
  }

  const tracks = stream.getAudioTracks()
  if (!tracks.length || tracks.some((t) => t.readyState === 'ended')) {
    for (const track of tracks) track.stop()
    throw new Error('本地麦克风音轨不可用')
  }

  const activeTrack = tracks[0]
  const resolvedDeviceId = fellBack ? 'default' : options.deviceId || 'default'
  const deviceLabel = activeTrack.label?.trim() || '系统默认麦克风'

  let context: AudioContext | undefined
  let source: MediaStreamAudioSourceNode | undefined
  let processorNode: AudioNode | undefined
  let silentGain: GainNode | undefined
  let workletUrl: string | undefined
  let stopped = false
  const cleanupListeners: Array<() => void> = []

  const stop = async () => {
    if (stopped) return
    stopped = true
    for (const remove of cleanupListeners.splice(0)) {
      remove()
    }
    try {
      processorNode?.disconnect()
    } catch {
      // ignore disconnect errors during teardown
    }
    try {
      source?.disconnect()
    } catch {
      // ignore disconnect errors during teardown
    }
    try {
      silentGain?.disconnect()
    } catch {
      // ignore disconnect errors during teardown
    }
    if (workletUrl) {
      URL.revokeObjectURL(workletUrl)
      workletUrl = undefined
    }
    for (const track of stream.getTracks()) {
      track.stop()
    }
    if (context && context.state !== 'closed') {
      await context.close().catch(() => undefined)
    }
  }

  try {
    try {
      context = new AudioContext({ sampleRate: options.sampleRate })
    } catch {
      context = new AudioContext()
    }
    if (context.state === 'suspended') {
      await context.resume()
    }
    if (context.state !== 'running') {
      throw new Error('音频上下文未能启动，请检查系统音频设备')
    }

    const resampler = new Pcm16Resampler(context.sampleRate, options.sampleRate)
    const emitSamples = (samples: Float32Array) => {
      if (stopped) return
      const pcm = resampler.process(samples)
      if (pcm.byteLength > 0) {
        options.onAudio(pcm)
      }
    }

    source = context.createMediaStreamSource(stream)
    silentGain = context.createGain()
    silentGain.gain.value = 0

    let attachedWorklet = false
    if (context.audioWorklet && typeof AudioWorkletNode !== 'undefined' && typeof URL.createObjectURL === 'function') {
      try {
        workletUrl = URL.createObjectURL(new Blob([WORKLET_CODE], { type: 'application/javascript' }))
        await context.audioWorklet.addModule(workletUrl)
        const worklet = new AudioWorkletNode(context, WORKLET_PROCESSOR_NAME, {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          channelCount: 1,
        })
        worklet.port.onmessage = (event: MessageEvent<Float32Array>) => {
          if (event.data instanceof Float32Array) {
            emitSamples(event.data)
          }
        }
        source.connect(worklet)
        worklet.connect(silentGain)
        silentGain.connect(context.destination)
        processorNode = worklet
        attachedWorklet = true
      } catch {
        if (workletUrl) {
          URL.revokeObjectURL(workletUrl)
          workletUrl = undefined
        }
      }
    }

    if (!attachedWorklet) {
      const scriptNode = context.createScriptProcessor(2048, 1, 1)
      scriptNode.onaudioprocess = (event) => {
        const channel = event.inputBuffer.getChannelData(0)
        emitSamples(channel)
      }
      source.connect(scriptNode)
      scriptNode.connect(silentGain)
      silentGain.connect(context.destination)
      processorNode = scriptNode
    }

    for (const track of tracks) {
      const onEnded = () => {
        if (!stopped) options.onError(new Error('本地麦克风已断开'))
      }
      track.addEventListener('ended', onEnded)
      cleanupListeners.push(() => track.removeEventListener('ended', onEnded))
    }

    const activeContext = context
    const onStateChange = () => {
      if (!stopped && activeContext.state !== 'running') {
        options.onError(new Error('本地麦克风音频上下文已中断'))
      }
    }
    activeContext.addEventListener('statechange', onStateChange)
    cleanupListeners.push(() => activeContext.removeEventListener('statechange', onStateChange))

    return {
      deviceId: resolvedDeviceId,
      deviceLabel,
      stop,
    }
  } catch (error) {
    await stop()
    throw formatMicrophoneError(error)
  }
}
