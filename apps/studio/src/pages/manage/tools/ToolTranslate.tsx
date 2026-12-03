import { getDefaultApiClient } from '@vtsuru/api'
import type { TranslateRequest, ResponseResultOfString } from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  FormField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { ArrowLeftRight, Copy, Languages } from 'lucide-react'
import { useState } from 'react'

import { useAccountDemoMode } from '../../../auth/useAccount'
import { SectionCard } from './toolShared'

const TRANSLATE_LANG_OPTIONS: ReadonlyArray<{ label: string; value: string }> = [
  { label: '英语', value: 'en' },
  { label: '中文(简体)', value: 'zh' },
  { label: '中文(繁体)', value: 'zh-Hant' },
  { label: '日语', value: 'ja' },
  { label: '韩语', value: 'ko' },
  { label: '法语', value: 'fr' },
  { label: '德语', value: 'de' },
  { label: '西班牙语', value: 'es' },
  { label: '俄语', value: 'ru' },
]

interface BrowserTranslatorApi {
  Translator?: {
    create: (opts: { sourceLanguage: string; targetLanguage: string }) => Promise<{
      translate: (text: string) => Promise<string>
    }>
  }
  LanguageDetector?: {
    create: () => Promise<{
      detect: (text: string) => Promise<Array<{ detectedLanguage: string }>>
    }>
  }
}

export function ToolTranslate({ initialText = '' }: { initialText?: string }) {
  const isDemoMode = useAccountDemoMode()
  const browserApiAvailable = typeof globalThis !== 'undefined' && 'Translator' in globalThis

  const [mode, setMode] = useState<'browser' | 'cloud'>(browserApiAvailable ? 'browser' : 'cloud')
  const [sourceLang, setSourceLang] = useState<string>('__auto__')
  const [targetLang, setTargetLang] = useState<string>('en')
  const [detectedLang, setDetectedLang] = useState<string>('')
  const [sourceText, setSourceText] = useState<string>(() => {
    if (initialText) return initialText
    try {
      const seeded = sessionStorage.getItem('vtsuru:tools:translate-seed')
      if (seeded) {
        sessionStorage.removeItem('vtsuru:tools:translate-seed')
        return seeded
      }
    } catch {
      // 忽略会话存储限制
    }
    return ''
  })
  const [resultText, setResultText] = useState<string>('')
  const [translating, setTranslating] = useState(false)

  const charCount = sourceText.length
  const limitExceeded = mode === 'cloud' && charCount > 5000

  const handleTranslate = async () => {
    const trimmed = sourceText.trim()
    if (!trimmed) {
      toast.warning('请输入要翻译的文本')
      return
    }
    if (limitExceeded) {
      toast.warning('云端翻译单次最多支持 5000 字符')
      return
    }
    setTranslating(true)
    setResultText('')
    try {
      if (mode === 'browser') {
        const win = window as unknown as BrowserTranslatorApi
        if (!win.Translator) throw new Error('当前浏览器不支持内置 Translator API')
        let resolvedSource = sourceLang === '__auto__' ? '' : sourceLang
        if (!resolvedSource) {
          if (!win.LanguageDetector) {
            throw new Error('无法自动检测语言，请手动选择源语言或切换云端模式')
          }
          const detector = await win.LanguageDetector.create()
          const detected = await detector.detect(trimmed)
          resolvedSource = detected[0]?.detectedLanguage ?? 'zh'
          setDetectedLang(resolvedSource)
        }
        const translator = await win.Translator.create({
          sourceLanguage: resolvedSource,
          targetLanguage: targetLang,
        })
        const out = await translator.translate(trimmed)
        setResultText(out)
        return
      }

      if (isDemoMode) {
        const langLabel =
          TRANSLATE_LANG_OPTIONS.find((l) => l.value === targetLang)?.label ?? targetLang
        setResultText(`[演示模式 · ${langLabel} 译文]\n${trimmed}`)
        return
      }

      const resp = await getDefaultApiClient().request<ResponseResultOfString>(
        '/api/vtsuru/translate',
        { method: 'POST', body: { text: trimmed, targetLang } satisfies TranslateRequest },
      )
      if (resp.code !== 200) throw new Error(resp.message || '云端翻译失败')
      setResultText(resp.data ?? '')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '翻译失败')
    } finally {
      setTranslating(false)
    }
  }

  const handleSwap = () => {
    setSourceText(resultText)
    setResultText(sourceText)
  }

  const handleCopy = async () => {
    if (!resultText) return
    try {
      await navigator.clipboard.writeText(resultText)
      toast.success('译文已复制到剪贴板')
    } catch {
      toast.error('复制失败')
    }
  }

  return (
    <SectionCard
      title="多语言翻译"
      description="支持浏览器内置离线 Translator API（Chrome 138+）与站内云端模型（限制 5000 字）"
      action={
        <div className="flex items-center gap-2">
          <Select
            value={mode}
            onValueChange={(v) => setMode((v as 'browser' | 'cloud') ?? 'cloud')}
          >
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                value="browser"
                disabled={!browserApiAvailable}
              >
                浏览器翻译
              </SelectItem>
              <SelectItem value="cloud">云端翻译</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="brand"
            disabled={translating}
            onClick={() => void handleTranslate()}
          >
            <Languages className="size-3.5" />
            {translating ? '翻译中...' : '开始翻译'}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {!browserApiAvailable && (
          <Alert>
            <AlertDescription>
              当前浏览器未开启内置 Translator API（需 Chrome 138+），已默认使用站内云端翻译通道。
            </AlertDescription>
          </Alert>
        )}

        <div className="flex items-center gap-2 flex-wrap">
          <FormField
            label="源语言"
            className="w-40"
          >
            <Select
              value={sourceLang}
              onValueChange={(v) => setSourceLang(v ?? '__auto__')}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__auto__">
                  {detectedLang ? `自动 (${detectedLang})` : '自动检测'}
                </SelectItem>
                {TRANSLATE_LANG_OPTIONS.map((opt) => (
                  <SelectItem
                    key={opt.value}
                    value={opt.value}
                  >
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <SimpleTooltip content="交换原文与译文">
            <Button
              variant="ghost"
              size="icon"
              className="mt-5"
              onClick={handleSwap}
            >
              <ArrowLeftRight className="size-4" />
            </Button>
          </SimpleTooltip>

          <FormField
            label="目标语言"
            className="w-40"
          >
            <Select
              value={targetLang}
              onValueChange={(v) => setTargetLang(v ?? 'en')}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TRANSLATE_LANG_OPTIONS.map((opt) => (
                  <SelectItem
                    key={opt.value}
                    value={opt.value}
                  >
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <div className="ml-auto mt-5 flex items-center gap-2">
            <Badge variant={limitExceeded ? 'destructive' : 'outline'}>
              {charCount} {mode === 'cloud' ? '/ 5000 字' : '字'}
            </Badge>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <FormField label="原文">
            <Textarea
              rows={9}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="在此输入或粘贴需要翻译的内容..."
            />
          </FormField>

          <FormField
            label="译文"
            extra={
              <Button
                variant="ghost"
                disabled={!resultText}
                onClick={() => void handleCopy()}
              >
                <Copy className="size-3.5" />
                复制译文
              </Button>
            }
          >
            <Textarea
              rows={9}
              readOnly
              value={resultText}
              placeholder="翻译结果将在此展示..."
            />
          </FormField>
        </div>
      </div>
    </SectionCard>
  )
}
