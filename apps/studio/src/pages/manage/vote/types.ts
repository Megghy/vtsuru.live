import {
  GuardLevel,
  VoteMultiMode,
  VoteResultMode,
  type ResponseVoteSession,
  type VoteConfig,
  type VoteOBSData,
  type VoteOption,
  type VoteOptionDto,
  type VoteTemplateItem,
  type VoteVoterInfo,
} from '@vtsuru/api/generated'

export const VOTE_MULTI_MODE_OPTIONS: ReadonlyArray<{
  value: VoteMultiMode
  label: string
  shortLabel: string
  description: string
}> = [
  {
    value: VoteMultiMode.Single,
    label: '单人单票（不可改票）',
    shortLabel: '单选锁定',
    description: '每人整场仅限投 1 次，提交后不可更改',
  },
  {
    value: VoteMultiMode.SingleReplace,
    label: '单人单票（允许改票）',
    shortLabel: '单选改票',
    description: '每人限投 1 个选项，再次投票自动撤回旧票',
  },
  {
    value: VoteMultiMode.MultiOncePerOption,
    label: '多选（每项限 1 票）',
    shortLabel: '多选防刷',
    description: '可投多个不同选项，但同一选项每人仅计 1 次',
  },
  {
    value: VoteMultiMode.MultiUnlimited,
    label: '不限次数重复投票',
    shortLabel: '不限次数',
    description: '允许观众反复发送弹幕累加票数',
  },
]

export interface VotePreset {
  id?: string
  name: string
  title: string
  options: string[]
  durationSeconds?: number
  multiVoteMode?: VoteMultiMode
}

export const VOTE_QUICK_PRESETS: VotePreset[] = [
  {
    name: '红蓝 PK',
    title: '阵营对抗',
    options: ['红方', '蓝方'],
    durationSeconds: 60,
    multiVoteMode: VoteMultiMode.SingleReplace,
  },
  {
    name: '正反判断',
    title: '是否赞同',
    options: ['支持', '反对'],
    durationSeconds: 60,
    multiVoteMode: VoteMultiMode.Single,
  },
  {
    name: '三选一',
    title: '路线选择',
    options: ['方案 A', '方案 B', '方案 C'],
    durationSeconds: 90,
    multiVoteMode: VoteMultiMode.SingleReplace,
  },
  {
    name: '四选一',
    title: '下个环节玩什么',
    options: ['选项 A', '选项 B', '选项 C', '选项 D'],
    durationSeconds: 120,
    multiVoteMode: VoteMultiMode.MultiOncePerOption,
  },
]

const STORAGE_KEY_VOTE_TEMPLATES = 'DanmakuVoteTemplates'

export function createDefaultVoteConfig(): VoteConfig {
  return {
    isEnabled: true,
    showResults: true,
    voteDurationSeconds: 60,
    voteCommand: '投票',
    voteEndCommand: '结束投票',
    allowDirectVote: true,
    voteTitle: '观众投票',
    allowMultipleVotes: false,
    multiVoteMode: VoteMultiMode.Single,
    allowCustomOptions: false,
    maxCustomOptions: 12,
    defaultOptions: ['选项1', '选项2'],
    theme: 'glass',
    roundedCorners: true,
    displayPosition: 'center',
    allowGiftVoting: false,
    minGiftPrice: 1,
    giftVoteStep: 1,
    voteResultMode: VoteResultMode.ByCount,
    requireFansMedal: false,
    requireWearingFansMedal: false,
    minFansMedalLevel: 0,
    requireGuard: false,
    guardWeightJianzhang: 1,
    guardWeightTidu: 1,
    guardWeightZongdu: 1,
    fontFamily: '',
    fontScale: 1,
    borderRadius: 20,
    cardOpacity: 0.88,
    backdropBlur: 24,
    accentColor: '',
    leadingColor: '',
    duelLeftColor: '',
    duelRightColor: '',
    showRecentVoter: true,
    resultHoldSeconds: 30,
    templates: [],
  }
}

