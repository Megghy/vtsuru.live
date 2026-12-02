import type { LiveLotteryUserInfo } from '@vtsuru/api/generated'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Alert,
  AlertDescription,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CopyButton,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  NumberField,
  OverlaySurface,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@vtsuru/ui'
import { ExternalLink, Gift, Sparkles, Trophy, Users } from 'lucide-react'
import { useState } from 'react'

import {
  buildLiveLotteryObsUrl,
  formatLotteryTime,
  getAvatarUrl,
  getLiveLotteryUserKey,
  type LiveLotteryHistoryItem,
  type LotteryObsMode,
  type LotteryObsStyle,
  type ManualUserFormModel,
} from './types'

export function LotteryAddUserModal({
  open,
  onOpenChange,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (payload: ManualUserFormModel) => void
}) {
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState('')
  const [medalLevel, setMedalLevel] = useState(0)
  const [medalName, setMedalName] = useState('')
  const [guardLevel, setGuardLevel] = useState(0)

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setName('')
      setAvatar('')
      setMedalLevel(0)
      setMedalName('')
      setGuardLevel(0)
    }
    onOpenChange(next)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>手动添加用户</DialogTitle>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <FormField
            label="用户名"
            required
          >
            <Input
              value={name}
              placeholder="请输入用户名"
              onChange={(e) => setName(e.target.value)}
            />
          </FormField>

          <FormField
            label="头像链接"
            description="可选，留空则使用内置默认头像"
          >
            <Input
              value={avatar}
              placeholder="https://..."
              onChange={(e) => setAvatar(e.target.value)}
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="粉丝牌等级">
              <NumberField
                value={medalLevel}
                min={0}
                max={50}
                onValueChange={(v) => setMedalLevel(Math.max(0, v ?? 0))}
              />
            </FormField>
            <FormField label="粉丝牌名称">
              <Input
                value={medalName}
                placeholder="粉丝牌名称"
                onChange={(e) => setMedalName(e.target.value)}
              />
            </FormField>
          </div>

          <FormField label="舰长等级">
            <Select
              value={String(guardLevel)}
              onValueChange={(v) => {
                if (v !== null) setGuardLevel(Number(v))
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">普通观众 (0)</SelectItem>
                <SelectItem value="3">舰长 (3)</SelectItem>
                <SelectItem value="2">提督 (2)</SelectItem>
                <SelectItem value="1">总督 (1)</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            disabled={!name.trim()}
            onClick={() => {
              onSubmit({
                name: name.trim(),
                avatar: avatar.trim(),
                fans_medal_level: medalLevel,
                fans_medal_name: medalName.trim(),
                guard_level: guardLevel,
              })
            }}
          >
            添加用户
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function LotteryHistoryModal({
  open,
  onOpenChange,
  history,
  onRemove,
  onClear,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  history: LiveLotteryHistoryItem[]
  onRemove: (time: number) => void
  onClear: () => void
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-2xl max-h-[88vh] flex flex-col">
        <DialogHeader className="flex-row items-center justify-between space-y-0 pb-2 border-b pr-8">
          <DialogTitle>直播抽奖历史记录</DialogTitle>
          <Button
            variant="destructive"
            size="xs"
            disabled={history.length === 0}
            onClick={onClear}
          >
            清空全部
          </Button>
        </DialogHeader>

        {history.length > 0 ? (
          <ScrollArea className="max-h-[65vh] pr-3">
            <div className="space-y-3 py-1">
              {history.map((item) => (
                <Card
                  key={item.time}
                  className="overflow-hidden"
                >
                  <CardHeader className="py-2 px-3 border-b flex-row items-center justify-between space-y-0 bg-muted/30">
                    <span className="text-xs text-muted-foreground font-mono">
                      {formatLotteryTime(item.time)}
                    </span>
                    <Button
                      variant="ghost"
                      size="xs"
                      className="text-destructive hover:bg-destructive/10"
                      onClick={() => onRemove(item.time)}
                    >
                      删除
                    </Button>
                  </CardHeader>
                  <CardContent className="p-3 flex flex-wrap gap-2">
                    {item.users.map((user) => (
                      <div
                        key={getLiveLotteryUserKey(user) || user.name}
                        className="flex items-center gap-2 rounded-full border border-border px-2.5 py-1 text-xs"
                      >
                        <Avatar className="size-5">
                          <AvatarImage src={getAvatarUrl(user.avatar)} />
                          <AvatarFallback>{user.name.slice(0, 1)}</AvatarFallback>
                        </Avatar>
                        <span className="font-medium">{user.name}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ))}
            </div>
          </ScrollArea>
        ) : (
          <div className="py-12">
            <Empty title="暂无开奖记录" />
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

const MODE_OPTIONS: Array<{ value: LotteryObsMode; label: string; desc: string }> = [
  { value: 'card', label: '标准卡片', desc: '侧边栏' },
  { value: 'banner', label: '横向长条', desc: '顶底栏' },
  { value: 'compact', label: '悬浮胶囊', desc: '小挂件' },
  { value: 'grid', label: '舞台网格', desc: '多列墙' },
]

const STYLE_OPTIONS: Array<{
  value: LotteryObsStyle
  label: string
  desc: string
  surface: 'glass' | 'transparent' | 'classic'
}> = [
  { value: 'slate', label: '现代深邃', desc: '推荐', surface: 'glass' },
  { value: 'transparent', label: '纯粹悬浮', desc: '无底框', surface: 'transparent' },
  { value: 'champagne', label: '温润香槟', desc: '微金光', surface: 'glass' },
  { value: 'classic', label: '经典暗色', desc: '兼容', surface: 'classic' },
]

export function LotteryObsModal({
  open,
  onOpenChange,
  userId,
  code,
  poolUsers,
  winnerUsers,
  keyword,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  userId?: number | null
  code?: string | null
  poolUsers: LiveLotteryUserInfo[]
  winnerUsers: LiveLotteryUserInfo[]
  keyword: string
}) {
  const [selectedMode, setSelectedMode] = useState<LotteryObsMode>('card')
  const [selectedStyle, setSelectedStyle] = useState<LotteryObsStyle>('slate')

  const url = buildLiveLotteryObsUrl({
    userId,
    code,
    style: selectedStyle,
    mode: selectedMode,
  })

  const recommended =
    selectedMode === 'banner'
      ? { width: '680px', height: '54px', text: '宽 680px，高 54px（适合贴在画面顶部或底部）' }
      : selectedMode === 'compact'
        ? {
            width: '220px',
            height: '64px',
            text: '宽 220px，高 64px（适合贴在角落作为微型小挂件）',
          }
        : selectedMode === 'grid'
          ? {
              width: '380px',
              height: '280px',
              text: '宽 380px，高 280px（适合切屏到大舞台头像墙）',
            }
          : { width: '260px', height: '420px', text: '宽 260px，高 420px（适合贴在左/右侧边栏）' }

  const activeStyleMeta = STYLE_OPTIONS.find((s) => s.value === selectedStyle) ?? STYLE_OPTIONS[0]!
  const displayUsers = winnerUsers.length > 0 ? winnerUsers : poolUsers
  const winnerKeys = new Set(winnerUsers.map((w) => getLiveLotteryUserKey(w)))

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col">
        <DialogHeader className="flex-row items-center justify-between space-y-0 pb-2 border-b pr-8">
          <DialogTitle>OBS 抽奖组件配置</DialogTitle>
          {url ? (
            <Button
              variant="outline"
              size="xs"
              onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink className="size-3.5" />
              新窗口浏览
            </Button>
          ) : null}
        </DialogHeader>

        <div className="overflow-y-auto pr-1 pt-3">
          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_310px] gap-5 items-start">
            <div className="space-y-4 min-w-0">
              <Alert>
                <AlertDescription>
                  将抽奖等待队列与中奖揭榜结果实时展示在 OBS 浏览器源中。
                </AlertDescription>
              </Alert>

              <div className="space-y-2">
                <div className="text-xs font-medium text-foreground">显示版型</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {MODE_OPTIONS.map((opt) => (
                    <Button
                      key={opt.value}
                      variant={selectedMode === opt.value ? 'brand' : 'outline'}
                      className="justify-between"
                      onClick={() => setSelectedMode(opt.value)}
                    >
                      <span>{opt.label}</span>
                      <Badge
                        variant="secondary"
                        size="xs"
                      >
                        {opt.desc}
                      </Badge>
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-foreground">视觉风格</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {STYLE_OPTIONS.map((opt) => (
                    <Button
                      key={opt.value}
                      variant={selectedStyle === opt.value ? 'brand' : 'outline'}
                      className="justify-between"
                      onClick={() => setSelectedStyle(opt.value)}
                    >
                      <span>{opt.label}</span>
                      <Badge
                        variant="secondary"
                        size="xs"
                      >
                        {opt.desc}
                      </Badge>
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-foreground">OBS 浏览器源链接</div>
                {url ? (
                  <div className="flex items-center gap-2">
                    <Input
                      value={url}
                      readOnly
                      className="font-mono flex-1"
                    />
                    <CopyButton
                      text={url}
                      label="复制"
                      toastMessage="OBS 抽奖地址已复制"
                    />
                  </div>
                ) : (
                  <Alert>
                    <AlertDescription>
                      未获取到用户信息，无法生成 OBS 链接，请先登录或绑定 B 站身份码。
                    </AlertDescription>
                  </Alert>
                )}
              </div>

              <Accordion className="border rounded-md px-3 text-xs">
                <AccordionItem
                  value="help"
                  className="border-none"
                >
                  <AccordionTrigger className="py-2 text-xs">OBS 使用说明</AccordionTrigger>
                  <AccordionContent className="text-muted-foreground text-xs pb-3 space-y-1">
                    <p>1. 在 OBS 来源中添加一个新的「浏览器」源。</p>
                    <p>2. 将上方链接复制并粘贴到「URL」栏中。</p>
                    <p>3. 当前推荐尺寸：{recommended.text}。</p>
                    <p>4. 选择版型与风格后链接自动更新，直接复制即可。</p>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </div>

            <div className="space-y-2 flex flex-col items-center">
              <div className="text-xs text-muted-foreground text-center">
                实时预览 ({recommended.width} × {recommended.height})
              </div>
              <div className="w-full h-[380px] flex-center border border-dashed border-border rounded-lg bg-zinc-900/90 p-3">
                <div
                  className={
                    selectedMode === 'banner'
                      ? 'w-full'
                      : selectedMode === 'compact'
                        ? 'w-[220px]'
                        : selectedMode === 'grid'
                          ? 'w-full h-[260px]'
                          : 'w-[260px] h-[340px]'
                  }
                >
                  <OverlaySurface
                    overlayStyle={activeStyleMeta.surface}
                    padding="none"
                    className="flex h-full w-full flex-col gap-2 px-3.5 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {winnerUsers.length > 0 ? (
                          <Trophy className="size-4 text-amber-400 shrink-0" />
                        ) : (
                          <Gift className="size-4 text-brand shrink-0" />
                        )}
                        <span className="text-xs font-bold truncate">直播间抽奖</span>
                      </div>
                      <Badge
                        variant="secondary"
                        size="xs"
                      >
                        <Users className="size-2.5" />
                        {poolUsers.length} 人
                      </Badge>
                    </div>

                    {keyword && selectedMode !== 'compact' ? (
                      <div className="text-[11px] opacity-80 truncate">
                        参与口令：<strong className="text-brand">{keyword}</strong>
                      </div>
                    ) : null}

                    {selectedMode !== 'banner' ? (
                      <div
                        className={`min-h-0 flex-1 overflow-hidden gap-1.5 ${
                          selectedMode === 'grid'
                            ? 'grid grid-cols-2 content-start'
                            : 'flex flex-col'
                        }`}
                      >
                        {displayUsers.length === 0 ? (
                          <div className="m-auto text-[11px] opacity-70">等待观众发送弹幕参与…</div>
                        ) : (
                          displayUsers.slice(0, selectedMode === 'grid' ? 8 : 6).map((u) => {
                            const key = getLiveLotteryUserKey(u) || u.name
                            const won = winnerKeys.has(key)
                            return (
                              <div
                                key={key}
                                className={`flex items-center gap-1.5 rounded border px-2 py-1 text-xs ${
                                  won
                                    ? 'border-amber-400/60 bg-amber-400/15 font-semibold'
                                    : 'border-white/10 bg-white/5'
                                }`}
                              >
                                {won ? (
                                  <Sparkles className="size-3 text-amber-400 shrink-0" />
                                ) : null}
                                <span className="truncate">{u.name}</span>
                              </div>
                            )
                          })
                        )}
                      </div>
                    ) : null}
                  </OverlaySurface>
                </div>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
