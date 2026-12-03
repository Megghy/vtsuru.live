import { clearInterval, setInterval } from 'worker-timers'

import { obsStore, subscribeObsInputVolume } from './obsStore'

const SAMPLE_INTERVAL = 50

export function captureObsVolume(
  input: string,
  signal: AbortSignal,
  sample: (level: number) => void,
) {
  if (!obsStore.getState().connected) throw new Error('请先连接 OBS')
  if (!obsStore.getState().audioInputs.some(({ name }) => name === input)) {
    throw new Error('请选择可用的 OBS 音轨')
  }
  let level = 0
  let received = -Infinity
  const unsubscribe = subscribeObsInputVolume(input, (value) => {
    level = value
    received = performance.now()
  })
  const timer = setInterval(
    () => sample(performance.now() - received < 500 ? level * 100 : 0),
    SAMPLE_INTERVAL,
  )
  signal.addEventListener(
    'abort',
    () => {
      clearInterval(timer)
      unsubscribe()
    },
    { once: true },
  )
}

export async function captureMicrophone(
  deviceId: string,
  noiseSuppression: boolean,
  signal: AbortSignal,
  sample: (level: number) => void,
  onEnded: () => void,
) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      deviceId: deviceId === 'default' ? undefined : { exact: deviceId },
      noiseSuppression,
      echoCancellation: true,
    },
  })
  let context: AudioContext | undefined
  let timer: number | undefined
  function release() {
    if (timer !== undefined) clearInterval(timer)
    for (const track of stream.getTracks()) track.stop()
    if (context) void context.close()
  }
  if (signal.aborted) {
    release()
    return
  }
  signal.addEventListener('abort', release, { once: true })
  for (const track of stream.getAudioTracks()) track.addEventListener('ended', onEnded, { signal })
  context = new AudioContext()
  const analyser = context.createAnalyser()
  analyser.fftSize = 512
  context.createMediaStreamSource(stream).connect(analyser)
  if (context.state === 'suspended') await context.resume()
  if (signal.aborted) return
  const data = new Float32Array(analyser.fftSize)
  timer = setInterval(() => {
    analyser.getFloatTimeDomainData(data)
    let energy = 0
    for (const value of data) energy += value ** 2
    sample(Math.sqrt(energy / data.length) * 260)
  }, SAMPLE_INTERVAL)
}
