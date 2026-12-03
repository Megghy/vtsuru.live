import { useNavigate } from '@tanstack/react-router'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  ScrollArea,
  toast,
} from '@vtsuru/ui'
import type { LucideIcon } from 'lucide-react'
import {
  BookOpen,
  CornerDownLeft,
  Download,
  ExternalLink,
  Home,
  Info,
  MessageSquare,
  Monitor,
  Moon,
  Radio,
  Search,
  Sparkles,
  Sun,
  UserCheck,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'

import { useOpenAssistant } from '../assistant/AssistantHost'
import { useStudioTheme } from '../auth/theme'
import { STREAMER_NAV_GROUPS, STREAMER_TOP_ACTIONS, USER_NAV_GROUPS } from './navigation'

interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  isBiliVerified: boolean
  publicPageHref: string
}

interface CommandItem {
  id: string
  label: string
  group: string
  keywords: string
  icon: LucideIcon
  to?: string
  externalHref?: string
  requiresBiliVerified?: boolean
  badge?: string
  action?: () => void
}

const ROUTE_KEYWORDS: Record<string, string> = {
  '/manage': 'dashboard home overview zonglan mianban 控制台 总览 面板',
  '/manage/user-page-builder': 'page builder theme bento zhuye zhuangxiu 主页 装修 模板',
  '/manage/obs-scene-editor': 'obs scene canvas layer changjing 场景 编辑器 画布',
  '/live-dashboard': 'live dashboard bokongtai zhongkongtai 播控台 中控台 实时',
  '/manage/history': 'history fans guard lishi qushi 粉丝 历史 趋势',
  '/manage/live': 'live record changci fupan 直播 记录 场次 复盘',
  '/manage/analyze': 'analyze stats shuju fenxi 直播 数据 分析 收益',
  '/org': 'org guild team zuzhi gonghui 组织 公会 协作',
  '/manage/fans': 'fans profile dangan 粉丝 档案',
  '/manage/event': 'event guard sc jianzhang shijian 舰长 大航海 醒目留言',
  '/manage/point': 'point mall jifen shangcheng 积分 商城 兑换',
  '/manage/schedule': 'schedule richeng paiban 日程表 排班',
  '/manage/song-list': 'song list gedan quku 歌单 曲库',
  '/manage/question-box': 'question qa mianhuatang tiwenxiang 提问箱 棉花糖',
  '/manage/video-collect': 'video collect zhengji 视频 征集 投稿',
  '/manage/lottery': 'dynamic lottery choujiang 动态 抽奖',
  '/manage/forum': 'forum taolunqu shequ 粉丝 讨论区 社区',
  '/manage/obs-store': 'obs store widget guajian 组件库 挂件 时钟 转盘 字幕',
  '/manage/tools': 'tools gongjuxiang 工具箱 封面 去背景',
  '/manage/qq-bot': 'qq bot jiqiren 机器人 群',
  '/manage/danmuji': 'danmuji danmaku obs 弹幕机 弹幕',
  '/manage/live-request': 'live request dianbo 弹幕 点播',
  '/manage/music-request': 'music request diange 点歌机 点歌',
  '/manage/queue': 'queue paidui 排队 联机 上麦',
  '/manage/live-lottery': 'live lottery danmu choujiang 弹幕 抽奖 直播间',
  '/manage/vote': 'vote toupiao 弹幕 投票',
  '/manage/speech': 'speech tts yuyin dudanmu 语音 读弹幕',
  '/manage/user/points': 'user points jifen 我的积分 观众',
  '/manage/user/grants': 'user grants liwu 待领取 礼物',
  '/manage/user/orders': 'user orders dingdan 我的订单',
  '/manage/user/history': 'user history liushui 积分流水',
  '/manage/user/qa': 'user qa mianhuatang 我的棉花糖',
  '/manage/user/video-collect': 'user video tougao 我的视频投稿',
  '/manage/user/requests': 'user requests dianbo paidui 点播与排队',
  '/manage/user/fan-card': 'user fan card mingpian 粉丝名片',
  '/manage/user/settings': 'user settings shezhi 账户设置',
}

