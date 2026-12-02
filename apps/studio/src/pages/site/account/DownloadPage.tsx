import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { dayjs } from '@vtsuru/shared'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ImageLightbox,
  Separator,
  SimpleTooltip,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
  type LightboxImageItem,
} from '@vtsuru/ui'
import {
  AlertCircle,
  AppWindow,
  BookOpen,
  Code2,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Laptop,
  Layers,
  Maximize2,
  Mic,
  Monitor,
  Radio,
  RefreshCw,
  Server,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { PublicSiteHeader } from '../../../layout/PublicSiteHeader'
import {
  CLIENT_GITHUB_RELEASES_URL,
  CLIENT_REPO_URL,
  CLIENT_WEB_LOGIC_URL,
  detectClientEnvironment,
  detectClientEnvironmentSync,
  fetchClientRelease,
  formatFileSize,
  getArchLabel,
  getInstallerLabel,
  getPlatformLabel,
  type ClientPlatform,
  type ClientReleaseAsset,
} from './clientRelease'

const PREVIEW_SCREENS = [
  {
    id: 'fetcher',
    label: 'EventFetcher 采集',
    src: '/docs-images/client-fetcher.png',
    caption: '支持开放平台 / 直接连接双模式，实时监控长连接心跳、采集统计与浮窗开关',
  },
  {
    id: 'auto',
    label: '自动操作与脚本',
    src: '/docs-images/client-auto-action.png',
    caption: '按弹幕、礼物、上舰事件触发模板或 JS 脚本，支持多账号池独立发送',
  },
  {
    id: 'vts',
    label: 'VTS / 本地联动',
    src: '/docs-images/client-vts.png',
    caption: '直连本机 VTube Studio 与 OBS WebSocket，低延迟响应直播间互动事件',
  },
] as const

const CAPABILITIES = [
  {
    icon: Radio,
    title: '一键获取推流码开播',
    desc: '免开官方直播姬，直接在客户端修改标题、分区与封面并获取推流地址，配合干净的 OBS 开播。',
  },
  {
    icon: ShieldCheck,
    title: 'EventFetcher 稳定采集',
    desc: '独立本地进程持续维持直播间事件流，不受浏览器后台标签页休眠限制，实时同步礼物、SC 与舰长。',
  },
  {
    icon: AppWindow,
    title: '桌面置顶透明浮窗',
    desc: '提供透明弹幕窗与礼物/舰队排行窗，单显示器全屏游戏时无需切屏即可查看实时互动。',
  },
  {
    icon: Zap,
    title: '自动操作与 JS 脚本',
    desc: '内置事件触发管线，支持模板回复、定时播报、多 B 站辅助账号池自动答谢与自定义脚本。',
  },
  {
    icon: Cpu,
    title: 'OBS 与 VTube Studio 联动',
    desc: '通过本地 RPC 桥接本机 OBS WebSocket 与 VTS 模型热键，网页端场景编辑器也能直连本机设备。',
  },
  {
    icon: Mic,
    title: '本地语音同传与备份',
    desc: '支持本地实时语音识别字幕推送至 OBS 挂件，支持客户端配置脱敏备份导出与一键恢复。',
  },
] as const

const PLATFORM_ORDER: readonly ClientPlatform[] = ['windows', 'macos', 'linux']

async function copySha256(sha: string) {
  try {
    await navigator.clipboard.writeText(sha)
    toast.success('已复制 SHA-256 校验值')
  } catch {
    toast.error('复制失败，请手动复制')
  }
}

function getPlatformIcon(platform: ClientPlatform) {
  switch (platform) {
    case 'windows':
      return Monitor
    case 'macos':
      return Laptop
    case 'linux':
      return Terminal
  }
}

export function DownloadPage() {
  const navigate = useNavigate()
  const [detectedEnv, setDetectedEnv] = useState(detectClientEnvironmentSync)
  const [activePlatform, setActivePlatform] = useState<ClientPlatform>(detectedEnv.platform)
  const [previewTab, setPreviewTab] = useState<(typeof PREVIEW_SCREENS)[number]['id']>('fetcher')
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)

  useEffect(() => {
    void (async () => {
      const env = await detectClientEnvironment()
      setDetectedEnv(env)
      setActivePlatform(env.platform)
    })()
  }, [])

  const releaseQuery = useQuery({
    queryKey: ['site', 'client-release'],
    queryFn: fetchClientRelease,
    staleTime: 5 * 60_000,
    retry: false,
  })

  const manifest = releaseQuery.data

  const assetsByPlatform = useMemo(() => {
    const grouped: Record<ClientPlatform, ClientReleaseAsset[]> = {
      windows: [],
      macos: [],
      linux: [],
    }
    for (const asset of manifest?.assets ?? []) {
      grouped[asset.platform]?.push(asset)
    }
    for (const p of PLATFORM_ORDER) {
      grouped[p].sort(
        (a, b) => Number(b.recommended) - Number(a.recommended) || a.name.localeCompare(b.name),
      )
    }
    return grouped
  }, [manifest?.assets])

  const recommendedDownloads = useMemo(() => {
    const list = assetsByPlatform[detectedEnv.platform] ?? []
    if (list.length === 0) return []
    if (detectedEnv.platform === 'macos' && detectedEnv.isMacUncertainArch) {
      const dmgs = list.filter((item) => item.installerType === 'dmg')
      return dmgs.length > 0 ? dmgs : list.slice(0, 2)
    }
    const exact =
      list.find((item) => item.recommended && item.arch === detectedEnv.arch) ??
      list.find((item) => item.recommended) ??
      list[0]
    return exact ? [exact] : []
  }, [assetsByPlatform, detectedEnv])

  const activePreview = PREVIEW_SCREENS.find((item) => item.id === previewTab) ?? PREVIEW_SCREENS[0]

  const lightboxImages: LightboxImageItem[] = PREVIEW_SCREENS.map((item) => ({
    src: item.src,
    alt: item.label,
    caption: item.caption,
  }))

  const publishedInfo = useMemo(() => {
    const raw = manifest?.publishedAt
    if (!raw) return null
    const d = dayjs(raw)
    if (!d.isValid()) return null
    return {
      full: d.format('YYYY-MM-DD HH:mm'),
      relative: d.fromNow(),
    }
  }, [manifest])

  const syncedRelative = useMemo(() => {
    const raw = manifest?.syncedAt
    if (!raw) return null
    const d = dayjs(raw)
    return d.isValid() ? d.fromNow() : null
  }, [manifest])

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10 space-y-8">
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">
                <Monitor className="size-3 text-brand" />
                <span>Tauri 轻量桌面端</span>
              </Badge>

              {releaseQuery.isPending ? (
                <Skeleton className="h-5 w-24 rounded-full" />
              ) : manifest ? (
                <Badge
                  variant="outline"
                  className="font-mono tabular-nums"
                >
                  <span>v{manifest.version}</span>
                  {publishedInfo ? (
                    <span className="text-muted-foreground font-sans">
                      · {publishedInfo.relative}
                    </span>
                  ) : null}
                </Badge>
              ) : null}

              <Badge variant="success">
                <Server className="size-3" />
                <span>国内节点高速直连</span>
              </Badge>
            </div>

            <div className="space-y-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                VTsuru 桌面客户端
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                面向 B 站主播的轻量本地客户端，整合 EventFetcher
                弹幕与礼物稳定采集、一键获取推流码开播、透明桌面浮窗、自动操作脚本与本机 OBS / VTS
                联动。
              </p>
            </div>

            {releaseQuery.isPending ? (
              <div className="flex flex-wrap gap-2.5">
                <Skeleton className="h-10 w-56 rounded-md" />
                <Skeleton className="h-10 w-36 rounded-md" />
              </div>
            ) : recommendedDownloads.length > 0 ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  {recommendedDownloads.map((asset, idx) => (
                    <Button
                      key={asset.name}
                      variant={idx === 0 ? 'brand' : 'outline'}
                      size="lg"
                      onClick={() => window.open(asset.url, '_blank', 'noopener,noreferrer')}
                    >
                      <Download className="size-4" />
                      <span>
                        下载 {getPlatformLabel(asset.platform)}
                        {asset.platform === 'macos'
                          ? asset.arch === 'arm64'
                            ? ' (Apple Silicon)'
                            : ' (Intel)'
                          : ''}
                      </span>
                      <span className="text-[11px] opacity-80 font-normal tabular-nums">
                        .{asset.installerType} · {formatFileSize(asset.size)}
                      </span>
                    </Button>
                  ))}
                </div>
                {detectedEnv.platform === 'macos' && detectedEnv.isMacUncertainArch ? (
                  <p className="text-[11px] text-muted-foreground">
                    M1 / M2 / M3 / M4 系列 Mac 请选 Apple Silicon，Intel 芯片 Mac 请选 Intel。
                  </p>
                ) : null}
              </div>
            ) : releaseQuery.isError ? (
              <Alert variant="destructive">
                <AlertCircle className="size-4" />
                <AlertTitle className="text-xs">
                  国内镜像清单暂时不可用（
                  {releaseQuery.error instanceof Error ? releaseQuery.error.message : '加载失败'}）
                </AlertTitle>
                <AlertDescription className="mt-1.5 space-y-2 text-xs">
                  <p>若服务器正在同步新版本，可先前往 GitHub Releases 下载或稍后重试。</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="xs"
                      onClick={() =>
                        window.open(CLIENT_GITHUB_RELEASES_URL, '_blank', 'noopener,noreferrer')
                      }
                    >
                      <ExternalLink className="size-3" />
                      <span>前往 GitHub Releases</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => void releaseQuery.refetch()}
                    >
                      <RefreshCw className="size-3" />
                      <span>重试加载</span>
                    </Button>
                  </div>
                </AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                variant="outline"
                onClick={() =>
                  void navigate({
                    to: '/docs/$',
                    params: { _splat: 'getting-started/client-guide' },
                  })
                }
              >
                <BookOpen className="size-3.5" />
                <span>使用与配置指南</span>
              </Button>
              <Button
                variant="outline"
                onClick={() => window.open('/client', '_blank', 'noopener,noreferrer')}
              >
                <Layers className="size-3.5" />
                <span>网页预览客户端界面</span>
              </Button>
              <Button
                variant="ghost"
                className="text-muted-foreground"
                onClick={() => window.open(CLIENT_REPO_URL, '_blank', 'noopener,noreferrer')}
              >
                <Code2 className="size-3.5" />
                <span>GitHub 源码</span>
                <ExternalLink className="size-3 opacity-70" />
              </Button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-2">
                <div className="flex flex-wrap items-center gap-1">
                  {PREVIEW_SCREENS.map((item) => (
                    <Button
                      key={item.id}
                      size="xs"
                      variant={previewTab === item.id ? 'secondary' : 'ghost'}
                      onClick={() => setPreviewTab(item.id)}
                    >
                      {item.label}
                    </Button>
                  ))}
                </div>
                <span className="text-[11px] text-muted-foreground">实机界面</span>
              </div>
              <div className="bg-inset p-2.5">
                <Button
                  variant="ghost"
                  className="group relative block h-auto w-full overflow-hidden rounded-md border border-border bg-card p-0 hover:bg-card"
                  onClick={() =>
                    setLightboxIndex(PREVIEW_SCREENS.findIndex((s) => s.id === activePreview.id))
                  }
                  aria-label={`放大查看：${activePreview.label}`}
                >
                  <img
                    src={activePreview.src}
                    alt={activePreview.label}
                    className="w-full object-cover aspect-[16/10]"
                    loading="lazy"
                  />
                  <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md border border-border bg-background/90 px-2 py-1 text-[11px] font-medium text-foreground opacity-0 shadow-xs backdrop-blur-sm transition-opacity duration-150 group-hover:opacity-100">
                    <Maximize2 className="size-3" />
                    查看大图
                  </span>
                </Button>
              </div>
              <div className="border-t border-border px-3.5 py-2 text-[11px] text-muted-foreground">
                {activePreview.caption}
              </div>
            </Card>
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-foreground">全平台安装包</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                安装包由国内节点定时从 GitHub Release 同步校验，提供高速直连下载并保留 GitHub
                原链对照。
              </p>
            </div>
            {manifest ? (
              <div className="flex items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
                <span>当前版本 {manifest.tag}</span>
                {syncedRelative ? <span>· 镜像同步于 {syncedRelative}</span> : null}
              </div>
            ) : null}
          </div>

          <Card>
            <CardHeader className="pb-3">
              <Tabs
                value={activePlatform}
                onValueChange={(val) => {
                  if (val === 'windows' || val === 'macos' || val === 'linux') {
                    setActivePlatform(val)
                  }
                }}
              >
                <TabsList>
                  {PLATFORM_ORDER.map((platform) => {
                    const Icon = getPlatformIcon(platform)
                    return (
                      <TabsTrigger
                        key={platform}
                        value={platform}
                      >
                        <Icon className="size-3.5" />
                        <span>{getPlatformLabel(platform)}</span>
                        {detectedEnv.platform === platform ? (
                          <Badge
                            variant="secondary"
                            size="xs"
                          >
                            当前系统
                          </Badge>
                        ) : null}
                      </TabsTrigger>
                    )
                  })}
                </TabsList>

                {PLATFORM_ORDER.map((platform) => {
                  const list = assetsByPlatform[platform]
                  return (
                    <TabsContent
                      key={platform}
                      value={platform}
                      className="mt-4 space-y-2.5"
                    >
                      {releaseQuery.isPending ? (
                        <div className="space-y-2">
                          <Skeleton className="h-14 w-full rounded-md" />
                          <Skeleton className="h-14 w-full rounded-md" />
                        </div>
                      ) : list.length === 0 ? (
                        <div className="rounded-md border border-dashed border-border p-6 text-center text-xs text-muted-foreground space-y-2">
                          <p>暂无该平台的同步安装包，请前往 GitHub Releases 查看。</p>
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() =>
                              window.open(
                                CLIENT_GITHUB_RELEASES_URL,
                                '_blank',
                                'noopener,noreferrer',
                              )
                            }
                          >
                            <ExternalLink className="size-3" />
                            <span>打开 GitHub Releases</span>
                          </Button>
                        </div>
                      ) : (
                        <div className="divide-y divide-border rounded-md border border-border">
                          {list.map((asset) => (
                            <div
                              key={asset.name}
                              className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-semibold text-foreground">
                                    {getInstallerLabel(asset)}
                                  </span>
                                  {asset.recommended ? (
                                    <Badge
                                      variant="secondary"
                                      size="xs"
                                    >
                                      推荐
                                    </Badge>
                                  ) : null}
                                  <Badge
                                    variant="outline"
                                    size="xs"
                                  >
                                    {getArchLabel(asset.arch)}
                                  </Badge>
                                </div>

                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                                  <span className="font-mono truncate max-w-full">
                                    {asset.name}
                                  </span>
                                  <span className="tabular-nums">{formatFileSize(asset.size)}</span>
                                  <SimpleTooltip content={`点击复制完整 SHA-256：${asset.sha256}`}>
                                    <Button
                                      variant="ghost"
                                      size="xs"
                                      className="h-auto px-1 py-0 font-mono text-[11px] text-muted-foreground hover:text-foreground"
                                      onClick={() => void copySha256(asset.sha256)}
                                    >
                                      <Copy className="size-3" />
                                      <span>SHA256: {asset.sha256.slice(0, 12)}...</span>
                                    </Button>
                                  </SimpleTooltip>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <Button
                                  variant={asset.recommended ? 'brand' : 'outline'}
                                  onClick={() =>
                                    window.open(asset.url, '_blank', 'noopener,noreferrer')
                                  }
                                >
                                  <Download className="size-3.5" />
                                  <span>国内直连下载</span>
                                </Button>

                                <SimpleTooltip content="GitHub 原链下载">
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label="通过 GitHub 原链下载"
                                    onClick={() =>
                                      window.open(asset.githubUrl, '_blank', 'noopener,noreferrer')
                                    }
                                  >
                                    <ExternalLink className="size-3.5" />
                                  </Button>
                                </SimpleTooltip>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </TabsContent>
                  )
                })}
              </Tabs>
            </CardHeader>

            {manifest ? (
              <CardContent className="pt-0 space-y-3">
                {manifest.notes ? (
                  <div className="rounded-md bg-muted/50 border border-border p-3 text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed">
                    {manifest.notes}
                  </div>
                ) : null}

                <Separator />

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>客户端内置自动更新（基于 Tauri Updater）</span>
                    {publishedInfo ? <span>· 发布于 {publishedInfo.full}</span> : null}
                  </div>
                  <div className="flex items-center gap-3">
                    <a
                      href={manifest.releaseUrl || CLIENT_GITHUB_RELEASES_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 hover:text-foreground transition-colors no-underline text-muted-foreground"
                    >
                      <span>GitHub Release</span>
                      <ExternalLink className="size-3" />
                    </a>
                    <a
                      href={CLIENT_WEB_LOGIC_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 hover:text-foreground transition-colors no-underline text-muted-foreground"
                    >
                      <span>前端逻辑源码</span>
                      <ExternalLink className="size-3" />
                    </a>
                  </div>
                </div>
              </CardContent>
            ) : null}
          </Card>
        </section>

        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              为什么推荐搭配桌面客户端使用
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              网页端覆盖日常配置与 OBS 挂件，桌面端负责稳定的事件采集、推流与本地软件控制。
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((item) => {
              const Icon = item.icon
              return (
                <Card key={item.title}>
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-xs font-semibold">
                      <span className="flex-center size-7 rounded-md bg-brand-soft text-brand shrink-0">
                        <Icon className="size-4" />
                      </span>
                      <span>{item.title}</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardDescription className="text-xs leading-relaxed">
                      {item.desc}
                    </CardDescription>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </section>

        <Card>
          <CardContent className="p-4 sm:p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-foreground">首次安装上手顺序</div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                1. 安装并启动客户端登录 VTsuru 账号 → 2. 在「账号与凭据」绑定 B 站 Cookie → 3. 开启
                EventFetcher 采集或桌面透明浮窗。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                variant="outline"
                onClick={() =>
                  void navigate({
                    to: '/docs/$',
                    params: { _splat: 'getting-started/client-guide' },
                  })
                }
              >
                <BookOpen className="size-3.5" />
                <span>客户端指南</span>
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  void navigate({ to: '/docs/$', params: { _splat: 'client/auto-action' } })
                }
              >
                <Zap className="size-3.5" />
                <span>自动操作文档</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>

      <ImageLightbox
        images={lightboxImages}
        index={lightboxIndex}
        onOpenChange={setLightboxIndex}
      />
    </div>
  )
}
