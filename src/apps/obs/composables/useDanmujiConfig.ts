import { computed, onMounted, onUnmounted, ref, watch } from 'vue'

import { DownloadConfig, GetConfigHash, useAccount } from '@/api/account'
import { useRouteQueryParam } from '@/shared/composables/useRouteQueryParam'
import { normalizeDanmujiConfig, type DanmujiConfig } from '@/shared/danmujiConfig'
import { normalizeDanmujiStyle } from '@/shared/danmujiStyle'
import { firstQueryValue, parsePositiveId } from '@/shared/obs/obsUrl'
import { getRealtimeBus, useRealtimeTopic } from '@/shared/realtime'

const BOOLEAN_QUERY_KEYS = new Set([
  'reverse',
  'pinned',
  'showAvatar',
  'showTimestamp',
  'showMedal',
  'showGuardIcon',
])

const STRING_QUERY_KEYS = new Set([
  'renderMode',
  'preset',
  'fontFamily',
  'strokeColor',
  'textColor',
  'accentColor',
])

const ALL_QUERY_KEYS = [
  'renderMode',
  'preset',
  'opacity',
  'fontSize',
  'fontFamily',
  'reverse',
  'autoHide',
  'pinned',
  'pinnedMinPrice',
  'showAvatar',
  'showTimestamp',
  'showMedal',
  'showGuardIcon',
  'strokeWidth',
  'strokeColor',
  'textColor',
  'accentColor',
  'lineGap',
  'cardRadius',
] as const

export function useDanmujiConfig(props: { preview: boolean; config?: DanmujiConfig }) {
  const account = useAccount()
  const idFromQuery = useRouteQueryParam('id')
  const cloud = ref(normalizeDanmujiConfig())
  const query = Object.fromEntries(ALL_QUERY_KEYS.map((key) => [key, useRouteQueryParam(key)]))

  const effectiveUid = computed(() => {
    const queryUid = parsePositiveId(idFromQuery.value)
    if (queryUid) return Number(queryUid)
    return account.value?.id && account.value.id > 0 ? account.value.id : 0
  })

  const bus = getRealtimeBus()
  const realtimeStatus = bus.getStatus()

  const danmujiTopic = computed(() => {
    if (props.preview || !effectiveUid.value || !realtimeStatus.value.connected) return ''
    return `obs:display:danmuji:${effectiveUid.value}`
  })

  try {
    const { on: onDanmujiEvent } = useRealtimeTopic(danmujiTopic)
    onDanmujiEvent('ConfigChanged', () => {
      if (props.preview) return
      hash = undefined
      void refresh(true)
    })

    watch(bus.getReconnectedCount(), () => {
      if (props.preview || disposed) return
      hash = undefined
      void refresh(true)
    })
  } catch {
    // 测试环境中若未初始化 realtimeBus 则回退定时轮询
  }

  const config = computed(() => {
    const base = props.config ?? cloud.value
    if (props.preview) return base
    const overrides: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(query)) {
      if (value.value === undefined) continue
      const raw = firstQueryValue(value.value)
      if (BOOLEAN_QUERY_KEYS.has(key)) {
        if (raw === 'true' || raw === 'false') overrides[key] = raw === 'true'
      } else if (STRING_QUERY_KEYS.has(key)) {
        overrides[key] = raw
      } else {
        overrides[key] = Number(raw)
      }
    }
    return { ...base, style: normalizeDanmujiStyle({ ...base.style, ...overrides }) }
  })

  let hash: string | null | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let disposed = false

  function scheduleNext() {
    if (disposed) return
    clearTimeout(timer)
    // SignalR 连接在线时依靠 ConfigChanged 热推送，降低兜底轮询频率；离线时保持 5 秒轮询
    const delay = realtimeStatus.value.connected ? 60000 : 5000
    timer = setTimeout(() => {
      void refresh()
    }, delay)
  }

  async function refresh(force = false) {
    try {
      const nextHash = await GetConfigHash('danmuji-config')
      if (force || nextHash !== hash) {
        const result = await DownloadConfig<unknown>('danmuji-config')
        if (result.status === 'success') cloud.value = normalizeDanmujiConfig(result.data)
        else if (result.status === 'notfound') cloud.value = normalizeDanmujiConfig()
        else throw new Error(result.msg || '读取弹幕姬配置失败')
        hash = nextHash
      }
    } finally {
      scheduleNext()
    }
  }

  onMounted(() => {
    if (!props.preview) return refresh()
  })
  onUnmounted(() => {
    disposed = true
    clearTimeout(timer)
  })
  return config
}
