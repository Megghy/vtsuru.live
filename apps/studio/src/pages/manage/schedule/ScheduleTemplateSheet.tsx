import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { unwrapOk } from '@vtsuru/api'
import type { UpdateTemplateSettingsRequest } from '@vtsuru/api/generated'
import { postApiUserConfigSet } from '@vtsuru/api/generated/config'
import {
  Alert,
  AlertDescription,
  Button,
  FormField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Spin,
  toast,
} from '@vtsuru/ui'
import {
  resolveScheduleTemplate,
  scheduleConfigName,
  SchedulePosterPreview,
  type SchedulePosterWeek,
  type ScheduleTemplateId,
} from '@vtsuru/ui/schedule'
import { ExternalLink, LayoutTemplate } from 'lucide-react'
import { useState } from 'react'

import { studioPost, withAsParam } from '../../../auth/account'
import { uploadBuilderFiles } from '../../../editors/user-page-builder/fileResources'
import {
  resolveScheduleAsset,
  scheduleTemplateConfigOptions,
  scheduleTemplateFields,
} from './scheduleTemplateConfig'
import { appendScheduleDecoration, ScheduleTemplateField } from './ScheduleTemplateField'
import { SCHEDULE_TEMPLATES } from './types'

interface ScheduleTemplateSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentTemplate: string
  publicUrl: string
  isDemoMode: boolean
  accountId?: number
  name: string
  avatar: string
  weeks: SchedulePosterWeek[]
  currentWeek: string
  onSaved: (templateKey: ScheduleTemplateId) => void
}

const templateOptions = SCHEDULE_TEMPLATES.map(({ key, name }) => ({ value: key, label: name }))

export function ScheduleTemplateSheet({ open, ...props }: ScheduleTemplateSheetProps) {
  return (
    <Sheet
      open={open}
      onOpenChange={props.onOpenChange}
    >
      {open && <ScheduleTemplateEditor {...props} />}
    </Sheet>
  )
}

function ScheduleTemplateEditor({
  currentTemplate,
  publicUrl,
  isDemoMode,
  accountId,
  name,
  avatar,
  weeks,
  currentWeek,
  onSaved,
}: Omit<ScheduleTemplateSheetProps, 'open' | 'onOpenChange'>) {
  const client = useQueryClient()
  const active = resolveScheduleTemplate(currentTemplate)
  const [selection, setSelection] = useState<ScheduleTemplateId | null>(null)
  const [drafts, setDrafts] = useState<
    Partial<Record<ScheduleTemplateId, Record<string, unknown>>>
  >({})
  const template = selection ?? active
  const options = scheduleTemplateConfigOptions(template, accountId, isDemoMode)
  const config = useQuery(options)
  const draft = drafts[template]
  const appearance = draft ?? config.data
  const fields = scheduleTemplateFields[template]
  const update = (key: string, value: unknown) =>
    setDrafts((previous) => ({
      ...previous,
      [template]: { ...(previous[template] ?? config.data), [key]: value },
    }))
  const saveAppearance = useMutation({
    mutationFn: async (value: Record<string, unknown>) => {
      const configName = scheduleConfigName(template)
      if (!isDemoMode && configName) {
        unwrapOk(
          await postApiUserConfigSet(
            { name: configName, public: true, json: JSON.stringify(value) },
            withAsParam(),
          ),
        )
      }
      return value
    },
    onSuccess: (value) => {
      client.setQueryData(options.queryKey, value)
      setDrafts((previous) => ({ ...previous, [template]: undefined }))
      toast.success('日程外观已保存')
    },
    onError: (error) => toast.error(error.message),
  })
  const applyTemplate = useMutation({
    mutationFn: async (selected: ScheduleTemplateId) => {
      if (!isDemoMode) {
        await studioPost('/api/account/settings/templates', {
          songListTemplate: null,
          updateSongListTemplate: false,
          scheduleTemplate: selected === 'default' ? '' : selected,
          updateScheduleTemplate: true,
        } satisfies UpdateTemplateSettingsRequest)
      }
      return selected
    },
    onSuccess: (selected) => {
      onSaved(selected)
      toast.success('日程展示模板已应用')
    },
    onError: (error) => toast.error(error.message),
  })
  const upload = useMutation({
    mutationFn: async ({
      file,
      key,
      decorative,
    }: {
      file: File
      key: string
      decorative: boolean
    }) => {
      const [uploaded] = await uploadBuilderFiles([file], { store: 'configs', isDemoMode })
      if (!uploaded) throw new Error('上传图片失败')
      return { uploaded, key, decorative }
    },
    onSuccess: ({ uploaded, key, decorative }) =>
      update(key, decorative ? appendScheduleDecoration(appearance?.[key], uploaded) : [uploaded]),
    onError: (error) => toast.error(error.message),
  })
  const busy = saveAppearance.isPending || applyTemplate.isPending || upload.isPending

  return (
    <SheetContent
      side="right"
      className="flex flex-col data-[side=right]:w-[min(100vw,75rem)] data-[side=right]:sm:max-w-none"
    >
      <SheetHeader className="border-b border-border">
        <SheetTitle className="flex items-center gap-2">
          <LayoutTemplate className="size-4 text-primary" />
          公开日程展示模板
        </SheetTitle>
        <SheetDescription>设置公开日程的版式和外观。</SheetDescription>
      </SheetHeader>
      <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-4 py-3 md:grid-cols-[minmax(14rem,18rem)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <FormField
            label="展示模板"
            htmlFor="schedule-display-template"
          >
            <Select
              items={templateOptions}
              value={template}
              disabled={busy}
              onValueChange={(value) => setSelection(resolveScheduleTemplate(value))}
            >
              <SelectTrigger id="schedule-display-template">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {templateOptions.map(({ value, label }) => (
                  <SelectItem
                    key={value}
                    value={value}
                  >
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          {config.isPending && <Spin label="加载样式…" />}
          {config.isError && (
            <Alert variant="destructive">
              <AlertDescription>{config.error.message}</AlertDescription>
            </Alert>
          )}
          {appearance &&
            fields.map((field) => (
              <ScheduleTemplateField
                key={`${template}:${field.key}`}
                field={field}
                value={appearance[field.key]}
                disabled={busy}
                onChange={(value) => update(field.key, value)}
                onUpload={(file) =>
                  upload.mutate({ file, key: field.key, decorative: field.type === 'decorations' })
                }
              />
            ))}
        </div>
        {appearance && (
          <section
            className="min-w-0"
            aria-label="日程预览"
          >
            <SchedulePosterPreview
              template={template}
              config={appearance}
              resolveFileUrl={resolveScheduleAsset}
              weeks={weeks}
              initialWeek={currentWeek}
              name={name}
              avatar={avatar}
              showDownload={false}
            />
          </section>
        )}
      </div>
      <SheetFooter className="flex-row flex-wrap items-center justify-end border-t border-border">
        <Button
          variant="ghost"
          render={
            <a
              href={`${publicUrl}?scheduleTemplate=${template}`}
              target="_blank"
              rel="noreferrer"
            />
          }
        >
          <ExternalLink />
          打开公开页
        </Button>
        {fields.length > 0 && (
          <Button
            variant="outline"
            disabled={busy || !draft}
            onClick={() => draft && saveAppearance.mutate(draft)}
          >
            保存外观
          </Button>
        )}
        <Button
          variant="brand"
          disabled={busy || template === active}
          onClick={() => applyTemplate.mutate(template)}
        >
          应用模板
        </Button>
      </SheetFooter>
    </SheetContent>
  )
}