export function normalizeVoteConfig(raw?: Partial<VoteConfig> | null): VoteConfig {
  const base = createDefaultVoteConfig()
  const merged: VoteConfig = { ...base, ...raw }
  merged.allowDirectVote = raw?.allowDirectVote ?? true
  if (raw?.multiVoteMode === undefined && raw?.allowMultipleVotes) {
    merged.multiVoteMode = VoteMultiMode.MultiUnlimited
  }
  merged.allowMultipleVotes =
    merged.multiVoteMode === VoteMultiMode.MultiOncePerOption ||
    merged.multiVoteMode === VoteMultiMode.MultiUnlimited
  merged.defaultOptions =
    Array.isArray(merged.defaultOptions) && merged.defaultOptions.length >= 2
      ? [...merged.defaultOptions]
      : ['选项1', '选项2']
  merged.templates = Array.isArray(merged.templates)
    ? merged.templates.map((tpl) => ({
        ...tpl,
        options: Array.isArray(tpl.options) ? [...tpl.options] : [],
      }))
    : []
  return merged
}

export function readLocalVoteTemplates(): VoteTemplateItem[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY_VOTE_TEMPLATES)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as VoteTemplateItem[]) : []
  } catch {
    return []
  }
}

export function writeLocalVoteTemplates(templates: VoteTemplateItem[]): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY_VOTE_TEMPLATES, JSON.stringify(templates))
  } catch {
    // ignore storage quota errors
  }
}

