import { useQuery } from '@tanstack/react-query'
import { unwrapOk } from '@vtsuru/api'
import type { AssistantContextDto } from '@vtsuru/api/generated'
import { getApiAssistantDigest } from '@vtsuru/api/generated/assistant'
import { readLocalPref, writeLocalPref } from '@vtsuru/platform'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Sheet,
  SheetContent,
  SheetClose,
  DialogClose,
  SheetTitle,
  SimpleTooltip,
} from '@vtsuru/ui'
import { Maximize2, PanelRight, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { AssistantConversationBody } from './AssistantConversationBody'
import { AssistantConversations } from './AssistantConversations'
import { PersonaForm } from './PersonaForm'
import { assistantKey, useAssistantChat } from './useAssistantChat'
import { useProposalAction } from './useProposalAction'

import './assistant.css'

type PanelEntry = { context: AssistantContextDto; options: { prompt?: string; docked?: boolean } }
type PanelView = 'chat' | 'sessions' | 'persona'
const DISPLAY_KEY = 'vtsuru:studio:assistant:display'

function AssistantSurface({
  children,
  docked,
  open,
  onOpenChange,
}: {
  children: ReactNode
  docked: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  if (docked)
    return (
      <Sheet
        open={open}
        onOpenChange={onOpenChange}
        modal={false}
        disablePointerDismissal
      >
        <SheetContent
          data-assistant-dock
          className="gap-0 overflow-hidden data-[side=right]:w-full data-[side=right]:sm:max-w-[34rem]"
          showCloseButton={false}
        >
          <SheetTitle className="sr-only">AI 助手</SheetTitle>
          {children}
        </SheetContent>
      </Sheet>
    )
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent
        className="flex h-[min(48rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-[52rem]"
        showCloseButton={false}
      >
        <DialogTitle className="sr-only">AI 助手</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  )
}

function AssistantHeader({
  context,
  quota,
  view,
  setView,
  docked,
  toggleDock,
  clearContext,
}: {
  context: AssistantContextDto
  quota?: string
  view: PanelView
  setView: (view: PanelView) => void
  docked: boolean
  toggleDock: () => void
  clearContext: () => void
}) {
  const Close = docked ? SheetClose : DialogClose
  const DockIcon = docked ? Maximize2 : PanelRight
  const dockLabel = docked ? '切换为窗口' : '停靠右侧'
  return (
    <header className="shrink-0 space-y-2 border-b border-border px-3 py-2">
      <div className="flex items-center gap-1.5">
        <span className="mr-auto min-w-0 shrink text-base font-semibold">AI 助手</span>
        <SimpleTooltip content={dockLabel}>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={dockLabel}
            onClick={toggleDock}
          >
            <DockIcon />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="关闭助手">
          <Close
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="关闭助手"
              />
            }
          >
            <X />
          </Close>
        </SimpleTooltip>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          variant={view === 'chat' ? 'secondary' : 'ghost'}
          aria-pressed={view === 'chat'}
          onClick={() => setView('chat')}
        >
          对话
        </Button>
        <Button
          variant={view === 'sessions' ? 'secondary' : 'ghost'}
          aria-pressed={view === 'sessions'}
          onClick={() => setView('sessions')}
        >
          历史会话
        </Button>
        <Button
          variant={view === 'persona' ? 'secondary' : 'ghost'}
          aria-pressed={view === 'persona'}
          onClick={() => setView('persona')}
        >
          人设偏好
        </Button>
        {quota && <span className="ml-auto text-muted-foreground">{quota}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {context.title && <Badge variant="outline">{context.title}</Badge>}
        {context.entityLabel && <Badge variant="secondary">{context.entityLabel}</Badge>}
        {(context.entityType || context.extra) && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="移除当前上下文"
            onClick={clearContext}
          >
            <X />
          </Button>
        )}
      </div>
    </header>
  )
}

export default function AssistantPanel({
  entry,
  open,
  onOpenChange,
}: {
  entry: PanelEntry
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [lastEntry, setLastEntry] = useState(entry)
  const [draft, setDraft] = useState(entry.options.prompt ?? '')
  const [view, setView] = useState<PanelView>('chat')
  const [context, setContext] = useState(entry.context)
  const [dockPreference, setDockPreference] = useState(() => readLocalPref(DISPLAY_KEY, false))
  const [docked, setDocked] = useState(entry.options.docked ?? dockPreference)
  if (lastEntry !== entry) {
    setLastEntry(entry)
    setContext(entry.context)
    setDocked(entry.options.docked ?? dockPreference)
    if (entry.options.prompt) {
      setDraft(entry.options.prompt)
      setView('chat')
    }
  }
  const chat = useAssistantChat(open, context)
  const proposalAction = useProposalAction(chat.scope, chat.id)
  const digest = useQuery({
    queryKey: [...assistantKey(chat.scope), 'digest'],
    enabled: open && chat.id === null,
    queryFn: async ({ signal }) => unwrapOk(await getApiAssistantDigest({ signal })),
  })
  const quota = chat.quota.data
  const quotaLabel =
    quota && quota.dailyMessageLimit > 0
      ? `今日剩余 ${quota.remainingToday}/${quota.dailyMessageLimit} 条`
      : undefined
  const toggleDock = () => {
    setDocked(!docked)
    setDockPreference(!docked)
    writeLocalPref(DISPLAY_KEY, !docked)
  }

  return (
    <AssistantSurface
      open={open}
      docked={docked}
      onOpenChange={onOpenChange}
    >
      <AssistantHeader
        context={context}
        quota={quotaLabel}
        view={view}
        setView={setView}
        docked={docked}
        toggleDock={toggleDock}
        clearContext={() => setContext({ path: context.path, title: context.title })}
      />
      <div className={view === 'chat' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
        <AssistantConversationBody
          chat={chat}
          proposalAction={proposalAction}
          suggestions={digest.data ?? []}
          draft={draft}
          setDraft={setDraft}
        />
      </div>
      {view === 'sessions' && (
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
          <AssistantConversations
            chat={chat}
            disabled={chat.sending || proposalAction.busy}
            onSelect={(id) => {
              chat.select(id)
              setView('chat')
            }}
          />
        </div>
      )}
      {view === 'persona' && (
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-3">
          <PersonaForm
            scope={chat.scope}
            onClose={() => setView('chat')}
          />
        </div>
      )}
    </AssistantSurface>
  )
}
