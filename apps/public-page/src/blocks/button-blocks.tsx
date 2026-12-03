import { Link, useRouter } from '@tanstack/react-router'
import { normalizeUserPageColor, resolveReadableForeground } from '@vtsuru/scene-core/user-page'
import { Button, buttonVariants, cn, CopyButton } from '@vtsuru/ui'
import type { CSSProperties } from 'react'

import { usePublicPage } from '../context/public-page-context'
import { BlockCard } from './BlockCard'
import { arrProp, asRecord, type BlockRendererProps, boolProp, numProp, strProp } from './types'

import './button-appearance.css'

const PAGE_SLUG = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/
const BUTTON_EFFECTS = new Set(['pulse', 'breathe', 'bounce', 'wiggle', 'glow', 'rainbow'])

function buttonVariant(value: string) {
  switch (value) {
    case 'outline':
    case 'secondary':
    case 'ghost':
    case 'link':
      return value
    default:
      return 'default'
  }
}

function getButtonAppearance(p: Record<string, unknown>, fullWidth: boolean) {
  const radius = strProp(p, 'radius', 'default')
  const rawSize = strProp(p, 'size', 'md')
  const effect = strProp(p, 'effect')
  const intensity = strProp(p, 'effectIntensity')
  const borderWidth = Math.min(8, Math.max(0, numProp(p, 'borderWidth', 0)))

  const size: 'sm' | 'md' | 'lg' = rawSize === 'sm' || rawSize === 'lg' ? rawSize : 'md'
  const background = normalizeUserPageColor(p.color)
  const textColor = normalizeUserPageColor(p.textColor)
  return {
    size,
    background,
    textColor,
    className: cn(
      'vtsuru-btn min-w-0 max-w-full whitespace-normal break-words',
      radius === 'pill' && 'rounded-full vtsuru-btn--radius-pill',
      radius === 'sharp' && 'rounded-none vtsuru-btn--radius-sharp',
      (radius === 'custom' || radius === 'default') &&
        'rounded-[var(--vtsuru-button-radius,var(--radius))]',
      BUTTON_EFFECTS.has(effect) && `vtsuru-btn--effect-${effect}`,
      intensity === 'low' && 'vtsuru-btn--intensity-low',
      intensity === 'high' && 'vtsuru-btn--intensity-high',
      background && 'vtsuru-btn--custom-bg',
      (textColor || background) && 'vtsuru-btn--custom-fg',
      borderWidth > 0 && 'vtsuru-btn--bordered',
      fullWidth && 'w-full vtsuru-btn--full',
    ),
    borderWidth,
    radius:
      radius === 'custom'
        ? `${Math.min(48, Math.max(0, numProp(p, 'radiusPx', 12)))}px`
        : undefined,
  }
}

function BlockButton({
  item,
  appearance,
  variant,
  label,
}: {
  item: Record<string, unknown>
  appearance: ReturnType<typeof getButtonAppearance>
  variant: ReturnType<typeof buttonVariant>
  label: string
}) {
  const { buildPath } = usePublicPage()
  const router = useRouter()
  const { size, className } = appearance
  const copyText = strProp(item, 'copyText')
  if (copyText.trim()) {
    return (
      <CopyButton
        text={copyText}
        label={label}
        copiedLabel={label}
        toastMessage={strProp(item, 'copiedMessage').trim() || '已复制到剪贴板'}
        variant={variant}
        size={size}
        className={className}
      />
    )
  }
  if (boolProp(item, 'back', false)) {
    return (
      <Button
        variant={variant}
        size={size}
        className={className}
        onClick={() => router.history.back()}
      >
        <span>{label}</span>
      </Button>
    )
  }

  const rawUrl = (strProp(item, 'url') || strProp(item, 'href') || strProp(item, 'target')).trim()
  const external = /^https?:\/\//i.test(rawUrl) ? URL.parse(rawUrl) : null
  const page = strProp(item, 'page').trim() || (!external ? rawUrl.replace(/^\/+/, '') : '')
  const linkClass = cn(buttonVariants({ variant, size }), className)
  if (PAGE_SLUG.test(page)) {
    return (
      <Link
        to={buildPath(page === 'home' ? undefined : page)}
        search={(prev: Record<string, unknown>) => prev}
        data-slot="button"
        className={linkClass}
      >
        <span>{label}</span>
      </Link>
    )
  }
  if (external && !page) {
    return (
      <a
        href={external.href}
        target="_blank"
        rel="noopener noreferrer"
        data-slot="button"
        className={linkClass}
      >
        <span>{label}</span>
      </a>
    )
  }
  return (
    <Button
      disabled
      variant={variant}
      size={size}
      className={className}
    >
      <span>{label}</span>
    </Button>
  )
}

