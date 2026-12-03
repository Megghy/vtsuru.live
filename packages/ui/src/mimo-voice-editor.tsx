import type { MimoVoiceDraft } from '@vtsuru/shared'
import { Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { FormField } from './form-field'
import { Button } from './primitives/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from './primitives/dialog'
import { Input } from './primitives/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './primitives/select'
import { Textarea } from './primitives/textarea'

export interface MimoVoiceSummary {
  id: number
  name: string
  type: string
  description?: string | null
  directorNote?: string | null
}

interface Props {
  editing: MimoVoiceSummary | null
  close: () => void
  save: (draft: MimoVoiceDraft, id?: number) => Promise<void>
  preview: (text: string, draft: MimoVoiceDraft, signal: AbortSignal) => Promise<Blob>
}

function useVoicePreview(synthesize: Props['preview']) {
  const [busy, setBusy] = useState(false)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])

  async function play(text: string, draft: MimoVoiceDraft) {
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    setBusy(true)
    try {
      const blob = await synthesize(text, draft, signal)
      signal.throwIfAborted()
      const url = URL.createObjectURL(blob)
      const audio = new Audio(url)
      const cleanup = () => {
        audio.pause()
        audio.removeAttribute('src')
        URL.revokeObjectURL(url)
      }
      signal.addEventListener('abort', cleanup, { once: true })
      audio.addEventListener('ended', () => controller.abort(), { once: true })
      audio.addEventListener('error', () => controller.abort(), { once: true })
      await audio.play()
    } catch (error) {
      if (!signal.aborted) toast.error(error instanceof Error ? error.message : '试听失败')
      controller.abort()
    } finally {
      if (active.current === controller) setBusy(false)
    }
  }

  return { play, busy }
}

export function MimoVoiceEditor({ editing, close, save, preview }: Props) {
  const [name, setName] = useState(editing?.name ?? '')
  const [type, setType] = useState<MimoVoiceDraft['type']>(
    editing?.type === 'design' ? 'design' : 'clone',
  )
  const [description, setDescription] = useState(editing?.description ?? '')
  const [directorNote, setDirectorNote] = useState(editing?.directorNote ?? '')
  const [audioFile, setAudioFile] = useState<File>()
  const [text, setText] = useState('你好，这是一段试听')
  const [saving, setSaving] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const playback = useVoicePreview(preview)
  const draft = {
    name: name.trim(),
    type,
    directorNote: directorNote.trim(),
    description: type === 'design' ? description.trim() : undefined,
    audioFile: type === 'clone' ? audioFile : undefined,
  }
  const ready = type === 'design' ? Boolean(draft.description) : Boolean(audioFile)

  async function submit() {
    setSaving(true)
    try {
      await save(draft, editing?.id)
      close()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '保存音色失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) close()
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? '编辑 MiMo 自定义音色' : '新增 MiMo 自定义音色'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <FormField
            label="音色名称"
            required
          >
            <Input
              aria-label="音色名称"
              value={name}
              readOnly={Boolean(editing)}
              onChange={(event) => setName(event.target.value)}
            />
          </FormField>
          {!editing && (
            <FormField label="创建方式">
              <Select
                value={type}
                onValueChange={(value) => {
                  if (value !== null) setType(value)
                }}
              >
                <SelectTrigger
                  aria-label="创建方式"
                  className="w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="clone">声音复刻</SelectItem>
                  <SelectItem value="design">声音设计</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          )}
          {type === 'design' ? (
            <FormField
              label="音色描述"
              required
            >
              <Textarea
                aria-label="音色描述"
                value={description}
                rows={3}
                onChange={(event) => setDescription(event.target.value)}
              />
            </FormField>
          ) : (
            <FormField
              label="参考音频"
              required={!editing}
              description={editing ? '留空时保留原音频' : '选择 3–15 秒的 WAV 或 MP3 干声'}
            >
              <input
                ref={fileInput}
                type="file"
                accept=".wav,.mp3"
                className="sr-only"
                aria-label="参考音频"
                tabIndex={-1}
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (
                    file &&
                    (!/\.(mp3|wav)$/i.test(file.name) || file.size > 10 * 1024 * 1024 || !file.size)
                  ) {
                    toast.error('请选择 10 MB 以内的非空 WAV 或 MP3 文件')
                  } else if (file) {
                    setAudioFile(file)
                  }
                  event.target.value = ''
                }}
              />
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => fileInput.current?.click()}
                >
                  <Upload /> 选择音频文件
                </Button>
                {audioFile && (
                  <span className="truncate text-muted-foreground">{audioFile.name}</span>
                )}
              </div>
            </FormField>
          )}
          <FormField label="导演指令">
            <Input
              aria-label="导演指令"
              value={directorNote}
              onChange={(event) => setDirectorNote(event.target.value)}
            />
          </FormField>
          <FormField label="试听文本">
            <div className="flex gap-2">
              <Input
                aria-label="试听文本"
                value={text}
                onChange={(event) => setText(event.target.value)}
              />
              <Button
                variant="outline"
                disabled={!ready || !text.trim() || playback.busy || saving}
                onClick={() => void playback.play(text.trim(), draft)}
              >
                试听
              </Button>
            </div>
          </FormField>
        </div>
        <DialogFooter>
          <Button
            variant="ghost"
            disabled={saving}
            onClick={close}
          >
            取消
          </Button>
          <Button
            disabled={!name.trim() || (!ready && (!editing || type === 'design')) || saving}
            onClick={() => void submit()}
          >
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
