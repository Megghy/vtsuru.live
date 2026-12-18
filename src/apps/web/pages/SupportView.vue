<script setup lang="ts">
import {
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Copy,
  ExternalLink,
  Home,
  Layers,
  LayoutGrid,
  LifeBuoy,
  Mail,
  MessageCircle,
  MessageSquareText,
  Radio,
  ShieldAlert,
  Smile,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-vue-next'
import { onBeforeUnmount, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import { isLoggedIn } from '@/api/account'
import { WORKSPACE_LABELS, useManageWorkspace } from '@/apps/manage/composables/useManageWorkspace'
import vtb from '@/assets/svgs/ic_vtuber.svg'
import ThemeToggleButton from '@/shared/components/ThemeToggleButton.vue'
import { COMMUNITY_INFO } from '@/shared/config/community'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Separator } from '@/shared/ui/separator'
import { copyToClipboard } from '@/shared/utils'

const router = useRouter()
const { lastWorkspace, enterLastWorkspace } = useManageWorkspace()

const copiedKey = ref<'qq' | 'email' | 'template' | null>(null)
let copiedTimer: ReturnType<typeof setTimeout> | undefined

function markCopied(key: 'qq' | 'email' | 'template') {
  copiedKey.value = key
  if (copiedTimer) clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => {
    copiedKey.value = null
  }, 1600)
}

async function copyText(key: 'qq' | 'email' | 'template', value: string, successText: string) {
  const ok = await copyToClipboard(value, successText)
  if (ok) markCopied(key)
}

onBeforeUnmount(() => {
  if (copiedTimer) clearTimeout(copiedTimer)
})

const QUESTION_TEMPLATE = `【B 站主页 / 房间号】：
【遇到的问题 / 期望效果】：
【当前使用的软件 / 环境】：如 OBS、VTsuru 桌面客户端、VTube Studio 等
【已尝试的步骤或报错说明】：（发截图前请打码隐藏推流码、身份码与 Cookie）`

const freeSupportItems = [
  {
    icon: Radio,
    title: 'OBS 与推流基础配置',
    desc: '场景与浏览器源接入、声音分轨（让观众只听游戏和伴奏、不录进连麦语音）、编码参数与掉帧卡顿排查。',
  },
  {
    icon: Layers,
    title: 'VTsuru 与互动工具联动',
    desc: '身份码绑定、OBS 挂件、歌单/日程/提问箱、点播排队、桌面客户端及常见弹幕工具的上手与排障。',
  },
  {
    icon: LayoutGrid,
    title: '个人主页与轻度样式调整',
    desc: 'VTsuru 个人主页版面与模板搭配建议；已有主页或弹幕机 HTML/CSS 样式的轻量微调与报错定位。',
  },
  {
    icon: Smile,
    title: '皮套与面捕软件接入 OBS',
    desc: 'VTube Studio 等软件通过透明背景或 Spout2 输出到 OBS 时的显示与连接排查（不含模型绑定与参数调校）。',
  },
] as const

const advisoryItems = [
  '自动化规则与小脚本（如客户端 AutoAction 规则示例）：可提供配置思路或参考示例，不包办完整定制。',
  '麦克风、声卡、推流电脑配置：可按预算给参考方向，不负责采购兜底。',
] as const

const outOfScopeItems = [
  'Live2D 建模、绑骨、画皮、UI/封面设计与视频剪辑，以及运营起号策划。',
  '系统重装、硬件故障维修、破解或盗版软件安装，及绕过平台限制的违规脚本。',
  '开播期间全程驻场中控，或面向商业公会 / MCN 的常规免费代运维。',
] as const

const prepChecklist = [
  'B 站主页链接或直播间号，便于确认当前直播环境。',
  '具体遇到的问题，或想达成的画面 / 互动效果。',
  '报错提示、截图或当前软件版本与配置；直接留言说明即可，不用先问“在吗”，看到后会直接回复。',
] as const
</script>

