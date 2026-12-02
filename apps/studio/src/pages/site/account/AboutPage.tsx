import { useNavigate } from '@tanstack/react-router'
import { getDefaultApiEndpoints } from '@vtsuru/api'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  ImageLightbox,
  ScrollArea,
  Separator,
  type LightboxImageItem,
} from '@vtsuru/ui'
import {
  BookOpen,
  Code2,
  ExternalLink,
  GitBranch,
  Heart,
  Mail,
  MessageSquare,
  Server,
  Users,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { PublicSiteHeader } from '../../../layout/PublicSiteHeader'
import { PROJECT_TIMELINE, UPDATE_NOTES, type UpdateNoteType } from './updateNotes'

const NOTE_BADGE_MAP: Record<
  UpdateNoteType,
  { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }
> = {
  new: { label: '功能添加', variant: 'default' },
  optimize: { label: '功能优化', variant: 'outline' },
  fix: { label: '错误修复', variant: 'secondary' },
  other: { label: '其他', variant: 'destructive' },
}

export function AboutPage() {
  const navigate = useNavigate()
  const [lightboxImage, setLightboxImage] = useState<LightboxImageItem | null>(null)

  const apiDocsUrl = useMemo(
    () => new URL('swagger/index.html', getDefaultApiEndpoints().origin).toString(),
    [],
  )

  return (
    <div className="min-h-screen flex flex-col bg-muted/30 text-foreground">
      <PublicSiteHeader />

      <main className="flex-1 py-8 sm:py-10 px-4 flex flex-col items-center">
        <div className="w-full max-w-2xl flex flex-col gap-6">
          <Card className="w-full">
            <CardHeader className="pb-3 border-b border-border/60">
              <div className="flex-between gap-2">
                <CardTitle className="text-xl font-bold">关于 VTsuru</CardTitle>
                <Badge variant="brand">React v2</Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                面向虚拟主播与内容创作者的直播互动、公开主页与 OBS 浏览器源工具集。
              </p>
            </CardHeader>

            <CardContent className="pt-5 space-y-6 text-sm text-foreground">
              <div className="space-y-2.5">
                <p className="text-xs sm:text-sm leading-relaxed text-foreground">
                  一个兴趣使然的站点，覆盖主播公开主页（歌单、日程、棉花糖、视频征集）、OBS
                  透明挂件与自由场景编辑、直播间实时互动与跨频道积分管理。
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="size-3.5 text-brand" />
                    <span>QQ 群：</span>
                    <a
                      href="http://qm.qq.com/cgi-bin/qm/qr?_wv=1027&k=uJNTU6LQ7xANoxP1IyZxS1xYkOKVOF7G&authKey=nl3Bv4UascE4tJ98UDTihEZSvivzuaQGfMViy1BqUe5lYgrz6hi0huK6dyAYq1hi&noverify=0&group_code=873260337"
                      target="_blank"
                      rel="noreferrer"
                      className="text-brand hover:underline font-mono no-underline"
                    >
                      873260337
                    </a>
                  </span>

                  <Separator
                    orientation="vertical"
                    className="h-3"
                  />

                  <Button
                    variant="link"
                    size="xs"
                    className="h-auto p-0"
                    onClick={() => void navigate({ to: '/feedback' })}
                  >
                    <MessageSquare className="size-3" />
                    <span>工单与反馈页面</span>
                  </Button>

                  <Separator
                    orientation="vertical"
                    className="h-3"
                  />

                  <a
                    href="mailto:admin@vtsuru.live"
                    className="inline-flex items-center gap-1 text-brand hover:underline font-mono no-underline"
                  >
                    <Mail className="size-3" />
                    <span>admin@vtsuru.live</span>
                  </a>
                </div>
              </div>

              <Separator />

              <div className="flex flex-col items-center gap-2 py-1">
                <div className="flex items-center gap-1.5 text-xs sm:text-sm text-muted-foreground">
                  <span>MADE WITH</span>
                  <Heart className="size-4 text-destructive fill-destructive/20" />
                  <span>BY</span>
                  <a
                    href="https://space.bilibili.com/10021741"
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold text-foreground hover:text-brand transition-colors no-underline"
                  >
                    Megghy
                  </a>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-4 text-xs mt-1">
                  <a
                    href="https://github.com/Megghy/vtsuru.live"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors no-underline"
                  >
                    <GitBranch className="size-3.5" />
                    <span>源代码仓库</span>
                  </a>
                  <a
                    href={apiDocsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors no-underline"
                  >
                    <BookOpen className="size-3.5" />
                    <span>接口文档</span>
                  </a>
                  <a
                    href="https://stats.uptimerobot.com/vGKZv8uhVC"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors no-underline"
                  >
                    <Server className="size-3.5" />
                    <span>服务状态</span>
                  </a>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    技术栈
                  </span>
                  <Separator className="flex-1" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="flex items-center gap-2 p-2.5 rounded-md bg-muted/40 border border-border/50">
                    <Code2 className="size-4 shrink-0 text-emerald-500" />
                    <span className="font-medium shrink-0">前端:</span>
                    <div className="flex gap-1.5 flex-wrap">
                      <Badge variant="secondary">React 19</Badge>
                      <Badge variant="secondary">TypeScript</Badge>
                      <Badge variant="secondary">Tailwind v4</Badge>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2.5 rounded-md bg-muted/40 border border-border/50">
                    <Server className="size-4 shrink-0 text-blue-500" />
                    <span className="font-medium shrink-0">后端:</span>
                    <div className="flex gap-1.5 flex-wrap">
                      <Badge variant="secondary">C# .NET 10</Badge>
                      <Badge variant="secondary">PostgreSQL</Badge>
                      <Badge variant="secondary">Garnet</Badge>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    赞助支持
                  </span>
                  <Separator className="flex-1" />
                </div>
                <iframe
                  title="爱发电赞助"
                  src="https://afdian.com/leaflet?slug=vtsuru"
                  width="100%"
                  height="200"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  sandbox="allow-scripts allow-popups"
                  className="rounded-lg border border-border w-full bg-background"
                />
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    更新日志
                  </span>
                  <Separator className="flex-1" />
                </div>
                <ScrollArea className="max-h-[420px] pr-3">
                  <div className="flex flex-col gap-5">
                    {UPDATE_NOTES.map((ver) => (
                      <div
                        key={ver.ver}
                        className="space-y-2.5"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-semibold font-mono text-foreground">
                            {ver.date}
                          </span>
                          <Separator className="flex-1" />
                        </div>
                        <div className="space-y-3">
                          {ver.items.map((note) => {
                            const badgeMeta = NOTE_BADGE_MAP[note.type]
                            return (
                              <div
                                key={`${ver.ver}-${note.title ?? note.lines[0] ?? note.type}`}
                                className="grid grid-cols-1 sm:grid-cols-[84px_1fr] gap-2 text-xs"
                              >
                                <div>
                                  <Badge
                                    variant={badgeMeta.variant}
                                    size="xs"
                                  >
                                    {badgeMeta.label}
                                  </Badge>
                                </div>
                                <div className="space-y-1.5 text-muted-foreground leading-relaxed min-w-0">
                                  {note.title ? (
                                    <div className="font-semibold text-foreground">
                                      {note.title}
                                    </div>
                                  ) : null}
                                  {note.lines.map((line) => (
                                    <p
                                      key={line}
                                      className="m-0"
                                    >
                                      {line}
                                    </p>
                                  ))}
                                  {note.images?.length ? (
                                    <div className="flex flex-wrap gap-2 pt-1">
                                      {note.images.map((img) => (
                                        <Button
                                          key={img.src}
                                          variant="ghost"
                                          className="h-auto p-0 overflow-hidden rounded-md border border-border max-w-[280px]"
                                          onClick={() =>
                                            setLightboxImage({
                                              src: img.src,
                                              alt: img.alt,
                                            })
                                          }
                                        >
                                          <img
                                            src={img.src}
                                            alt={img.alt}
                                            loading="lazy"
                                            className="w-full h-auto object-contain"
                                          />
                                        </Button>
                                      ))}
                                    </div>
                                  ) : null}
                                  {note.links?.length ? (
                                    <div className="flex flex-wrap gap-2 pt-1">
                                      {note.links.map((link) => (
                                        <Button
                                          key={link.href}
                                          variant="outline"
                                          size="xs"
                                          onClick={() =>
                                            window.open(link.href, '_blank', 'noopener,noreferrer')
                                          }
                                        >
                                          <span>{link.label}</span>
                                          <ExternalLink className="size-3" />
                                        </Button>
                                      ))}
                                    </div>
                                  ) : null}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </div>

              <div className="space-y-3 pt-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    项目历程
                  </span>
                  <Separator className="flex-1" />
                </div>
                <div className="relative pl-5 border-l border-border/80 space-y-4 py-1">
                  {PROJECT_TIMELINE.map((item) => (
                    <div
                      key={`${item.time}-${item.content}`}
                      className="relative text-xs"
                    >
                      <span
                        className={`absolute -left-[25px] top-1 size-2 rounded-full border-2 border-background ring-1 ${
                          item.type === 'success'
                            ? 'bg-emerald-500 ring-emerald-500/30'
                            : item.type === 'warning'
                              ? 'bg-amber-500 ring-amber-500/30'
                              : 'bg-blue-500 ring-blue-500/30'
                        }`}
                      />
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium text-foreground">{item.title}</span>
                        <span className="text-[11px] font-mono text-muted-foreground">
                          {item.time}
                        </span>
                      </div>
                      <p className="text-muted-foreground mt-0.5 leading-relaxed">{item.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>

            <CardFooter className="pt-4 border-t border-border/60 flex justify-center">
              <Button
                variant="brand"
                size="lg"
                onClick={() => void navigate({ to: '/manage' })}
              >
                进入工作台
              </Button>
            </CardFooter>
          </Card>
        </div>
      </main>

      <ImageLightbox
        images={lightboxImage ? [lightboxImage] : []}
        index={lightboxImage ? 0 : null}
        onOpenChange={(next) => {
          if (next === null) setLightboxImage(null)
        }}
      />
    </div>
  )
}
