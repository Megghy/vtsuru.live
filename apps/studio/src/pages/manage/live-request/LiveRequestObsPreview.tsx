import {
  Button,
  CopyButton,
  FormField,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  SurfaceCard,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
} from '@vtsuru/ui'
import { ExternalLink } from 'lucide-react'
import { useId, useState } from 'react'

import { buildObsUrl } from '../_helpers'

const sources = {
  queue: { label: '待唱队列', quickLabel: '标准点播源', path: '/obs/live-request' },
  today: { label: '今日已唱', quickLabel: '今日已唱源', path: '/obs/live-request-today' },
  lyric: { label: '同步歌词', quickLabel: '同步歌词源', path: '/obs/live-request-lyric' },
} as const

const styles = [
  { value: 'glass', label: '毛玻璃' },
  { value: 'transparent', label: '纯透明' },
  { value: 'minimal', label: '极简' },
  { value: 'classic', label: '经典卡片' },
  { value: 'fresh', label: '清新' },
]

const backgrounds = [
  { value: 'dark', label: '纯黑', className: 'bg-black' },
  { value: 'light', label: '浅色', className: 'bg-zinc-100' },
  {
    value: 'checker',
    label: '网格',
    className:
      'bg-[repeating-conic-gradient(#80808030_0%_25%,transparent_0%_50%)] bg-size-[16px_16px]',
  },
  {
    value: 'game',
    label: '模拟游戏',
    className: 'bg-linear-to-br from-slate-950 via-indigo-950 to-emerald-950',
  },
]

const romajiKey = 'vtsuru:obs:lyric-show-romaji'
const translationKey = 'vtsuru:obs:lyric-show-translation'

type SourceMode = keyof typeof sources
const sourceModes: SourceMode[] = ['queue', 'today', 'lyric']

export function useLiveRequestObsPreview(id: number) {
  const [mode, setMode] = useState<SourceMode>('queue')
  const [style, setStyle] = useState('glass')
  const [speed, setSpeed] = useState(1)
  const [romaji, setRomaji] = useState(() => localStorage.getItem(romajiKey) === 'true')
  const [translation, setTranslation] = useState(
    () => localStorage.getItem(translationKey) !== 'false',
  )
  function changeRomaji(checked: boolean) {
    setRomaji(checked)
    localStorage.setItem(romajiKey, String(checked))
  }
  function changeTranslation(checked: boolean) {
    setTranslation(checked)
    localStorage.setItem(translationKey, String(checked))
  }
  function getUrl(key: SourceMode) {
    return buildObsUrl(sources[key].path, {
      id,
      style,
      speed: key !== 'lyric' && speed !== 1 ? speed : undefined,
      showRomaji: key === 'lyric' && romaji ? 1 : undefined,
      showTranslation: key === 'lyric' && !translation ? 0 : undefined,
    })
  }
  return {
    mode,
    setMode,
    style,
    setStyle,
    speed,
    setSpeed,
    romaji,
    changeRomaji,
    translation,
    changeTranslation,
    url: getUrl(mode),
    links: sourceModes.map((key) => ({ key, label: sources[key].quickLabel, url: getUrl(key) })),
  }
}

type Preview = ReturnType<typeof useLiveRequestObsPreview>

function PreviewSettings({
  preview,
  backdrop,
  setBackdrop,
}: {
  preview: Preview
  backdrop: string
  setBackdrop: (value: string) => void
}) {
  const id = useId()
  return (
    <SurfaceCard
      padding="md"
      className="space-y-3"
    >
      <FormField
        label="OBS 样式"
        htmlFor={`${id}-style`}
      >
        <Select
          value={preview.style}
          items={styles}
          onValueChange={(value) => {
            if (value) preview.setStyle(value)
          }}
        >
          <SelectTrigger
            id={`${id}-style`}
            className="w-full"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {styles.map(({ value, label }) => (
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
      <FormField
        label="预览背景"
        htmlFor={`${id}-backdrop`}
      >
        <Select
          value={backdrop}
          items={backgrounds}
          onValueChange={(value) => {
            if (value) setBackdrop(value)
          }}
        >
          <SelectTrigger
            id={`${id}-backdrop`}
            className="w-full"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {backgrounds.map(({ value, label }) => (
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
      {preview.mode === 'lyric' ? (
        <>
          <SettingRow
            title="显示日语罗马音"
            variant="line"
          >
            <Switch
              aria-label="显示日语罗马音"
              checked={preview.romaji}
              onCheckedChange={preview.changeRomaji}
            />
          </SettingRow>
          <SettingRow
            title="显示双语翻译"
            variant="line"
          >
            <Switch
              aria-label="显示双语翻译"
              checked={preview.translation}
              onCheckedChange={preview.changeTranslation}
            />
          </SettingRow>
        </>
      ) : (
        <FormField
          label="滚动轮播速度"
          htmlFor={`${id}-speed`}
        >
          <NumberField
            id={`${id}-speed`}
            value={preview.speed}
            min={0.5}
            max={3}
            step={0.2}
            onValueChange={(value) => {
              if (value !== null && value >= 0.5 && value <= 3) preview.setSpeed(value)
            }}
          />
        </FormField>
      )}
    </SurfaceCard>
  )
}

export function LiveRequestObsPreview({ preview }: { preview: Preview }) {
  const id = useId()
  const [backdrop, setBackdrop] = useState('dark')
  const canvas = backgrounds.find(({ value }) => value === backdrop)
  const isLyric = preview.mode === 'lyric'
  return (
    <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_16rem]">
      <SurfaceCard
        padding="md"
        className="min-w-0 space-y-3"
      >
        <ToggleGroup
          value={[preview.mode]}
          onValueChange={(values) => {
            const value = sourceModes.find((mode) => mode === values[0])
            if (value) preview.setMode(value)
          }}
          aria-label="浏览器源"
        >
          {sourceModes.map((mode) => (
            <ToggleGroupItem
              key={mode}
              value={mode}
            >
              {sources[mode].label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div
          className={`flex-center overflow-hidden rounded-lg border border-border p-2 sm:p-4 ${canvas?.className ?? ''}`}
        >
          <iframe
            src={preview.url}
            title={`${sources[preview.mode].label} OBS 预览`}
            referrerPolicy="no-referrer"
            className={
              isLyric
                ? 'h-[220px] w-full max-w-[520px] border-0'
                : 'h-[540px] w-full max-w-[400px] border-0'
            }
          />
        </div>
        <FormField
          label="浏览器源链接"
          htmlFor={id}
          extra={isLyric ? '推荐 520 × 220' : '推荐 400 × 540'}
        >
          <div className="flex flex-wrap gap-2">
            <Input
              id={id}
              value={preview.url}
              readOnly
              className="min-w-0 flex-1 basis-44"
            />
            <CopyButton
              text={preview.url}
              label="复制链接"
            />
            <Button
              variant="outline"
              render={
                <a
                  href={preview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              }
              nativeButton={false}
            >
              <ExternalLink /> 新窗口预览
            </Button>
          </div>
        </FormField>
      </SurfaceCard>
      <PreviewSettings
        preview={preview}
        backdrop={backdrop}
        setBackdrop={setBackdrop}
      />
    </div>
  )
}
