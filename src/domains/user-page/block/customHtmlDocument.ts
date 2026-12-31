import vueRuntime from 'vue/dist/vue.runtime.global.prod.js?raw'
import sandboxLibs from 'virtual:custom-html-sandbox-libs'

import { FILE_BASE_URL, getCurrentAPIUrl } from '@/shared/config'

import { createSandboxSdkSource } from '../runtime/customHtmlBridge'
import type { CustomHtmlProps } from './customHtmlContract'
import type { CompiledCustomVueOutput, CustomHtmlTheme } from './customHtmlRuntime'
import { inspectCustomCss, resolveCustomHtmlAssetMap } from './customHtmlRuntime'

function escapeStyleText(value: string) {
  return value.replaceAll('<', '\\3C ')
}

function escapeScriptText(value: string) {
  return value.replace(/<\/script/gi, '<\\/script')
}

function escapeCssString(value: string) {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replace(/[\r\n\f]/g, '')
}

function createNonce() {
  return crypto.randomUUID().replaceAll('-', '')
}

const CSP_UNSAFE_SOURCE_RE = /[;"'\s\\]/

function toSafeCspSource(raw: string): string | null {
  try {
    const url = new URL(raw, location.href)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null
    const source = `${url.origin}${url.pathname}`
    return CSP_UNSAFE_SOURCE_RE.test(source) ? null : source
  } catch {
    return null
  }
}

function allowedAssetSources(props: CustomHtmlProps) {
  const baseSources = [FILE_BASE_URL, new URL('/f/', getCurrentAPIUrl()).href]
    .map(toSafeCspSource)
    .filter((value): value is string => Boolean(value))
  const assetSources = [...resolveCustomHtmlAssetMap(props.assets).values()]
    .map((file) => toSafeCspSource(file.path))
    .filter((value): value is string => Boolean(value))
  return [...baseSources, ...assetSources]
}

function imageSources(props: CustomHtmlProps) {
  return ['data:', 'blob:', 'https://*.hdslb.com', ...allowedAssetSources(props)].join(' ')
}

function mediaSources(props: CustomHtmlProps) {
  const sources = allowedAssetSources(props)
  return sources.length ? sources.join(' ') : "'none'"
}

export function buildCustomHtmlDocument(
  props: CustomHtmlProps,
  theme: CustomHtmlTheme,
  compiled: CompiledCustomVueOutput,
  options?: { enableConsole?: boolean },
) {
  const files = resolveCustomHtmlAssetMap(props.assets)
  const cssResult = inspectCustomCss(compiled.css, props.assets, { target: 'sandbox' })
  const themeVariables = [
    `--foreground:${theme.fg}`,
    `--muted-foreground:${theme.fgMuted}`,
    `--background:${theme.bg}`,
    `--popover:${theme.bgElevated}`,
    `--card:${theme.card ?? theme.bgElevated}`,
    `--card-foreground:${theme.cardForeground ?? theme.fg}`,
    `--secondary:${theme.secondary ?? theme.bgElevated}`,
    `--secondary-foreground:${theme.secondaryForeground ?? theme.fg}`,
    `--muted:${theme.muted ?? theme.bgElevated}`,
    `--accent:${theme.accent ?? theme.bgElevated}`,
    `--accent-foreground:${theme.accentForeground ?? theme.fg}`,
    `--border:${theme.border}`,
    `--input:${theme.input ?? theme.border}`,
    `--ring:${theme.ring ?? theme.primary}`,
    `--primary:${theme.primary}`,
    `--primary-readable:${theme.primaryReadable}`,
    `--radius:${theme.radius}`,
    `--border-width:${theme.borderWidth ?? '1px'}`,
    `--border-style:${theme.borderStyle ?? 'solid'}`,
    `--ui-border-width:${theme.borderWidth ?? '1px'}`,
    `--ui-border-style:${theme.borderStyle ?? 'solid'}`,
    `--ui-shadow:${theme.shadow ?? 'none'}`,
    theme.fontFamily ? `--vtsuru-page-font-family:${theme.fontFamily}` : '',
    [...files].map(([key, file]) => `--vtsuru-asset-${key}:url("${escapeCssString(file.path)}")`).join(';'),
  ]
    .filter(Boolean)
    .join(';')
  const nonce = createNonce()
  const channelId = createNonce()
  const assets = Object.fromEntries([...files].map(([key, file]) => [key, file.path]))
  const bridge = `(()=>{let frame=0;const send=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>vtsuru.reportHeight(Math.ceil(Math.max(document.body.scrollHeight,document.body.getBoundingClientRect().height))))};new ResizeObserver(send).observe(document.body);addEventListener('load',send);send()})()`
  const consolePatch = options?.enableConsole
    ? `let sent=0,winStart=Date.now(),winCount=0;const format=v=>{if(typeof v==='string')return v;if(v instanceof Error)return v.message||String(v);try{return JSON.stringify(v)}catch{return String(v)}};for(const level of ['log','info','warn','error']){const orig=console[level]?.bind(console);console[level]=(...args)=>{orig?.(...args);const now=Date.now();if(now-winStart>=1000){winStart=now;winCount=0}if(sent>=200||winCount>=20)return;sent++;winCount++;post({direction:'console',level,message:args.map(format).join(' ').slice(0,500)})}}`
    : ''
  const reportError = `(()=>{const ch=${JSON.stringify(channelId)};const post=(payload)=>parent.postMessage({__vtsuruBridge:true,channelId:ch,...payload},'*');addEventListener('error',event=>post({direction:'error',error:String(event.message)}));addEventListener('unhandledrejection',event=>post({direction:'error',error:String(event.reason)}));${consolePatch}})()`
  const baseCss = `:root{${themeVariables};color-scheme:${theme.colorScheme}}*{box-sizing:border-box}html,body{min-width:0;margin:0;padding:0}body{color:var(--foreground);background:transparent;font-family:var(--vtsuru-page-font-family,Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif);font-size:0.875rem;line-height:1.5;overflow-wrap:anywhere}img{max-width:100%;height:auto}a{color:var(--primary-readable)}#app{min-height:inherit}@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}`

  return {
    issues: cssResult.issues,
    channelId,
    srcdoc: `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${imageSources(props)}; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; connect-src 'none'; font-src https://fonts.gstatic.com data:; media-src ${mediaSources(props)}; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'"><style>${escapeStyleText(baseCss)}\n${escapeStyleText(cssResult.css)}</style></head><body><div id="app"></div><script nonce="${nonce}">${escapeScriptText(vueRuntime)}</script><script nonce="${nonce}">${escapeScriptText(sandboxLibs)}</script><script nonce="${nonce}">${createSandboxSdkSource(channelId, assets)}</script><script nonce="${nonce}">${reportError}</script><script nonce="${nonce}">${bridge}</script><script nonce="${nonce}">${escapeScriptText(compiled.js)}</script></body></html>`,
  }
}
