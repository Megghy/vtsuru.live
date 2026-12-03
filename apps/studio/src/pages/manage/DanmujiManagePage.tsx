import { Button, CopyButton, DraftSaveBar, PageHeader } from '@vtsuru/ui'
import { ExternalLink } from 'lucide-react'

import { DanmujiConfigTabs } from './danmuji/DanmujiConfigTabs'
import { DanmujiPreviewPanel } from './danmuji/DanmujiPreviewPanel'
import { useDanmujiConfigDraft } from './danmuji/use-danmuji-config-draft'

export default function DanmujiManagePage() {
  const { draft, isDirty, isSaving, obsUrl, updateDraft, resetDraft, resetDefaults, saveDraft } =
    useDanmujiConfigDraft()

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
          onResetDefaults={resetDefaults}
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
