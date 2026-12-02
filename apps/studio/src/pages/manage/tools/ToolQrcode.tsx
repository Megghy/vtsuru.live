import { Button, ColorPicker, FormField, Input, NumberField, QrCodeCanvas, toast } from '@vtsuru/ui'
import { Download } from 'lucide-react'
import { useRef, useState } from 'react'

import { useAccount } from '../../../auth/useAccount'
import { canvasToBlob, downloadBlob, SectionCard } from './toolShared'

const STYLE_PRESETS = [
  { label: '经典黑白', fg: '#000000', bg: '#ffffff' },
  { label: '透明底', fg: '#000000', bg: '#ffffff00' },
  { label: 'B站粉', fg: '#fb7299', bg: '#fff0f5' },
  { label: '深色', fg: '#ffffff', bg: '#1a1a2e' },
  { label: '科技蓝', fg: '#0066ff', bg: '#f0f8ff' },
  { label: '暗金', fg: '#d4a843', bg: '#1c1c1c' },
] as const

export function ToolQrcode() {
  const { account } = useAccount()
  const defaultRoomUrl = account?.biliRoomId
    ? `https://live.bilibili.com/${account.biliRoomId}`
    : 'https://live.bilibili.com/'

  const [text, setText] = useState(defaultRoomUrl)
  const [size, setSize] = useState(256)
  const [foreground, setForeground] = useState('#000000')
  const [background, setBackground] = useState('#ffffff')
  const previewWrapRef = useRef<HTMLDivElement | null>(null)

  const uid = account?.biliId ? String(account.biliId) : ''
  const roomId = account?.biliRoomId ? String(account.biliRoomId) : ''
  const linkPresets = [
    { label: '直播间', value: `https://live.bilibili.com/${roomId}` },
    { label: '个人空间', value: `https://space.bilibili.com/${uid}` },
    { label: 'B站动态', value: `https://t.bilibili.com/${uid}` },
  ]

  const isTransparent =
    background.toLowerCase().endsWith('00') || background.toLowerCase() === 'transparent'

  const handleDownload = async () => {
    const imgEl = previewWrapRef.current?.querySelector('img')
    if (!imgEl || !imgEl.complete || imgEl.naturalWidth === 0) {
      toast.warning('二维码尚未渲染完成')
      return
    }
    try {
      const exportSize = Math.max(128, Math.min(1024, size * 2))
      const canvas = document.createElement('canvas')
      canvas.width = exportSize
      canvas.height = exportSize
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('画布初始化失败')

      ctx.imageSmoothingEnabled = false
      ctx.drawImage(imgEl, 0, 0, exportSize, exportSize)

      const imgData = ctx.getImageData(0, 0, exportSize, exportSize)
      const data = imgData.data

      const parseHex = (hex: string, fallback: [number, number, number, number]) => {
        const clean = hex.replace('#', '')
        if (clean.length === 6 || clean.length === 8) {
          const r = Number.parseInt(clean.slice(0, 2), 16)
          const g = Number.parseInt(clean.slice(2, 4), 16)
          const b = Number.parseInt(clean.slice(4, 6), 16)
          const a = clean.length === 8 ? Number.parseInt(clean.slice(6, 8), 16) : 255
          if ([r, g, b, a].every((v) => Number.isFinite(v))) return [r, g, b, a] as const
        }
        return fallback
      }

      const fg = parseHex(foreground, [0, 0, 0, 255])
      const bg = isTransparent
        ? ([0, 0, 0, 0] as const)
        : parseHex(background, [255, 255, 255, 255])

      for (let i = 0; i < data.length; i += 4) {
        const lum = ((data[i] ?? 0) + (data[i + 1] ?? 0) + (data[i + 2] ?? 0)) / 3
        const target = lum < 128 ? fg : bg
        data[i] = target[0]
        data[i + 1] = target[1]
        data[i + 2] = target[2]
        data[i + 3] = target[3]
      }
      ctx.putImageData(imgData, 0, 0)

      const blob = await canvasToBlob(canvas, 'image/png')
      downloadBlob(blob, 'qrcode.png')
      toast.success('二维码已导出为 PNG')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出失败')
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <SectionCard
        className="lg:col-span-7"
        title="二维码内容与样式"
      >
        <div className="space-y-4">
          <FormField
            label="二维码文本 / 链接"
            required
          >
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="输入任意链接或文本"
            />
          </FormField>

          <FormField label="主播常用链接预设">
            <div className="flex flex-wrap gap-2">
              {linkPresets.map((p) => (
                <Button
                  key={p.label}
                  variant="outline"
                  onClick={() => setText(p.value)}
                >
                  {p.label}
                </Button>
              ))}
            </div>
          </FormField>

          <FormField label="风格配色预设">
            <div className="flex flex-wrap gap-2">
              {STYLE_PRESETS.map((preset) => (
                <Button
                  key={preset.label}
                  variant="outline"
                  onClick={() => {
                    setForeground(preset.fg)
                    setBackground(preset.bg)
                  }}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="尺寸 (px)">
              <NumberField
                value={size}
                min={120}
                max={512}
                step={16}
                onValueChange={(v) => setSize(Math.max(120, Math.min(512, v ?? 256)))}
              />
            </FormField>
            <FormField label="前景色">
              <ColorPicker
                value={foreground}
                onChange={setForeground}
              />
            </FormField>
            <FormField label="背景色">
              <ColorPicker
                value={background}
                onChange={setBackground}
              />
            </FormField>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        className="lg:col-span-5"
        title="实时预览"
        action={
          <Button
            variant="brand"
            disabled={!text.trim()}
            onClick={() => void handleDownload()}
          >
            <Download className="size-3.5" />
            下载 PNG
          </Button>
        }
      >
        <div
          ref={previewWrapRef}
          className="min-h-[280px] flex flex-col items-center justify-center gap-3 rounded-lg border border-border bg-muted/20 p-4"
        >
          {text.trim() ? (
            <>
              <QrCodeCanvas
                value={text}
                size={Math.min(280, size)}
              />
              <p className="text-[11px] text-muted-foreground text-center">
                导出 PNG 时将应用所选前景/背景色（2× 高清分辨率）
              </p>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">请输入文本或链接生成二维码</p>
          )}
        </div>
      </SectionCard>
    </div>
  )
}
