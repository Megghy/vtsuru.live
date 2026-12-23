import type { VoteConfigModel } from '@/api/vote'
import { CURRENT_HOST } from '@/shared/config'
import { buildObsSourceUrl } from '@/shared/obs/obsUrl'

export interface VoteDisplayOptions {
  layout: 'auto' | 'card' | 'banner'
  maxDisplay: number
}

export type VoteVisualOptions = Pick<VoteConfigModel, 'theme' | 'displayPosition'> & VoteDisplayOptions

export function buildVoteObsLink(userId: number, options: VoteVisualOptions) {
  return buildObsSourceUrl({
    path: 'obs/danmaku-vote',
    host: CURRENT_HOST,
    credential: userId > 0 ? 'public-id' : 'none',
    userId,
    params: {
      theme: options.theme || 'glass',
      position: options.displayPosition || 'center',
      max: options.maxDisplay,
      layout: options.theme === 'duel' && options.layout !== 'auto' ? options.layout : undefined,
    },
  })
}
