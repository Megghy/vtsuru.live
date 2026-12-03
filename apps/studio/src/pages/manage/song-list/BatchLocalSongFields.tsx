import { Button, FormField, Input } from '@vtsuru/ui'
import { useId, useState } from 'react'

const fields = [
  { key: 'author', label: '替换歌手' },
  { key: 'language', label: '替换语种' },
  { key: 'tags', label: '追加标签' },
] as const

type BatchField = (typeof fields)[number]['key']

export function BatchLocalSongFields({
  disabled,
  onApply,
}: {
  disabled: boolean
  onApply: (field: BatchField, values: string[]) => void
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [drafts, setDrafts] = useState<Record<BatchField, string>>({
    author: '',
    language: '',
    tags: '',
  })
  return (
    <div className="space-y-2">
      <Button
        variant="ghost"
        disabled={disabled}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        批量编辑选中曲目
      </Button>
      {open && (
        <div className="grid gap-2 sm:grid-cols-3">
          {fields.map(({ key, label }) => (
            <FormField
              key={key}
              label={label}
              htmlFor={`${id}-${key}`}
            >
              <form
                className="flex gap-1"
                onSubmit={(event) => {
                  event.preventDefault()
                  const values = [
                    ...new Set(
                      drafts[key]
                        .split(/[,，]+/)
                        .map((value) => value.trim())
                        .filter(Boolean),
                    ),
                  ]
                  if (disabled || !values.length) return
                  onApply(key, values)
                  setDrafts({ ...drafts, [key]: '' })
                }}
              >
                <Input
                  id={`${id}-${key}`}
                  placeholder="逗号分隔"
                  disabled={disabled}
                  value={drafts[key]}
                  onChange={(event) => setDrafts({ ...drafts, [key]: event.target.value })}
                />
                <Button
                  type="submit"
                  variant="outline"
                  aria-label={`应用${label}`}
                  disabled={disabled || !drafts[key].trim()}
                >
                  应用
                </Button>
              </form>
            </FormField>
          ))}
        </div>
      )}
    </div>
  )
}
