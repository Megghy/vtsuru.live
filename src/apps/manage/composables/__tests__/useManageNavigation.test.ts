import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import type { ResponseAccountInfo } from '@/api/generated/model'

vi.mock('@/shared/storage/persist', () => ({
  usePersistedStorage: (_key: string, initial: unknown) => ref(structuredClone(initial)),
}))

import {
  clearFavoriteMenuItems,
  favoriteMenuItems,
  hiddenMenuItems,
  isFavoriteMenuItem,
  isHiddenMenuItem,
  recentMenuItems,
  resetHiddenMenuItems,
  setMenuItemHidden,
  setMenuItemsHidden,
  STREAMER_NAV_GROUP_ORDER,
  toggleFavoriteMenuItem,
  useManageNavigation,
} from '@/apps/manage/composables/useManageNavigation'

function createAccount(overrides: Partial<ResponseAccountInfo> = {}): ResponseAccountInfo {
  return {
    id: 1,
    name: 'TestStreamer',
    isBiliVerified: true,
    isEmailVerified: true,
    ...overrides,
  } as ResponseAccountInfo
}

describe('useManageNavigation', () => {
  beforeEach(() => {
    clearFavoriteMenuItems()
    resetHiddenMenuItems()
    recentMenuItems.value = []
  })

  it('organizes streamer items into the 5 reorganized groups and hides top quick-action duplicates from sider list', () => {
    const { streamerItems, groupedStreamerItems, siderStreamerGroups } = useManageNavigation(ref(createAccount()))

    expect(groupedStreamerItems.value.map((g) => g.id)).toEqual(STREAMER_NAV_GROUP_ORDER)
    expect(siderStreamerGroups.value.map((g) => g.id)).toEqual(STREAMER_NAV_GROUP_ORDER)

    const allKeys = streamerItems.value.map((item) => item.key)
    expect(new Set(allKeys).size).toBe(allKeys.length)

    const siderKeys = new Set(siderStreamerGroups.value.flatMap((g) => g.items.map((item) => item.key)))
    expect(siderKeys.has('manage-userPageBuilder')).toBe(false)
    expect(siderKeys.has('manage-obsSceneEditor')).toBe(false)
    expect(siderKeys.has('live-dashboard')).toBe(false)
    expect(siderKeys.size).toBe(allKeys.length - 3)
  })

  it('protects locked items such as manage-settings from being hidden', () => {
    setMenuItemHidden('manage-settings', true)
    expect(isHiddenMenuItem('manage-settings')).toBe(false)
    expect(hiddenMenuItems.value).toEqual([])

    setMenuItemsHidden(['manage-settings', 'manage-pngtuber', 'manage-apiKeys'], true)
    expect(isHiddenMenuItem('manage-settings')).toBe(false)
    expect(isHiddenMenuItem('manage-pngtuber')).toBe(true)
    expect(isHiddenMenuItem('manage-apiKeys')).toBe(true)

    // Even if persisted storage manually contains manage-settings, isHidden stays false
    hiddenMenuItems.value = ['manage-settings']
    expect(isHiddenMenuItem('manage-settings')).toBe(false)
  })

  it('keeps favorites and hidden items mutually exclusive', () => {
    toggleFavoriteMenuItem('manage-songList')
    expect(isFavoriteMenuItem('manage-songList')).toBe(true)

    setMenuItemHidden('manage-songList', true)
    expect(isHiddenMenuItem('manage-songList')).toBe(true)
    expect(isFavoriteMenuItem('manage-songList')).toBe(false)
    expect(favoriteMenuItems.value).not.toContain('manage-songList')

    toggleFavoriteMenuItem('manage-songList')
    expect(isFavoriteMenuItem('manage-songList')).toBe(true)
    expect(isHiddenMenuItem('manage-songList')).toBe(false)
  })

  it('supports batch hide/show and skips hidden items in quickAccess recommended fallback', () => {
    const { quickAccessEntries } = useManageNavigation(ref(createAccount()))

    setMenuItemsHidden(['manage-danmuji', 'manage-songList', 'manage-questionBox'], true)
    const recommendedKeys = quickAccessEntries.value
      .filter((entry) => entry.source === 'recommended')
      .map((entry) => entry.item.key)

    expect(recommendedKeys).not.toContain('manage-danmuji')
    expect(recommendedKeys).not.toContain('manage-songList')
    expect(recommendedKeys).not.toContain('manage-questionBox')

    setMenuItemsHidden(['manage-danmuji', 'manage-songList'], false)
    expect(isHiddenMenuItem('manage-danmuji')).toBe(false)
    expect(isHiddenMenuItem('manage-songList')).toBe(false)
    expect(isHiddenMenuItem('manage-questionBox')).toBe(true)

    resetHiddenMenuItems()
    expect(hiddenMenuItems.value).toEqual([])
  })
})
