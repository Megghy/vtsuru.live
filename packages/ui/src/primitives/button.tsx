import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '../lib/utils'

const buttonVariants = cva(
  "group/button inline-flex shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-control,4px)] border border-transparent bg-clip-padding text-xs font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] duration-150 outline-none select-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground shadow-[var(--shadow-1)] hover:bg-primary/90',
        brand: 'bg-brand text-brand-foreground shadow-[var(--shadow-1)] hover:opacity-92',
        outline:
          'border-input bg-control text-foreground shadow-[var(--shadow-1)] hover:bg-surface-hover/55 hover:border-input-hover aria-expanded:bg-muted',
        secondary:
          'border-border/50 bg-secondary text-secondary-foreground hover:bg-surface-hover/80 aria-expanded:bg-secondary',
        ghost: 'text-foreground hover:bg-muted/80 aria-expanded:bg-muted',
        destructive:
          'bg-destructive text-destructive-foreground shadow-[var(--shadow-1)] hover:bg-destructive/90 focus-visible:ring-destructive/30',
        link: 'text-primary underline-offset-4 hover:underline shadow-none',
      },
      size: {
        auto: 'min-h-control-sm gap-1.5 px-3',
        xs: "h-control-xs gap-1 px-2 text-[11px] [&_svg:not([class*='size-'])]:size-3",
        sm: "h-control-sm gap-1.5 px-3 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        default: "h-control-sm gap-1.5 px-3 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        md: "h-control-default gap-1.5 px-3.5 text-xs [&_svg:not([class*='size-'])]:size-4",
        lg: "h-control-lg gap-2 px-4 text-sm [&_svg:not([class*='size-'])]:size-4",
        icon: 'size-control-sm',
        'icon-xs': "size-control-xs [&_svg:not([class*='size-'])]:size-3.5",
        'icon-sm': 'size-control-sm',
        'icon-lg': 'size-control-lg',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'sm',
    },
  },
)

function Button({
  className,
  variant = 'default',
  size = 'sm',
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
