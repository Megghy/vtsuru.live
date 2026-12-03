import { useQuery, useQueryClient } from '@tanstack/react-query'
import { unwrapOk, useAuthCredentialRevision, useSelectedBiliCredential } from '@vtsuru/api'
import type { PublicStreamerFanCardConfigResponse } from '@vtsuru/api/generated'
import {
  getApiFanCardViewerStreamer,
  postApiFanCardViewerSubmit,
  postApiFanCardViewerWithdraw,
} from '@vtsuru/api/generated/fan-self-profile'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FanCardForm,
  Spin,
} from '@vtsuru/ui'

import { getViewerAuthHeaders } from '../api/public-queries'
import { usePublicPage } from '../context/public-page-context'
import { useViewerAuth } from '../context/viewer-auth'

export default function PublicFanCardDialog({
  config,
  configPending,
  onClose,
}: {
  config?: PublicStreamerFanCardConfigResponse
  configPending: boolean
  onClose: () => void
}) {
  const { userInfo } = usePublicPage()
  const { viewer, isAuthed, isLoading, openAuthDialog } = useViewerAuth()
  const queryClient = useQueryClient()
  const authRevision = useAuthCredentialRevision()
  const { revision } = useSelectedBiliCredential()
  const queryKey = ['public-page', 'fan-card', userInfo.id, viewer?.id, authRevision, revision]
  const submission = useQuery({
    queryKey,
    queryFn: async ({ signal }) =>
      unwrapOk(
        await getApiFanCardViewerStreamer(
          { target: String(userInfo.id) },
          { headers: getViewerAuthHeaders(), signal },
        ),
      ),
    enabled: isAuthed && config?.enableSelfCard === true,
  })

  const pending = configPending || isLoading || submission.isLoading
  const error = submission.error
  const enabled = config?.enableSelfCard === true
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="flex max-h-[88dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        {submission.data && !pending && !error ? (
          <FanCardForm
            key={`${submission.data.streamerId}-${submission.data.updatedAt ?? 'new'}`}
            initialData={submission.data}
            fallbackName={config?.streamerName || userInfo.name}
            fallbackAvatar={config?.streamerAvatar ?? null}
            fallbackPrompt={config?.selfCardPrompt ?? ''}
            onSubmit={async (values, saveAsTemplate) => {
              const saved = unwrapOk(
                await postApiFanCardViewerSubmit(
                  { ...values, streamerId: userInfo.id, saveAsTemplate },
                  { headers: getViewerAuthHeaders() },
                ),
              )
              queryClient.setQueryData(queryKey, saved)
            }}
            onWithdraw={async () => {
              unwrapOk(
                await postApiFanCardViewerWithdraw(
                  { streamerId: userInfo.id },
                  { headers: getViewerAuthHeaders() },
                ),
              )
              await queryClient.invalidateQueries({ queryKey })
            }}
            onClose={onClose}
          />
        ) : (
          <div className="space-y-4 p-5">
            <DialogHeader>
              <DialogTitle>递交粉丝名片</DialogTitle>
              {pending ? (
                <DialogDescription>
                  <Spin label="正在加载粉丝名片" />
                </DialogDescription>
              ) : (
                <DialogDescription>
                  {error?.message ??
                    (enabled
                      ? '请先登录并完成 B 站认证，再向当前主播递交名片。'
                      : '该主播当前暂未开启接收粉丝名片。')}
                </DialogDescription>
              )}
            </DialogHeader>
            {!pending && enabled && !isAuthed && (
              <DialogFooter>
                <Button onClick={openAuthDialog}>登录或认证</Button>
              </DialogFooter>
            )}
            {!pending && error && (
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => void submission.refetch()}
                >
                  重新加载
                </Button>
              </DialogFooter>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
