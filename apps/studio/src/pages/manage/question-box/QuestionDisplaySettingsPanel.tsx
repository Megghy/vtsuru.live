import {
  Badge,
  Button,
  CopyButton,
  FormField,
  Input,
  NumberField,
  ScrollArea,
  SettingRow,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@vtsuru/ui'
import { ExternalLink, Save } from 'lucide-react'

import { QuestionDisplayStyleFields } from './QuestionDisplayStyleFields'
import type { FullQuestionDisplaySetting } from './types'

export function QuestionDisplaySettingsPanel({
  draft,
  isDirty,
  isSaving,
  obsUrl,
  cardSize,
  syncImagePreview,
  onUpdateDraft,
  onSaveDraft,
  onResetDraft,
  onCardSizeChange,
  onSyncImagePreviewChange,
}: {
  draft: FullQuestionDisplaySetting
  isDirty: boolean
  isSaving: boolean
  obsUrl: string
  cardSize: { width: number; height: number }
  syncImagePreview: boolean
  onUpdateDraft: (updater: (d: FullQuestionDisplaySetting) => void) => void
  onSaveDraft: () => Promise<boolean>
  onResetDraft: () => void
  onCardSizeChange: (next: { width: number; height: number }) => void
  onSyncImagePreviewChange: (val: boolean) => void
}) {
  return (
    <div className="flex flex-col h-full min-h-0 bg-card">
      <div className="flex-between min-h-14 px-4 border-b border-border">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">投屏样式设置</span>
          <Badge variant={isDirty ? 'warning' : 'secondary'}>
            {isSaving ? '保存中' : isDirty ? '待保存' : '已同步'}
          </Badge>
        </div>
        <Button
          size="xs"
          variant="brand"
          disabled={!isDirty || isSaving}
          onClick={() => void onSaveDraft()}
        >
          <Save className="size-3.5" />
          保存
        </Button>
      </div>

      <ScrollArea className="flex-1 min-h-0">
        <div className="p-4 space-y-4">
          <Tabs defaultValue="style">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="style">外观预设与排版</TabsTrigger>
              <TabsTrigger value="obs">OBS 链接与画布</TabsTrigger>
            </TabsList>

            <TabsContent
              value="style"
              className="pt-3 space-y-4"
            >
              <QuestionDisplayStyleFields
                draft={draft}
                onUpdateDraft={onUpdateDraft}
              />
            </TabsContent>

            <TabsContent
              value="obs"
              className="pt-3 space-y-3"
            >
              <FormField label="OBS 浏览器源链接">
                <div className="flex items-center gap-1.5">
                  <Input
                    readOnly
                    value={obsUrl}
                    className="font-mono flex-1"
                  />
                  <CopyButton
                    text={obsUrl}
                    toastMessage="OBS 投屏地址已复制"
                  />
                </div>
              </FormField>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
              >
                <ExternalLink className="size-3.5" />
                新窗口预览 OBS 源
              </Button>

              <div className="grid grid-cols-2 gap-2.5">
                <FormField label="画布宽 (px)">
                  <NumberField
                    min={240}
                    max={3840}
                    value={cardSize.width}
                    onValueChange={(v) => {
                      if (v !== null) onCardSizeChange({ ...cardSize, width: v })
                    }}
                  />
                </FormField>
                <FormField label="画布高 (px)">
                  <NumberField
                    min={180}
                    max={2160}
                    value={cardSize.height}
                    onValueChange={(v) => {
                      if (v !== null) onCardSizeChange({ ...cardSize, height: v })
                    }}
                  />
                </FormField>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => onCardSizeChange({ width: 720, height: 480 })}
                >
                  3:2 (720×480)
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => onCardSizeChange({ width: 800, height: 450 })}
                >
                  16:9 (800×450)
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => onCardSizeChange({ width: 600, height: 600 })}
                >
                  1:1 (600×600)
                </Button>
              </div>

              <SettingRow
                title="实时滚动同步"
                description="滑动预览正文时自动同步 OBS 源滚动位置"
                variant="compact"
              >
                <Switch
                  checked={draft.syncScroll}
                  onCheckedChange={(v) =>
                    onUpdateDraft((d) => {
                      d.syncScroll = v
                    })
                  }
                />
              </SettingRow>
              <SettingRow
                title="同步图片放大展示"
                description="点击附图放大时同步通知 OBS 源放大展示"
                variant="compact"
              >
                <Switch
                  checked={syncImagePreview}
                  onCheckedChange={onSyncImagePreviewChange}
                />
              </SettingRow>

              {isDirty ? (
                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={onResetDraft}
                  >
                    还原
                  </Button>
                  <Button
                    size="xs"
                    variant="brand"
                    disabled={isSaving}
                    onClick={() => void onSaveDraft()}
                  >
                    保存同步
                  </Button>
                </div>
              ) : null}
            </TabsContent>
          </Tabs>
        </div>
      </ScrollArea>
    </div>
  )
}
