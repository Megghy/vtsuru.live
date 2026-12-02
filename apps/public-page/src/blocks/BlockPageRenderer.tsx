import type { BlockNode, BlockPageProject } from '@vtsuru/scene-core/user-page'
import { getUserPageThemeCssVars, mergeThemeWithSiteTemplate } from '@vtsuru/scene-core/user-page'
import { Empty } from '@vtsuru/ui'
import { LayoutGrid } from 'lucide-react'
import type { ComponentType, CSSProperties, ReactNode } from 'react'

import { usePublicPage } from '../context/public-page-context'
import {
  DividerBlock,
  FooterBlock,
  HeadingBlock,
  ProfileBlock,
  SpacerBlock,
  TextBlock,
} from './basic'
import {
  AlertBlock,
  CardListBlock,
  CountdownBlock,
  CustomHtmlBlock,
  FaqBlock,
  MarqueeBlock,
  MilestoneBlock,
  OcProfileBlock,
  QuoteBlock,
  RichTextBlock,
  TagsBlock,
} from './content'
import {
  BiliDynamicsBlock,
  BiliInfoBlock,
  BiliVideosBlock,
  CheckInRankingBlock,
  DanmakuVoteBlock,
  FeaturedGoodsBlock,
  LiveStatusBlock,
  NowPlayingBlock,
  QueueStatusBlock,
  SongListBlock,
  StreamScheduleBlock,
  VideoCollectBlock,
  VideoListBlock,
} from './data'
import {
  ButtonsBlock,
  CommissionBlock,
  FeatureNavBlock,
  FeedbackBlock,
  LinksBlock,
  SectionNavBlock,
  SingleButtonBlock,
  SupporterBlock,
} from './interaction'
import { LayoutBlock } from './layout'
import {
  EmbedBlock,
  ImageBlock,
  ImageGalleryBlock,
  MusicPlayerBlock,
  QrCodeBlock,
  VoiceBoardBlock,
} from './media'
import type { BlockRendererProps, ExtendedBlockType } from './types'

const BLOCK_RENDERERS: Record<ExtendedBlockType, ComponentType<BlockRendererProps>> = {
  // Basic (6)
  profile: ProfileBlock,
  heading: HeadingBlock,
  text: TextBlock,
  divider: DividerBlock,
  spacer: SpacerBlock,
  footer: FooterBlock,
  // Layout (1)
  layout: LayoutBlock,
  // Content (11)
  richText: RichTextBlock,
  customHtml: CustomHtmlBlock,
  alert: AlertBlock,
  cardList: CardListBlock,
  tags: TagsBlock,
  milestone: MilestoneBlock,
  faq: FaqBlock,
  quote: QuoteBlock,
  marquee: MarqueeBlock,
  countdown: CountdownBlock,
  ocProfile: OcProfileBlock,
  // Media (6)
  image: ImageBlock,
  imageGallery: ImageGalleryBlock,
  qrcode: QrCodeBlock,
  embed: EmbedBlock,
  musicPlayer: MusicPlayerBlock,
  voiceBoard: VoiceBoardBlock,
  // Data (13)
  biliVideos: BiliVideosBlock,
  songList: SongListBlock,
  checkInRanking: CheckInRankingBlock,
  featuredGoods: FeaturedGoodsBlock,
  videoCollect: VideoCollectBlock,
  nowPlaying: NowPlayingBlock,
  liveStatus: LiveStatusBlock,
  streamSchedule: StreamScheduleBlock,
  biliInfo: BiliInfoBlock,
  videoList: VideoListBlock,
  danmakuVote: DanmakuVoteBlock,
  queueStatus: QueueStatusBlock,
  biliDynamics: BiliDynamicsBlock,
  // Interaction (9)
  links: LinksBlock,
  socialLinks: LinksBlock,
  button: SingleButtonBlock,
  buttons: ButtonsBlock,
  featureNav: FeatureNavBlock,
  sectionNav: SectionNavBlock,
  feedback: FeedbackBlock,
  supporter: SupporterBlock,
  commission: CommissionBlock,
}

export interface BlockPageRendererProps {
  project?: BlockPageProject | null
}

export function BlockPageRenderer({ project }: BlockPageRendererProps) {
  const { templateId, pagesSettings, isDark } = usePublicPage()
  const blocks = project?.blocks ?? []

  const blockScopeVars = project?.theme
    ? getUserPageThemeCssVars(
        mergeThemeWithSiteTemplate(templateId, pagesSettings.theme, project.theme),
        isDark,
      )
    : undefined

  const maxWidth = project?.theme?.maxWidth
    ? `${Math.min(1440, Math.max(480, project.theme.maxWidth))}px`
    : undefined

  const renderNode = (node: BlockNode, depth: number): ReactNode => {
    if (node.hidden) return null
    const Renderer = BLOCK_RENDERERS[node.type as ExtendedBlockType]
    if (!Renderer) return null

    return (
      <div
        key={node.id}
        id={node.anchorId || node.id}
        data-block-type={node.type}
        className="min-w-0"
      >
        <Renderer
          node={node}
          depth={depth}
          allBlocks={blocks}
          renderChild={renderNode}
        />
      </div>
    )
  }

  if (blocks.length === 0) {
    return (
      <Empty
        icon={<LayoutGrid className="size-5" />}
        title="该区块页面暂无内容"
        description="页面作者尚未添加可见区块。"
      />
    )
  }

  const containerStyle: CSSProperties | undefined =
    blockScopeVars || maxWidth
      ? ({
          ...blockScopeVars,
          ...(maxWidth ? { maxWidth } : {}),
        } as CSSProperties)
      : undefined

  return (
    <div
      className="mx-auto flex w-full min-w-0 flex-col gap-[var(--vtsuru-page-spacing,16px)]"
      style={containerStyle}
    >
      {blocks.map((block) => renderNode(block, 0))}
    </div>
  )
}
