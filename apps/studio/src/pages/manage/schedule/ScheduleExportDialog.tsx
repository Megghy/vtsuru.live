import { useQuery } from '@tanstack/react-query'
import { getDefaultApiEndpoints, unwrapOk } from '@vtsuru/api'
import { getApiUserConfigGet } from '@vtsuru/api/generated/config'
import { asRecord } from '@vtsuru/shared'
import {
  Alert,
  AlertDescription,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Spin,
} from '@vtsuru/ui'
import {
  SchedulePosterPreview,
  scheduleConfigName,
  type SchedulePosterWeek,
  type ScheduleTemplateId,
} from '@vtsuru/ui/schedule'

import { withAsParam } from '../../../auth/account'

interface PosterOptions {
  template: ScheduleTemplateId
  weeks: SchedulePosterWeek[]
  currentWeek: string
  accountId: number | undefined
  isDemo: boolean
  name: string
  avatar: string
}

interface ScheduleExportDialogProps extends PosterOptions {
  open: boolean
  onOpenChange: (open: boolean) => void
}

function resolveAsset(path: string): string {
  return path ? getDefaultApiEndpoints().resolveFileUrl(path) : ''
}

function useScheduleTemplateConfig(
  template: ScheduleTemplateId,
  accountId: number | undefined,
  isDemo: boolean,
) {
  const name = scheduleConfigName(template)
  return useQuery({
    queryKey: ['schedule', 'template-config', accountId, name, isDemo],
    queryFn: async ({ signal }) => {
      if (!name || isDemo) return {}
      const response = await getApiUserConfigGet({ name }, { ...withAsParam(), signal })
      if (response.code === 404) return {}
      const config = unwrapOk(response, '日程模板配置加载失败')
      return asRecord(config ? JSON.parse(config) : null)
    },
  })
}

function ScheduleExportPreview({
  template,
  accountId,
  isDemo,
  weeks,
  currentWeek,
  name,
  avatar,
}: PosterOptions) {
  const config = useScheduleTemplateConfig(template, accountId, isDemo)
  if (config.isPending) return <Spin label="加载日程模板…" />
  if (config.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{config.error.message}</AlertDescription>
      </Alert>
    )
  }
  return (
    <SchedulePosterPreview
      template={template}
      config={config.data}
      resolveFileUrl={resolveAsset}
      weeks={weeks}
      initialWeek={currentWeek}
      name={name}
      avatar={avatar}
    />
  )
}

export function ScheduleExportDialog({ open, onOpenChange, ...poster }: ScheduleExportDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="max-h-[90dvh] gap-3 overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>导出周程海报图</DialogTitle>
          <DialogDescription>选择周次，按当前公开模板导出高清 PNG。</DialogDescription>
        </DialogHeader>
        {open && <ScheduleExportPreview {...poster} />}
      </DialogContent>
    </Dialog>
  )
}
