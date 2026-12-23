import { ref, toValue, watch } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import { useRoute } from 'vue-router'

import { GuardLevel } from '@/api/generated/model'
import { firstQueryValue } from '@/shared/obs/obsUrl'

export const OBS_SYNC_CHANNEL_HINT = '频道名仅支持字母、数字、下划线和短横线，最长 64 位'
const CHANNEL = /^[a-zA-Z0-9_-]{1,64}$/

export function isObsSyncChannel(value: string) {
  return CHANNEL.test(value)
}

export function resolveObsSyncChannel(value: unknown) {
  const raw = firstQueryValue(value).trim()
  return raw && isObsSyncChannel(raw) ? raw : 'default'
}

export function parseObsSyncChannel(value: string) {
  const next = value.trim() || 'default'
  return isObsSyncChannel(next) ? next : undefined
}

/** 统一管理控制台组件的 channelId（优先 prop，其次 route.query.channel，清空参数时回退 default） */
export function useObsChannelParam(propChannelId?: MaybeRefOrGetter<string | undefined>) {
  const route = useRoute()
  const initial = toValue(propChannelId)
  const channelId = ref(resolveObsSyncChannel(initial ?? route.query.channel))

  watch(
    () => toValue(propChannelId),
    (val) => {
      if (val !== undefined) {
        channelId.value = resolveObsSyncChannel(val)
      } else {
        channelId.value = resolveObsSyncChannel(route.query.channel)
      }
    },
  )

  watch(
    () => route.query.channel,
    (val) => {
      if (toValue(propChannelId) === undefined) {
        channelId.value = resolveObsSyncChannel(val)
      }
    },
  )

  return channelId
}

/** 有界滑窗事件去重器（替代各组件重复维护 Set 截断逻辑） */
export function createEventDeduper(maxSize = 300) {
  const seen = new Set<string>()
  return {
    hasOrAdd(key: string): boolean {
      if (seen.has(key)) return true
      seen.add(key)
      if (seen.size > maxSize) {
        const overflow = seen.size - Math.floor(maxSize * 0.7)
        let removed = 0
        for (const item of seen) {
          seen.delete(item)
          if (++removed >= overflow) break
        }
      }
      return false
    },
    clear() {
      seen.clear()
    },
  }
}

export function getGuardLevelLabel(level?: number): string {
  switch (level) {
    case GuardLevel.Zongdu:
      return '总督'
    case GuardLevel.Tidu:
      return '提督'
    case GuardLevel.Jianzhang:
      return '舰长'
    default:
      return '大航海'
  }
}

export interface ObsBridgeOptions<TState> {
  componentId: string
  channelId?: MaybeRefOrGetter<string>
  userId?: MaybeRefOrGetter<number>
  defaultState: TState
  role?: 'controller' | 'viewer' | 'auto'
  persist?: boolean
  storageKeyPrefix?: string
}

export type ObsBroadcastMessage<TAction = unknown> =
  | { type: 'refresh' }
  | { type: 'action'; action: TAction }

export { provideObsStoreLocalPreview, useObsStoreLocalPreview } from './previewContext'
export { useObsBridge } from './useObsBridge'
