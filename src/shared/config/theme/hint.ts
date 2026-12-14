import { ThemeType } from '@/api/client-types'

export const THEME_HINT_STORAGE_KEY = 'vtsuru:theme-hint'

export type ThemeHintValue = 'auto' | 'light' | 'dark'

export function themeTypeToHint(type: ThemeType): ThemeHintValue {
  switch (type) {
    case ThemeType.Light:
      return 'light'
    case ThemeType.Dark:
      return 'dark'
    case ThemeType.Auto:
    default:
      return 'auto'
  }
}

/** 同步写入轻量主题提示到 localStorage，供 index.html 首帧内联脚本在 JS 挂载前消除暗色白闪 */
export function syncThemeHintToStorage(type: ThemeType): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(THEME_HINT_STORAGE_KEY, themeTypeToHint(type))
  } catch {
    // 隐私模式或存储受限时静默跳过，不影响运行时主题切换
  }
}
