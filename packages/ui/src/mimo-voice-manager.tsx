import type { MimoVoiceDraft } from '@vtsuru/shared'
import { Mic, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { MimoVoiceEditor, type MimoVoiceSummary } from './mimo-voice-editor'
import { Popconfirm } from './popconfirm'
import { Badge } from './primitives/badge'
import { Button } from './primitives/button'
import { SimpleTooltip } from './simple-tooltip'

interface Props {
  voices: MimoVoiceSummary[]
  value: string
  disabled?: boolean
  onSelect: (value: string) => void
  save: (draft: MimoVoiceDraft, id?: number) => Promise<void>
  remove: (id: number) => Promise<void>
  preview: (text: string, draft: MimoVoiceDraft, signal: AbortSignal) => Promise<Blob>
}

function MimoVoiceRow({
  voice,
  selected,
  disabled,
  select,
  edit,
  remove,
}: {
  voice: MimoVoiceSummary
  selected: boolean
  disabled?: boolean
  select: () => void
  edit: () => void
  remove: () => Promise<void>
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background px-2.5 py-1.5">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="font-medium break-all">{voice.name}</span>
          <Badge variant="outline">{voice.type === 'clone' ? '复刻' : '设计'}</Badge>
        </div>
        {voice.directorNote && (
          <p className="truncate text-muted-foreground">{voice.directorNote}</p>
        )}
      </div>
      <div className="flex items-center gap-1">
        <Button
          variant={selected ? 'secondary' : 'outline'}
          disabled={disabled || selected}
          onClick={select}
        >
          {selected ? '已选' : '使用'}
        </Button>
        <SimpleTooltip content="编辑音色">
          <Button
            aria-label={`编辑 ${voice.name}`}
            variant="ghost"
            size="icon"
            disabled={disabled}
            onClick={edit}
          >
            <Pencil />
          </Button>
        </SimpleTooltip>
        <Popconfirm
          title="删除自定义音色"
          description={`确定删除「${voice.name}」吗？`}
          destructive
          onConfirm={remove}
        >
          <Button
            aria-label={`删除 ${voice.name}`}
            variant="ghost"
            size="icon"
            className="text-destructive"
            disabled={disabled}
          >
            <Trash2 />
          </Button>
        </Popconfirm>
      </div>
    </li>
  )
}

export function MimoVoiceManager({
  voices,
  value,
  disabled,
  onSelect,
  save,
  remove,
  preview,
}: Props) {
  const [editor, setEditor] = useState<{ voice: MimoVoiceSummary | null }>()

  async function deleteVoice(id: number) {
    try {
      await remove(id)
      toast.success('已删除自定义音色')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '删除自定义音色失败')
    }
  }

  return (
    <section
      className="space-y-2.5 rounded-lg border bg-muted/20 p-3"
      aria-label="MiMo 自定义音色"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium">
          <Mic className="size-4" /> MiMo 自定义音色
        </div>
        <Button
          variant="outline"
          disabled={disabled}
          onClick={() => setEditor({ voice: null })}
        >
          <Plus /> 创建自定义音色
        </Button>
      </div>
      {!voices.length ? (
        <p className="text-center text-xs text-muted-foreground">
          {disabled ? '登录主播账号后可管理自定义音色' : '暂无自定义音色'}
        </p>
      ) : (
        <ul className="space-y-1.5">
          {voices.map((voice) => {
            const option = `custom:${voice.id}`
            return (
              <MimoVoiceRow
                key={voice.id}
                voice={voice}
                selected={value === option}
                disabled={disabled}
                select={() => onSelect(option)}
                edit={() => setEditor({ voice })}
                remove={() => deleteVoice(voice.id)}
              />
            )
          })}
        </ul>
      )}
      {editor && (
        <MimoVoiceEditor
          editing={editor.voice}
          close={() => setEditor(undefined)}
          save={save}
          preview={preview}
        />
      )}
    </section>
  )
}
