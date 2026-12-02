import { useEffect, useState } from 'react'

export interface SafeHtmlProps {
  html: string
  className?: string
}

export function SafeHtml({ html, className }: SafeHtmlProps) {
  const [sanitized, setSanitized] = useState('')

  useEffect(() => {
    let active = true
    if (!html.trim()) {
      void Promise.resolve().then(() => {
        if (active) setSanitized('')
      })
      return () => {
        active = false
      }
    }

    void import('dompurify').then((mod) => {
      if (!active) return
      const purify = mod.default
      const clean = purify.sanitize(html, {
        USE_PROFILES: { html: true },
        FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
        FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
      })
      setSanitized(clean)
    })

    return () => {
      active = false
    }
  }, [html])

  if (!html.trim()) return null

  return (
    <div
      className={className}
      // Sanitized via lazy-loaded DOMPurify before render
      dangerouslySetInnerHTML={{ __html: sanitized }}
    />
  )
}
