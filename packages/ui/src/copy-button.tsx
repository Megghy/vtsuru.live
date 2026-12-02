import type { VariantProps } from 'class-variance-authority'
import { Check, Copy } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { cn } from './lib/utils'
import { Button, type buttonVariants } from './primitives/button'
import { SimpleTooltip } from './simple-tooltip'

export interface CopyButtonProps extends VariantProps<typeof buttonVariants> {
  text: string
  label?: string
  copiedLabel?: string
  tooltip?: string
  toastMessage?: string
  className?: string
  iconOnly?: boolean
  onCopied?: () => void
}

export function CopyButton({
  text,
  label = '复制',
  copiedLabel = '已复制',
  tooltip,
  toastMessage,
  variant = 'outline',
  size = 'sm',
  className,
  iconOnly = false,
  onCopied,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  const handleCopy = async () => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => setCopied(false), 1800)
      if (toastMessage) toast.success(toastMessage)
      onCopied?.()
    } catch {
      toast.error('复制失败，请手动复制')
    }
  }

  const button = (
    <Button
      type="button"
      variant={variant}
      size={iconOnly ? 'icon-sm' : size}
      className={cn('shrink-0', className)}
      onClick={() => void handleCopy()}
      aria-label={copied ? copiedLabel : (tooltip ?? label)}
    >
      {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
      {!iconOnly ? <span>{copied ? copiedLabel : label}</span> : null}
    </Button>
  )

  if (tooltip || iconOnly) {
    return (
      <SimpleTooltip content={copied ? copiedLabel : (tooltip ?? label)}>{button}</SimpleTooltip>
    )
  }
  return button
}
