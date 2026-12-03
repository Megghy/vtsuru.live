import {
  Alert,
  AlertDescription,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  CopyButton,
  Empty,
  NumberField,
  SettingRow,
  SimpleTooltip,
  Spin,
  Switch,
} from '@vtsuru/ui'

import { formatGiftThanks, giftGuardLabel, type GiftViewer } from '../stores/giftThanks'
import { useOverlayWindowStore } from '../stores/overlayWindowStore'
import { useDesktopSettings } from '../stores/settingsStore'
import { SectionCard } from './SectionCard'
import { useGiftThanks } from './useGiftThanks'

function ViewerIdentity({ viewer }: { viewer: GiftViewer }) {
  const guard = giftGuardLabel(viewer.guardLevel)
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Avatar className="size-6 shrink-0">
        <AvatarImage
          src={viewer.face}
          referrerPolicy="no-referrer"
        />
        <AvatarFallback>{viewer.name.slice(0, 1)}</AvatarFallback>
      </Avatar>
      <span className="font-medium wrap-anywhere">{viewer.name}</span>
      {guard && <Badge variant="secondary">{guard}</Badge>}
      {viewer.formerGuard && !guard && <Badge variant="outline">老舰长</Badge>}
    </div>
  )
}

function PresenceList({ viewers, cutoff }: { viewers: GiftViewer[]; cutoff: number }) {
  return (
    <ul className="max-h-104 divide-y overflow-y-auto scrollbar-thin">
      {viewers.map((viewer) => (
        <li
          key={viewer.id}
          className="flex-between flex-wrap gap-2 py-2"
        >
          <ViewerIdentity viewer={viewer} />
          <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
            {viewer.medalLevel > 0 && (
              <Badge variant="outline">
                {viewer.medal || '粉丝'} Lv.{viewer.medalLevel}
              </Badge>
            )}
            <span>{viewer.action}</span>
            {viewer.timestamp < cutoff && <span>已离开</span>}
          </div>
        </li>
      ))}
    </ul>
  )
}

export function GiftWindowThankPanel() {
  const {
    rank,
    sections,
    cutoff,
    rankDisplayCount,
    onlineThresholdMinutes,
    dedupeThankList,
    demo,
  } = useGiftThanks()
  const update = useOverlayWindowStore((state) => state.updateGiftSettings)
  const hideIncome = useDesktopSettings((state) => state.settings.hideIncomeAmount)
  const { ranking, guards, audience } = sections
  return (
    <div className="space-y-4">
      <SectionCard
        title="感谢名单"
        actions={
          <CopyButton
            text={formatGiftThanks(sections, hideIncome, dedupeThankList)}
            label="复制下播感谢文案"
          />
        }
      >
        <div className="grid gap-3 xl:grid-cols-3">
          <SettingRow title="自动去重">
            <SimpleTooltip content="按打赏榜、在场大航海、在场观众的顺序去重">
              <Switch
                aria-label="自动去重"
                checked={dedupeThankList}
                onCheckedChange={(checked) => void update({ dedupeThankList: checked })}
              />
            </SimpleTooltip>
          </SettingRow>
          <SettingRow title="打赏榜人数">
            <NumberField
              aria-label="打赏榜人数"
              className="w-24"
              min={1}
              max={100}
              value={rankDisplayCount}
              onValueChange={(value) => value !== null && void update({ rankDisplayCount: value })}
            />
          </SettingRow>
          <SettingRow title="在场判定时长（分钟）">
            <NumberField
              aria-label="在场判定时长（分钟）"
              className="w-24"
              min={1}
              max={120}
              value={onlineThresholdMinutes}
              onValueChange={(value) =>
                value !== null && void update({ onlineThresholdMinutes: value })
              }
            />
          </SettingRow>
        </div>
      </SectionCard>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <SectionCard
          title={`本场打赏贡献榜（${ranking.length} 人）`}
          actions={
            demo ? undefined : (
              <Button
                variant="outline"
                disabled={rank.isFetching}
                onClick={() => void rank.refetch()}
              >
                刷新榜单
              </Button>
            )
          }
        >
          {rank.isLoading ? (
            <Spin />
          ) : rank.isError ? (
            <Alert variant="destructive">
              <AlertDescription>{rank.error.message}</AlertDescription>
            </Alert>
          ) : ranking.length === 0 ? (
            <Empty description="本场暂无打赏记录" />
          ) : (
            <ol className="max-h-104 divide-y overflow-y-auto scrollbar-thin">
              {ranking.map((viewer, index) => (
                <li
                  key={viewer.id}
                  className="flex items-center gap-2 py-2"
                >
                  <span className="w-6 shrink-0 text-center tabular-nums text-muted-foreground">
                    {index + 1}
                  </span>
                  <ViewerIdentity viewer={viewer} />
                  <div className="ml-auto flex shrink-0 items-center gap-2">
                    {viewer.online && <Badge variant="outline">在场</Badge>}
                    {!hideIncome && (
                      <span className="tabular-nums">¥{viewer.totalPaid.toFixed(2)}</span>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </SectionCard>
        <div className="space-y-4">
          <SectionCard title={`在场大航海（${guards.length} 人）`}>
            {guards.length ? (
              <PresenceList
                viewers={guards}
                cutoff={cutoff}
              />
            ) : (
              <Empty description="暂无其他在场大航海" />
            )}
          </SectionCard>
          <SectionCard title={`在场陪伴与在线观众（${audience.length} 人）`}>
            {audience.length ? (
              <PresenceList
                viewers={audience}
                cutoff={cutoff}
              />
            ) : (
              <Empty description="暂无其他在线观众" />
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  )
}
