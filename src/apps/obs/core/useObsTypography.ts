import { computed, type MaybeRefOrGetter, toValue } from 'vue'

import { resolveFontFamilyCss, useGoogleFont } from '@/shared/fonts/googleFonts'

import type { ObsShadowStrength, ObsWidgetAppearance } from './obsWidgetConfig'

function buildStrokeShadows(width: number, color: string): string[] {
  if (width <= 0) return []
  const w = Number(width.toFixed(2))
  const d = Number((width * 0.72).toFixed(2))
  return [
    `${w}px 0 0 ${color}`,
    `-${w}px 0 0 ${color}`,
    `0 ${w}px 0 ${color}`,
    `0 -${w}px 0 ${color}`,
    `${d}px ${d}px 0 ${color}`,
    `-${d}px ${d}px 0 ${color}`,
    `${d}px -${d}px 0 ${color}`,
    `-${d}px -${d}px 0 ${color}`,
  ]
}

function resolveTextShadowValue(strength: ObsShadowStrength, strokeWidth: number, strokeColor: string): string {
  const parts: string[] = buildStrokeShadows(strokeWidth, strokeColor)
  if (strength === 'soft') {
    parts.push('0 1px 3px rgba(0, 0, 0, 0.55)')
  } else if (strength === 'strong') {
    parts.push('0 2px 6px rgba(0, 0, 0, 0.88)', '0 0 12px rgba(0, 0, 0, 0.55)')
  }
  return parts.length > 0 ? parts.join(', ') : 'none'
}

function resolveBoxShadowValue(strength: ObsShadowStrength): string {
  if (strength === 'soft') return '0 8px 24px -6px rgba(0, 0, 0, 0.32)'
  if (strength === 'strong') return '0 16px 38px -8px rgba(0, 0, 0, 0.58)'
  return 'none'
}

export function useObsTypography(appearanceSource: MaybeRefOrGetter<ObsWidgetAppearance>) {
  const fontFamilyRaw = computed(() => toValue(appearanceSource).typography.fontFamily || undefined)
  useGoogleFont(fontFamilyRaw)

  const fontFamilyCss = computed(
    () =>
      resolveFontFamilyCss(fontFamilyRaw.value) ??
      'Inter, "Noto Sans SC", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  )

  const cssVars = computed<Record<string, string>>(() => {
    const app = toValue(appearanceSource)
    const { surface, itemCard, typography } = app
    const isBare = surface.mode === 'bare'
    const isGlass = surface.mode === 'glass'
    const isMinimal = surface.mode === 'minimal'

    const bg = isBare ? 'transparent' : surface.backgroundColor
    const borderWidth = isBare || isMinimal ? 0 : surface.borderWidth
    const borderColor = isBare ? 'transparent' : surface.borderColor
    const blur = isBare || !isGlass || surface.backdropBlur <= 0 ? '0px' : `${surface.backdropBlur}px`
    const boxShadow = isBare ? 'none' : resolveBoxShadowValue(surface.boxShadow)
    const textShadow = resolveTextShadowValue(
      typography.textShadow,
      typography.textStrokeWidth,
      typography.textStrokeColor,
    )

    return {
      '--obs-font-family': fontFamilyCss.value,
      '--obs-font-size': `${typography.fontSize}px`,
      '--obs-font-weight': String(typography.fontWeight),
      '--obs-line-height': String(typography.lineHeight),
      '--obs-fg': typography.textColor,
      '--obs-muted': typography.mutedColor,
      '--obs-accent': typography.accentColor,
      '--obs-text-shadow': textShadow,
      '--obs-bg': bg,
      '--obs-blur': blur,
      '--obs-border-width': `${borderWidth}px`,
      '--obs-border-color': borderColor,
      '--obs-radius': `${isBare ? 0 : surface.borderRadius}px`,
      '--obs-padding': `${surface.padding}px`,
      '--obs-shadow': boxShadow,
      '--obs-item-bg': itemCard.backgroundColor,
      '--obs-item-border-width': `${itemCard.borderWidth}px`,
      '--obs-item-border-color': itemCard.borderColor,
      '--obs-item-radius': `${itemCard.borderRadius}px`,
      '--obs-current-bg': itemCard.currentBackgroundColor,
      '--obs-current-border-color': itemCard.currentBorderColor,
    }
  })

  return {
    fontFamilyCss,
    cssVars,
  }
}
