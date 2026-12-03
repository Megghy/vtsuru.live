import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getDefaultApiEndpoints, unwrapOk } from '@vtsuru/api'
import type { UpdateTemplateSettingsRequest } from '@vtsuru/api/generated'
import { getApiUserConfigGet, postApiUserConfigSet } from '@vtsuru/api/generated/config'
import {
  Button,
  cn,
  Empty,
  FormField,
  parseSongListAppearance,
  resolveSongListTemplate,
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
  SongListAppearanceHeader,
  songListConfigName,
  songListTemplates,
  Spin,
  SurfaceCard,
  toast,
  type SongListAppearance,
  type SongListTemplateId,
} from '@vtsuru/ui'
import { Disc3, ExternalLink } from 'lucide-react'
import { useState } from 'react'

import { studioPost, withAsParam } from '../../../auth/account'
import { uploadBuilderFiles } from '../../../editors/user-page-builder/fileResources'
import { SongAppearanceFields } from './SongAppearanceFields'
import type { SongModel } from './types'

const templateOptions = Object.entries(songListTemplates).map(([value, { name }]) => ({
  value,
  label: name,
}))

interface SongTemplateSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  accountId: number | undefined
  currentTemplate: string
  publicUrl: string
  songs: SongModel[]
  isDemoMode: boolean
  onSaved: (templateKey: SongListTemplateId) => void
}

export function SongTemplateSheet({ open, ...props }: SongTemplateSheetProps) {
  return (
    <Sheet
      open={open}
      onOpenChange={props.onOpenChange}
    >
      {open && <SongTemplateEditor {...props} />}
    </Sheet>
  )
}

function SongTemplateEditor({
  accountId,
  onOpenChange,
  currentTemplate,
  publicUrl,
  songs,
  isDemoMode,
  onSaved,
}: Omit<SongTemplateSheetProps, 'open'>) {
  const queryClient = useQueryClient()
  const queryKey = ['song-list', 'appearance', accountId, isDemoMode]
  const config = useQuery({
    queryKey,
    queryFn: async () => {
      if (isDemoMode) return parseSongListAppearance(null)
      const response = await getApiUserConfigGet({ name: songListConfigName }, withAsParam())
      return parseSongListAppearance(response.code === 404 ? null : unwrapOk(response))
    },
  })
  const [draft, setDraft] = useState<SongListAppearance | null>(null)
  const [draftTemplate, setDraftTemplate] = useState<SongListTemplateId | null>(null)
  const active = resolveSongListTemplate(currentTemplate)
  const templateId = draftTemplate ?? active
  const appearance = draft ?? config.data
  const saveAppearance = useMutation({
    mutationFn: async (value: SongListAppearance) => {
      if (!isDemoMode) {
        unwrapOk(
          await postApiUserConfigSet(
            {
              name: songListConfigName,
              public: true,
              json: JSON.stringify(value),
            },
            withAsParam(),
          ),
        )
      }
      return value
    },
    onSuccess: (value) => {
      queryClient.setQueryData(queryKey, value)
      setDraft(null)
      toast.success('歌单外观已保存')
    },
    onError: (error) => toast.error(error.message),
  })
  const saveTemplate = useMutation({
    mutationFn: async (selected: SongListTemplateId) => {
      if (!isDemoMode) {
        await studioPost('/api/account/settings/templates', {
          songListTemplate: selected,
          updateSongListTemplate: true,
          updateScheduleTemplate: false,
        } satisfies UpdateTemplateSettingsRequest)
      }
      return selected
    },
    onSuccess: (selected) => {
      onSaved(selected)
      setDraftTemplate(null)
      toast.success('歌单模板已应用')
    },
    onError: (error) => toast.error(error.message),
  })
  const upload = useMutation({
    mutationFn: (file: File) => uploadBuilderFiles([file], { store: 'configs', isDemoMode }),
    onSuccess: (backgroundFile) => {
      if (!backgroundFile.length || !appearance) return
      setDraft({ ...appearance, backgroundFile })
    },
    onError: (error) => toast.error(error.message),
  })
  const busy = saveAppearance.isPending || saveTemplate.isPending || upload.isPending
  const previewUrl = new URL(publicUrl)
  previewUrl.searchParams.set('songTemplate', templateId)

  return (
    <SheetContent
      side="right"
      className="flex flex-col sm:max-w-4xl"
    >
      <SheetHeader>
        <SheetTitle>公开歌单展示模板</SheetTitle>
        <SheetDescription>外观设置由所有歌单模板共用。</SheetDescription>
      </SheetHeader>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
        <div className="flex flex-wrap items-end gap-2">
          <FormField
            label="展示模板"
            htmlFor="song-template-select"
          >
            <Select
              items={templateOptions}
              value={templateId}
              onValueChange={(value) => {
                if (value) setDraftTemplate(resolveSongListTemplate(value))
              }}
            >
              <SelectTrigger
                id="song-template-select"
                disabled={busy}
              >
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
          <Button
            disabled={busy || active === templateId}
            onClick={() => saveTemplate.mutate(templateId)}
          >
            应用模板
          </Button>
          <Button
            variant="outline"
            render={
              <a
                href={previewUrl.href}
                target="_blank"
                rel="noreferrer"
              />
            }
          >
            <ExternalLink />
            打开公开页
          </Button>
        </div>
        {appearance ? (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <SongAppearanceFields
              value={appearance}
              disabled={busy}
              onChange={setDraft}
              onUpload={(file) => upload.mutate(file)}
            />
            <SongTemplatePreview
              templateId={templateId}
              appearance={appearance}
              songs={songs}
            />
          </div>
        ) : config.isError ? (
          <Empty
            title="无法加载歌单外观"
            action={<Button onClick={() => void config.refetch()}>重试</Button>}
          />
        ) : (
          <Spin label="正在加载歌单外观" />
        )}
      </div>
      <SheetFooter className="flex-row justify-end gap-2 border-t border-border">
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => onOpenChange(false)}
        >
          关闭
        </Button>
        <Button
          disabled={busy || !draft}
          onClick={() => {
            if (draft) saveAppearance.mutate(draft)
          }}
        >
          保存外观
        </Button>
      </SheetFooter>
    </SheetContent>
  )
}