export function mergeCloudAndLocalTemplates(
  cloud: readonly VoteTemplateItem[] | undefined,
  local: readonly VotePreset[] | undefined,
): VoteTemplateItem[] {
  const map = new Map<string, VoteTemplateItem>()

  for (const item of cloud ?? []) {
    if (
      !item.name?.trim() ||
      !item.title?.trim() ||
      !Array.isArray(item.options) ||
      item.options.length < 2
    ) {
      continue
    }
    const id = item.id || `tpl_${item.name.trim()}`
    map.set(item.name.trim(), {
      id,
      name: item.name.trim(),
      title: item.title.trim(),
      options: item.options.map((o) => o.trim()).filter(Boolean),
      durationSeconds: item.durationSeconds ?? 60,
      multiVoteMode: item.multiVoteMode ?? VoteMultiMode.Single,
    })
  }

  for (const item of local ?? []) {
    const name = item.name?.trim()
    const title = item.title?.trim()
    if (!name || !title || !Array.isArray(item.options) || item.options.length < 2) continue
    if (!map.has(name)) {
      map.set(name, {
        id: item.id || `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        title,
        options: item.options.map((o) => o.trim()).filter(Boolean),
        durationSeconds: item.durationSeconds ?? 60,
        multiVoteMode: item.multiVoteMode ?? VoteMultiMode.Single,
      })
    }
  }

  return Array.from(map.values())
}

export function getMultiVoteModeLabel(mode?: VoteMultiMode, fallbackMultiple?: boolean): string {
  const effective = mode ?? (fallbackMultiple ? VoteMultiMode.MultiUnlimited : VoteMultiMode.Single)
  return VOTE_MULTI_MODE_OPTIONS.find((item) => item.value === effective)?.shortLabel ?? '单选锁定'
}

export function getOptionVoters(option: VoteOption): VoteVoterInfo[] {
  if (option.voterDetails && option.voterDetails.length > 0) {
    return option.voterDetails
  }
  return (option.voters ?? []).map((voterId) => ({
    voterId,
    name: voterId,
    count: 1,
    contribution: 0,
    guardLevel: GuardLevel.None,
    lastVoteTime: 0,
  }))
}

export function formatContribution(value?: number | null): string {
  if (!value || value <= 0) return '¥0'
  return Number.isInteger(value) ? `¥${value}` : `¥${value.toFixed(1)}`
}

function normalizeUnixMs(ts?: number | null): number {
  if (!ts) return 0
  return ts < 1e12 ? ts * 1000 : ts
}

export function remainingMs(endTime?: number | null, nowMs = Date.now()): number | null {
  if (!endTime) return null
  const endMs = normalizeUnixMs(endTime)
  return Math.max(0, endMs - nowMs)
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function formatVoteTime(unixSec?: number | null): string {
  const ms = normalizeUnixMs(unixSec)
  if (!ms) return '-'
  return new Date(ms).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function getVoteStandings(
  options: readonly VoteOptionDto[],
  resultMode: VoteResultMode = VoteResultMode.ByCount,
  winnerOverride?: string | null,
) {
  const totalContribution = options.reduce((sum, o) => sum + (o.contribution ?? 0), 0)
  const useContribution = resultMode === VoteResultMode.ByContribution && totalContribution > 0

  const scoreOf = (o: VoteOptionDto) => (useContribution ? (o.contribution ?? 0) : o.count)

  const ordered = [...options].toSorted(
    (a, b) => scoreOf(b) - scoreOf(a) || b.count - a.count || a.index - b.index,
  )
  const topScore = ordered[0] ? scoreOf(ordered[0]) : 0
  const topCount = ordered[0]?.count ?? 0

  const leaders = ordered.filter((option) => {
    if (topScore <= 0) return false
    if (useContribution) {
      return scoreOf(option) === topScore && option.count === topCount
    }
    return option.count === topCount
  })

  const overrideOption = winnerOverride
    ? (ordered.find((o) => o.text.toLowerCase() === winnerOverride.trim().toLowerCase()) ?? null)
    : null

  const leader = overrideOption ?? (leaders.length === 1 ? leaders[0]! : null)
  let rank = 0
  const ranks = new Map(
    ordered.map((option, index) => {
      const prev = ordered[index - 1]
      const sameAsPrev =
        index > 0 &&
        prev !== undefined &&
        scoreOf(option) === scoreOf(prev) &&
        (!useContribution || option.count === prev.count)
      if (!sameAsPrev) rank = index + 1
      return [option.index, rank] as const
    }),
  )

  const gap =
    leader && ordered.length > 1 && ordered[1]
      ? Math.max(0, scoreOf(leader) - scoreOf(ordered[1]))
      : 0

  return {
    ordered,
    leaders,
    leader,
    ranks,
    useContribution,
    total: options.reduce((sum, o) => sum + o.count, 0),
    totalContribution,
    gap,
    isTied: leaders.length > 1,
    hasOverrideWinner: Boolean(overrideOption),
  }
}

export function voteOutcomeLabel(
  standings: ReturnType<typeof getVoteStandings>,
  isEnding: boolean,
  options?: { isPaused?: boolean; winnerByDraw?: boolean },
): string {
  if (options?.isPaused && !isEnding) return '投票已暂停'
  if (standings.total === 0) return isEnding ? '无人投票' : '等待投票'
  if (!standings.leader) return isEnding ? '并列第一' : '平票'
  if (isEnding) {
    return options?.winnerByDraw || standings.hasOverrideWinner
      ? `抽签胜出：${standings.leader.text}`
      : `胜出：${standings.leader.text}`
  }
  if (standings.useContribution) {
    return `领先第二名 ${formatContribution(standings.gap)}`
  }
  return `领先第二名 ${standings.gap} 票`
}

export function isPotentialVoteMessage(
  message: string,
  session: ResponseVoteSession,
  config?: VoteConfig,
): boolean {
  const clean = message.trim()
  if (!clean) return false

  const voteCommand = (config ? config.voteCommand : '投票')?.trim() ?? ''
  const voteEndCommand = (config ? config.voteEndCommand : '结束投票')?.trim() ?? ''
  const lower = clean.toLowerCase()

  if (voteEndCommand && lower === voteEndCommand.toLowerCase()) return true
  if (voteCommand && lower.startsWith(voteCommand.toLowerCase())) {
    return clean.slice(voteCommand.length).trim().length > 0
  }

  if (config?.allowDirectVote === false && voteCommand) return false

  const optionCount = session.options?.length ?? 0
  if (/^\d+$/.test(clean)) {
    const idx = Number(clean)
    if (idx >= 1 && idx <= optionCount) return true
    if (/^([1-9])\1+$/.test(clean) && Number(clean[0]) <= optionCount) return true
  }

  return (session.options ?? []).some((opt) => opt.text.trim().toLowerCase() === lower)
}

const PREVIEW_SCENES = {
  'duel-top': {
    title: '红蓝阵营对抗赛 (顶部长条 HUD)',
    theme: 'duel',
    options: ['蓝方：冰霜骑士', '红方：炽热战队'],
    counts: [29, 21],
    contributions: [120, 86],
    seconds: 45,
  },
  duel: {
    title: '红蓝阵营对抗赛',
    theme: 'duel',
    options: ['蓝方：冰霜骑士', '红方：炽热战队'],
    counts: [24, 18],
    contributions: [98, 66],
    seconds: 50,
  },
  standard: {
    title: '下一局挑战什么游戏？',
    theme: 'glass',
    options: ['艾尔登法环', '怪物猎人荒野', '星露谷物语', '杂谈休息'],
    counts: [28, 18, 10, 4],
    contributions: [168, 88, 30, 0],
    seconds: 40,
  },
  leaderboard: {
    title: '点歌大乱斗 (前 6 名进入排期)',
    theme: 'glass',
    options: [
      '恋爱循环',
      '晴天',
      '群青',
      '七里香',
      '残酷天使的行动纲领',
      'lemon',
      '起风了',
      '勾指起誓',
      '夜驱',
      '打上花火',
    ],
    counts: [35, 30, 24, 18, 15, 12, 8, 6, 4, 2],
    contributions: [200, 150, 99, 60, 45, 30, 12, 6, 0, 0],
    seconds: 60,
  },
} as const

export type VotePreviewScene = keyof typeof PREVIEW_SCENES

let previewSessionSeq = 9900

export function createVotePreviewScene(
  scene: VotePreviewScene,
  position: string,
  config?: Partial<VoteConfig>,
): VoteOBSData {
  const preset = PREVIEW_SCENES[scene]
  const counts: readonly number[] = preset.counts
  const contributions: readonly number[] = preset.contributions
  const totalVotes = counts.reduce((sum, c) => sum + c, 0)
  const totalContribution = contributions.reduce((sum, a) => sum + a, 0)
  const resultMode = config?.voteResultMode ?? VoteResultMode.ByCount

  return {
    sessionId: ++previewSessionSeq,
    title: preset.title,
    isActive: true,
    isPaused: false,
    isUnlimited: false,
    isEnding: false,
    winnerByDraw: false,
    showResults: config?.showResults ?? true,
    resultMode,
    theme: preset.theme,
    roundedCorners: config?.roundedCorners ?? true,
    displayPosition: scene === 'duel-top' ? 'top-center' : scene === 'duel' ? 'center' : position,
    totalVotes,
    totalContribution,
    startTime: Date.now() - 15_000,
    endTime: Date.now() + preset.seconds * 1000,
    recentVoterName: '星月旅人',
    recentVoterOption: preset.options[0],
    recentVoteTime: Math.floor(Date.now() / 1000),
    fontFamily: config?.fontFamily ?? '',
    fontScale: config?.fontScale ?? 1,
    borderRadius: config?.roundedCorners === false ? 0 : (config?.borderRadius ?? 20),
    cardOpacity: config?.cardOpacity ?? 0.88,
    backdropBlur: config?.backdropBlur ?? 24,
    accentColor: config?.accentColor ?? '',
    leadingColor: config?.leadingColor ?? '',
    duelLeftColor: config?.duelLeftColor ?? '',
    duelRightColor: config?.duelRightColor ?? '',
    showRecentVoter: config?.showRecentVoter ?? true,
    options: preset.options.map((text, idx) => ({
      index: idx + 1,
      text,
      count: counts[idx] ?? 0,
      contribution: contributions[idx] ?? 0,
      percentage:
        resultMode === VoteResultMode.ByContribution && totalContribution > 0
          ? ((contributions[idx] ?? 0) / totalContribution) * 100
          : totalVotes > 0
            ? ((counts[idx] ?? 0) / totalVotes) * 100
            : 0,
    })),
  }
}

export interface CreateVotePayload {
  title: string
  options: string[]
  multiVoteMode: VoteMultiMode
  durationSeconds: number | null
}

export function createDemoActiveVote(): ResponseVoteSession {
  const now = Date.now()
  return {
    id: 5001,
    title: '下一轮直播环节投票',
    isActive: true,
    isPaused: false,
    pausedRemainingSeconds: null,
    isUnlimited: false,
    allowMultipleVotes: false,
    multiVoteMode: VoteMultiMode.SingleReplace,
    winnerOverride: null,
    startTime: Math.floor((now - 45_000) / 1000),
    endTime: now + 135_000,
    totalVotes: 64,
    totalContribution: 120,
    options: [
      {
        text: '日语动漫歌回',
        count: 28,
        contribution: 60,
        voters: ['星尘旅人', '林间雪', '深夜听众'],
        voterDetails: [
          {
            voterId: '1',
            name: '星尘旅人',
            count: 2,
            contribution: 40,
            guardLevel: GuardLevel.Jianzhang,
            lastVoteTime: Math.floor(now / 1000),
          },
          {
            voterId: '2',
            name: '林间雪',
            count: 1,
            contribution: 20,
            guardLevel: GuardLevel.Tidu,
            lastVoteTime: Math.floor(now / 1000),
          },
          {
            voterId: '3',
            name: '深夜听众',
            count: 1,
            contribution: 0,
            guardLevel: GuardLevel.None,
            lastVoteTime: Math.floor(now / 1000),
          },
        ],
      },
      {
        text: '怀旧华语专场',
        count: 22,
        contribution: 45,
        voters: ['白雾', '青柚子'],
        voterDetails: [
          {
            voterId: '4',
            name: '白雾',
            count: 1,
            contribution: 30,
            guardLevel: GuardLevel.None,
            lastVoteTime: Math.floor(now / 1000),
          },
          {
            voterId: '5',
            name: '青柚子',
            count: 1,
            contribution: 15,
            guardLevel: GuardLevel.Jianzhang,
            lastVoteTime: Math.floor(now / 1000),
          },
        ],
      },
      {
        text: '弹幕随机挑战',
        count: 14,
        contribution: 15,
        voters: ['晚风', '抹茶麻薯'],
        voterDetails: [
          {
            voterId: '6',
            name: '晚风',
            count: 1,
            contribution: 15,
            guardLevel: GuardLevel.None,
            lastVoteTime: Math.floor(now / 1000),
          },
        ],
      },
    ],
  }
}

export function createDemoVoteHistory(): ResponseVoteSession[] {
  const now = Date.now()
  return [
    {
      id: 4998,
      title: '周末联机游戏选择',
      isActive: false,
      isPaused: false,
      isUnlimited: false,
      allowMultipleVotes: false,
      multiVoteMode: VoteMultiMode.Single,
      winnerOverride: null,
      startTime: Math.floor((now - 3600_000 * 5) / 1000),
      endTime: Math.floor((now - 3600_000 * 5 + 120_000) / 1000),
      totalVotes: 40,
      totalContribution: 0,
      options: [
        {
          text: '怪物猎人荒野',
          count: 20,
          contribution: 0,
          voters: ['星尘旅人', '白雾'],
          voterDetails: [],
        },
        {
          text: '双影奇境',
          count: 20,
          contribution: 0,
          voters: ['林间雪', '青柚子'],
          voterDetails: [],
        },
      ],
    },
    {
      id: 4995,
      title: '红蓝阵营对抗赛',
      isActive: false,
      isPaused: false,
      isUnlimited: false,
      allowMultipleVotes: false,
      multiVoteMode: VoteMultiMode.SingleReplace,
      winnerOverride: null,
      startTime: Math.floor((now - 86400_000) / 1000),
      endTime: Math.floor((now - 86400_000 + 90_000) / 1000),
      totalVotes: 85,
      totalContribution: 210,
      options: [
        {
          text: '红方',
          count: 48,
          contribution: 130,
          voters: ['深夜听众', '抹茶麻薯'],
          voterDetails: [],
        },
        { text: '蓝方', count: 37, contribution: 80, voters: ['晚风'], voterDetails: [] },
      ],
    },
  ]
}