function ButtonBlock({ node }: BlockRendererProps) {
  const { isDark, blockThemeCssVars, themeCssVars } = usePublicPage()
  const surfaceVars = blockThemeCssVars ?? themeCssVars
  const p = asRecord(node.props)
  const group = node.type === 'buttons'
  const vertical = group && strProp(p, 'direction') !== 'horizontal'
  const fullWidth = (!group || vertical) && boolProp(p, 'fullWidth', false)
  const align = strProp(p, 'align')
  const alignment = align === 'right' ? 'end' : align
  const framed = boolProp(p, 'framed', false)
  const borderTitleAlign = strProp(p, 'borderTitleAlign')
  const appearance = getButtonAppearance(p, fullWidth)
  const { background: color, textColor } = appearance
  const backgrounded = boolProp(p, 'backgrounded', false)
  const foreground =
    textColor ||
    (color
      ? resolveReadableForeground(
          color,
          surfaceVars[backgrounded ? '--card' : '--background'],
          isDark,
        )
      : undefined)
  const style = {
    '--vtsuru-button-bg': color || undefined,
    '--vtsuru-button-fg': foreground,
    '--vtsuru-button-radius': appearance.radius,
    '--vtsuru-button-border-width': appearance.borderWidth
      ? `${appearance.borderWidth}px`
      : undefined,
    '--vtsuru-button-border-color': normalizeUserPageColor(p.borderColor) || color || undefined,
    '--vtsuru-button-opacity': Math.min(1, Math.max(0.15, numProp(p, 'opacity', 1))),
    '--vtsuru-button-gap': `${Math.min(32, Math.max(0, numProp(p, 'gap', 10)))}px`,
  } as CSSProperties
  const items = group
    ? Array.isArray(p.items)
      ? arrProp<unknown>(p, 'items')
      : arrProp<unknown>(p, 'buttons')
    : [p]
  if (items.length === 0) return null

  return (
    <BlockCard
      framed={framed}
      backgrounded={backgrounded}
      borderTitle={group ? strProp(p, 'borderTitle') : undefined}
      borderTitleAlign={
        borderTitleAlign === 'center' || borderTitleAlign === 'right' ? borderTitleAlign : 'left'
      }
      className="overflow-visible"
      contentClassName={!framed && !backgrounded ? 'p-0' : undefined}
      style={style}
    >
      <div
        className={cn(
          'flex w-full gap-[var(--vtsuru-button-gap)]',
          vertical && 'flex-col',
          vertical && alignment === 'center' && 'items-center',
          vertical && alignment === 'end' && 'items-end',
          !vertical && alignment === 'center' && 'justify-center',
          !vertical && alignment === 'end' && 'justify-end',
          vertical && alignment !== 'center' && alignment !== 'end' && 'items-start',
          group && !vertical && 'flex-wrap',
          group && 'p-1.5',
        )}
      >
        {items.map((raw, index) => {
          const item = asRecord(raw)
          return (
            <BlockButton
              key={strProp(item, '_id') || strProp(item, 'id') || index}
              item={item}
              label={
                strProp(item, 'label') ||
                strProp(item, 'text') ||
                (group ? `按钮 ${index + 1}` : '立即前往')
              }
              appearance={appearance}
              variant={buttonVariant(strProp(p, 'variant') || strProp(item, 'variant'))}
            />
          )
        })}
      </div>
    </BlockCard>
  )
}

export { ButtonBlock as ButtonsBlock, ButtonBlock as SingleButtonBlock }
