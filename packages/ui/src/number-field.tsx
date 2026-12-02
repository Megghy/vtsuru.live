import { NumberField as BaseNumberField } from '@base-ui/react/number-field'
import { Minus, Plus } from 'lucide-react'
import type { ComponentPropsWithoutRef } from 'react'

import { cn } from './lib/utils'

export type ControlSize = 'xs' | 'sm' | 'default' | 'lg'

const heightMap: Record<ControlSize, string> = {
  xs: 'h-control-xs text-xs',
  sm: 'h-control-sm text-xs',
  default: 'h-control-default text-sm',
  lg: 'h-control-lg text-sm',
}

export interface NumberFieldProps extends ComponentPropsWithoutRef<typeof BaseNumberField.Root> {
  size?: ControlSize
  showButtons?: boolean
  placeholder?: string
  className?: string
}

export function NumberField({
  size = 'sm',
  showButtons = true,
  placeholder,
  className,
  ...props
}: NumberFieldProps) {
  return (
    <BaseNumberField.Root
      {...props}
      className={cn('inline-flex w-full', className)}
    >
      <BaseNumberField.Group
        className={cn(
          'flex w-full items-center overflow-hidden rounded-md border border-input bg-control text-foreground focus-within:ring-2 focus-within:ring-ring',
          heightMap[size],
        )}
      >
        {showButtons && (
          <BaseNumberField.Decrement className="h-full px-2 flex-center border-r border-input hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer disabled:opacity-40">
            <Minus className="size-3.5" />
          </BaseNumberField.Decrement>
        )}
        <BaseNumberField.Input
          placeholder={placeholder}
          className="w-full min-w-0 flex-1 bg-transparent px-2 text-center tabular-nums outline-none disabled:opacity-50"
        />
        {showButtons && (
          <BaseNumberField.Increment className="h-full px-2 flex-center border-l border-input hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer disabled:opacity-40">
            <Plus className="size-3.5" />
          </BaseNumberField.Increment>
        )}
      </BaseNumberField.Group>
    </BaseNumberField.Root>
  )
}
