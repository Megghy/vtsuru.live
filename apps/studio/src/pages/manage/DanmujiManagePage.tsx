import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSettingDraft } from '@vtsuru/api'
import { Button, CopyButton, DraftSaveBar, PageHeader, toast } from '@vtsuru/ui'
import { ExternalLink } from 'lucide-react'
import { useMemo } from 'react'

import { getUserConfig, setUserConfig } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { buildObsUrl } from './_helpers'
import { DanmujiConfigTabs } from './danmuji/DanmujiConfigTabs'
import { DanmujiPreviewPanel } from './danmuji/DanmujiPreviewPanel'
import {
  DEFAULT_DANMUJI_FULL_CONFIG,
  normalizeDanmujiFullConfig,
  type DanmujiFullConfig,
} from './danmuji/types'

export default function DanmujiManagePage() {
  const queryClient = useQueryClient()
  const { account, isDemoMode } = useAccount()

  const configQuery = useQuery({
    queryKey: ['user-config', 'danmuji-config', account?.id, isDemoMode],
    queryFn: () =>
      isDemoMode
        ? Promise.resolve(DEFAULT_DANMUJI_FULL_CONFIG)
        : getUserConfig<unknown>('danmuji-config', DEFAULT_DANMUJI_FULL_CONFIG),
    staleTime: 60_000,
  })

  const normalizedSource = useMemo(
    () =>
      configQuery.data ? normalizeDanmujiFullConfig(configQuery.data) : DEFAULT_DANMUJI_FULL_CONFIG,
    [configQuery.data],
  )

  const { draft, isDirty, isSaving, updateDraft, resetDraft, saveDraft } =
    useSettingDraft<DanmujiFullConfig>({
      source: normalizedSource,
      normalize: normalizeDanmujiFullConfig,
      onSave: async (normalized) => {
        const bytes = new TextEncoder().encode(JSON.stringify(normalized)).byteLength
        if (bytes > 512 * 1024) {
          toast.error('配置超过 512 KiB（UTF-8），请精简自定义 CSS 或表情规则后保存')
          return false
        }
        await setUserConfig('danmuji-config', normalized, isDemoMode)
        queryClient.setQueryData(
          ['user-config', 'danmuji-config', account?.id, isDemoMode],
          normalized,
        )
        toast.success('弹幕机样式与规则配置已保存并同步至 OBS')
        return true
      },
    })

  const obsUrl = buildObsUrl('/obs/danmuji', {
    token: account?.token || 'demo',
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

  const handleResetDefaults = () => {
    updateDraft((d) => {
      const def = normalizeDanmujiFullConfig(DEFAULT_DANMUJI_FULL_CONFIG)
      Object.assign(d, def)
    })
    toast.info('已恢复默认配置，点击保存后生效')
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="弹幕机配置"
        description="定制 OBS 浏览器源弹幕流的外观预设、字体配色、消息过滤与测试预览，配置保存于 danmuji-config。"
        actions={
          <>
            <CopyButton
              text={obsUrl}
              label="复制 OBS 地址"
              toastMessage="OBS 弹幕机地址已复制"
            />
            <Button
              variant="brand"
              onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink className="size-3.5" />
              新窗口预览
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px] gap-4 items-start">
        <DanmujiConfigTabs
          draft={draft}
          obsUrl={obsUrl}
          onUpdateDraft={updateDraft}
          onResetDefaults={handleResetDefaults}
        />

        <DanmujiPreviewPanel config={draft} />
      </div>

      <DraftSaveBar
        isDirty={isDirty}
        isSaving={isSaving}
        onSave={() => void saveDraft()}
        onReset={resetDraft}
      />
    </div>
  )
}
