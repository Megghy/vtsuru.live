// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'

import { formatVoiceDuration, useVoiceRecorder } from '@/shared/composables/useVoiceRecorder'
import { isVoiceAllowedForTag, normalizeVoiceMaxDuration } from '@/shared/questionVoice'

describe('questionVoice helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('formats voice duration safely', () => {
    expect(formatVoiceDuration(0)).toBe('0:00')
    expect(formatVoiceDuration(9)).toBe('0:09')
    expect(formatVoiceDuration(65)).toBe('1:05')
    expect(formatVoiceDuration(120)).toBe('2:00')
    expect(formatVoiceDuration(-5)).toBe('0:00')
    expect(formatVoiceDuration(null)).toBe('0:00')
  })

  it('normalizes voice max duration bounds', () => {
    expect(normalizeVoiceMaxDuration(undefined)).toBe(60)
    expect(normalizeVoiceMaxDuration(3)).toBe(60)
    expect(normalizeVoiceMaxDuration(45)).toBe(45)
    expect(normalizeVoiceMaxDuration(180)).toBe(120)
  })

  it('evaluates tag-scoped voice permission', () => {
    expect(
      isVoiceAllowedForTag({
        allowVoiceUpload: false,
        voiceRestrictToTags: false,
        selectedTag: '歌回',
      }),
    ).toBe(false)

    expect(
      isVoiceAllowedForTag({
        allowVoiceUpload: true,
        voiceRestrictToTags: false,
        selectedTag: null,
      }),
    ).toBe(true)

    expect(
      isVoiceAllowedForTag({
        allowVoiceUpload: true,
        voiceRestrictToTags: true,
        voiceAllowedTags: ['歌回', '电台'],
        selectedTag: null,
      }),
    ).toBe(false)

    expect(
      isVoiceAllowedForTag({
        allowVoiceUpload: true,
        voiceRestrictToTags: true,
        voiceAllowedTags: ['歌回', '电台'],
        selectedTag: '杂谈',
      }),
    ).toBe(false)

    expect(
      isVoiceAllowedForTag({
        allowVoiceUpload: true,
        voiceRestrictToTags: true,
        voiceAllowedTags: ['歌回', '电台'],
        selectedTag: '歌回',
      }),
    ).toBe(true)
  })

  it('cleans up tracks and resets state when cancelled mid-recording so recording can restart', async () => {
    const trackStop = vi.fn()
    const fakeStream = { getTracks: () => [{ stop: trackStop }] } as unknown as MediaStream

    class FakeMediaRecorder {
      static isTypeSupported = () => true
      state: 'inactive' | 'recording' = 'inactive'
      mimeType = 'audio/mp4'
      ondataavailable: ((e: { data: Blob }) => void) | null = null
      onerror: (() => void) | null = null
      onstop: (() => void) | null = null
      start() {
        this.state = 'recording'
      }
      stop() {
        this.state = 'inactive'
        this.onstop?.()
      }
    }

    vi.stubGlobal('MediaRecorder', FakeMediaRecorder)
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        mediaDevices: {
          getUserMedia: vi.fn().mockResolvedValue(fakeStream),
        },
      },
    })

    const onRecorded = vi.fn()
    const scope = effectScope()
    const recorder = scope.run(() =>
      useVoiceRecorder({
        maxDurationSeconds: () => 60,
        onRecorded,
      }),
    )!

    await recorder.start()
    expect(recorder.isRecording.value).toBe(true)

    recorder.cancel()
    expect(recorder.isRecording.value).toBe(false)
    expect(trackStop).toHaveBeenCalledTimes(1)
    expect(onRecorded).not.toHaveBeenCalled()

    // 取消后可立即重新开始录音
    await recorder.start()
    expect(recorder.isRecording.value).toBe(true)

    scope.stop()
    expect(trackStop).toHaveBeenCalledTimes(2)
  })
})
