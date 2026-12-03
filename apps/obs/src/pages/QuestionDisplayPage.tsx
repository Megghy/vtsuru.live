import { unwrapOk } from '@vtsuru/api'
import { getApiQaGetHash, getApiQaGetCurrentAndSettings } from '@vtsuru/api/generated/qa'
import { acquireGoogleFont, getGoogleFontFamilyCss, hexToRgba, isSafeHttpUrl } from '@vtsuru/shared'
import { cn, OverlaySurface } from '@vtsuru/ui/lite'
import { MessageSquareQuote, Tag, User } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

import { ObsMissingParam } from '../components/ObsMissingParam'
import { useObsRealtimeSync } from '../hooks/use-obs-realtime'
import {
  asRecord,
  parseNumParam,
  parseStrParam,
  readArray,
  readBool,
  readNum,
  readStr,
  unwrapApiPayload,
} from '../lib/obs-params'

interface QuestionSnapshot {
  id: string
  numericId?: number
  content: string
  sender: string
  tag?: string
  images: string[]
  createdAt?: string
}

interface QuestionDisplaySettings {
  fontSize: number
  fontColor: string
  nameFontSize: number
  nameFontColor: string
  font: string
  nameFont: string
  backgroundColor: string
  backgroundOpacity: number
  borderColor: string
  borderWidth: number
  borderRadius: number
  contentPadding: number
  contentMaxWidth: number
  imageMaxHeight: number
  imageLayout: 'contain' | 'grid'
  align: 'left' | 'center' | 'right'
  verticalAlign: 'start' | 'center' | 'end'
  lineHeight: number
  letterSpacing: number
  showUserName: boolean
  showImage: boolean
  showBrand: boolean
}

const DEFAULT_QA_SETTINGS: QuestionDisplaySettings = {
  fontSize: 20,
  fontColor: '#f8fafc',
  nameFontSize: 16,
  nameFontColor: '',
  font: '',
  nameFont: '',
  backgroundColor: '#0f172a',
  backgroundOpacity: 86,
  borderColor: 'rgba(255,255,255,0.12)',
  borderWidth: 1,
  borderRadius: 16,
  contentPadding: 20,
  contentMaxWidth: 34,
  imageMaxHeight: 320,
  imageLayout: 'contain',
  align: 'left',
  verticalAlign: 'start',
  lineHeight: 1.5,
  letterSpacing: 0,
  showUserName: true,
  showImage: true,
  showBrand: true,
}

function cssColor(value: string) {
  return /^[\da-f]{6}$/i.test(value) ? `#${value}` : value
}

