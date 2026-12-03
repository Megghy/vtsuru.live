import { Badge, OverlaySurface, cn } from '@vtsuru/ui/lite'
import { Layers, Monitor, Radio } from 'lucide-react'

import { useObsStudio } from '../obs-layout'

interface QuickLink {
  label: string
  path: string
  note: string
}

const OBS_ROUTES: readonly QuickLink[] = [
  { label: '弹幕机（演示）', path: '/obs/danmuji?demo=1', note: '实时弹幕、礼物与 SC 置顶条' },
  {
    label: 'OBS 场景播放器（演示）',
    path: '/obs/scene?demo=1',
    note: '多图层合成、VFX 与槽位切片',
  },
  {
    label: '互动点播列表',
    path: '/obs/live-request?id=10001&style=classic',
    note: '实时滚动展示当前待处理点播',
  },
  {
    label: '今日已处理点播',
    path: '/obs/live-request-today?id=10001',
    note: '展示今日已完成互动点播',
  },
  {
    label: '实时歌词条',
    path: '/obs/live-request-lyric?id=10001&lines=3',
    note: 'rAF 插值同步歌词与翻译',
  },
  {
    label: '弹幕点歌列表',
    path: '/obs/music-request?id=10001&style=glass',
    note: '等待播放的观众点歌队列',
  },
  { label: '排队列表', path: '/obs/queue?id=10001&style=fresh', note: '支持舰长与插队排序策略' },
  {
    label: '直播抽奖',
    path: '/obs/live-lottery?id=10001&style=slate&mode=card',
    note: '参与名单与中奖结果展示',
  },
  { label: '弹幕投票', path: '/obs/danmaku-vote?id=10001&layout=card', note: '实时投票进度条' },
  { label: '提问箱展示', path: '/obs/question-display?id=10001', note: '远程滚动与大图预览浮层' },
  { label: 'Web Fetcher', path: '/obs/web-fetcher?hud=1', note: 'MsgPack SignalR 浏览器源桥接' },
  { label: '挂件 · 时钟 (60fps)', path: '/obs-store/clock', note: '零重渲染 rAF 挂件示例' },
]

export interface ObsHomePageProps {
  pathname?: string
}

export default function ObsHomePage({ pathname }: ObsHomePageProps) {
  const active = useObsStudio((state) => state.active)
  const visible = useObsStudio((state) => state.visible)
  const inObs = useObsStudio((state) => state.inObs)

  return (
    <div className="flex h-full w-full items-center justify-center overflow-y-auto p-5">
      <OverlaySurface
        overlayStyle="classic"
        padding="md"
        className="w-full max-w-3xl space-y-3.5 p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Layers className="size-5 shrink-0 text-sky-400" />
            <span className="text-base font-bold text-slate-50">VTsuru OBS 浏览器源运行时</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="secondary"
              className="gap-1.5 border-white/10 bg-white/8 text-slate-200"
            >
              <Monitor className={cn('size-3', inObs ? 'text-emerald-400' : 'text-slate-400')} />
              <span>{inObs ? 'OBS 环境' : '浏览器预览'}</span>
            </Badge>
            <Badge
              variant="secondary"
              className="gap-1.5 border-white/10 bg-white/8 text-slate-200"
            >
              <Radio
                className={cn('size-3', visible && active ? 'text-emerald-400' : 'text-amber-400')}
              />
              <span>
                {visible ? '可见' : '隐藏'} / {active ? '活跃' : '非活跃'}
              </span>
            </Badge>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-slate-400">
          请从管理后台复制完整的模块或场景链接填入 OBS 浏览器源，或点击下方入口进行本地调试。
          {pathname && pathname !== '/obs' ? (
            <span className="ml-2 font-mono text-slate-500">({pathname})</span>
          ) : null}
        </p>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
          {OBS_ROUTES.map((item) => (
            <a
              key={item.path}
              href={item.path}
              className="flex min-w-0 flex-col gap-0.5 rounded-lg border border-white/12 bg-white/5 px-3 py-2.5 text-slate-50 no-underline transition-colors hover:border-sky-400/40 hover:bg-white/10"
            >
              <span className="truncate text-xs font-semibold text-slate-100">{item.label}</span>
              <span className="truncate text-[11px] text-slate-400">{item.note}</span>
            </a>
          ))}
        </div>
      </OverlaySurface>
    </div>
  )
}
