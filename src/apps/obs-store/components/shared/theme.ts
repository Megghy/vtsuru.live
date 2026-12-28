export type ObsWidgetTheme =
  | 'card'
  | 'minimal'
  | 'neon'
  | 'glass'
  | 'washi'
  | 'wireframe'
  | 'lyric'

export const OBS_WIDGET_THEME_OPTIONS: { label: string; value: ObsWidgetTheme }[] = [
  { label: '悬浮卡片', value: 'card' },
  { label: '极简透明', value: 'minimal' },
  { label: '赛博霓虹', value: 'neon' },
  { label: '玻璃拟态', value: 'glass' },
  { label: '和纸手账', value: 'washi' },
  { label: '线框星事', value: 'wireframe' },
  { label: '晴昼诗帧', value: 'lyric' },
]

export const OBS_ACCENT_PRESETS = [
  '#38bdf8',
  '#f43f5e',
  '#f59e0b',
  '#10b981',
  '#a855f7',
  '#ec4899',
  '#b45309',
  '#0f766e',
]

export interface ObsThemeSurfaceTokens {
  surfaceBg: string
  surfaceBorder: string
  textColor: string
  mutedTextColor: string
  textShadow: string
  boxShadow: string
  backdropFilter: string
}

/** 统一计算 7 套外观在深/浅背景下的高对比度渲染参数，供各 OBS 挂件复用。 */
export function resolveObsThemeSurface(
  theme: ObsWidgetTheme,
  accentColor: string,
  lightBackdrop = false,
): ObsThemeSurfaceTokens {
  const accent = accentColor || '#38bdf8'

  if (theme === 'washi') {
    return {
      surfaceBg: lightBackdrop ? 'rgba(255, 252, 245, 0.96)' : 'rgba(250, 244, 232, 0.95)',
      surfaceBorder: `1px solid ${lightBackdrop ? 'rgba(120, 96, 68, 0.34)' : 'rgba(146, 118, 86, 0.38)'}`,
      textColor: '#2c221a',
      mutedTextColor: 'rgba(66, 51, 38, 0.72)',
      textShadow: 'none',
      boxShadow: lightBackdrop ? '0 8px 24px rgba(44, 34, 26, 0.14)' : '0 12px 28px rgba(0, 0, 0, 0.32)',
      backdropFilter: 'none',
    }
  }

  if (theme === 'wireframe') {
    return lightBackdrop
      ? {
          surfaceBg: 'rgba(255, 255, 255, 0.82)',
          surfaceBorder: '1px solid rgba(15, 23, 42, 0.78)',
          textColor: '#0f172a',
          mutedTextColor: 'rgba(15, 23, 42, 0.68)',
          textShadow: 'none',
          boxShadow: '3px 3px 0 rgba(15, 23, 42, 0.14)',
          backdropFilter: 'blur(8px)',
        }
      : {
          surfaceBg: 'rgba(10, 14, 24, 0.44)',
          surfaceBorder: '1px solid rgba(255, 255, 255, 0.72)',
          textColor: '#ffffff',
          mutedTextColor: 'rgba(241, 245, 249, 0.78)',
          textShadow: '0 1px 4px rgba(0, 0, 0, 0.75)',
          boxShadow: '3px 3px 0 rgba(255, 255, 255, 0.16)',
          backdropFilter: 'blur(8px)',
        }
  }

  if (theme === 'lyric') {
    return lightBackdrop
      ? {
          surfaceBg: 'linear-gradient(135deg, rgba(255, 255, 255, 0.88), rgba(241, 245, 249, 0.78))',
          surfaceBorder: `1px solid color-mix(in srgb, ${accent} 34%, rgba(15, 23, 42, 0.18))`,
          textColor: '#1e293b',
          mutedTextColor: 'rgba(51, 65, 85, 0.76)',
          textShadow: 'none',
          boxShadow: '0 10px 26px rgba(15, 23, 42, 0.12)',
          backdropFilter: 'blur(16px)',
        }
      : {
          surfaceBg: 'linear-gradient(135deg, rgba(15, 23, 42, 0.76), rgba(30, 41, 59, 0.62))',
          surfaceBorder: `1px solid color-mix(in srgb, ${accent} 42%, rgba(255, 255, 255, 0.22))`,
          textColor: '#f8fafc',
          mutedTextColor: 'rgba(226, 232, 240, 0.78)',
          textShadow: '0 1px 8px rgba(0, 0, 0, 0.5)',
          boxShadow: '0 12px 30px rgba(0, 0, 0, 0.34)',
          backdropFilter: 'blur(16px)',
        }
  }

  if (theme === 'minimal') {
    return lightBackdrop
      ? {
          surfaceBg: 'rgba(255, 255, 255, 0.72)',
          surfaceBorder: '1px solid rgba(15, 23, 42, 0.16)',
          textColor: '#0f172a',
          mutedTextColor: 'rgba(30, 41, 59, 0.74)',
          textShadow: '0 1px 0 rgba(255, 255, 255, 0.85)',
          boxShadow: '0 4px 14px rgba(15, 23, 42, 0.08)',
          backdropFilter: 'blur(6px)',
        }
      : {
          surfaceBg: 'rgba(12, 14, 20, 0.52)',
          surfaceBorder: '1px solid rgba(255, 255, 255, 0.16)',
          textColor: '#ffffff',
          mutedTextColor: 'rgba(226, 232, 240, 0.82)',
          textShadow: '0 2px 6px rgba(0, 0, 0, 0.85)',
          boxShadow: 'none',
          backdropFilter: 'none',
        }
  }

  if (theme === 'neon') {
    return {
      surfaceBg: lightBackdrop ? 'rgba(15, 23, 42, 0.92)' : 'rgba(8, 10, 18, 0.94)',
      surfaceBorder: `1.5px solid ${accent}`,
      textColor: '#f8fafc',
      mutedTextColor: 'rgba(226, 232, 240, 0.78)',
      textShadow: `0 0 10px color-mix(in srgb, ${accent} 55%, transparent)`,
      boxShadow: `0 0 22px color-mix(in srgb, ${accent} 42%, transparent)`,
      backdropFilter: 'blur(10px)',
    }
  }

  if (theme === 'glass') {
    return lightBackdrop
      ? {
          surfaceBg: 'linear-gradient(135deg, rgba(255, 255, 255, 0.82), rgba(248, 250, 252, 0.64))',
          surfaceBorder: '1px solid rgba(15, 23, 42, 0.14)',
          textColor: '#0f172a',
          mutedTextColor: 'rgba(51, 65, 85, 0.76)',
          textShadow: 'none',
          boxShadow: '0 10px 26px rgba(15, 23, 42, 0.12)',
          backdropFilter: 'blur(18px)',
        }
      : {
          surfaceBg: 'linear-gradient(135deg, rgba(255, 255, 255, 0.2), rgba(255, 255, 255, 0.08))',
          surfaceBorder: '1px solid rgba(255, 255, 255, 0.3)',
          textColor: '#ffffff',
          mutedTextColor: 'rgba(241, 245, 249, 0.82)',
          textShadow: '0 1px 4px rgba(0, 0, 0, 0.45)',
          boxShadow: '0 10px 28px rgba(0, 0, 0, 0.26)',
          backdropFilter: 'blur(18px)',
        }
  }

  // card
  return lightBackdrop
    ? {
        surfaceBg: 'rgba(255, 255, 255, 0.94)',
        surfaceBorder: '1px solid rgba(15, 23, 42, 0.12)',
        textColor: '#0f172a',
        mutedTextColor: 'rgba(51, 65, 85, 0.72)',
        textShadow: 'none',
        boxShadow: '0 12px 28px rgba(15, 23, 42, 0.12)',
        backdropFilter: 'blur(12px)',
      }
    : {
        surfaceBg: 'rgba(16, 18, 26, 0.92)',
        surfaceBorder: '1px solid rgba(255, 255, 255, 0.12)',
        textColor: '#f8fafc',
        mutedTextColor: 'rgba(203, 213, 225, 0.78)',
        textShadow: 'none',
        boxShadow: '0 14px 32px rgba(0, 0, 0, 0.46)',
        backdropFilter: 'blur(12px)',
      }
}