<template>
  <div class="min-h-screen bg-background text-foreground flex flex-col">
    <header class="sticky top-0 z-40 h-13 border-b border-border bg-background/88 backdrop-blur-md">
      <div class="mx-auto flex h-full w-full max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
        <RouterLink
          :to="{ name: 'index' }"
          class="inline-flex items-center gap-2 rounded-md px-1 py-0.5 hover:opacity-90 shrink-0"
        >
          <span class="flex size-7 shrink-0 items-center justify-center rounded-md bg-brand-soft ring-1 ring-brand/25">
            <vtb class="size-4" />
          </span>
          <span class="text-sm font-bold tracking-tight text-foreground whitespace-nowrap">VTSURU</span>
          <span class="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-sm bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            <LifeBuoy class="size-3 shrink-0 text-brand" />
            <span>技术支持</span>
          </span>
        </RouterLink>

        <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <Button
            variant="ghost"
            size="xs"
            class="hidden sm:inline-flex gap-1 text-muted-foreground hover:text-foreground"
            @click="router.push({ name: 'docs-index' })"
          >
            <BookOpen class="size-3.5" />
            <span>文档</span>
          </Button>
          <Button
            variant="ghost"
            size="xs"
            class="hidden sm:inline-flex gap-1 text-muted-foreground hover:text-foreground"
            @click="router.push({ name: 'index' })"
          >
            <Home class="size-3.5" />
            <span>首页</span>
          </Button>
          <ThemeToggleButton variant="ghost" />
          <Button
            size="xs"
            class="gap-1"
            @click="isLoggedIn ? enterLastWorkspace() : router.push({ name: 'login' })"
          >
            <span>{{ isLoggedIn ? WORKSPACE_LABELS[lastWorkspace] : '登录' }}</span>
            <ArrowUpRight class="size-3.5" />
          </Button>
        </div>
      </div>
    </header>

    <main class="flex-1 w-full bg-muted/25">
      <div class="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-10 space-y-6">
        <!-- 顶部概览 -->
        <section
          v-reveal="'section'"
          class="rounded-xl border border-border bg-card p-6 sm:p-8 space-y-4"
        >
          <div class="flex flex-wrap items-center gap-2">
            <Badge
              variant="secondary"
              size="xs"
              class="gap-1.5 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20"
            >
              <span class="size-1.5 rounded-full bg-emerald-500" />
              <span>免费提供 · 业余时间响应</span>
            </Badge>
            <Badge
              variant="outline"
              size="xs"
              class="text-muted-foreground"
            >
              面向无专职技术团队的个人势 / 独立虚拟主播
            </Badge>
          </div>

          <div class="space-y-2">
            <h1 class="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              面向小 V 的免费技术支持
            </h1>
            <p class="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              面向没有专职技术或运营团队的个人势与独立虚拟主播。如果你在配置 OBS、搭建个人主页、使用 VTsuru 或联动直播工具时遇到困难，可以直接联系我；常见操作也可先查阅<RouterLink
                :to="{ name: 'docs-index' }"
                class="mx-0.5 font-medium text-foreground underline underline-offset-4 decoration-border hover:text-brand hover:decoration-brand transition-colors"
              >使用文档</RouterLink>。常规协助完全免费，不附带推广或互推条件。
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-muted-foreground">
            <span class="inline-flex items-center gap-1.5">
              <CheckCircle2 class="size-3.5 text-emerald-500 shrink-0" />
              默认文字与截图协助，必要时协商语音或远程
            </span>
            <span class="inline-flex items-center gap-1.5">
              <CheckCircle2 class="size-3.5 text-emerald-500 shrink-0" />
              由个人业余时间回复，看到后会尽快处理，暂无法保证实时在线
            </span>
          </div>
        </section>

        <!-- 免费协助范围 -->
        <section
          v-reveal="'section'"
          class="space-y-3"
        >
          <div class="flex items-center gap-2">
            <span class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">免费协助范围</span>
            <Separator class="flex-1" />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Card
              v-for="item in freeSupportItems"
              :key="item.title"
              v-reveal="'card'"
              class="border-border/85"
            >
              <CardContent class="p-4 flex items-start gap-3">
                <span class="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand/12 text-brand ring-1 ring-brand/20">
                  <component
                    :is="item.icon"
                    class="size-4"
                  />
                </span>
                <div class="min-w-0 space-y-1">
                  <h2 class="text-sm font-semibold text-foreground">{{ item.title }}</h2>
                  <p class="text-xs leading-relaxed text-muted-foreground">{{ item.desc }}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          <div class="rounded-lg border border-border/75 bg-card/80 p-4 space-y-2">
            <div class="text-xs font-semibold text-foreground">仅提供参考建议（不包办）</div>
            <ul class="space-y-2 text-xs text-muted-foreground leading-relaxed">
              <li
                v-for="tip in advisoryItems"
                :key="tip"
                class="flex items-start gap-2"
              >
                <span class="mt-1.5 size-1 rounded-full bg-muted-foreground/60 shrink-0" />
                <span>{{ tip }}</span>
              </li>
            </ul>
          </div>
        </section>

        <!-- 边界与大型需求 -->
        <section
          v-reveal="'section'"
          class="grid grid-cols-1 md:grid-cols-2 gap-3"
        >
          <Card class="border-border/85">
            <CardHeader class="p-4 pb-2.5">
              <CardTitle class="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <XCircle class="size-4 text-muted-foreground shrink-0" />
                <span>不在协助范围内</span>
              </CardTitle>
            </CardHeader>
            <CardContent class="p-4 pt-0">
              <ul class="space-y-2 text-xs text-muted-foreground leading-relaxed">
                <li
                  v-for="item in outOfScopeItems"
                  :key="item"
                  class="flex items-start gap-2"
                >
                  <span class="mt-1.5 size-1 rounded-full bg-muted-foreground/60 shrink-0" />
                  <span>{{ item }}</span>
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card class="border-brand/25 bg-brand/[0.03]">
            <CardHeader class="p-4 pb-2.5">
              <CardTitle class="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Sparkles class="size-4 text-brand shrink-0" />
                <span>大型功能与定制需求</span>
              </CardTitle>
            </CardHeader>
            <CardContent class="p-4 pt-0 space-y-2.5 text-xs leading-relaxed text-muted-foreground">
              <p>
                如果有复杂的专属互动功能、定制页面/插件，或需要较多工时的企划开发，超出常规免费答疑范围，但<span class="text-foreground font-medium">可以直接联系详细说明需求</span>。
              </p>
              <p>
                我会按实际工作量与你沟通可行性及合作方式；如果属于多数主播都用得上的通用功能，也有机会直接纳入 VTsuru 后续免费更新。
              </p>
            </CardContent>
          </Card>
        </section>

        <!-- 联系前准备 -->
        <section
          v-reveal="'section'"
          class="space-y-3"
        >
          <div class="flex items-center gap-2">
            <span class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">联系方式</span>
            <Separator class="flex-1" />
          </div>

          <Card class="border-border/85">
            <CardContent class="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div class="min-w-0 space-y-1.5">
                <div class="text-xs font-semibold text-foreground">联系时建议一并附上</div>
                <ul class="space-y-1 text-xs text-muted-foreground leading-relaxed">
                  <li
                    v-for="(item, idx) in prepChecklist"
                    :key="item"
                    class="flex items-start gap-2"
                  >
                    <span class="font-mono text-[11px] text-brand tabular-nums">{{ idx + 1 }}.</span>
                    <span>{{ item }}</span>
                  </li>
                </ul>
              </div>

              <Button
                variant="outline"
                size="xs"
                class="gap-1.5 shrink-0 self-start sm:self-center"
                @click="copyText('template', QUESTION_TEMPLATE, '已复制提问模板')"
              >
                <Check
                  v-if="copiedKey === 'template'"
                  class="size-3.5 text-emerald-500"
                />
                <ClipboardCopy
                  v-else
                  class="size-3.5"
                />
                <span>{{ copiedKey === 'template' ? '已复制模板' : '复制提问模板' }}</span>
              </Button>
            </CardContent>
            <div class="flex items-center gap-2 border-t border-border/60 bg-amber-500/[0.05] px-4 py-2.5 text-xs text-muted-foreground">
              <ShieldAlert class="size-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>发送截图或配置前请打码隐藏 B 站推流码、身份码、Cookie 与 Token 等敏感信息，切勿发在公开群内。</span>
            </div>
          </Card>

          <!-- 三种联系渠道 -->
          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <!-- QQ 交流群 -->
            <Card
              v-reveal="'card'"
              class="border-border/85 flex flex-col justify-between"
            >
              <CardContent class="p-4 flex flex-col justify-between gap-4 h-full">
                <div class="space-y-2">
                  <div class="flex items-center gap-2">
                    <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand/12 text-brand">
                      <Users class="size-4" />
                    </span>
                    <div class="min-w-0">
                      <div class="text-sm font-semibold text-foreground">QQ 交流群</div>
                      <div class="text-xs font-mono tabular-nums text-brand">{{ COMMUNITY_INFO.qqGroupNumber }}</div>
                    </div>
                  </div>
                  <p class="text-xs leading-relaxed text-muted-foreground">
                    适合日常配置答疑、发报错截图，群里也能更快得到响应。
                  </p>
                </div>

                <div class="flex items-center gap-2">
                  <Button
                    as="a"
                    size="xs"
                    class="flex-1 gap-1"
                    :href="COMMUNITY_INFO.qqGroupJoinUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span>加入交流群</span>
                    <ExternalLink class="size-3" />
                  </Button>
                  <Button
                    variant="outline"
                    size="xs"
                    class="gap-1"
                    @click="copyText('qq', COMMUNITY_INFO.qqGroupNumber, `已复制 QQ 群号 ${COMMUNITY_INFO.qqGroupNumber}`)"
                  >
                    <Check
                      v-if="copiedKey === 'qq'"
                      class="size-3 text-emerald-500"
                    />
                    <Copy
                      v-else
                      class="size-3"
                    />
                    <span>{{ copiedKey === 'qq' ? '已复制' : '复制' }}</span>
                  </Button>
                </div>
              </CardContent>
            </Card>

            <!-- B 站私信 -->
            <Card
              v-reveal="'card'"
              class="border-border/85 flex flex-col justify-between"
            >
              <CardContent class="p-4 flex flex-col justify-between gap-4 h-full">
                <div class="space-y-2">
                  <div class="flex items-center gap-2">
                    <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-pink-500/12 text-pink-500">
                      <MessageCircle class="size-4" />
                    </span>
                    <div class="min-w-0">
                      <div class="text-sm font-semibold text-foreground">B 站私信</div>
                      <div class="text-xs font-mono tabular-nums text-muted-foreground">
                        {{ COMMUNITY_INFO.authorName }} · UID {{ COMMUNITY_INFO.authorBiliUid }}
                      </div>
                    </div>
                  </div>
                  <p class="text-xs leading-relaxed text-muted-foreground">
                    不方便在群里公开的问题，或需要沟通大型功能与定制需求时可直接私信。
                  </p>
                </div>

                <div class="flex items-center gap-2">
                  <Button
                    as="a"
                    size="xs"
                    class="flex-1 gap-1"
                    :href="COMMUNITY_INFO.authorBiliMessageUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span>发送私信</span>
                    <ExternalLink class="size-3" />
                  </Button>
                  <Button
                    as="a"
                    variant="outline"
                    size="xs"
                    class="gap-1"
                    :href="COMMUNITY_INFO.authorBiliSpaceUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span>主页</span>
                    <ExternalLink class="size-3" />
                  </Button>
                </div>
              </CardContent>
            </Card>

            <!-- 电子邮箱 -->
            <Card
              v-reveal="'card'"
              class="border-border/85 flex flex-col justify-between"
            >
              <CardContent class="p-4 flex flex-col justify-between gap-4 h-full">
                <div class="space-y-2">
                  <div class="flex items-center gap-2">
                    <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/12 text-amber-600 dark:text-amber-400">
                      <Mail class="size-4" />
                    </span>
                    <div class="min-w-0">
                      <div class="text-sm font-semibold text-foreground">电子邮箱</div>
                      <div class="text-xs font-mono text-muted-foreground truncate">
                        {{ COMMUNITY_INFO.contactEmail }}
                      </div>
                    </div>
                  </div>
                  <p class="text-xs leading-relaxed text-muted-foreground">
                    适合附带详细需求说明、日志文件、配置文件或多张截图。
                  </p>
                </div>

                <div class="flex items-center gap-2">
                  <Button
                    as="a"
                    size="xs"
                    class="flex-1 gap-1"
                    :href="`mailto:${COMMUNITY_INFO.contactEmail}`"
                  >
                    <span>发送邮件</span>
                    <ExternalLink class="size-3" />
                  </Button>
                  <Button
                    variant="outline"
                    size="xs"
                    class="gap-1"
                    @click="copyText('email', COMMUNITY_INFO.contactEmail, `已复制邮箱 ${COMMUNITY_INFO.contactEmail}`)"
                  >
                    <Check
                      v-if="copiedKey === 'email'"
                      class="size-3 text-emerald-500"
                    />
                    <Copy
                      v-else
                      class="size-3"
                    />
                    <span>{{ copiedKey === 'email' ? '已复制' : '复制' }}</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          <!-- 站点 Bug 分流提示 -->
          <div class="flex flex-col gap-2 rounded-lg border border-border/75 bg-card/70 px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-center gap-2">
              <MessageSquareText class="size-3.5 text-brand shrink-0" />
              <span>如仅涉及 VTsuru 站点自身的 Bug 反馈或功能建议，推荐直接提交工单，便于归档与进度跟踪。</span>
            </div>
            <Button
              variant="outline"
              size="xs"
              class="gap-1 shrink-0 self-start sm:self-center"
              @click="router.push({ name: isLoggedIn ? 'manage-feedback' : 'feedback' })"
            >
              <span>前往工单与反馈</span>
              <ArrowUpRight class="size-3" />
            </Button>
          </div>
        </section>
      </div>
    </main>
  </div>
</template>
