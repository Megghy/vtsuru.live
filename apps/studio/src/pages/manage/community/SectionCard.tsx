import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@vtsuru/ui'
import type { ReactNode } from 'react'

export function SectionCard(props: {
  title?: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
  children: ReactNode
}) {
  const { title, description, action, className, children } = props
  return (
    <Card className={className}>
      {(title || description || action) && (
        <CardHeader>
          {title && <CardTitle>{title}</CardTitle>}
          {description && <CardDescription>{description}</CardDescription>}
          {action && <CardAction>{action}</CardAction>}
        </CardHeader>
      )}
      <CardContent>{children}</CardContent>
    </Card>
  )
}
