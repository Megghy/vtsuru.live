import { getDefaultApiEndpoints } from '@vtsuru/api'
import {
  Badge,
  Button,
  capturePng,
  cn,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  downloadPng,
  FormField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Switch,
  toast,
} from '@vtsuru/ui'
import { Copy, Download } from 'lucide-react'
import { useId, useRef, useState } from 'react'

import type { QAItem } from './types'

const themes = {
  marshmallow: {
    name: '棉花糖',
    outer: 'bg-gradient-to-br from-rose-100 via-pink-50 to-amber-50 text-slate-900',
    sheet: 'border-rose-200 bg-white/95',
    answer: 'border-rose-200 bg-rose-50',
  },
  light: {
    name: '简约白',
    outer: 'bg-slate-100 text-slate-900',
    sheet: 'border-slate-200 bg-white',
    answer: 'border-slate-200 bg-slate-50',
  },
  dark: {
    name: '暗夜',
    outer: 'bg-slate-950 text-slate-100',
    sheet: 'border-slate-800 bg-slate-900',
    answer: 'border-slate-700 bg-slate-800',
  },
  sky: {
    name: '天青',
    outer: 'bg-gradient-to-br from-sky-500 to-indigo-600 text-slate-900',
    sheet: 'border-white/60 bg-white/95',
    answer: 'border-sky-200 bg-sky-50',
  },
} as const

type Theme = keyof typeof themes
const themeOptions = Object.entries(themes).map(([value, { name: label }]) => ({ value, label }))

const options = [
  { key: 'sender', title: '显示提问者署名' },
  { key: 'images', title: '包含提问与回复附图' },
  { key: 'brand', title: '显示底部提问箱水印' },
] as const

function ExportImages({ images, alt }: { images: QAItem['questionImages']; alt: string }) {
  if (!images?.length) return null
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {images.map((image) => (
        <img
          key={image.id ?? image.path}
          src={getDefaultApiEndpoints().resolveFileUrl(image.path)}
          alt={image.name || alt}
          className="max-h-48 w-full rounded-md border border-current/10 object-contain"
        />
      ))}
    </div>
  )
}

function QuestionCard({
  question,
  accountName,
  theme,
  show,
}: {
  question: QAItem
  accountName: string
  theme: Theme
  show: Record<(typeof options)[number]['key'], boolean>
}) {
  const palette = themes[theme]
  const sender = question.isAnonymous
    ? question.anonymousName || '匿名用户'
    : question.sender.name || '观众'
  return (
    <div
      className={cn('rounded-xl p-4', palette.outer)}
      data-qa-card-theme={theme}
    >
      <article className={cn('space-y-3 rounded-lg border p-4', palette.sheet)}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <strong>{show.sender ? sender : '匿名提问'}</strong>
          {question.tag && (
            <Badge
              variant="outline"
              className="border-current/25 text-current"
            >
              {question.tag}
            </Badge>
          )}
        </div>
        <p className="whitespace-pre-wrap wrap-break-word text-sm">{question.question.message}</p>
        {show.images && (
          <ExportImages
            images={question.questionImages}
            alt="提问附图"
          />
        )}
        {question.answer && (
          <section
            className={cn('space-y-2 rounded-md border p-3 text-sm', palette.answer)}
            aria-label="回复"
          >
            <p className="font-semibold">{accountName} 的回复</p>
            <p className="whitespace-pre-wrap wrap-break-word">{question.answer.message}</p>
            {show.images && (
              <ExportImages
                images={question.answerImages}
                alt="回复附图"
              />
            )}
          </section>
        )}
        {show.brand && (
          <div className="flex flex-wrap justify-between gap-2 border-t border-current/10 pt-2 text-xs opacity-75">
            <span>{accountName} 的提问箱</span>
            <span>vtsuru.live</span>
          </div>
        )}
      </article>
    </div>
  )
}

function QuestionCardEditor({ question, accountName }: { question: QAItem; accountName: string }) {
  const capture = useRef<HTMLDivElement>(null)
  const themeId = useId()
  const [theme, setTheme] = useState<Theme>('marshmallow')
  const [show, setShow] = useState({ sender: true, images: true, brand: true })
  const [busy, setBusy] = useState(false)
  const filename = `vtsuru-qa-${question.id}.png`

  async function exportImage(copy: boolean): Promise<void> {
    if (!capture.current || busy) return
    setBusy(true)
    try {
      const image = capturePng(capture.current)
      if (copy) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })])
          toast.success('问答卡片已复制到剪贴板')
          return
        } catch {
          toast.info('问答卡片已改为下载 PNG')
        }
      }
      downloadPng(await image, filename)
    } catch {
      toast.error('生成问答卡片失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div
        ref={capture}
        aria-label="问答卡片预览"
      >
        <QuestionCard
          question={question}
          accountName={accountName}
          theme={theme}
          show={show}
        />
      </div>
      <div className="space-y-2">
        <FormField
          label="卡片风格"
          htmlFor={themeId}
        >
          <Select
            items={themeOptions}
            value={theme}
            disabled={busy}
            onValueChange={(value) => value && setTheme(value as Theme)}
          >
            <SelectTrigger id={themeId}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {themeOptions.map(({ value, label }) => (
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
        {options.map(({ key, title }) => (
          <SettingRow
            key={key}
            title={title}
            variant="compact"
          >
            <Switch
              aria-label={title}
              checked={show[key]}
              disabled={busy}
              onCheckedChange={(checked) => setShow({ ...show, [key]: checked })}
            />
          </SettingRow>
        ))}
      </div>
      <DialogFooter>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void exportImage(true)}
        >
          <Copy />
          复制图片
        </Button>
        <Button
          disabled={busy}
          onClick={() => void exportImage(false)}
        >
          <Download />
          保存 PNG
        </Button>
      </DialogFooter>
    </>
  )
}

export function QuestionExportCardDialog({
  question,
  accountName,
  onClose,
}: {
  question: QAItem | null
  accountName: string
  onClose: () => void
}) {
  return (
    <Dialog
      open={question !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      {question && (
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>导出单条问答卡片</DialogTitle>
            <DialogDescription>预览并保存选中的提问与回复。</DialogDescription>
          </DialogHeader>
          <QuestionCardEditor
            key={question.id}
            question={question}
            accountName={accountName}
          />
        </DialogContent>
      )}
    </Dialog>
  )
}
