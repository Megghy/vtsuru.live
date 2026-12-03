import type { AssistantPreviewItem, AssistantProposalDto } from '@vtsuru/api/generated'
import { Badge, Button, FormField, Input, SurfaceCard } from '@vtsuru/ui'
import { useId, useState } from 'react'

import type { ProposalAction } from './api'
import { proposalPermissions } from './model'
import { ProposalEdit } from './ProposalEdit'

const labels: Record<string, string> = {
  draft: '草稿',
  requires_confirmation: '待确认',
  scheduled: '已定时',
  executing: '执行中',
  completed: '已执行',
  failed: '执行失败',
  rejected: '已拒绝',
  rolled_back: '已回滚',
}
const operations: Record<string, string> = { add: '新增', modify: '修改', delete: '删除' }
const reviewLabels = {
  approve: ['确认执行', '确认后将立即执行上方变更。'],
  reject: ['确认拒绝', '确认后将关闭此方案。'],
  rollback: ['确认回滚', '确认后将恢复执行此方案之前的状态。'],
  schedule: ['确认定时执行', '到达所选时间后，系统将执行上方变更。'],
  'cancel-schedule': ['确认取消定时', '确认后此方案将回到待确认状态。'],
} as const

type ReviewMode = keyof typeof reviewLabels | 'update'

function proposalTarget(route: string | null | undefined) {
  if (!route || route.includes('\\')) return undefined
  if (route.startsWith('/manage/')) return route
  const widget = /^\/obs-store\/(wheel|mystery-box|goal)-manage$/.exec(route)?.[1]
  return widget ? `/manage/obs-store?component=${widget}` : undefined
}

function ProposalPreview({ item }: { item: AssistantPreviewItem }) {
  return (
    <li className="space-y-1 break-words border-t border-border py-2">
      <div className="flex items-start gap-2">
        <Badge variant="outline">{operations[item.op] ?? item.op}</Badge>
        {item.title}
      </div>
      {item.time && <p className="text-muted-foreground">{item.time}</p>}
      {item.before && (
        <p className="whitespace-pre-wrap text-muted-foreground">原值：{item.before}</p>
      )}
      {item.after && <p className="whitespace-pre-wrap">变更：{item.after}</p>}
      {item.note && <p className="whitespace-pre-wrap text-muted-foreground">{item.note}</p>}
    </li>
  )
}

function ProposalAuthorization({
  mode,
  busy,
  onCancel,
  onChange,
}: {
  mode: Exclude<ReviewMode, 'update'>
  busy: boolean
  onCancel: () => void
  onChange: (action: ProposalAction) => Promise<void>
}) {
  const timeId = useId()
  const [time, setTime] = useState('')
  const [label, hint] = reviewLabels[mode]
  const scheduledTime = new Date(time).getTime()
  const [error, setError] = useState('')
  function authorize() {
    if (mode === 'schedule' && !(scheduledTime > Date.now())) {
      setError('请选择晚于当前时间的执行时间')
      return
    }
    void onChange(mode === 'schedule' ? { kind: mode, scheduledTime } : { kind: mode })
  }
  return (
    <div className="space-y-2 border-t border-border pt-2">
      <p>{hint}</p>
      {mode === 'schedule' && (
        <FormField
          label="执行时间（本地时间）"
          htmlFor={timeId}
        >
          <Input
            id={timeId}
            type="datetime-local"
            value={time}
            onChange={(event) => setTime(event.target.value)}
          />
        </FormField>
      )}
      {error && (
        <p
          role="alert"
          className="text-destructive"
        >
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="brand"
          disabled={busy || (mode === 'schedule' && !time)}
          onClick={authorize}
        >
          {label}
        </Button>
        <Button
          variant="ghost"
          disabled={busy}
          onClick={onCancel}
        >
          返回
        </Button>
      </div>
    </div>
  )
}

export function ProposalCard({
  proposal,
  disabled,
  busy,
  onAction,
}: {
  proposal: AssistantProposalDto
  disabled: boolean
  busy: boolean
  onAction: (proposal: AssistantProposalDto, action: ProposalAction) => Promise<boolean>
}) {
  const [mode, setMode] = useState<ReviewMode | null>(null)
  const permissions = proposalPermissions(proposal.status, proposal.canRollback)
  const canEdit = permissions.edit && proposal.preview.some((item) => item.fields?.length)
  const blocked = disabled || busy
  const target = proposalTarget(proposal.targetRoute)
  const submit = async (action: ProposalAction) => {
    if (blocked) return
    if (await onAction(proposal, action)) setMode(null)
  }
  const risk =
    proposal.risk === 'high' ? '高风险' : proposal.risk === 'medium' ? '中风险' : '低风险'
  const allowedMode =
    mode === 'rollback'
      ? permissions.rollback
      : mode === 'cancel-schedule'
        ? permissions.cancelSchedule
        : mode === 'update'
          ? canEdit
          : permissions.review

  return (
    <SurfaceCard className="min-w-0 space-y-2 border-l-2 border-l-brand p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="min-w-0 flex-1 break-words font-semibold">{proposal.title}</h4>
        <Badge variant={proposal.risk === 'high' ? 'destructive' : 'outline'}>{risk}</Badge>
        <Badge variant="secondary">{labels[proposal.status] ?? proposal.status}</Badge>
      </div>
      <p className="whitespace-pre-wrap break-words">{proposal.summary}</p>
      {proposal.scheduledTime != null && (
        <p>执行时间：{new Date(proposal.scheduledTime).toLocaleString()}</p>
      )}
      {proposal.error && (
        <p
          role="alert"
          className="break-words text-destructive"
        >
          {proposal.error}
        </p>
      )}
      {proposal.preview.length > 0 && (
        <ul className="scrollbar-thin max-h-64 overflow-y-auto">
          {proposal.preview.map((item, index) => (
            <ProposalPreview
              key={index}
              item={item}
            />
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {permissions.review && (
          <Button
            variant="outline"
            disabled={blocked}
            onClick={() => setMode('approve')}
          >
            执行方案
          </Button>
        )}
        {permissions.review && (
          <Button
            variant="ghost"
            disabled={blocked}
            onClick={() => setMode('reject')}
          >
            拒绝
          </Button>
        )}
        {permissions.review && (
          <Button
            variant="ghost"
            disabled={blocked}
            onClick={() => setMode('schedule')}
          >
            定时执行
          </Button>
        )}
        {canEdit && (
          <Button
            variant="ghost"
            disabled={blocked}
            onClick={() => setMode('update')}
          >
            编辑方案
          </Button>
        )}
        {permissions.cancelSchedule && (
          <Button
            variant="ghost"
            disabled={blocked}
            onClick={() => setMode('cancel-schedule')}
          >
            取消定时
          </Button>
        )}
        {permissions.rollback && (
          <Button
            variant="outline"
            disabled={blocked}
            onClick={() => setMode('rollback')}
          >
            回滚
          </Button>
        )}
        {target && (
          <Button
            variant="link"
            render={
              <a
                href={target}
                target="_blank"
                rel="noreferrer"
              />
            }
          >
            前往查看
          </Button>
        )}
      </div>
      {mode &&
        allowedMode &&
        !disabled &&
        (mode === 'update' ? (
          <ProposalEdit
            proposal={proposal}
            busy={busy}
            onCancel={() => setMode(null)}
            onSave={submit}
          />
        ) : (
          <ProposalAuthorization
            key={mode}
            mode={mode}
            busy={busy}
            onCancel={() => setMode(null)}
            onChange={submit}
          />
        ))}
    </SurfaceCard>
  )
}
