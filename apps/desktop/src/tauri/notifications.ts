import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from '@tauri-apps/plugin-notification'
import { toast } from '@vtsuru/ui'

import { isTauriRuntime } from './runtime'

export type NotificationSoundPreset = 'chime' | 'alert' | 'soft'

let sharedAudioCtx: AudioContext | null = null

export function playNotificationSound(
  preset: NotificationSoundPreset = 'chime',
  volume = 0.6,
): void {
  if (typeof window === 'undefined') return
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtor) return

  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtor()
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume()
    }
    const ctx = sharedAudioCtx
    const now = ctx.currentTime
    const clampedVol = Math.max(0.02, Math.min(1, volume)) * 0.25

    const notes =
      preset === 'alert'
        ? [880, 660, 880]
        : preset === 'soft'
          ? [523.25, 659.25]
          : [587.33, 880, 1174.66]

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = preset === 'alert' ? 'triangle' : 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.08)
      gain.gain.setValueAtTime(0.0001, now + idx * 0.08)
      gain.gain.exponentialRampToValueAtTime(clampedVol, now + idx * 0.08 + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.22)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + idx * 0.08)
      osc.stop(now + idx * 0.08 + 0.24)
    })
  } catch {
    // 忽略音频播放受限
  }
}

export async function ensureSystemNotificationPermission(): Promise<boolean> {
  if (!isTauriRuntime()) {
    if (typeof Notification === 'undefined') return false
    if (Notification.permission === 'granted') return true
    if (Notification.permission === 'denied') return false
    const result = await Notification.requestPermission()
    return result === 'granted'
  }
  try {
    let granted = await isPermissionGranted()
    if (!granted) {
      const permission = await requestPermission()
      granted = permission === 'granted'
    }
    return granted
  } catch {
    return false
  }
}

export interface DesktopNotifyOptions {
  title: string
  body: string
  level?: 'info' | 'success' | 'warning' | 'error'
  showToast?: boolean
  showDesktop?: boolean
  playSound?: boolean
  soundPreset?: NotificationSoundPreset
  soundVolume?: number
}

export async function dispatchDesktopNotification(opts: DesktopNotifyOptions): Promise<void> {
  const {
    title,
    body,
    level = 'info',
    showToast = true,
    showDesktop = true,
    playSound = false,
    soundPreset = 'chime',
    soundVolume = 0.6,
  } = opts

  if (showToast) {
    if (level === 'error') toast.error(title, { description: body })
    else if (level === 'warning') toast.warning(title, { description: body })
    else if (level === 'success') toast.success(title, { description: body })
    else toast.info(title, { description: body })
  }

  if (playSound) {
    playNotificationSound(soundPreset, soundVolume)
  }

  if (!showDesktop) return

  if (isTauriRuntime()) {
    try {
      const granted = await ensureSystemNotificationPermission()
      if (granted) {
        sendNotification({ title, body })
      }
    } catch {
      // ignore
    }
    return
  }

  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      new Notification(title, { body })
    } catch {
      // ignore
    }
  }
}
