import { describe, expect, it } from 'vitest'

import {
  buildFallbackObsWindowSpec,
  buildObsAudioSourceName,
  formatSampleRate,
  isSessionCapturedInObs,
} from '@/apps/client/store/useAudioManager'
import type { ObsAudioInputDetail } from '@/apps/client/store/useOBSStore'

describe('useAudioManager helpers', () => {
  it('formats sample rate cleanly in kHz', () => {
    expect(formatSampleRate(48000)).toBe('48 kHz')
    expect(formatSampleRate(44100)).toBe('44.1 kHz')
    expect(formatSampleRate(null)).toBe('未知')
    expect(formatSampleRate(0)).toBe('未知')
  })

  it('builds OBS audio source name and fallback window spec', () => {
    expect(buildObsAudioSourceName({ displayName: 'CloudMusic.exe', processName: 'cloudmusic.exe' })).toBe(
      '分轨 · CloudMusic',
    )
    expect(buildFallbackObsWindowSpec({ windowTitle: 'Song: #1 Test', processName: 'cloudmusic.exe' })).toBe(
      'Song#3A #231 Test::cloudmusic.exe',
    )
  })

  it('matches captured OBS process audio input by exact spec or executable name', () => {
    const inputs: ObsAudioInputDetail[] = [
      {
        inputName: '分轨 · 网易云音乐',
        inputKind: 'wasapi_process_output_capture',
        muted: false,
        volumeMul: 1,
        tracks: { '1': true, '2': true, '3': false, '4': false, '5': false, '6': false },
        monitorType: 'OBS_MONITORING_TYPE_NONE',
        isDesktopAudio: false,
        isProcessCapture: true,
        windowSpec: '网易云音乐:OrpheusBrowserHost:cloudmusic.exe',
      },
    ]

    expect(
      isSessionCapturedInObs(
        { processName: 'CloudMusic.exe', obsWindowSpec: null },
        inputs,
      )?.inputName,
    ).toBe('分轨 · 网易云音乐')

    expect(
      isSessionCapturedInObs(
        { processName: 'discord.exe', obsWindowSpec: 'Discord:Chrome_WidgetWin_1:Discord.exe' },
        inputs,
      ),
    ).toBeUndefined()
  })
})
