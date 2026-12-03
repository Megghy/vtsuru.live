import type { ObsModuleLayer } from '@vtsuru/scene-core/obs-scene'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Spin,
} from '@vtsuru/ui'
import { Save, Settings2 } from 'lucide-react'
import { useState } from 'react'

import { DanmujiConfigTabs } from '../../pages/manage/danmuji/DanmujiConfigTabs'
import { DanmujiPreviewPanel } from '../../pages/manage/danmuji/DanmujiPreviewPanel'
import type { DanmujiFullConfig } from '../../pages/manage/danmuji/types'
import { useDanmujiConfigDraft } from '../../pages/manage/danmuji/use-danmuji-config-draft'

type ModuleConfig = ObsModuleLayer['module']

interface SceneDanmujiConfigProps {
  layer: ObsModuleLayer
  onSaveLayer: (patch: Partial<ModuleConfig>) => void
}

function getStyleOverrides(module: ModuleConfig): Partial<DanmujiFullConfig['style']> {
  return Object.fromEntries(
    Object.entries({
      preset: module.danmujiPreset,
      fontSize: module.danmujiFontSize,
      fontFamily: module.danmujiFontFamily,
      opacity: module.danmujiOpacity,
      reverse: module.danmujiReverse,
      pinned: module.danmujiPinned,
      autoHide: module.danmujiAutoHide,
      pinnedMinPrice: module.danmujiPinnedMinPrice,
    }).filter(([, value]) => value !== undefined),
  )
}

function SceneDanmujiDraft({
  layer,
  onSaveLayer,
  onClose,
}: SceneDanmujiConfigProps & { onClose: () => void }) {
  const {
    draft,
    canEdit,
    isDirty,
    isSaving,
    isLoading,
    obsUrl,
    updateDraft,
    resetDefaults,
    saveDraft,
  } = useDanmujiConfigDraft({
    styleOverrides: getStyleOverrides(layer.module),
    onSaved: ({ style }) => {
      onSaveLayer({
        danmujiPreset: style.preset,
        danmujiFontSize: style.fontSize,
        danmujiFontFamily: style.fontFamily,
        danmujiOpacity: style.opacity,
        danmujiReverse: style.reverse,
        danmujiPinned: style.pinned,
        danmujiAutoHide: style.autoHide,
        danmujiPinnedMinPrice: style.pinnedMinPrice,
      })
    },
  })

  const save = async () => {
    if (await saveDraft()) onClose()
  }

  return (
    <>
      {isLoading ? (
        <Spin label="加载弹幕机配置" />
      ) : (
        <div className="grid min-h-0 gap-4 overflow-auto lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
          <DanmujiPreviewPanel
            config={draft}
            initialSize={layer}
          />
          <DanmujiConfigTabs
            draft={draft}
            obsUrl={obsUrl}
            onUpdateDraft={updateDraft}
            onResetDefaults={resetDefaults}
          />
        </div>
      )}
      <DialogFooter showCloseButton>
        <Button
          variant="brand"
          disabled={!canEdit || !isDirty || isSaving}
          onClick={() => void save()}
        >
          <Save />
          {isSaving ? '保存中…' : '保存并同步'}
        </Button>
      </DialogFooter>
    </>
  )
}

export function SceneDanmujiConfig(props: SceneDanmujiConfigProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant="secondary"
        className="w-full"
        onClick={() => setOpen(true)}
      >
        <Settings2 />
        弹幕机配置与预览
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
      >
        <DialogContent className="flex max-h-[92dvh] flex-col sm:max-w-6xl">
          <DialogHeader>
            <DialogTitle>弹幕机配置与预览</DialogTitle>
            <DialogDescription>保存会更新账号的弹幕机配置与当前图层的外观设置。</DialogDescription>
          </DialogHeader>
          {open && (
            <SceneDanmujiDraft
              {...props}
              onClose={() => setOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
