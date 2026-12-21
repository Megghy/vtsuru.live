import { describe, expect, it } from 'vitest'

import { normalizeCustomHtmlProps } from '../customHtmlContract'
import { buildCustomHtmlDocument } from '../customHtmlDocument'
import { collectCustomHtmlAssetKeys, inspectCustomCss, inspectCustomSource } from '../customHtmlRuntime'
import { scopeCustomCss } from '../../runtime/customCss'

const file = { id: 7, path: '/api/files/cover.webp', name: 'cover.webp', hash: 'hash' }
const theme = {
  fg: '#18181b',
  fgMuted: '#71717a',
  bg: '#ffffff',
  bgElevated: '#fafafa',
  border: '#e4e4e7',
  primary: '#18a058',
  primaryReadable: '#166534',
  radius: '6px',
  colorScheme: 'light',
}

describe('customHtmlRuntime', () => {
  it('生成隔离文档并注入 Vue runtime', () => {
    const props = normalizeCustomHtmlProps({
      source: `<template><section class="hero"><img data-vtsuru-asset="cover" alt="封面"></section></template>\n<style>.hero{background-image:var(--vtsuru-asset-cover);color:var(--foreground)}</style>`,
      assets: [{ key: 'cover', file }],
    })
    const result = buildCustomHtmlDocument(props, theme, {
      js: 'Vue.createApp({}).mount("#app")',
      css: '.hero{color:red}',
    })

    expect(result.issues).toEqual([])
    expect(result.srcdoc).toContain('Content-Security-Policy')
    expect(result.srcdoc).toContain('--vtsuru-asset-cover:url')
    expect(result.srcdoc).toContain('ResizeObserver')
    expect(result.srcdoc).toContain("connect-src 'none'")
    expect(result.srcdoc).toContain('Vue.createApp')
    expect(result.srcdoc).toContain('VueUse')
    expect(result.srcdoc).toContain('dayjs')
    expect(result.srcdoc).not.toContain('allow-same-origin')
  })

  it('拒绝 CSS 外部加载和不允许的规则', () => {
    expect(
      inspectCustomCss('@import "https://evil.test/a.css";.x{background:url(https://evil.test/x.png)}').issues.length,
    ).toBeGreaterThan(0)
    expect(
      inspectCustomCss('@font-face{font-family:x;src:url(https://evil.test/x.woff)}').issues.length,
    ).toBeGreaterThan(0)
  })

  it('标记 CSS 中没有绑定的资源键', () => {
    const issues = inspectCustomCss('.x{background:var(--vtsuru-asset-missing)}', [])
    expect(issues.issues.map((item) => item.message)).toContain('找不到资源键：missing')
  })

  it('从 Vue SFC 收集资源键', () => {
    const keys = collectCustomHtmlAssetKeys(
      `<template><img data-vtsuru-asset="cover"><img data-vtsuru-asset="avatar"></template>\n<style>.x{background:var(--vtsuru-asset-background)}</style>\n<script setup>vtsuru.getAssetUrl('banner')</script>`,
    )
    expect([...keys].toSorted()).toEqual(['avatar', 'background', 'banner', 'cover'])
  })

  it('css 尚未写完时仍保留资源引用', () => {
    expect([...collectCustomHtmlAssetKeys('<style>.cover { background: var(--vtsuru-asset-cover)</style>')]).toEqual([
      'cover',
    ])
  })

  it('标记 SFC 中缺失的资源键', () => {
    const issues = inspectCustomSource('<template><img data-vtsuru-asset="missing"></template>', [])
    expect(issues.map((item) => item.message)).toContain('找不到资源键：missing')
  })

  it('拦截 CSS 转义绕过、image-set() 与危险属性，不误杀 var()/rgb()/linear-gradient()', () => {
    expect(inspectCustomCss('.x{background:u\\72 l("https://evil.test/x.png")}').issues.length).toBeGreaterThan(0)
    expect(inspectCustomCss('.x{background:u\\72 l(https://evil.test/x.png)}').issues.length).toBeGreaterThan(0)
    expect(inspectCustomCss('.x{background:\\69 mage-set("x.png" 1x)}').issues.length).toBeGreaterThan(0)
    expect(inspectCustomCss('.x{background:image-set("x.png" 1x)}').issues.length).toBeGreaterThan(0)
    expect(inspectCustomCss('.x{background:-webkit-image-set("x.png" 1x)}').issues.length).toBeGreaterThan(0)
    expect(inspectCustomCss('.x{background:cross-fade("a.png", "b.png", 50%)}').issues.length).toBeGreaterThan(0)
    expect(inspectCustomCss('.x{b\\65 havior:none}').issues.length).toBeGreaterThan(0)
    expect(inspectCustomCss('@\\69 mport "https://evil.test/a.css";').issues.length).toBeGreaterThan(0)

    const safe = inspectCustomCss(
      '.ok{color:var(--foreground);background:linear-gradient(90deg, rgba(0,0,0,0.2), hsl(120, 50%, 50%));width:calc(100% - 16px)}',
    )
    expect(safe.issues).toEqual([])
  })

  it('拒绝非法 asset.key 并防止 img-src CSP 分号注入', () => {
    const props = normalizeCustomHtmlProps({
      source: '<template><div/></template>',
      assets: [
        { key: 'bad;color:red', file: { id: 1, path: 'https://cdn.example.com/a.png', name: 'a.png', hash: 'h1' } },
        {
          key: 'good',
          file: {
            id: 2,
            path: 'https://cdn.example.com/ok.png;script-src https://evil.test',
            name: 'b.png',
            hash: 'h2',
          },
        },
      ],
    })
    expect(props.assets.map((a) => a.key)).toEqual(['good'])

    const result = buildCustomHtmlDocument(props, theme, { js: '', css: '' })
    const cspMatch = result.srcdoc.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)
    expect(cspMatch?.[1]).toBeTruthy()
    expect(cspMatch?.[1]).not.toContain('cdn.example.com/ok.png;script-src')
    expect(cspMatch?.[1]).not.toContain('https://evil.test')
    expect(result.srcdoc).not.toContain('bad;color:red')
  })

  it('对 Raw / 无法解析的规则 fail-closed，并拦截作用域兄弟组合符逃逸', () => {
    expect(inspectCustomCss('invalid selector {{{ color:red }').issues.length).toBeGreaterThan(0)
    expect(scopeCustomCss('body ~ * { display: none }', '.video-collect-page')).toBe('')
    expect(scopeCustomCss('body + div { display: none }', '.video-collect-page')).toBe('')
    expect(scopeCustomCss('html > body ~ .modal { opacity: 0 }', '.video-collect-page')).toBe('')
    expect(scopeCustomCss('\\62 ody ~ * { display: none }', '.video-collect-page')).toBe('')
    expect(scopeCustomCss(':root + body { color: red }', '.video-collect-page')).toBe('')
    expect(scopeCustomCss('invalid {{{ color:red }', '.video-collect-page')).toBe('')

    expect(scopeCustomCss(':root{--a:1px}body .card{color:red}html.dark .x{color:blue}', '.video-collect-page')).toBe(
      '.video-collect-page{--a:1px}.video-collect-page .card{color:red}.video-collect-page.dark .x{color:blue}',
    )
    expect(scopeCustomCss('@keyframes fade{from{opacity:0}to{opacity:1}}', '.video-collect-page')).toBe(
      '@keyframes fade{from{opacity:0}to{opacity:1}}',
    )
  })
})
