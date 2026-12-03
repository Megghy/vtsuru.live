import { useQuery } from '@tanstack/react-query'
import { unwrapOk } from '@vtsuru/api'
import type {
  SubmitFanSelfCardRequest,
  ViewerFanCardTemplateDto,
  ViewerStreamerSubmissionDto,
} from '@vtsuru/api/generated'
import {
  getApiFanCardViewerStreamer,
  postApiFanCardViewerSubmit,
  postApiFanCardViewerWithdraw,
} from '@vtsuru/api/generated/fan-self-profile'
import { Dialog, DialogContent, Empty, FanCardForm, Spin } from '@vtsuru/ui'

import { buildBiliAuthHeaders } from '../../../auth/biliAuth'
import { useAccount } from '../../../auth/useAccount'
import { extractErrorMessage } from './userCenterApi'
import { createDemoStreamerFanCard } from './userDemoData'

export interface TargetStreamerInfo {
  id: number
  name: string
  avatar?: string | null
  prompt?: string
}

export function FanCardSubmitDialog({
  open,
  onOpenChange,
  targetStreamer,
  demoTemplate,
  demoExisting,
  onSubmitted,
  onWithdrawn,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  targetStreamer: TargetStreamerInfo | null
  demoTemplate: ViewerFanCardTemplateDto
  demoExisting?: ViewerStreamerSubmissionDto
  onSubmitted: (saved: ViewerStreamerSubmissionDto, saveAsTemplate: boolean) => void
  onWithdrawn: (streamerId: number) => void
}) {
  const { account, isDemoMode } = useAccount()
  const hasStationSession = Boolean(account?.id)

  const streamerQuery = useQuery({
    queryKey: ['user-center', 'fan-card-streamer', targetStreamer?.id ?? 0, isDemoMode],
    queryFn: async () => {
      if (!targetStreamer) return null
      if (isDemoMode) {
        return createDemoStreamerFanCard(
          targetStreamer.id,
          targetStreamer.name,
          demoTemplate,
          demoExisting,
        )
      }
      return unwrapOk(
        await getApiFanCardViewerStreamer(
          { target: String(targetStreamer.id || targetStreamer.name) },
          { headers: buildBiliAuthHeaders(hasStationSession) },
        ),
      )
    },
    enabled: open && Boolean(targetStreamer),
    staleTime: 10_000,
  })

  const initialData = streamerQuery.data

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-lg max-h-[88vh] p-0 flex flex-col gap-0 overflow-hidden">
        {streamerQuery.isPending ? (
          <div className="py-12 flex-center">
            <Spin label="正在加载名片..." />
          </div>
        ) : streamerQuery.isError ? (
          <div className="p-8 text-center">
            <Empty
              title="加载粉丝名片信息失败"
              description={extractErrorMessage(streamerQuery.error)}
            />
          </div>
        ) : initialData && targetStreamer ? (
          <FanCardForm
            key={`${initialData.streamerId}-${initialData.updatedAt ?? 'new'}`}
            initialData={initialData}
            fallbackName={targetStreamer.name}
            fallbackAvatar={targetStreamer.avatar ?? null}
            fallbackPrompt={targetStreamer.prompt ?? ''}
            onSubmit={async (values, saveAsTemplate) => {
              const body: SubmitFanSelfCardRequest = {
                ...values,
                streamerId: initialData.streamerId,
                saveAsTemplate,
              }
              const saved = isDemoMode
                ? {
                    ...initialData,
                    ...values,
                    submitted: true,
                    updatedAt: new Date().toISOString(),
                  }
                : unwrapOk(
                    await postApiFanCardViewerSubmit(body, {
                      headers: buildBiliAuthHeaders(hasStationSession),
                    }),
                  )
              onSubmitted(saved, saveAsTemplate)
            }}
            onWithdraw={async () => {
              const streamerId = initialData.streamerId
              if (!isDemoMode) {
                unwrapOk(
                  await postApiFanCardViewerWithdraw(
                    { streamerId },
                    { headers: buildBiliAuthHeaders(hasStationSession) },
                  ),
                )
              }
              onWithdrawn(streamerId)
            }}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
