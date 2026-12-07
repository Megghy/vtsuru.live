import { isDev } from './api'

const getHost = () => {
  if (typeof window === 'undefined') return 'https://vtsuru.live/'
  const host = isDev || window.location.host.includes('suki.club') ? window.location.host : 'vtsuru.live'
  return `${window.location.protocol}//${host}/`
}

export const CURRENT_HOST = getHost()
export const CN_HOST = 'https://vtsuru.suki.club/'

export const AVATAR_URL = 'https://workers.vrp.moe/api/bilibili/avatar/'

export const FILE_BASE_URL = 'https://files.vtsuru.suki.club'
export const IMGUR_URL = `${FILE_BASE_URL}/imgur/`
export const THINGS_URL = `${FILE_BASE_URL}/things/`

export const FETCH_API = 'https://fetch.vtsuru.live/'
export const TURNSTILE_KEY = '0x4AAAAAAAETUSAKbds019h0'
export const CAP_SITE_KEY = '06317741e0'
export const CAP_API_ENDPOINT = `https://captcha.suki.club/${CAP_SITE_KEY}/`
export const CAP_WASM_URL = 'https://captcha.suki.club/assets/cap_wasm_bg.wasm'
export const CAP_HASHWX_URL = 'https://captcha.suki.club/assets/hashwx.wasm'
export const CAP_PROBE_URL = 'https://captcha.suki.club/assets/widget.js'

declare global {
  interface Window {
    CAP_CUSTOM_WASM_URL?: string
    CAP_CUSTOM_HASHWX_URL?: string
  }
}

export function configureCapWasm() {
  if (typeof window === 'undefined') return
  window.CAP_CUSTOM_WASM_URL = CAP_WASM_URL
  window.CAP_CUSTOM_HASHWX_URL = CAP_HASHWX_URL
}
