import DOMPurify from 'dompurify'
import { Marked, type Tokens } from 'marked'

import type { DocTocItem } from './types'

export type DocBlock =
  | { kind: 'markdown'; html: string }
  | {
      kind: 'figure'
      src?: string
      alt?: string
      title?: string
      caption?: string
      badge?: string
      svgHtml?: string
    }
  | {
      kind: 'steps'
      steps: Array<{ title: string; badge?: string; html: string }>
    }
  | {
      kind: 'callout'
      type: 'info' | 'tip' | 'warning' | 'danger'
      title?: string
      html: string
    }
  | {
      kind: 'action-bar'
      title: string
      description?: string
      routeName?: string
      buttonText?: string
      href?: string
      useCurrentUserPage?: boolean
    }
  | {
      kind: 'obs-demo'
      demoKind: 'clock' | 'counter' | 'goal'
    }

export interface ParsedDocDocument {
  blocks: DocBlock[]
  headings: DocTocItem[]
}

function stripFrontmatter(raw: string): string {
  return raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
}

function parseTagAttrs(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  const regex = /([:@]?[a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
  let match: RegExpExecArray | null
  while ((match = regex.exec(attrText)) !== null) {
    const rawKey = match[1] ?? ''
    const val = match[2] ?? match[3] ?? ''
    const cleanKey = rawKey.replace(/^:/, '')
    attrs[cleanKey] = val
  }
  return attrs
}

function slugifyHeading(text: string, usedIds: Map<string, number>): string {
  const base =
    text
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'section'
  const count = usedIds.get(base) ?? 0
  usedIds.set(base, count + 1)
  return count === 0 ? base : `${base}-${count + 1}`
}

function createMarkdownRenderer(
  usedIds: Map<string, number>,
  collectedHeadings: DocTocItem[] | null,
) {
  const marked = new Marked({
    gfm: true,
    breaks: false,
  })

  marked.use({
    renderer: {
      heading({ tokens, depth }: Tokens.Heading) {
        const inlineHtml = this.parser.parseInline(tokens)
        const plain = inlineHtml.replace(/<[^>]+>/g, '').trim()
        const id = slugifyHeading(plain, usedIds)
        if (collectedHeadings && (depth === 2 || depth === 3)) {
          collectedHeadings.push({
            id,
            text: plain,
            level: depth === 3 ? 3 : 2,
          })
        }
        return `<h${depth} id="${id}">${inlineHtml}</h${depth}>\n`
      },
      link({ href, tokens }: Tokens.Link) {
        const text = this.parser.parseInline(tokens)
        const safeHref = href ?? ''
        const isExternal = /^https?:\/\//i.test(safeHref)
        if (isExternal) {
          return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${text}</a>`
        }
        return `<a href="${safeHref}">${text}</a>`
      },
    },
  })

  return (mdSource: string) => {
    const rawHtml = marked.parse(mdSource) as string
    return DOMPurify.sanitize(rawHtml, {
      ADD_ATTR: ['id', 'target', 'rel', 'data-no-preview'],
    })
  }
}

function sanitizeSvgBlock(inner: string): string {
  return DOMPurify.sanitize(inner.trim(), {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_ATTR: ['class', 'role', 'aria-label', 'viewBox', 'text-anchor', 'stroke-dasharray'],
  })
}

function parseDocSteps(
  inner: string,
  renderMd: (src: string) => string,
): Array<{ title: string; badge?: string; html: string }> {
  const steps: Array<{ title: string; badge?: string; html: string }> = []
  const stepRegex = /<DocStep\b([^>]*)>([\s\S]*?)<\/DocStep>/g
  let match: RegExpExecArray | null
  while ((match = stepRegex.exec(inner)) !== null) {
    const attrs = parseTagAttrs(match[1] ?? '')
    const body = (match[2] ?? '').trim()
    steps.push({
      title: attrs.title ?? '',
      badge: attrs.badge,
      html: renderMd(body),
    })
  }
  return steps
}

const CUSTOM_BLOCK_REGEX =
  /<DocFigure\b([^>]*?)\/>|<DocFigure\b([^>]*)>([\s\S]*?)<\/DocFigure>|<DocSteps\b[^>]*>([\s\S]*?)<\/DocSteps>|<DocCallout\b([^>]*)>([\s\S]*?)<\/DocCallout>|<DocActionBar\b([^>]*?)\/>|<DocActionBar\b([^>]*)>[\s\S]*?<\/DocActionBar>|<DocObsDemo\b([^>]*?)\/>/g

export function parseDocMarkdown(rawMarkdown: string): ParsedDocDocument {
  const body = stripFrontmatter(rawMarkdown)
  const usedIds = new Map<string, number>()
  const headings: DocTocItem[] = []
  const renderMainMd = createMarkdownRenderer(usedIds, headings)
  const renderInnerMd = createMarkdownRenderer(new Map<string, number>(), null)

  const blocks: DocBlock[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null
  CUSTOM_BLOCK_REGEX.lastIndex = 0

  while ((match = CUSTOM_BLOCK_REGEX.exec(body)) !== null) {
    if (match.index > lastIndex) {
      const mdChunk = body.slice(lastIndex, match.index).trim()
      if (mdChunk) {
        blocks.push({ kind: 'markdown', html: renderMainMd(mdChunk) })
      }
    }

    if (match[1] !== undefined || match[2] !== undefined) {
      const attrs = parseTagAttrs(match[1] ?? match[2] ?? '')
      const inner = match[3] ?? ''
      blocks.push({
        kind: 'figure',
        src: attrs.src,
        alt: attrs.alt,
        title: attrs.title,
        caption: attrs.caption,
        badge: attrs.badge,
        svgHtml: inner.trim() ? sanitizeSvgBlock(inner) : undefined,
      })
    } else if (match[4] !== undefined) {
      blocks.push({
        kind: 'steps',
        steps: parseDocSteps(match[4], renderInnerMd),
      })
    } else if (match[5] !== undefined) {
      const attrs = parseTagAttrs(match[5])
      const rawType = attrs.type
      const type =
        rawType === 'tip' || rawType === 'warning' || rawType === 'danger' ? rawType : 'info'
      blocks.push({
        kind: 'callout',
        type,
        title: attrs.title,
        html: renderInnerMd((match[6] ?? '').trim()),
      })
    } else if (match[7] !== undefined || match[8] !== undefined) {
      const attrs = parseTagAttrs(match[7] ?? match[8] ?? '')
      blocks.push({
        kind: 'action-bar',
        title: attrs.title ?? '',
        description: attrs.description,
        routeName: attrs['route-name'] ?? attrs.routeName,
        buttonText: attrs['button-text'] ?? attrs.buttonText,
        href: attrs.href,
        useCurrentUserPage:
          attrs['use-current-user-page'] === 'true' || attrs.useCurrentUserPage === 'true',
      })
    } else if (match[9] !== undefined) {
      const attrs = parseTagAttrs(match[9])
      const rawKind = attrs.kind
      const demoKind = rawKind === 'clock' || rawKind === 'goal' ? rawKind : 'counter'
      blocks.push({
        kind: 'obs-demo',
        demoKind,
      })
    }

    lastIndex = CUSTOM_BLOCK_REGEX.lastIndex
  }

  if (lastIndex < body.length) {
    const tail = body.slice(lastIndex).trim()
    if (tail) {
      blocks.push({ kind: 'markdown', html: renderMainMd(tail) })
    }
  }

  return { blocks, headings }
}
