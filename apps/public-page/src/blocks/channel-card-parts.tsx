import { Avatar, AvatarFallback, AvatarImage, type Button, buttonVariants, cn } from '@vtsuru/ui'
import type { ComponentProps, ReactNode } from 'react'

export function ChannelAvatar({
  url,
  name,
  className,
}: {
  url: string
  name: string
  className?: string
}) {
  if (!url) return null
  return (
    <Avatar className={className}>
      <AvatarImage
        src={url}
        alt={name}
        referrerPolicy="no-referrer"
        loading="lazy"
        decoding="async"
      />
      <AvatarFallback>{[...name][0]}</AvatarFallback>
    </Avatar>
  )
}

export function ChannelLink({
  href,
  children,
  ...props
}: Pick<ComponentProps<typeof Button>, 'variant' | 'size' | 'className' | 'aria-label'> & {
  href: string
  children: ReactNode
}) {
  const { variant = 'outline', size, className, ...aria } = props
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(buttonVariants({ variant, size }), className)}
      {...aria}
    >
      {children}
    </a>
  )
}
