import { isSafeHttpUrl } from '@vtsuru/shared'
import {
  Button,
  FormField,
  Input,
  SettingRow,
  Switch,
  Textarea,
  type SongListAppearance,
} from '@vtsuru/ui'
import { ImagePlus, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'

const textFields = [
  { key: 'title', label: '标题' },
  { key: 'description', label: '简介' },
  { key: 'detailTitle', label: '详情页标题' },
  { key: 'longDescription', label: '详情页介绍' },
  { key: 'neteaseLink', label: '网易云链接' },
  { key: 'qqMusicLink', label: 'QQ 音乐链接' },
  { key: 'douyinLink', label: '抖音链接' },
] as const

export function SongAppearanceFields({
  value,
  disabled,
  onChange,
  onUpload,
}: {
  value: SongListAppearance
  disabled: boolean
  onChange: (next: SongListAppearance) => void
  onUpload: (file: File) => void
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="space-y-3">
      <SettingRow
        title="固定歌曲列表高度"
        variant="line"
      >
        <Switch
          aria-label="固定歌曲列表高度"
          disabled={disabled}
          checked={value.fixedHeight}
          onCheckedChange={(fixedHeight) => onChange({ ...value, fixedHeight })}
        />
      </SettingRow>
      <SettingRow
        title="背景"
        variant="line"
        description={value.backgroundFile[0]?.name}
      >
        <input
          ref={input}
          type="file"
          tabIndex={-1}
          aria-label="歌单背景文件"
          className="sr-only"
          accept="image/*"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) onUpload(file)
          }}
        />
        <Button
          variant="outline"
          disabled={disabled}
          onClick={() => input.current?.click()}
        >
          <ImagePlus />
          选择背景
        </Button>
        {value.backgroundFile.length > 0 && (
          <Button
            variant="ghost"
            size="icon"
            disabled={disabled}
            aria-label="移除背景"
            onClick={() => onChange({ ...value, backgroundFile: [] })}
          >
            <X />
          </Button>
        )}
      </SettingRow>
      {textFields.map(({ key, label }) => {
        const Field = key === 'longDescription' || key === 'description' ? Textarea : Input
        return (
          <FormField
            key={key}
            label={label}
            htmlFor={`${id}-${key}`}
          >
            <Field
              id={`${id}-${key}`}
              value={value[key]}
              disabled={disabled}
              onChange={(event) => onChange({ ...value, [key]: event.target.value })}
            />
          </FormField>
        )
      })}
      <SongAppearanceLinks
        links={value.links}
        disabled={disabled}
        onChange={(links) => onChange({ ...value, links })}
      />
    </div>
  )
}

function SongAppearanceLinks({
  links,
  disabled,
  onChange,
}: {
  links: SongListAppearance['links']
  disabled: boolean
  onChange: (links: SongListAppearance['links']) => void
}) {
  const id = useId()
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const canAdd = !disabled && name.trim() && /^https?:\/\//i.test(url.trim()) && isSafeHttpUrl(url)
  return (
    <div className="space-y-2">
      <form
        className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] items-end gap-1.5"
        onSubmit={(event) => {
          event.preventDefault()
          if (!canAdd) return
          onChange([...links, { name: name.trim(), url: url.trim() }])
          setName('')
          setUrl('')
        }}
      >
        <FormField
          label="链接名称"
          htmlFor={`${id}-name`}
        >
          <Input
            id={`${id}-name`}
            value={name}
            disabled={disabled}
            onChange={(event) => setName(event.target.value)}
          />
        </FormField>
        <FormField
          label="链接地址"
          htmlFor={`${id}-url`}
        >
          <Input
            id={`${id}-url`}
            type="url"
            value={url}
            disabled={disabled}
            onChange={(event) => setUrl(event.target.value)}
          />
        </FormField>
        <Button
          type="submit"
          variant="outline"
          disabled={!canAdd}
        >
          添加链接
        </Button>
      </form>
      <ul className="divide-y divide-border">
        {links.map(({ name, url }, index) => (
          <li
            key={`${name}-${url}-${index}`}
            className="flex items-center justify-between gap-2"
          >
            <span className="truncate">{name}</span>
            <Button
              variant="ghost"
              size="icon"
              disabled={disabled}
              aria-label={`移除链接 ${name}`}
              onClick={() => onChange(links.filter((_, position) => position !== index))}
            >
              <X />
            </Button>
          </li>
        ))}
      </ul>
    </div>
  )
}