export function CommandPalette({
  open,
  onOpenChange,
  isBiliVerified,
  publicPageHref,
}: CommandPaletteProps) {
  const navigate = useNavigate()
  const openAssistant = useOpenAssistant()
  const mode = useStudioTheme((state) => state.mode)
  const cycleTheme = useStudioTheme((state) => state.cycleTheme)
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map())

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setQuery('')
      setSelectedIndex(0)
    }
    onOpenChange(nextOpen)
  }

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        if (!open) {
          setQuery('')
          setSelectedIndex(0)
        }
        onOpenChange(!open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onOpenChange])

  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 20)
      return () => window.clearTimeout(timer)
    }
    return undefined
  }, [open])

  const ThemeIcon = mode === 'dark' ? Moon : mode === 'light' ? Sun : Monitor
  const themeLabel = mode === 'dark' ? '深色' : mode === 'light' ? '浅色' : '跟随系统'

  const allCommands = useMemo<CommandItem[]>(() => {
    const topCommands: CommandItem[] = STREAMER_TOP_ACTIONS.map((item) => ({
      id: `top-${item.id}`,
      label: item.label,
      group: '核心入口',
      keywords: `${item.label} ${item.to} ${ROUTE_KEYWORDS[item.to] ?? ''}`,
      icon: item.icon,
      to: item.to,
    }))

    const streamerCommands: CommandItem[] = STREAMER_NAV_GROUPS.flatMap((group) =>
      group.items.map((item) => ({
        id: `streamer-${item.id}`,
        label: item.label,
        group: `主播后台 · ${group.label}`,
        keywords: `${item.label} ${group.label} ${item.to} ${ROUTE_KEYWORDS[item.to] ?? ''}`,
        icon: item.icon,
        to: item.to,
        requiresBiliVerified: item.requiresBiliVerified,
      })),
    )

    const userCommands: CommandItem[] = USER_NAV_GROUPS.flatMap((group) =>
      group.items.map((item) => ({
        id: `user-${item.id}`,
        label: item.label,
        group: `观众中心 · ${group.label}`,
        keywords: `${item.label} ${group.label} ${item.to} ${ROUTE_KEYWORDS[item.to] ?? ''}`,
        icon: item.icon,
        to: item.to,
      })),
    )

    const siteCommands: CommandItem[] = [
      {
        id: 'action-public-page',
        label: '打开公开展示页',
        group: '快捷操作',
        keywords: 'public page zhanshiye zhuye 公开主页 展示页',
        icon: ExternalLink,
        externalHref: publicPageHref,
        badge: '新标签',
      },
      {
        id: 'action-theme',
        label: `切换明暗主题（当前：${themeLabel}）`,
        group: '快捷操作',
        keywords: 'theme dark light zhuti mingan 主题 深色 浅色',
        icon: ThemeIcon,
        action: () => {
          cycleTheme()
          onOpenChange(false)
        },
      },
      {
        id: 'site-home',
        label: '返回官网首页',
        group: '公共站点',
        keywords: 'home index shouye 首页 官网',
        icon: Home,
        to: '/',
      },
      {
        id: 'site-live',
        label: '直播广场与关注',
        group: '公共站点',
        keywords: 'live directory guangchang 直播广场 关注',
        icon: Radio,
        to: '/live',
      },
      {
        id: 'site-download',
        label: '下载桌面客户端',
        group: '公共站点',
        keywords: 'download client kehuduan 客户端 下载',
        icon: Download,
        to: '/download',
      },
      {
        id: 'site-docs',
        label: '浏览使用文档',
        group: '公共站点',
        keywords: 'docs help wendang 文档 帮助',
        icon: BookOpen,
        to: '/docs',
      },
      {
        id: 'site-bili-auth',
        label: 'B 站观众快捷认证',
        group: '公共站点',
        keywords: 'bili auth renzheng B站 认证',
        icon: UserCheck,
        to: '/bili-auth',
      },
      {
        id: 'site-feedback',
        label: '问题反馈与建议',
        group: '公共站点',
        keywords: 'feedback fankui 反馈 建议',
        icon: MessageSquare,
        to: '/feedback',
      },
      {
        id: 'site-about',
        label: '关于 VTsuru',
        group: '公共站点',
        keywords: 'about guanyu 关于',
        icon: Info,
        to: '/about',
      },
    ]

    if (openAssistant) {
      topCommands.unshift({
        id: 'action-assistant',
        label: '打开 AI 助手',
        group: '快捷操作',
        keywords: 'assistant ai bot 助手',
        icon: Sparkles,
        action: () => {
          onOpenChange(false)
          openAssistant()
        },
      })
    }
    return [...topCommands, ...streamerCommands, ...userCommands, ...siteCommands]
  }, [publicPageHref, themeLabel, ThemeIcon, cycleTheme, onOpenChange, openAssistant])

  const filteredCommands = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (tokens.length === 0) return allCommands
    return allCommands.filter((item) => {
      const haystack = `${item.label} ${item.group} ${item.keywords}`.toLowerCase()
      return tokens.every((token) => haystack.includes(token))
    })
  }, [allCommands, query])

  const groupedCommands = useMemo(() => {
    const map = new Map<string, CommandItem[]>()
    for (const item of filteredCommands) {
      const list = map.get(item.group)
      if (list) list.push(item)
      else map.set(item.group, [item])
    }
    return Array.from(map.entries()).map(([group, items]) => ({ group, items }))
  }, [filteredCommands])

  const safeSelectedIndex =
    filteredCommands.length > 0 ? Math.min(selectedIndex, filteredCommands.length - 1) : -1

  useEffect(() => {
    if (safeSelectedIndex < 0) return
    const activeItem = filteredCommands[safeSelectedIndex]
    if (!activeItem) return
    itemRefs.current.get(activeItem.id)?.scrollIntoView({ block: 'nearest' })
  }, [safeSelectedIndex, filteredCommands])

  const executeCommand = (item: CommandItem) => {
    if (item.action) {
      item.action()
      return
    }
    if (item.externalHref) {
      window.open(item.externalHref, '_blank', 'noopener,noreferrer')
      handleOpenChange(false)
      return
    }
    if (item.requiresBiliVerified && !isBiliVerified) {
      toast.warning('请先在控制台总览绑定 B 站主播身份码')
      void navigate({ to: '/manage' })
      handleOpenChange(false)
      return
    }
    if (item.to) {
      void navigate({ to: item.to })
      handleOpenChange(false)
    }
  }

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (filteredCommands.length === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setSelectedIndex((prev) => (prev + 1) % filteredCommands.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setSelectedIndex((prev) => (prev - 1 + filteredCommands.length) % filteredCommands.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const target = filteredCommands[safeSelectedIndex]
      if (target) executeCommand(target)
    }
  }

  let flatCursor = 0

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
    >
      <DialogContent
        showCloseButton={false}
        className="p-0 gap-0 overflow-hidden sm:max-w-lg"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>快捷跳转与命令面板</DialogTitle>
          <DialogDescription>输入关键词搜索工作台页面或快捷操作</DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
          <Search className="size-4 text-muted-foreground shrink-0" />
          <Input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSelectedIndex(0)
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="搜索功能页面、OBS 组件、观众中心或快捷操作..."
            className="border-0 shadow-none focus-visible:ring-0 px-0 bg-transparent"
          />
          <kbd className="pointer-events-none hidden sm:inline-flex h-5 select-none items-center rounded border border-border bg-muted px-1.5 font-mono text-[10px] text-muted-foreground shrink-0">
            ESC
          </kbd>
        </div>

        <ScrollArea className="max-h-[360px]">
          <div className="p-2">
            {filteredCommands.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                未找到匹配 “{query}” 的页面或操作
              </div>
            ) : (
              <div className="space-y-3">
                {groupedCommands.map(({ group, items }) => (
                  <div
                    key={group}
                    className="space-y-0.5"
                  >
                    <div className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
                      {group}
                    </div>
                    {items.map((item) => {
                      const idx = flatCursor++
                      const active = idx === safeSelectedIndex
                      const Icon = item.icon
                      const locked = Boolean(item.requiresBiliVerified && !isBiliVerified)

                      return (
                        <Button
                          key={item.id}
                          ref={(node) => {
                            if (node) itemRefs.current.set(item.id, node)
                            else itemRefs.current.delete(item.id)
                          }}
                          variant="ghost"
                          className={`w-full justify-between px-2.5 ${
                            active
                              ? 'bg-brand-soft text-brand border-brand/20 hover:bg-brand-soft hover:text-brand'
                              : 'text-foreground'
                          } ${locked ? 'opacity-60' : ''}`}
                          onMouseEnter={() => setSelectedIndex(idx)}
                          onClick={() => executeCommand(item)}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Icon className="size-3.5 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0">
                            {locked ? (
                              <Badge
                                variant="outline"
                                size="xs"
                              >
                                需 B 站认证
                              </Badge>
                            ) : item.badge ? (
                              <Badge
                                variant="secondary"
                                size="xs"
                              >
                                {item.badge}
                              </Badge>
                            ) : item.to ? (
                              <span className="hidden sm:inline font-mono text-[10px] text-muted-foreground">
                                {item.to}
                              </span>
                            ) : null}
                            {active ? <CornerDownLeft className="size-3 text-brand" /> : null}
                          </span>
                        </Button>
                      )
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
        </ScrollArea>

        <div className="flex-between border-t border-border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-3">
            <span>↑↓ 移动</span>
            <span>Enter 跳转</span>
            <span>Esc 关闭</span>
          </div>
          <span className="tabular-nums">共 {filteredCommands.length} 项</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
