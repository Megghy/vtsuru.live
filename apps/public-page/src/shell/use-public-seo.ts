import { useEffect } from 'react'

import { resolveFileUrl } from '../api/public-queries'
import { usePublicPage } from '../context/public-page-context'

function setMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  if (!content) return
  let meta = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!meta) {
    meta = document.createElement('meta')
    meta.setAttribute(attr, key)
    document.head.appendChild(meta)
  }
  meta.setAttribute('content', content)
}

function setCanonicalLink(href: string): void {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'canonical'
    document.head.appendChild(link)
  }
  link.href = href
}

export function usePublicSeo(): void {
  const { userInfo, biliInfo, activePageConfig, navItems, activeMenuKey } = usePublicPage()

  const streamerName = userInfo.streamerInfo?.name || biliInfo?.name || userInfo.name
  const currentNav = navItems.find((item) => item.key === activeMenuKey)
  const pageTitle =
    activePageConfig?.title?.trim() ||
    (activeMenuKey === 'home' ? streamerName : `${currentNav?.label ?? '主页'} - ${streamerName}`)
  const fullTitle = pageTitle.includes('VTsuru') ? pageTitle : `${pageTitle} · VTsuru`
  const description =
    activePageConfig?.description?.trim() ||
    biliInfo?.sign ||
    userInfo.description ||
    `${streamerName} 的 VTsuru 公开展示页`
  const ogImage = resolveFileUrl(
    activePageConfig?.ogImageFile?.path ||
      activePageConfig?.ogImageUrl ||
      userInfo.streamerInfo?.coverUrl ||
      userInfo.streamerInfo?.faceUrl ||
      userInfo.faceUrl ||
      '',
  )

  useEffect(() => {
    document.title = fullTitle
    setMetaTag('name', 'description', description)
    setMetaTag('property', 'og:title', fullTitle)
    setMetaTag('property', 'og:description', description)
    setMetaTag('property', 'og:type', 'website')
    setMetaTag('name', 'twitter:card', ogImage ? 'summary_large_image' : 'summary')
    setMetaTag('name', 'twitter:title', fullTitle)
    setMetaTag('name', 'twitter:description', description)
    if (ogImage) {
      setMetaTag('property', 'og:image', ogImage)
      setMetaTag('name', 'twitter:image', ogImage)
    }
    if (typeof window !== 'undefined') {
      setCanonicalLink(window.location.href.split('#')[0] ?? window.location.href)
    }
  }, [fullTitle, description, ogImage])
}
