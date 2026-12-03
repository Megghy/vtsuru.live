import { Alert, AlertDescription, Button, Spin } from '@vtsuru/ui'
import { ExternalLink, MessageCircleQuestion } from 'lucide-react'
import { lazy, Suspense } from 'react'

import { usePublicPage } from '../context/public-page-context'
import { BlockCard } from './BlockCard'
import { asRecord, boolProp, type BlockRendererProps, numProp, strProp } from './types'

const QuestionBox = lazy(() => import('../components/QuestionBox'))

const FEEDBACK_PROVIDERS = [
  {
    host: 'docs.google.com',
    path: /^\/forms\/d\/(?:e\/)?[\w-]+\/viewform\/?$/,
    query: /^(?:usp|embedded|entry\.\d+)$/,
  },
  {
    host: 'forms.office.com',
    path: /^\/Pages\/ResponsePage\.aspx$/i,
    query: /^(?:id|origin|route|lang)$/i,
  },
  { host: 'form.jotform.com', path: /^\/\d+\/?$/, query: /^isIframeEmbed$/ },
  {
    host: 'airtable.com',
    path: /^\/embed\/[\w-]+\/?$/,
    query: /^(?:backgroundColor|viewControls)$/,
  },
] as const

function parseFeedbackUrl(raw: string, questionBoxPath: string): URL | null {
  if (!raw) return null
  const target = /^\/?(?:question-box|qa)\/?(?:[?#]|$)/.test(raw)
    ? raw.replace(/^\/?(?:question-box|qa)\/?/, questionBoxPath)
    : raw
  try {
    const url = new URL(target, window.location.href)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url : null
  } catch {
    return null
  }
}

function isInternalQuestionBox(url: URL | null): boolean {
  return Boolean(
    url &&
    (url.origin === window.location.origin ||
      (url.protocol === 'https:' &&
        !url.port &&
        ['vtsuru.live', 'vtsuru.suki.club'].includes(url.hostname))) &&
    /\/(?:question-box|qa)\/?$/.test(url.pathname),
  )
}

function getFeedbackEmbed(url: URL | null): string | null {
  if (!url || url.protocol !== 'https:' || url.port || url.origin === window.location.origin)
    return null
  const provider = FEEDBACK_PROVIDERS.find(
    ({ host, path }) => host === url.hostname && path.test(url.pathname),
  )
  if (!provider || [...url.searchParams.keys()].some((key) => !provider.query.test(key)))
    return null
  const src = new URL(url)
  src.hash = ''
  return src.href
}

export function FeedbackBlock({ node }: BlockRendererProps) {
  const { buildPath } = usePublicPage()
  const props = asRecord(node.props)
  const rawUrl = strProp(props, 'url').trim()
  const url = parseFeedbackUrl(rawUrl, buildPath('question-box'))
  const embed = boolProp(props, 'embed', false)
  const embedMode = strProp(props, 'embedMode')
  const title = strProp(props, 'title', '留言 / 提问')
  const placeholder = strProp(props, 'placeholder')
  const isQuickFeedback = !rawUrl && Boolean(placeholder) && !embed
  const isQuestionBox =
    embedMode === 'questionBox' ||
    (embedMode !== 'iframe' && (!rawUrl || isInternalQuestionBox(url)))
  const showQuestionBox = isQuickFeedback || (embed && isQuestionBox)
  const embedSrc = embed && !showQuestionBox ? getFeedbackEmbed(url) : null
  const description = strProp(props, 'description')

  return (
    <BlockCard
      framed={boolProp(props, 'framed', true)}
      backgrounded={boolProp(props, 'backgrounded', true)}
      header={
        !showQuestionBox && (
          <div className="flex min-w-0 items-center gap-2 text-sm font-semibold">
            <MessageCircleQuestion className="size-4 shrink-0 text-primary" />
            <h2 className="m-0 break-words">{title}</h2>
          </div>
        )
      }
    >
      {showQuestionBox ? (
        <Suspense fallback={<Spin label="加载提问箱…" />}>
          <QuestionBox
            embedded
            title={title}
            placeholder={placeholder || undefined}
            defaultTag={strProp(props, 'defaultTag') || url?.searchParams.get('tag') || undefined}
            showPublicQuestions={boolProp(props, 'showPublicQuestions', !isQuickFeedback)}
          />
        </Suspense>
      ) : (
        <div className="flex min-w-0 flex-col gap-3">
          {description && (
            <p className="m-0 whitespace-pre-wrap break-words text-sm text-muted-foreground">
              {description}
            </p>
          )}
          {url && (
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Button
                variant="outline"
                nativeButton={false}
                render={
                  <a
                    href={url.href}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
              >
                <ExternalLink className="size-4" />
                {strProp(props, 'buttonText', '前去留言')}
              </Button>
              <span className="min-w-0 truncate text-xs text-muted-foreground">{rawUrl}</span>
            </div>
          )}
          {embedSrc && (
            <iframe
              src={embedSrc}
              height={Math.min(1200, Math.max(200, numProp(props, 'height', 520)))}
              title="外部留言表单"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              referrerPolicy="no-referrer"
              loading="lazy"
              className="block w-full rounded-[var(--radius)] border border-border bg-muted"
            />
          )}
          {(!url || (embed && !embedSrc)) && (
            <Alert>
              <AlertDescription>
                {url
                  ? '该来源暂不支持安全内嵌，请使用上方按钮访问'
                  : rawUrl
                    ? '留言链接无效'
                    : '未配置跳转链接'}
              </AlertDescription>
            </Alert>
          )}
        </div>
      )}
    </BlockCard>
  )
}