function parseSettings(raw: unknown): QuestionDisplaySettings {
  const rec = asRecord(raw)
  if (!rec) return DEFAULT_QA_SETTINGS

  const alignRaw = readStr(rec, ['align'], 'left').toLowerCase()
  const align: QuestionDisplaySettings['align'] =
    alignRaw === 'center' || alignRaw === '1'
      ? 'center'
      : alignRaw === 'right' || alignRaw === '2'
        ? 'right'
        : 'left'

  const vAlignRaw = readStr(rec, ['verticalAlign'], 'top').toLowerCase()
  const verticalAlign: QuestionDisplaySettings['verticalAlign'] =
    vAlignRaw === 'center' || vAlignRaw === '1'
      ? 'center'
      : vAlignRaw === 'bottom' || vAlignRaw === 'end' || vAlignRaw === '2'
        ? 'end'
        : 'start'

  const imgLayoutRaw = readStr(rec, ['imageLayout'], 'contain').toLowerCase()
  const imageLayout: QuestionDisplaySettings['imageLayout'] =
    imgLayoutRaw === 'grid' || imgLayoutRaw === '1' ? 'grid' : 'contain'

  return {
    fontSize: Math.max(12, readNum(rec, ['fontSize'], DEFAULT_QA_SETTINGS.fontSize)),
    fontColor: cssColor(readStr(rec, ['fontColor'], DEFAULT_QA_SETTINGS.fontColor)),
    nameFontSize: Math.max(11, readNum(rec, ['nameFontSize'], DEFAULT_QA_SETTINGS.nameFontSize)),
    nameFontColor: cssColor(readStr(rec, ['nameFontColor'], '')),
    font: readStr(rec, ['font'], ''),
    nameFont: readStr(rec, ['nameFont'], ''),
    backgroundColor: cssColor(
      readStr(rec, ['backgroundColor'], DEFAULT_QA_SETTINGS.backgroundColor),
    ),
    backgroundOpacity: Math.max(0, Math.min(100, readNum(rec, ['backgroundOpacity'], 86))),
    borderColor: cssColor(readStr(rec, ['borderColor'], DEFAULT_QA_SETTINGS.borderColor)),
    borderWidth: Math.max(0, readNum(rec, ['borderWidth'], 1)),
    borderRadius: Math.max(0, readNum(rec, ['borderRadius'], 16)),
    contentPadding: Math.max(0, readNum(rec, ['contentPadding'], 20)),
    contentMaxWidth: Math.max(0, readNum(rec, ['contentMaxWidth'], 34)),
    imageMaxHeight: Math.max(80, readNum(rec, ['imageMaxHeight'], 320)),
    imageLayout,
    align,
    verticalAlign,
    lineHeight: Math.max(1, readNum(rec, ['lineHeight'], 1.5)),
    letterSpacing: readNum(rec, ['letterSpacing'], 0),
    showUserName: readBool(rec, ['showUserName'], true),
    showImage: readBool(rec, ['showImage'], true),
    showBrand: readBool(rec, ['showBrand'], true),
  }
}

function parseQuestionSnapshot(raw: unknown): {
  question: QuestionSnapshot | null
  setting?: QuestionDisplaySettings
} {
  const unwrapped = unwrapApiPayload(raw)
  const rec = asRecord(unwrapped)
  if (!rec) return { question: null }

  const settingRaw = rec.setting ?? rec.settings
  const setting = settingRaw ? parseSettings(settingRaw) : undefined

  const container = asRecord(rec.current) ?? asRecord(rec.question) ?? rec
  const innerQuestion = asRecord(container.question) ?? container

  const content = readStr(innerQuestion, ['message', 'content', 'question', 'text'])
  if (!content) return { question: null, setting }

  const rawImages = [
    ...readArray(container, ['questionImages', 'images', 'imageUrls', 'attachments']),
    ...readArray(innerQuestion, ['questionImages', 'images', 'imageUrls', 'attachments']),
  ]
  const seen = new Set<string>()
  const images: string[] = []
  for (const item of rawImages) {
    const url = typeof item === 'string' ? item : readStr(asRecord(item), ['path', 'url', 'src'])
    if (url && isSafeHttpUrl(url) && !seen.has(url)) {
      seen.add(url)
      images.push(url)
    }
  }

  const numId = readNum(container, ['id'], readNum(innerQuestion, ['id'], Number.NaN))
  const sender = readBool(container, ['isAnonymous'])
    ? readStr(container, ['anonymousName'], '匿名提问')
    : readStr(container, ['senderName', 'sender', 'uname']) ||
      readStr(asRecord(container.sender), ['name', 'uname']) ||
      readStr(innerQuestion, ['senderName', 'sender', 'uname'], '匿名提问')

  return {
    question: {
      id: Number.isFinite(numId) ? String(numId) : readStr(container, ['id'], 'current'),
      numericId: Number.isFinite(numId) ? numId : undefined,
      content,
      sender,
      tag: readStr(container, ['tag', 'category']) || undefined,
      images,
      createdAt: readStr(container, ['createdAt', 'time']) || undefined,
    },
    setting,
  }
}

export interface QuestionDisplayPageProps {
  params: URLSearchParams
  embedded?: boolean
  scenePreview?: boolean
  borderRadiusOverride?: number
}

