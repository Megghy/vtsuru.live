import { acquireGoogleFont, getGoogleFontFamilyCss } from '@vtsuru/shared'
import {
  Button,
  ColorPicker,
  FormField,
  GoogleFontPicker,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Slider,
  Switch,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { Download } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { canvasToBlob, downloadBlob, SectionCard } from './toolShared'

const BG_GRADIENT_PRESETS = [
  { label: '纯色背景', value: '' },
  { label: '晴空蓝紫', value: 'linear-gradient(135deg, #e0c3fc 0%, #8ec5fc 100%)' },
  { label: '樱花蜜桃', value: 'linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%)' },
  { label: '清新薄荷', value: 'linear-gradient(135deg, #d4fc79 0%, #96e6a1 100%)' },
  { label: '深海夜空', value: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)' },
] as const

function wrapParagraphs(
  ctx: CanvasRenderingContext2D,
  content: string,
  maxWidth: number,
): string[] {
  const paragraphs = content.split('\n')
  const lines: string[] = []
  for (const para of paragraphs) {
    if (!para) {
      lines.push('')
      continue
    }
    let cur = ''
    for (const ch of para) {
      const test = cur + ch
      if (ctx.measureText(test).width > maxWidth && cur) {
        lines.push(cur)
        cur = ch
      } else {
        cur = test
      }
    }
    if (cur) lines.push(cur)
  }
  return lines
}

function parseLinearGradientColors(css: string): [string, string] | null {
  const matches = css.match(/#[0-9a-fA-F]{3,8}/g)
  if (!matches || matches.length < 2) return null
  return [matches[0] ?? '#ffffff', matches[1] ?? '#ffffff']
}

export function ToolTextToImage() {
  const [text, setText] = useState(
    '亲爱的各位观众朋友们：\n\n今晚 20:00 直播间将会有特别歌回与互动问答活动，欢迎大家准时前来捧场！',
  )
  const [fontSize, setFontSize] = useState(24)
  const [lineHeight, setLineHeight] = useState(1.8)
  const [color, setColor] = useState('#333333')
  const [bgColor, setBgColor] = useState('#ffffff')
  const [bgGradient, setBgGradient] = useState('')
  const [padding, setPadding] = useState(40)
  const [maxWidth, setMaxWidth] = useState(800)
  const [fontFamily, setFontFamily] = useState('sans-serif')
  const [textAlign, setTextAlign] = useState<'left' | 'center' | 'right'>('left')
  const [verticalAlign, setVerticalAlign] = useState<'top' | 'center' | 'bottom'>('top')
  const [bold, setBold] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (fontFamily && fontFamily !== 'sans-serif') {
      void acquireGoogleFont(fontFamily)
    }
  }, [fontFamily])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const familyCss = getGoogleFontFamilyCss(fontFamily) || fontFamily || 'sans-serif'
    const fontStr = `${bold ? 'bold ' : ''}${fontSize}px ${familyCss}`
    ctx.font = fontStr

    const contentWidth = Math.max(200, maxWidth - padding * 2)
    const lines = wrapParagraphs(ctx, text || ' ', contentWidth)
    const stepH = fontSize * lineHeight
    const textHeight = Math.max(stepH, lines.length * stepH)
    const totalH = Math.max(200, Math.ceil(textHeight + padding * 2))

    canvas.width = maxWidth
    canvas.height = totalH

    // 绘制背景
    const gradColors = bgGradient ? parseLinearGradientColors(bgGradient) : null
    if (gradColors) {
      const grad = ctx.createLinearGradient(0, 0, maxWidth, totalH)
      grad.addColorStop(0, gradColors[0])
      grad.addColorStop(1, gradColors[1])
      ctx.fillStyle = grad
    } else {
      ctx.fillStyle = bgColor
    }
    ctx.fillRect(0, 0, maxWidth, totalH)

    // 绘制文字
    ctx.font = fontStr
    ctx.fillStyle = color
    ctx.textBaseline = 'top'
    ctx.textAlign = textAlign

    const x =
      textAlign === 'center' ? maxWidth / 2 : textAlign === 'right' ? maxWidth - padding : padding

    let startY = padding
    if (verticalAlign === 'center') {
      startY = Math.max(padding, (totalH - textHeight) / 2)
    } else if (verticalAlign === 'bottom') {
      startY = Math.max(padding, totalH - padding - textHeight)
    }

    for (let i = 0; i < lines.length; i += 1) {
      const lineText = lines[i]
      if (lineText !== undefined) {
        ctx.fillText(lineText, x, startY + i * stepH)
      }
    }
  }, [
    bgColor,
    bgGradient,
    bold,
    color,
    fontFamily,
    fontSize,
    lineHeight,
    maxWidth,
    padding,
    text,
    textAlign,
    verticalAlign,
  ])

  const handleDownload = async () => {
    const canvas = canvasRef.current
    if (!canvas) return
    try {
      const blob = await canvasToBlob(canvas, 'image/png')
      downloadBlob(blob, `text-image-${Date.now()}.png`)
      toast.success('文字图片已导出')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出失败')
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <SectionCard
        className="lg:col-span-5"
        title="排版与样式设置"
      >
        <div className="space-y-3">
          <FormField label="正文内容">
            <Textarea
              rows={6}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="输入要转为图片的长文本..."
            />
          </FormField>

          <FormField label="字体">
            <GoogleFontPicker
              value={fontFamily === 'sans-serif' ? '' : fontFamily}
              onChange={(f) => setFontFamily(f || 'sans-serif')}
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label={`字号 (${fontSize}px)`}>
              <Slider
                value={[fontSize]}
                min={14}
                max={64}
                step={1}
                onValueChange={(v) => setFontSize(Array.isArray(v) ? (v[0] ?? 24) : v)}
              />
            </FormField>
            <FormField label={`行高 (${lineHeight.toFixed(1)})`}>
              <Slider
                value={[lineHeight]}
                min={1.2}
                max={2.8}
                step={0.1}
                onValueChange={(v) => setLineHeight(Array.isArray(v) ? (v[0] ?? 1.8) : v)}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="图片宽度 (px)">
              <NumberField
                value={maxWidth}
                min={400}
                max={1600}
                step={40}
                onValueChange={(v) => setMaxWidth(Math.max(400, Math.min(1600, v ?? 800)))}
              />
            </FormField>
            <FormField label="内边距 (px)">
              <NumberField
                value={padding}
                min={12}
                max={120}
                step={4}
                onValueChange={(v) => setPadding(Math.max(12, Math.min(120, v ?? 40)))}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="水平对齐">
              <Select
                value={textAlign}
                onValueChange={(v) => setTextAlign((v as typeof textAlign) ?? 'left')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="left">左对齐</SelectItem>
                  <SelectItem value="center">居中</SelectItem>
                  <SelectItem value="right">右对齐</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="垂直对齐">
              <Select
                value={verticalAlign}
                onValueChange={(v) => setVerticalAlign((v as typeof verticalAlign) ?? 'top')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="top">顶部</SelectItem>
                  <SelectItem value="center">垂直居中</SelectItem>
                  <SelectItem value="bottom">底部</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="文字颜色">
              <ColorPicker
                value={color}
                onChange={setColor}
              />
            </FormField>
            <FormField label="纯色背景">
              <ColorPicker
                value={bgColor}
                onChange={(c) => {
                  setBgColor(c)
                  setBgGradient('')
                }}
              />
            </FormField>
          </div>

          <FormField label="背景渐变预设">
            <Select
              value={bgGradient || '__none__'}
              onValueChange={(v) => setBgGradient(v === '__none__' || !v ? '' : v)}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BG_GRADIENT_PRESETS.map((p) => (
                  <SelectItem
                    key={p.label}
                    value={p.value || '__none__'}
                  >
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <SettingRow title="粗体显示">
            <Switch
              checked={bold}
              onCheckedChange={setBold}
            />
          </SettingRow>
        </div>
      </SectionCard>

      <SectionCard
        className="lg:col-span-7"
        title="成图预览"
        action={
          <Button
            variant="brand"
            onClick={() => void handleDownload()}
          >
            <Download className="size-3.5" />
            导出 PNG
          </Button>
        }
      >
        <div className="rounded-lg border border-border bg-muted/30 p-3 flex items-center justify-center overflow-auto max-h-[640px]">
          <canvas
            ref={canvasRef}
            className="max-w-full h-auto shadow-sm rounded"
          />
        </div>
      </SectionCard>
    </div>
  )
}
