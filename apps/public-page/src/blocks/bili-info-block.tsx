import { cn, Empty } from '@vtsuru/ui'
import { House, PlayCircle, Users, Video } from 'lucide-react'

import { usePublicPage } from '../context/public-page-context'
import { BlockCard } from './BlockCard'
import { ChannelAvatar, ChannelLink } from './channel-card-parts'
import { asRecord, type BlockRendererProps, boolProp, safeExternalHref, strProp } from './types'

export function BiliInfoBlock({ node }: BlockRendererProps) {
  const { userInfo, biliInfo } = usePublicPage()
  const p = asRecord(node.props)
  const compact = p.variant === 'compact'
  const title = strProp(p, 'title')
  const roomId = userInfo.biliRoomId || userInfo.streamerInfo?.roomId
  const space = strProp(p, 'spaceUrl').trim()
  const spaceUrl =
    (/^https?:\/\//i.test(space) && safeExternalHref(space)) ||
    (userInfo.biliId ? `https://space.bilibili.com/${userInfo.biliId}` : '')
  const roomUrl =
    boolProp(p, 'showLiveRoom', true) && roomId ? `https://live.bilibili.com/${roomId}` : ''
  const name = biliInfo?.name || userInfo.streamerInfo?.name
  const face = biliInfo?.face || userInfo.streamerInfo?.faceUrl
  const stats = [
    {
      label: '粉丝',
      value: biliInfo?.fans ?? biliInfo?.follower ?? biliInfo?.follower_count,
      Icon: Users,
    },
    { label: '关注', value: biliInfo?.attention ?? biliInfo?.friend, Icon: House },
    { label: '视频', value: biliInfo?.archive_count ?? biliInfo?.video, Icon: Video },
  ]
  const links = boolProp(p, 'showButtons', true) && (spaceUrl || roomUrl) && (
    <div
      className={cn(
        'flex min-w-0 flex-wrap gap-2',
        compact
          ? '@max-[480px]:w-full @max-[480px]:[&>*]:flex-1'
          : 'p-4 [&>*]:flex-1 @max-[480px]:flex-col',
      )}
    >
      {spaceUrl && (
        <ChannelLink
          href={spaceUrl}
          size={compact ? 'xs' : 'sm'}
          aria-label="打开B站主页（新窗口打开）"
        >
          <House className="size-3.5" />
          主页
        </ChannelLink>
      )}
      {roomUrl && (
        <ChannelLink
          href={roomUrl}
          size={compact ? 'xs' : 'sm'}
          aria-label="打开直播间（新窗口打开）"
        >
          <PlayCircle className="size-3.5" />
          直播间
        </ChannelLink>
      )}
    </div>
  )
  const hasContent = Boolean(biliInfo || userInfo.biliId || spaceUrl || roomUrl)

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      contentClassName="p-0"
    >
      {hasContent ? (
        <section
          className={cn('@container min-w-0', compact && 'p-4')}
          aria-label={title || 'Bilibili 资料'}
        >
          {title && (
            <h2 className={cn('m-0 text-sm font-semibold', compact ? 'mb-2' : 'px-4 pt-4')}>
              {title}
            </h2>
          )}
          <header
            className={cn(
              'bili-header flex min-w-0 items-center justify-between gap-3',
              compact ? '@max-[480px]:flex-col @max-[480px]:items-start' : 'p-3.5',
            )}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              {face && boolProp(p, 'showAvatar', true) && (
                <ChannelAvatar
                  url={face}
                  name={name || 'B站头像'}
                  className={compact ? 'size-8.5' : 'size-10'}
                />
              )}
              <div className="bili-header-text min-w-0">
                {name && boolProp(p, 'showName', true) && (
                  <strong
                    className={cn(
                      'bili-name block truncate font-semibold',
                      compact ? 'text-sm' : 'text-base',
                    )}
                  >
                    {name}
                  </strong>
                )}
                <span className="bili-sub block truncate text-xs text-muted-foreground">
                  Bilibili{userInfo.biliId ? ` · @${userInfo.biliId}` : ''}
                </span>
              </div>
            </div>
            {compact && links}
          </header>
          {biliInfo?.sign && boolProp(p, 'showSign', true) && (
            <p
              className={cn(
                'm-0 text-xs leading-relaxed break-words whitespace-pre-wrap text-muted-foreground',
                compact ? 'bili-compact-sign mt-2.5' : 'bili-sign px-4 pb-4',
              )}
            >
              {biliInfo.sign}
            </p>
          )}
          {boolProp(p, 'showStats', true) && (
            <dl
              className={cn(
                'bili-stats m-0 grid min-w-0 grid-cols-3 border-border',
                compact ? 'compact mt-3 border-t pt-3' : 'border-y py-2',
              )}
            >
              {stats.map(({ label, value, Icon }) => (
                <div
                  key={label}
                  className={cn(
                    'stat flex min-w-0 items-center justify-center gap-1.5 text-center',
                    compact ? 'compact' : 'flex-col p-2',
                  )}
                >
                  <Icon
                    className={cn(
                      'shrink-0 text-muted-foreground',
                      compact ? 'size-3.5' : 'size-4',
                    )}
                  />
                  <div className="stat-meta flex min-w-0 flex-col-reverse">
                    <dt className="stat-k text-[11px] text-muted-foreground">{label}</dt>
                    <dd
                      className={cn(
                        'stat-v m-0 font-bold wrap-anywhere',
                        compact ? 'text-xs' : 'text-sm',
                      )}
                    >
                      {value ?? '--'}
                    </dd>
                  </div>
                </div>
              ))}
            </dl>
          )}
          {!compact && links}
        </section>
      ) : (
        <Empty title="B站信息暂不可用" />
      )}
    </BlockCard>
  )
}
