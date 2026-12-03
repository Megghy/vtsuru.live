import {
  Button,
  capturePng,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  downloadPng,
  FormField,
  Input,
  QrCodeCanvas,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from '@vtsuru/ui'
import { Download, ExternalLink, Tv } from 'lucide-react'
import { useId, useRef, useState } from 'react'

import type { QATagInfo } from './types'

const noTag = '__none__'

function ShareCard({ name, baseUrl, tags }: { name: string; baseUrl: string; tags: QATagInfo[] }) {
  const id = useId()
  const card = useRef<HTMLElement>(null)
  const qr = useRef<HTMLDivElement>(null)
  const [tag, setTag] = useState(noTag)
  const [busy, setBusy] = useState(false)
  const url = tag === noTag ? baseUrl : `${baseUrl}?${new URLSearchParams({ tag })}`
  const items = [
    { value: noTag, label: '不附加话题' },
    ...tags
      .filter(({ visiable }) => visiable)
      .map(({ name }) => ({ value: name, label: `#${name}` })),
  ]

  async function save(kind: 'card' | 'qr') {
    const node = kind === 'card' ? card.current : qr.current
    if (!node || busy) return
    setBusy(true)
    try {
      const image = qr.current?.querySelector('img')
      if (!image) throw new Error('二维码尚未生成，请稍后重试')
      await image.decode()
      const safeName = name.replace(/[<>:"/\\|?*]/g, '_')
      downloadPng(
        await capturePng(node, kind === 'card' ? 2 : 4),
        `vtsuru-提问箱${kind === 'qr' ? '二维码' : ''}-${safeName}.png`,
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '生成分享图片失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <section
        ref={card}
        aria-label="分享卡片预览"
        className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-gradient-to-br from-indigo-600 to-sky-600 p-5 text-white"
      >
        <div className="min-w-0 space-y-2">
          <p className="text-sm">向我提问</p>
          <p className="wrap-break-word text-2xl font-semibold">{name}</p>
          {tag !== noTag && <p className="wrap-break-word text-sm">#{tag}</p>}
          <p className="border-t border-white/40 pt-2 text-sm">vtsuru.live</p>
        </div>
        <div
          ref={qr}
          className="rounded-md bg-white p-2"
        >
          <QrCodeCanvas
            key={url}
            value={url}
            size={144}
            alt="提问箱二维码"
            className="block"
          />
        </div>
      </section>
      <FormField
        label="附加话题"
        htmlFor={`${id}-tag`}
      >
        <Select
          items={items}
          value={tag}
          disabled={busy}
          onValueChange={(value) => setTag(value ?? noTag)}
        >
          <SelectTrigger id={`${id}-tag`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map(({ value, label }) => (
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
        label="分享链接"
        htmlFor={`${id}-url`}
      >
        <div className="flex gap-2">
          <Input
            id={`${id}-url`}
            readOnly
            value={url}
          />
          <CopyButton
            text={url}
            label="复制链接"
          />
        </div>
      </FormField>
      <DialogFooter>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void save('qr')}
        >
          <Download />
          保存二维码
        </Button>
        <Button
          disabled={busy}
          onClick={() => void save('card')}
        >
          <Download />
          保存分享图
        </Button>
      </DialogFooter>
    </>
  )
}

export function QuestionShareDialog({
  open,
  onOpenChange,
  ...props
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  name: string
  baseUrl: string
  tags: QATagInfo[]
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      {open && (
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>分享我的提问箱</DialogTitle>
            <DialogDescription>分享提问链接、二维码或卡片。</DialogDescription>
          </DialogHeader>
          <ShareCard {...props} />
        </DialogContent>
      )}
    </Dialog>
  )
}

export function QuestionObsDialog({
  open,
  onOpenChange,
  sourceUrl,
  onWorkbench,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  sourceUrl: string
  onWorkbench: () => void
}) {
  const id = useId()
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      {open && (
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>OBS 提问展示</DialogTitle>
            <DialogDescription>预览当前投屏，复制链接到 OBS 浏览器源。</DialogDescription>
          </DialogHeader>
          <div className="overflow-hidden rounded-lg border border-border bg-muted">
            <iframe
              src={sourceUrl}
              title="OBS 提问投屏预览"
              className="aspect-[3/2] w-full border-0"
              referrerPolicy="no-referrer"
            />
          </div>
          <FormField
            label="浏览器源链接"
            htmlFor={id}
          >
            <div className="flex gap-2">
              <Input
                id={id}
                value={sourceUrl}
                readOnly
              />
              <CopyButton
                text={sourceUrl}
                label="复制链接"
              />
            </div>
          </FormField>
          <DialogFooter>
            <Button
              variant="outline"
              render={
                <a
                  href={sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                />
              }
            >
              <ExternalLink />
              独立预览
            </Button>
            <Button onClick={onWorkbench}>
              <Tv />
              打开投屏控制台
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  )
}
