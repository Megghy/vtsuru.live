import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSettingDraft } from '@vtsuru/api'
import { toast } from '@vtsuru/ui'

import { getUserConfig, setUserConfig } from '../../../auth/account'
import { useAccount } from '../../../auth/useAccount'
import { buildObsUrl } from '../_helpers'
import {
  DEFAULT_DANMUJI_FULL_CONFIG,
  normalizeDanmujiFullConfig,
  type DanmujiFullConfig,
} from './types'

interface DanmujiDraftOptions {
  styleOverrides?: Partial<DanmujiFullConfig['style']>
  onSaved?: (config: DanmujiFullConfig) => void
}

export function useDanmujiConfigDraft({ styleOverrides, onSaved }: DanmujiDraftOptions = {}) {
  const queryClient = useQueryClient()
  const { account, isDemoMode } = useAccount()
  const queryKey = ['user-config', 'danmuji-config', account?.id, isDemoMode]
  const configQuery = useQuery({
    queryKey,
    queryFn: () =>
      isDemoMode
        ? Promise.resolve(DEFAULT_DANMUJI_FULL_CONFIG)
        : getUserConfig('danmuji-config', DEFAULT_DANMUJI_FULL_CONFIG),
    staleTime: 60_000,
  })
  const source = normalizeDanmujiFullConfig(configQuery.data)
  const draftState = useSettingDraft<DanmujiFullConfig>({
    source: { ...source, style: { ...source.style, ...styleOverrides } },
    normalize: normalizeDanmujiFullConfig,
    canEdit: configQuery.isSuccess,
    onSave: async (config) => {
      if (new TextEncoder().encode(JSON.stringify(config)).byteLength > 512 * 1024) {
        toast.error('配置超过 512 KiB（UTF-8），请精简自定义 CSS 或表情规则后保存')
        return false
      }
      try {
        await setUserConfig('danmuji-config', config, isDemoMode)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : '保存弹幕机配置失败')
        return false
      }
      queryClient.setQueryData(queryKey, config)
      onSaved?.(config)
      toast.success('已保存弹幕机样式与规则')
      return true
    },
  })
  const { draft, replaceDraft } = draftState
  const obsUrl = buildObsUrl('/obs/danmuji', {
    token: !isDemoMode ? account?.token : undefined,
    demo: isDemoMode ? 1 : undefined,
    preset: draft.style.preset,
    opacity: draft.style.opacity,
    fontSize: draft.style.fontSize,
    fontFamily: draft.style.fontFamily || undefined,
    reverse: draft.style.reverse ? 1 : 0,
    autoHide: draft.style.autoHide || undefined,
    pinned: draft.style.pinned ? 1 : 0,
    pinnedMinPrice: draft.style.pinnedMinPrice,
    showAvatar: draft.showAvatar ? 1 : 0,
    showMedal: draft.showMedal ? 1 : 0,
    showGift: draft.showGift ? 1 : 0,
    showSc: draft.showSc ? 1 : 0,
    showGuard: draft.showGuardEvent ? 1 : 0,
    showEnter: draft.showEnter ? 1 : 0,
    merge: draft.mergeSimilarDanmaku ? 1 : 0,
    mergeGift: draft.mergeGift ? 1 : 0,
    pronunciation: draft.giftUsernamePronunciation || undefined,
    maxMessages: draft.maxNumber,
  })
  return {
    ...draftState,
    obsUrl,
    isLoading: configQuery.isPending,
    resetDefaults: () => replaceDraft(normalizeDanmujiFullConfig(DEFAULT_DANMUJI_FULL_CONFIG)),
  }
}
