import type { UpdateTemplateSettingsRequest } from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  RadioGroup,
  RadioGroupItem,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  toast,
} from '@vtsuru/ui'
import { ExternalLink, LayoutTemplate } from 'lucide-react'
import { useState } from 'react'

import { studioPost } from '../../../auth/account'
import { SONG_LIST_TEMPLATES } from './types'

export function SongTemplateSheet({
  open,
  onOpenChange,
  currentTemplate,
  publicUrl,
  isDemoMode,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentTemplate: string
  publicUrl: string
  isDemoMode: boolean
  onSaved: (templateKey: string) => void
}) {
  const [draftSelected, setDraftSelected] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const selected = draftSelected ?? (currentTemplate || 'default')

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setDraftSelected(null)
    }
    onOpenChange(nextOpen)
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/account/settings/templates', {
          songListTemplate: selected,
          updateSongListTemplate: true,
          scheduleTemplate: null,
          updateScheduleTemplate: false,
        } satisfies UpdateTemplateSettingsRequest)
      }
      onSaved(selected)
      setDraftSelected(null)
      toast.success('歌单展示模板已保存')
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存展示模板失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={handleOpenChange}
    >
      <SheetContent
        side="right"
        className="sm:max-w-md flex flex-col"
      >
        <SheetHeader className="border-b border-border pb-3">
          <SheetTitle className="flex items-center gap-1.5 text-sm">
            <LayoutTemplate className="size-4 text-brand" />
            公开歌单展示模板
          </SheetTitle>
          <SheetDescription className="text-xs">
            选择观众访问你的公开歌单页时采用的视觉样式与曲库排布方式。
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-4 py-2 space-y-3">
          <RadioGroup
            value={selected}
            onValueChange={(v) => setDraftSelected(String(v))}
            className="gap-2.5"
          >
            {SONG_LIST_TEMPLATES.map((tpl) => {
              const active = selected === tpl.key
              return (
                <label
                  key={tpl.key}
                  className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
                    active
                      ? 'border-brand bg-brand-soft/50'
                      : 'border-border bg-card hover:bg-muted/35'
                  }`}
                >
                  <RadioGroupItem
                    value={tpl.key}
                    className="mt-0.5"
                  />
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-semibold text-foreground">{tpl.name}</span>
                      <Badge
                        variant={active ? 'brand' : 'secondary'}
                        size="xs"
                      >
                        {tpl.badge}
                      </Badge>
                      {currentTemplate === tpl.key ? (
                        <Badge
                          variant="success"
                          size="xs"
                        >
                          当前使用
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-[11px] leading-relaxed text-muted-foreground">{tpl.desc}</p>
                  </div>
                </label>
              )
            })}
          </RadioGroup>
        </div>

        <SheetFooter className="border-t border-border pt-3 flex-row items-center justify-between gap-2">
          <Button
            variant="outline"
            onClick={() => window.open(publicUrl, '_blank', 'noopener,noreferrer')}
          >
            <ExternalLink />
            预览公开歌单
          </Button>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={saving}
              onClick={() => void handleSave()}
            >
              {saving ? '保存中...' : '应用模板'}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
