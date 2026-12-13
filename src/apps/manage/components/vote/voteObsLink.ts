import type { VoteConfigModel } from '@/api/vote'

export interface VoteDisplayOptions {
  layout: 'auto' | 'card' | 'banner'
  maxDisplay: number
}

export type VoteVisualOptions = Pick<VoteConfigModel, 'theme' | 'displayPosition'> & VoteDisplayOptions

export function buildVoteObsLink(userId: number, options: VoteVisualOptions) {
  const url = new URL('/obs/danmaku-vote', window.location.origin)
  if (userId > 0) url.searchParams.set('id', String(userId))
  url.searchParams.set('theme', options.theme || 'glass')
  url.searchParams.set('position', options.displayPosition || 'center')
  url.searchParams.set('max', String(options.maxDisplay))
  if (options.theme === 'duel' && options.layout !== 'auto') url.searchParams.set('layout', options.layout)
  return url.toString()
}
