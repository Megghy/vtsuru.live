import { useQuery } from '@tanstack/react-query'
import { unwrapOk } from '@vtsuru/api'
import type { PublicFanCardResponse } from '@vtsuru/api/generated'
import { getApiFanCardPublicCard } from '@vtsuru/api/generated/fan-self-profile'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Empty,
  Spin,
} from '@vtsuru/ui'
import { Cake, Crown, IdCard } from 'lucide-react'

const guardLabels = ['', '总督', '提督', '舰长']

function FanCardDetails({ card }: { card: PublicFanCardResponse }) {
  const name = card.preferredNickname || card.displayName
  const guard = card.isActiveGuard ? guardLabels[card.guardLevel] : undefined
  return (
    <div className="min-w-0 space-y-3 text-sm wrap-anywhere">
      <div className="flex items-center gap-3">
        <Avatar className="size-12 shrink-0 border border-border">
          {card.avatar && (
            <AvatarImage
              src={card.avatar}
              alt=""
            />
          )}
          <AvatarFallback>{name.slice(0, 1)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <strong>{name}</strong>
            {card.pronunciation && (
              <span className="text-muted-foreground">[{card.pronunciation}]</span>
            )}
            {guard && (
              <Badge variant="secondary">
                <Crown />
                {guard}
              </Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 text-muted-foreground">
            {name !== card.displayName && <span>账号：{card.displayName}</span>}
            {card.accompanyDays > 0 && <span>已陪伴 {card.accompanyDays} 天</span>}
            {card.birthdayMonth && card.birthdayDay ? (
              <span className="inline-flex items-center gap-1">
                <Cake className="size-3.5" />
                {card.birthdayMonth} 月 {card.birthdayDay} 日
              </span>
            ) : null}
          </div>
        </div>
      </div>
      {card.bio && (
        <p className="whitespace-pre-wrap rounded-md border border-border bg-muted/30 px-3 py-2">
          {card.bio}
        </p>
      )}
      {card.likes && (
        <p>
          <strong>喜好：</strong>
          {card.likes}
        </p>
      )}
      {card.interactionPreference && (
        <p>
          <strong>互动偏好：</strong>
          {card.interactionPreference}
        </p>
      )}
    </div>
  )
}

export default function ViewerFanCardDialog({
  streamerId,
  ouid,
  name,
  trigger,
  onClose,
}: {
  streamerId: number
  ouid: string
  name: string
  trigger: HTMLButtonElement
  onClose: () => void
}) {
  const card = useQuery({
    queryKey: ['public-page', 'viewer-fan-card', streamerId, ouid],
    queryFn: async ({ signal }): Promise<PublicFanCardResponse | null> =>
      unwrapOk(
        await getApiFanCardPublicCard({ target: String(streamerId), ouid }, { signal }),
        '无法加载粉丝名片',
      ),
    retry: false,
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        finalFocus={() => trigger}
        className="max-h-[85dvh] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <IdCard className="size-4 text-primary" />
            粉丝名片
          </DialogTitle>
          <DialogDescription>由观众本人填写并公开展示。</DialogDescription>
        </DialogHeader>
        {card.isPending ? (
          <Spin label="正在加载粉丝名片" />
        ) : card.isError ? (
          <Empty
            title="无法加载粉丝名片"
            action={
              <Button
                variant="outline"
                onClick={() => void card.refetch()}
              >
                重试
              </Button>
            }
          />
        ) : card.data ? (
          <FanCardDetails card={card.data} />
        ) : (
          <Empty title={`「${name}」暂未公开展示粉丝名片`} />
        )}
      </DialogContent>
    </Dialog>
  )
}
