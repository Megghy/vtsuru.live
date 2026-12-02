import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { rebaseDraftWithIncoming, useSettingDraft } from './use-setting-draft'

interface MusicSetting {
  enabled: boolean
  maxCount: number
  title: string
}

const normalize = (raw: MusicSetting | null | undefined): MusicSetting => ({
  enabled: raw?.enabled ?? false,
  maxCount: raw?.maxCount ?? 10,
  title: raw?.title ?? '',
})

describe('useSettingDraft', () => {
  it('rebases clean fields on incoming push while preserving locally edited dirty fields', () => {
    const base: MusicSetting = { enabled: false, maxCount: 10, title: 'Old' }
    const draft: MusicSetting = { enabled: false, maxCount: 25, title: 'Old' }
    const incoming: MusicSetting = { enabled: true, maxCount: 12, title: 'Remote' }

    const rebased = rebaseDraftWithIncoming(draft, base, incoming)
    expect(rebased).toEqual({
      enabled: true,
      maxCount: 25,
      title: 'Remote',
    })
  })

  it('tracks dirty state, supports external rebase, and commits base after save', async () => {
    const onSave = vi.fn(async () => true)
    const { result, rerender } = renderHook(
      ({ source }: { source: MusicSetting }) => useSettingDraft({ source, normalize, onSave }),
      { initialProps: { source: { enabled: false, maxCount: 10, title: 'A' } } },
    )

    expect(result.current.isDirty).toBe(false)

    act(() => {
      result.current.updateDraft((d) => {
        d.maxCount = 30
      })
    })
    expect(result.current.isDirty).toBe(true)

    // External SignalR update changes `title` while user edited `maxCount`
    rerender({ source: { enabled: false, maxCount: 10, title: 'SyncedTitle' } })
    expect(result.current.draft).toEqual({
      enabled: false,
      maxCount: 30,
      title: 'SyncedTitle',
    })
    expect(result.current.isDirty).toBe(true)

    await act(async () => {
      const saved = await result.current.saveDraft()
      expect(saved).toBe(true)
    })

    expect(onSave).toHaveBeenCalledWith({
      enabled: false,
      maxCount: 30,
      title: 'SyncedTitle',
    })
    expect(result.current.isDirty).toBe(false)
  })
})
