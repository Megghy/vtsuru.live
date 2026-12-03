import { clearInterval, setInterval } from 'worker-timers'

import type { SpeechSettings } from './speechSettings'

export function createSpeechBroadcast(canPlay: () => boolean, speak: (text: string) => void) {
  let timer: ReturnType<typeof setInterval> | undefined

  function stop() {
    if (timer === undefined) return
    clearInterval(timer)
    timer = undefined
  }

  function configure({ enabled, intervalMinutes, texts }: SpeechSettings['timedBroadcast']) {
    stop()
    const lines = texts.map((text) => text.trim()).filter(Boolean)
    if (!enabled || lines.length === 0) return
    let next = 0
    const scheduled = setInterval(() => {
      if (timer !== scheduled || !canPlay()) return
      speak(lines[next]!)
      next = (next + 1) % lines.length
    }, intervalMinutes * 60_000)
    timer = scheduled
  }

  return { configure, stop }
}
