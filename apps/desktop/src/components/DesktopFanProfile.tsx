import type { FanDetailResponse } from '@vtsuru/api/generated'
import { FanProfileDetailSheet, normalizeFanDetail, useFanPrivacy } from '@vtsuru/live-dashboard'
import { usePlatform } from '@vtsuru/platform'
import { useState } from 'react'

import type { BiliFollowerItem } from '../api/biliLiveApi'
import { useDesktopAuth } from '../stores/desktopAuthStore'

function demoProfile({ mid, uname, face }: BiliFollowerItem): FanDetailResponse {
  return normalizeFanDetail({
    canonicalOUId: `demo-${mid}`,
    uId: mid,
    avatar: face,
    latestKnownName: uname,
    isAuthed: false,
    isStarred: false,
    liveCount: 0,
    danmakuCount: 0,
    giftCount: 0,
    scCount: 0,
    guardCount: 0,
    interactCount: 0,
    totalPrice: 0,
    aliasOUIds: [],
    relationStage: '',
    nickname: '',
    pronunciation: '',
    anniversaries: [],
    tags: [],
    likes: '',
    taboos: '',
    note: '',
    customFields: [],
    nameHistory: [],
    todos: [],
    memories: [],
    exclusiveSongs: [],
    milestones: [],
    aiSummary: '',
    aiStyle: '',
    aiPersonaTags: [],
    aiSharedMemes: [],
    pendingFacts: [],
    recentLives: [],
    recentDanmakus: [],
    recentOrders: [],
    recentSongRequests: [],
    recentQAs: [],
  })
}

export function DesktopFanProfile({
  uid,
  entries,
  demo,
  onSelect,
  onClose,
}: {
  uid: number
  entries: BiliFollowerItem[]
  demo: boolean
  onSelect: (uid: number) => void
  onClose: () => void
}) {
  const platform = usePlatform()
  const streamerName = useDesktopAuth((state) => state.account?.name) || 'VTsuru 主播'
  const { togglePrivacyMode, ...privacy } = useFanPrivacy()
  const [demoDetails, setDemoDetails] = useState(() => (demo ? entries.map(demoProfile) : []))
  const index = entries.findIndex((entry) => entry.mid === uid)
  function step(offset: number) {
    const target = entries[index + offset]
    if (target) onSelect(target.mid)
  }
  return (
    <FanProfileDetailSheet
      open
      uid={uid}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      {...privacy}
      onTogglePrivacy={togglePrivacyMode}
      streamerName={streamerName}
      isDemoMode={demo}
      demoDetails={demoDetails}
      onUpdateDemoDetail={(detail) =>
        setDemoDetails((previous) =>
          previous.map((item) => (item.uId === detail.uId ? detail : item)),
        )
      }
      onUpdated={() => {}}
      openPoints={() => void platform.openExternal('https://vtsuru.live/manage/point')}
      openLive={(id) =>
        void platform.openExternal(`https://vtsuru.live/manage/live/${encodeURIComponent(id)}`)
      }
      hasPrev={index > 0}
      hasNext={index >= 0 && index < entries.length - 1}
      onPrev={() => step(-1)}
      onNext={() => step(1)}
    />
  )
}
