import { getDefaultApiClient } from '@vtsuru/api'
import { isSafeHttpUrl } from '@vtsuru/shared'
import { Badge, cn, OverlaySurface } from '@vtsuru/ui/lite'
import { MessageSquareQuote, Tag, User } from 'lucide-react'
import { useRef, useState } from 'react'

import { ObsMissingParam } from '../components/ObsMissingParam'
import { useObsRealtimeSync } from '../hooks/use-obs-realtime'
import {
  asRecord,
  parseStrParam,
  readArray,
  readNum,
  readStr,
  unwrapApiPayload,
} from '../lib/obs-params'

interface QuestionSnapshot {
  id: string
  content: string
  sender: string
  tag?: string
  images: string[]
  createdAt?: string
}

function parseQuestionData(raw: unknown): QuestionSnapshot | null {
  const unwrapped = unwrapApiPayload(raw)
  const rec = asRecord(unwrapped)
  if (!rec) return null
  const q = asRecord(rec.current) ?? asRecord(rec.question) ?? rec
  const content = readStr(q, ['content', 'message', 'question', 'text'])
  if (!content) return null

  const rawImages = readArray(q, ['images', 'imageUrls', 'attachments'])
  const images = rawImages
    .map((item) => {
      if (typeof item === 'string') return item
      return readStr(asRecord(item), ['url', 'src'])
    })
    .filter((url) => isSafeHttpUrl(url))

  return {
    id: readStr(q, ['id'], 'current'),
    content,
    sender: readStr(q, ['senderName', 'sender', 'uname'], '匿名提问'),
    tag: readStr(q, ['tag', 'category']) || undefined,
    images,
    createdAt: readStr(q, ['createdAt', 'time']) || undefined,
  }
}

export interface QuestionDisplayPageProps {
  params: URLSearchParams
  embedded?: boolean
}

export default function QuestionDisplayPage({
  params,
  embedded = false,
}: QuestionDisplayPageProps) {
  const id = parseStrParam(params, 'id') || parseStrParam(params, 'uid')
  const token = parseStrParam(params, 'token')

  const [question, setQuestion] = useState<QuestionSnapshot | null>(null)
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null)
  const hashRef = useRef<string>('')
  const scrollBodyRef = useRef<HTMLDivElement | null>(null)

  const fetchCurrent = async (signal?: AbortSignal, force = false) => {
    if (!id) return
    const client = getDefaultApiClient()
    const query: Record<string, string> = { id }
    if (token) query.token = token

    if (!force && hashRef.current) {
      try {
        const hashRaw = await client.request<unknown>('/api/qa/get-hash', {
          params: query,
          signal,
        })
        const nextHash = String(unwrapApiPayload(hashRaw) ?? '')
        if (nextHash && nextHash === hashRef.current) return
        hashRef.current = nextHash
      } catch {
        // Proceed to fetch full question
      }
    }

    const res = await client.request<unknown>('/api/qa/get-current-and-settings', {
      params: query,
      signal,
    })
    setQuestion(parseQuestionData(res))
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0
    }
  }

  useObsRealtimeSync({
    topic: id ? `obs:display:qa:${id}` : null,
    enabled: Boolean(id),
    pollIntervalMs: 5000,
    onSync: (signal) => fetchCurrent(signal, false),
    onEvent: (payload, eventName) => {
      const normalizedEvent = eventName.toLowerCase()
      const rec = asRecord(payload)

      if (normalizedEvent === 'scroll') {
        const bodyEl = scrollBodyRef.current
        if (!bodyEl || !rec) return
        const maxScroll = Math.max(0, bodyEl.scrollHeight - bodyEl.clientHeight)
        const percent = readNum(rec, ['percent', 'ratio', 'scrollPercent'], Number.NaN)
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
          setPreviewImageUrl(null)
          return
        }
        if (typeof payload === 'string') {
          setPreviewImageUrl(isSafeHttpUrl(payload) ? payload : null)
          return
        }
        const open = rec?.open !== false && rec?.visible !== false
        const url = readStr(rec, ['url', 'imageUrl', 'src'])
        setPreviewImageUrl(open && isSafeHttpUrl(url) ? url : null)
        return
      }

      const parsed = parseQuestionData(payload)
      if (parsed) {
        setQuestion(parsed)
        setPreviewImageUrl(null)
      } else {
        void fetchCurrent(undefined, true)
      }
    },
  })

  if (!id) {
    return (
      <ObsMissingParam
        moduleName="提问箱展示"
        requiredParams={['id']}
        exampleQuery="/obs/question-display?id=10001"
      />
    )
  }

  return (
    <div
      className={cn(
        'relative flex h-full w-full items-center justify-center',
        embedded ? 'p-0' : 'p-3.5',
      )}
    >
      {question ? (
        <OverlaySurface
          overlayStyle="classic"
          padding="none"
          className="obs-anim-scale flex h-full max-h-full w-full max-w-3xl flex-col rounded-2xl"
        >
          <div className="flex shrink-0 items-center justify-between gap-2.5 border-b border-white/12 bg-white/5 px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-bold">
              <MessageSquareQuote className="size-4.5 shrink-0 text-sky-400" />
              <span>提问箱</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-300">
              {question.tag && (
                <Badge
                  variant="secondary"
                  className="gap-1 border-sky-400/25 bg-sky-500/18 text-sky-300"
                >
                  <Tag className="size-3" />
                  <span>{question.tag}</span>
                </Badge>
              )}
              <span className="inline-flex items-center gap-1">
                <User className="size-3 text-slate-400" />
                <span>{question.sender}</span>
              </span>
            </div>
          </div>

          <div
            ref={scrollBodyRef}
            className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-5 py-4"
          >
            <div className="whitespace-pre-wrap break-words text-lg leading-relaxed">
              {question.content}
            </div>

            {question.images.length > 0 && (
              <div className="flex flex-wrap gap-2.5">
                {question.images.map((url) => (
                  <img
                    key={`${question.id}-img-${url}`}
                    src={url}
                    alt="提问附图"
                    className="max-h-45 max-w-full rounded-lg border border-white/15 object-contain"
                  />
                ))}
              </div>
            )}
          </div>
        </OverlaySurface>
      ) : null}

      {previewImageUrl && (
        <div className="obs-anim-fade fixed inset-0 z-50 flex items-center justify-center bg-slate-950/86 p-6">
          <img
            src={previewImageUrl}
            alt="大图预览"
            className="max-h-[94vh] max-w-[94vw] rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  )
}
