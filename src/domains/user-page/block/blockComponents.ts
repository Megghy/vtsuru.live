import type { AsyncComponentLoader, Component } from 'vue'
import { defineAsyncComponent, defineComponent, h } from 'vue'

import { Skeleton } from '@/shared/ui/skeleton'

import type { BlockType } from './schemaTypes'

const VIEWERS: Record<BlockType, AsyncComponentLoader> = {
  profile: async () => import('./blocks/content/ProfileBlock.vue'),
  layout: async () => import('./blocks/layout/LayoutBlock.vue'),
  heading: async () => import('./blocks/basic/HeadingBlock.vue'),
  text: async () => import('./blocks/basic/TextBlock.vue'),
  richText: async () => import('./blocks/basic/RichTextBlock.vue'),
  customHtml: async () => import('./blocks/layout/CustomHtmlBlock.vue'),
  alert: async () => import('./blocks/basic/AlertBlock.vue'),
  links: async () => import('./blocks/interaction/LinksBlock.vue'),
  button: async () => import('./blocks/interaction/SingleButtonBlock.vue'),
  buttons: async () => import('./blocks/interaction/ButtonsBlock.vue'),
  image: async () => import('./blocks/media/ImageBlock.vue'),
  imageGallery: async () => import('./blocks/media/ImageGalleryBlock.vue'),
  qrcode: async () => import('./blocks/interaction/QrCodeBlock.vue'),
  featureNav: async () => import('./blocks/layout/FeatureNavBlock.vue'),
  songList: async () => import('./blocks/media/SongListBlock.vue'),
  cardList: async () => import('./blocks/content/CardListBlock.vue'),
  checkInRanking: async () => import('./blocks/stats/CheckInRankingBlock.vue'),
  featuredGoods: async () => import('./blocks/content/FeaturedGoodsBlock.vue'),
  videoCollect: async () => import('./blocks/media/VideoCollectBlock.vue'),
  sectionNav: async () => import('./blocks/layout/SectionNavBlock.vue'),
  nowPlaying: async () => import('./blocks/media/NowPlayingBlock.vue'),
  embed: async () => import('./blocks/media/EmbedBlock.vue'),
  divider: async () => import('./blocks/layout/DividerBlock.vue'),
  spacer: async () => import('./blocks/layout/SpacerBlock.vue'),
  footer: async () => import('./blocks/layout/FooterBlock.vue'),
  liveStatus: async () => import('./blocks/stats/LiveStatusBlock.vue'),
  streamSchedule: async () => import('./blocks/content/StreamScheduleBlock.vue'),
  biliInfo: async () => import('./blocks/media/BiliInfoBlock.vue'),
  videoList: async () => import('./blocks/media/VideoListBlock.vue'),
  socialLinks: async () => import('./blocks/interaction/SocialLinksBlock.vue'),
  musicPlayer: async () => import('./blocks/media/MusicPlayerBlock.vue'),
  tags: async () => import('./blocks/basic/TagsBlock.vue'),
  milestone: async () => import('./blocks/content/MilestoneBlock.vue'),
  faq: async () => import('./blocks/content/FAQBlock.vue'),
  quote: async () => import('./blocks/basic/QuoteBlock.vue'),
  marquee: async () => import('./blocks/basic/MarqueeBlock.vue'),
  countdown: async () => import('./blocks/basic/CountdownBlock.vue'),
  feedback: async () => import('./blocks/interaction/FeedbackBlock.vue'),
  supporter: async () => import('./blocks/content/SupporterBlock.vue'),
  danmakuVote: async () => import('./blocks/interaction/DanmakuVoteBlock.vue'),
  queueStatus: async () => import('./blocks/stats/QueueStatusBlock.vue'),
  ocProfile: async () => import('./blocks/content/OcProfileBlock.vue'),
  commission: async () => import('./blocks/content/CommissionBlock.vue'),
  voiceBoard: async () => import('./blocks/media/VoiceBoardBlock.vue'),
  biliVideos: async () => import('./blocks/media/BiliVideosBlock.vue'),
  biliDynamics: async () => import('./blocks/media/BiliDynamicsBlock.vue'),
  liveStats: async () => import('./blocks/stats/LiveStatsBlock.vue'),
  danmakuRanking: async () => import('./blocks/stats/DanmakuRankingBlock.vue'),
  medalRanking: async () => import('./blocks/stats/MedalRankingBlock.vue'),
  guardList: async () => import('./blocks/stats/GuardListBlock.vue'),
  songRanking: async () => import('./blocks/stats/SongRankingBlock.vue'),
  giftCatalog: async () => import('./blocks/content/GiftCatalogBlock.vue'),
  vstockTicker: async () => import('./blocks/stats/VStockBlock.vue'),
}

const AsyncBlockLoading = defineComponent({
  name: 'AsyncBlockLoading',
  setup() {
    return () =>
      h(
        'div',
        {
          class:
            'block-load-state w-full rounded-[var(--radius)] border border-border/60 bg-card/70 p-4 space-y-2.5',
          role: 'status',
          'aria-busy': 'true',
          'aria-label': '正在加载区块',
        },
        [
          h(Skeleton, { class: 'h-4 w-2/5 max-w-[180px]' }),
          h(Skeleton, { class: 'h-3.5 w-full' }),
          h(Skeleton, { class: 'h-3.5 w-3/4' }),
        ],
      )
  },
})

const AsyncBlockError = () =>
  h(
    'div',
    {
      class: 'block-load-state block-load-state--error',
      role: 'alert',
      style: 'min-height:48px;display:grid;place-items:center;color:var(--vtsuru-error)',
    },
    '区块加载失败',
  )

function createViewer(loader: AsyncComponentLoader): Component {
  return defineAsyncComponent({
    loader,
    loadingComponent: AsyncBlockLoading,
    errorComponent: AsyncBlockError,
    delay: 120,
    timeout: 15000,
  })
}

export const BLOCK_COMPONENTS = Object.fromEntries(
  Object.entries(VIEWERS).map(([type, loader]) => [type, createViewer(loader)]),
) as Record<BlockType, Component>
