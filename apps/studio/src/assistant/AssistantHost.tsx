import type { AssistantContextDto } from '@vtsuru/api/generated'
import { Button, SimpleTooltip } from '@vtsuru/ui'
import { Sparkles } from 'lucide-react'
import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react'

const AssistantPanel = lazy(() => import('./AssistantPanel'))

type AssistantEntry = {
  entity?: Pick<AssistantContextDto, 'entityType' | 'entityId' | 'entityLabel' | 'extra'>
  prompt?: string
  docked?: boolean
}

type OpenAssistant = (entry?: AssistantEntry) => void
const AssistantContext = createContext<OpenAssistant | null>(null)

export function useOpenAssistant() {
  return useContext(AssistantContext)
}

export function AssistantHost({
  children,
  identity,
  path,
  label,
}: {
  children: ReactNode
  identity: string | null
  path: string
  label: string
}) {
  const [open, setOpen] = useState(false)
  const [entry, setEntry] = useState<{
    identity: string
    context: AssistantContextDto
    options: AssistantEntry
  }>()
  const openAssistant = useCallback<OpenAssistant>(
    (options = {}) => {
      if (identity === null) return
      setEntry({ identity, context: { path, title: label, ...options.entity }, options })
      setOpen(true)
    },
    [identity, path, label],
  )
  if (entry && entry.identity !== identity) {
    setEntry(undefined)
    setOpen(false)
  }

  return (
    <AssistantContext.Provider value={identity === null ? null : openAssistant}>
      {children}
      {entry && entry.identity === identity && (
        <Suspense fallback={null}>
          <AssistantPanel
            key={identity}
            entry={entry}
            open={open}
            onOpenChange={setOpen}
          />
        </Suspense>
      )}
    </AssistantContext.Provider>
  )
}

export function AssistantTrigger({
  label = 'AI 助手',
  tooltip = label,
  compact,
  beforeOpen,
  ...entry
}: AssistantEntry & {
  label?: string
  tooltip?: string
  compact?: boolean
  beforeOpen?: () => void
}) {
  const openAssistant = useOpenAssistant()
  if (!openAssistant) return null
  return (
    <SimpleTooltip content={tooltip}>
      <Button
        variant={compact ? 'ghost' : 'outline'}
        size={compact ? 'icon-sm' : undefined}
        aria-label={label}
        onClick={() => {
          beforeOpen?.()
          openAssistant(entry)
        }}
      >
        <Sparkles className="size-4 text-brand" />
        {!compact && label}
      </Button>
    </SimpleTooltip>
  )
}
