import type { ObsModuleLayer } from './types'

export function buildSceneDanmujiParams(
  config: ObsModuleLayer['module'],
  { token, demo }: { token?: string; demo?: boolean },
): URLSearchParams {
  const params = new URLSearchParams()
  if (demo) params.set('demo', '1')
  else if (token) params.set('token', token)
  const overrides = {
    preset: config.danmujiPreset,
    fontSize: config.danmujiFontSize,
    fontFamily: config.danmujiFontFamily,
    opacity: config.danmujiOpacity,
    reverse: config.danmujiReverse,
    pinned: config.danmujiPinned,
    autoHide: config.danmujiAutoHide,
    pinnedMinPrice: config.danmujiPinnedMinPrice,
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (value !== undefined && value !== '') {
      params.set(key, typeof value === 'boolean' ? String(Number(value)) : String(value))
    }
  }
  return params
}