export default function QuestionDisplayPage({
  params,
  embedded = false,
  scenePreview = false,
  borderRadiusOverride,
}: QuestionDisplayPageProps) {
  const id = scenePreview ? '' : parseStrParam(params, 'id') || parseStrParam(params, 'uid')
  const token = scenePreview ? '' : parseStrParam(params, 'token')
  const queryBorderRadius = params.get('borderRadius')
  const effectiveRadiusOverride =
    borderRadiusOverride ??
    (queryBorderRadius !== null && queryBorderRadius.trim() !== ''
      ? parseNumParam(params, 'borderRadius', 16, 0, 64)
      : undefined)

  const [question, setQuestion] = useState<QuestionSnapshot | null>(null)
  const [setting, setSetting] = useState<QuestionDisplaySettings>(DEFAULT_QA_SETTINGS)
  const [activeImageIndex, setActiveImageIndex] = useState<number | null>(null)
  const [overridePreviewUrl, setOverridePreviewUrl] = useState<string | null>(null)

  const hashRef = useRef<string>('')
  const scrollBodyRef = useRef<HTMLDivElement | null>(null)
  const pendingImagePreviewRef = useRef<{ questionId?: number; index: number } | null>(null)
  const questionRef = useRef<QuestionSnapshot | null>(null)

  useEffect(() => {
    questionRef.current = question
  }, [question])

  useEffect(() => {
    const cleanups: Array<() => void> = []
    if (setting.font) cleanups.push(acquireGoogleFont(setting.font))
    if (setting.nameFont) cleanups.push(acquireGoogleFont(setting.nameFont))
    return () => {
      for (const cleanup of cleanups) cleanup()
    }
  }, [setting.font, setting.nameFont])

  useEffect(() => {
    if (!scenePreview || window.parent === window) return
    const origin = window.location.origin
    const onMessage = (event: MessageEvent<unknown>) => {
      if (event.origin !== origin || event.source !== window.parent) return
      const message = asRecord(event.data)
      if (message?.type !== 'vtsuru:scene:question-preview') return
      const parsed = parseQuestionSnapshot(message)
      setQuestion(parsed.question)
      setSetting(parsed.setting ?? DEFAULT_QA_SETTINGS)
    }
    window.addEventListener('message', onMessage)
    window.parent.postMessage({ type: 'vtsuru:scene:question-preview-ready' }, origin)
    return () => window.removeEventListener('message', onMessage)
  }, [scenePreview])

  const fetchCurrent = async (signal?: AbortSignal, force = false) => {
    if (!id && !token) return
    const query = { id: id ? Number(id) : undefined }
    const options = { signal, headers: token ? { Authorization: `Bearer ${token}` } : undefined }

    if (!force && hashRef.current) {
      try {
        const nextHash = unwrapOk(await getApiQaGetHash(query, options))
        if (nextHash && nextHash === hashRef.current) return
        hashRef.current = nextHash ?? ''
      } catch {
        // Proceed to fetch full question
      }
    }

    const res = unwrapOk(await getApiQaGetCurrentAndSettings(query, options))
    const parsed = parseQuestionSnapshot(res)
    setQuestion(parsed.question)
    if (parsed.setting) setSetting(parsed.setting)

    const pending = pendingImagePreviewRef.current
    if (
      pending &&
      parsed.question &&
      (pending.questionId === undefined || parsed.question.numericId === pending.questionId)
    ) {
      setActiveImageIndex(pending.index)
      pendingImagePreviewRef.current = null
    } else {
      setActiveImageIndex(null)
    }
    setOverridePreviewUrl(null)

    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0
    }
  }

  useObsRealtimeSync({
    topic: id ? `obs:display:qa:${id}` : null,
    enabled: Boolean(id || token),
    pollIntervalMs: 5000,
    onSync: (signal) => fetchCurrent(signal, false),
    onEvent: (payload, eventName) => {
      const normalizedEvent = eventName.toLowerCase()
      const rec = asRecord(payload)

      if (normalizedEvent === 'scroll') {
        const bodyEl = scrollBodyRef.current
        if (!bodyEl) return
        const maxScroll = Math.max(0, bodyEl.scrollHeight - bodyEl.clientHeight)

        if (typeof payload === 'number' && Number.isFinite(payload)) {
          const clamped = Math.max(0, Math.min(1, payload))
          bodyEl.scrollTo({ top: maxScroll * clamped, behavior: 'smooth' })
          return
        }
        if (!rec) return
        const percent = readNum(rec, ['percent', 'ratio', 'scrollPercent', 'progress'], Number.NaN)
        const scrollTop = readNum(rec, ['scrollTop', 'top', 'position'], Number.NaN)
        const deltaY = readNum(rec, ['deltaY', 'delta'], Number.NaN)

        if (Number.isFinite(percent)) {
          const normalizedPct = percent > 1 ? percent / 100 : percent
          bodyEl.scrollTo({
            top: maxScroll * Math.max(0, Math.min(1, normalizedPct)),
            behavior: 'smooth',
          })
        } else if (Number.isFinite(scrollTop)) {
          bodyEl.scrollTo({ top: scrollTop, behavior: 'smooth' })
        } else if (Number.isFinite(deltaY)) {
          bodyEl.scrollBy({ top: deltaY, behavior: 'smooth' })
        }
        return
      }

      if (normalizedEvent === 'imagepreview') {
        if (!payload) {
          setActiveImageIndex(null)
          setOverridePreviewUrl(null)
          pendingImagePreviewRef.current = null
          return
        }
        if (typeof payload === 'string') {
          setOverridePreviewUrl(isSafeHttpUrl(payload) ? payload : null)
          return
        }
        const open = rec?.open !== false && rec?.visible !== false
        if (!open) {
          setActiveImageIndex(null)
          setOverridePreviewUrl(null)
          pendingImagePreviewRef.current = null
          return
        }
        const directUrl = readStr(rec, ['url', 'imageUrl', 'src'])
        if (directUrl && isSafeHttpUrl(directUrl)) {
          setOverridePreviewUrl(directUrl)
          return
        }
        const idx = readNum(rec, ['index'], Number.NaN)
        if (!Number.isInteger(idx) || idx < 0) {
          setActiveImageIndex(null)
          pendingImagePreviewRef.current = null
          return
        }
        const qid = readNum(rec, ['questionId'], Number.NaN)
        const cur = questionRef.current
        if (Number.isFinite(qid)) {
          if (cur && cur.numericId === qid) {
            setActiveImageIndex(idx)
            pendingImagePreviewRef.current = null
          } else {
            pendingImagePreviewRef.current = { questionId: qid, index: idx }
            void fetchCurrent(undefined, true)
          }
        } else if (cur) {
          setActiveImageIndex(idx)
        }
        return
      }

      if (normalizedEvent === 'changed') {
        const nextHash = readStr(rec, ['hash'])
        if (nextHash && nextHash === hashRef.current) return
        void fetchCurrent(undefined, true)
        return
      }

      const parsed = parseQuestionSnapshot(payload)
      if (parsed.question) {
        setQuestion(parsed.question)
        if (parsed.setting) setSetting(parsed.setting)
        setActiveImageIndex(null)
        setOverridePreviewUrl(null)
      } else {
        void fetchCurrent(undefined, true)
      }
    },
  })

  if (!id && !token && !scenePreview) {
    return (
      <ObsMissingParam
        moduleName="提问箱展示"
        requiredParams={['id']}
        exampleQuery="/obs/question-display?id=10001"
      />
    )
  }

  const displayedImages = question && setting.showImage ? question.images : []
  const previewUrl =
    overridePreviewUrl ??
    (activeImageIndex !== null && question ? (question.images[activeImageIndex] ?? null) : null)

  const radius = Math.max(0, effectiveRadiusOverride ?? setting.borderRadius)
  const bg = setting.backgroundColor.startsWith('#')
    ? hexToRgba(setting.backgroundColor, setting.backgroundOpacity / 100)
    : setting.backgroundColor

  const frameStyle: CSSProperties = {
    background: bg,
    borderColor: setting.borderColor || 'transparent',
    borderWidth: `${setting.borderWidth}px`,
    borderStyle: setting.borderWidth > 0 ? 'solid' : 'none',
    borderRadius: `${radius}px`,
    padding: `${setting.contentPadding}px`,
    color: setting.fontColor || '#f8fafc',
    fontFamily: setting.font ? getGoogleFontFamilyCss(setting.font) : undefined,
  }

  const alignClass =
    setting.align === 'center'
      ? 'text-center'
      : setting.align === 'right'
        ? 'text-right'
        : 'text-left'
  const verticalClass =
    setting.verticalAlign === 'center'
      ? 'justify-center'
      : setting.verticalAlign === 'end'
        ? 'justify-end'
        : 'justify-start'

  return (
    <div
      className={cn(
        'relative flex h-full w-full items-center justify-center',
        embedded || scenePreview ? 'p-0' : 'p-3.5',
      )}
    >
      {question ? (
        <OverlaySurface
          overlayStyle="classic"
          padding="none"
          className="obs-anim-scale flex h-full max-h-full w-full flex-col overflow-hidden"
          style={frameStyle}
        >
          {setting.showUserName && (
            <div
              className="flex shrink-0 items-center justify-between gap-2.5 border-b border-white/12 pb-2.5"
              style={{
                color: setting.nameFontColor || undefined,
                fontSize: setting.nameFontSize,
                fontFamily: setting.nameFont ? getGoogleFontFamilyCss(setting.nameFont) : undefined,
              }}
            >
              <div className="flex items-center gap-2 font-bold">
                <MessageSquareQuote className="size-4 shrink-0 text-sky-400" />
                <span>{question.sender}</span>
              </div>
              {question.tag && (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2 py-0.5 text-xs font-medium text-sky-300">
                  <Tag className="size-3" />
                  <span>{question.tag}</span>
                </span>
              )}
            </div>
          )}

          <div
            ref={scrollBodyRef}
            className={cn(
              'flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto pt-3',
              verticalClass,
            )}
          >
            <div
              className={cn('whitespace-pre-wrap break-words', alignClass)}
              style={{
                fontSize: setting.fontSize,
                lineHeight: setting.lineHeight,
                letterSpacing: setting.letterSpacing ? `${setting.letterSpacing}em` : undefined,
              }}
            >
              {question.content}
            </div>

            {displayedImages.length > 0 && (
              <div
                className={cn(
                  'gap-2.5',
                  setting.imageLayout === 'grid'
                    ? 'grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))]'
                    : 'flex flex-wrap',
                )}
              >
                {displayedImages.map((url) => (
                  <img
                    key={`${question.id}-img-${url}`}
                    src={url}
                    alt="提问附图"
                    className={cn(
                      'rounded-lg border border-white/15',
                      setting.imageLayout === 'grid'
                        ? 'h-48 w-full object-cover'
                        : 'max-w-full object-contain',
                    )}
                    style={
                      setting.imageLayout === 'contain'
                        ? { maxHeight: `${setting.imageMaxHeight}px` }
                        : undefined
                    }
                  />
                ))}
              </div>
            )}
          </div>

          {setting.showBrand && (
            <div className="mt-2 shrink-0 text-right text-[10px] opacity-40 select-none">
              <span className="inline-flex items-center gap-1">
                <User className="size-2.5" />
                vtsuru.live
              </span>
            </div>
          )}
        </OverlaySurface>
      ) : null}

      {previewUrl && (
        <div className="obs-anim-fade fixed inset-0 z-50 flex items-center justify-center bg-slate-950/86 p-6">
          <img
            src={previewUrl}
            alt="大图预览"
            className="max-h-[94vh] max-w-[94vw] rounded-xl object-contain shadow-2xl"
          />
          {question && question.images.length > 1 && activeImageIndex !== null && (
            <div className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-slate-900/80 px-3 py-1 font-mono text-xs text-white">
              {activeImageIndex + 1} / {question.images.length}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