function SongTemplatePreview({
  templateId,
  appearance,
  songs,
}: {
  templateId: SongListTemplateId
  appearance: SongListAppearance
  songs: SongModel[]
}) {
  const template = songListTemplates[templateId]
  const sample = songs.slice(0, 8)
  const path = appearance.backgroundFile[0]?.path
  return (
    <section
      aria-label="歌单预览"
      className="[container-name:gallery_song-results] @container min-w-0 self-start space-y-3 rounded-lg border border-border bg-muted/20 p-3"
    >
      <SongListAppearanceHeader
        heading="h2"
        appearance={appearance}
        backgroundUrl={path ? getDefaultApiEndpoints().resolveFileUrl(path) : ''}
      />
      {sample.length > 0 ? (
        <div
          className={cn(
            template.grid,
            appearance.fixedHeight && 'max-h-56 overflow-y-auto scrollbar-thin',
          )}
          data-song-template={templateId}
        >
          {sample.map(({ key, name, author, cover }) => (
            <SurfaceCard
              key={key}
              padding="sm"
              className={cn('flex min-w-0 items-center gap-2', template.item)}
            >
              {template.cover &&
                (cover ? (
                  <img
                    alt=""
                    src={getDefaultApiEndpoints().resolveFileUrl(cover)}
                    className={cn('shrink-0 rounded-sm object-cover', template.cover)}
                  />
                ) : (
                  <div
                    className={cn(
                      'flex-center shrink-0 rounded-sm bg-muted text-muted-foreground',
                      template.cover,
                    )}
                  >
                    <Disc3 className="size-4" />
                  </div>
                ))}
              <div className="min-w-0">
                <p className="truncate font-medium">{name}</p>
                <p className="truncate text-muted-foreground">{author.join(' / ')}</p>
              </div>
            </SurfaceCard>
          ))}
        </div>
      ) : (
        <Empty title="暂无曲目" />
      )}
    </section>
  )
}
