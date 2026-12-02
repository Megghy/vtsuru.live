import type { ReactElement, ReactNode } from 'react'

import { Tooltip, TooltipContent, TooltipTrigger } from './primitives/tooltip'

export interface SimpleTooltipProps {
  content?: ReactNode
  side?: 'top' | 'bottom' | 'left' | 'right'
  disabled?: boolean
  children: ReactElement
}

export function SimpleTooltip({
  content,
  side = 'top',
  disabled = false,
  children,
}: SimpleTooltipProps) {
  if (disabled || content === undefined || content === null || content === '') {
    return children
  }

  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side={side}>{content}</TooltipContent>
    </Tooltip>
  )
}
