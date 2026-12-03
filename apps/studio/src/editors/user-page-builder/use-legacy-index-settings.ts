import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { ResponseUserIndexModel, SettingIndex, VideoData } from '@vtsuru/api/generated'
import { isSafeHttpUrl } from '@vtsuru/shared'
import { toast } from '@vtsuru/ui'
import { useState } from 'react'

import { saveAccountSetting, studioGet, studioPost } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'

function orderedIndexLinks(links: SettingIndex['links'], order: string[] = []) {
  return [...new Set([...order, ...Object.keys(links)])].filter((name) =>
    Object.hasOwn(links, name),
  )
}

export function reorderIndexItems(items: string[], id: string, offset: -1 | 1) {
  const index = items.indexOf(id)
  const target = index + offset
  if (index < 0 || target < 0 || target >= items.length) return items
  return items.toSpliced(index, 1).toSpliced(target, 0, id)
}

function normalizeIndexSettings(setting?: Partial<SettingIndex>): SettingIndex {
  const links = setting?.links ?? {}
  return {
    allowDisplayInIndex: setting?.allowDisplayInIndex ?? true,
    notification: setting?.notification ?? '',
    links,
    linkOrder: orderedIndexLinks(links, setting?.linkOrder),
    videos: setting?.videos ?? [],
  }
}

export function useLegacyIndexSettings(enabled: boolean) {
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const [busy, setBusy] = useState(false)
  const [addedVideos, setAddedVideos] = useState<Record<string, VideoData>>({})
  const queryClient = useQueryClient()
  const queryKey = ['user-page-builder', 'index', account?.name]
  const videosQuery = useQuery({
    queryKey,
    queryFn: () =>
      studioGet<ResponseUserIndexModel>('/api/user-index/get', { params: { id: account?.name } }),
    enabled: Boolean(enabled && account?.name && !isDemoMode),
  })
  const settings = normalizeIndexSettings(account?.settings.index)
  const availableVideos = new Map(videosQuery.data?.videos.map((video) => [video.id, video]))
  const videos = settings.videos.map((id) => {
    const video = availableVideos.get(id) ?? addedVideos[id]
    return { id, title: video?.title ?? id, cover: video?.cover, description: video?.description }
  })

  const run = async (operation: () => Promise<void>) => {
    if (!account || busy) return false
    setBusy(true)
    try {
      await operation()
      toast.success('经典主页设置已保存')
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '保存经典主页设置失败')
      return false
    } finally {
      setBusy(false)
    }
  }

  const save = (patch: Partial<SettingIndex>) =>
    run(async () => {
      const next = normalizeIndexSettings({ ...settings, ...patch })
      await saveAccountSetting('Index', next, isDemoMode)
      patchLocalSettings('index', next)
    })

  const changeVideo = (id: string, action: 'add' | 'delete') =>
    run(async () => {
      const existing = action === 'add' && settings.videos.includes(id)
      if (existing) throw new Error('该视频已添加')
      const result = isDemoMode
        ? null
        : await studioPost<VideoData>(`/api/user-index/${action}-video`, undefined, {
            params: { video: id },
          })
      const savedId = result?.id ?? id
      const nextVideos =
        action === 'add'
          ? [...settings.videos, savedId]
          : settings.videos.filter((video) => video !== id)
      patchLocalSettings('index', { ...settings, videos: nextVideos })
      if (action === 'add' && result)
        setAddedVideos((current) => ({ ...current, [savedId]: result }))
      if (!isDemoMode) void queryClient.invalidateQueries({ queryKey })
    })

  const saveLink = (name: string, url: string, previous?: string) => {
    const label = name.trim()
    const href = URL.parse(url.trim())
    if (!label || !href || !isSafeHttpUrl(href.href)) {
      toast.error('请输入链接名称和有效的 HTTP 或 HTTPS 地址')
      return Promise.resolve(false)
    }
    if (label !== previous && Object.hasOwn(settings.links, label)) {
      toast.error('链接名称已存在')
      return Promise.resolve(false)
    }
    const links = { ...settings.links }
    if (previous) delete links[previous]
    const linkOrder = previous
      ? settings.linkOrder.map((item) => (item === previous ? label : item))
      : [...settings.linkOrder, label]
    return save({ links: { ...links, [label]: href.href }, linkOrder })
  }

  const removeLink = (name: string) => {
    const links = { ...settings.links }
    delete links[name]
    return save({ links, linkOrder: settings.linkOrder.filter((item) => item !== name) })
  }

  return { settings, videos, busy, save, saveLink, removeLink, changeVideo }
}
