import { useNavigate } from '@tanstack/react-router'
import {
  Button,
  CopyButton,
  PageHeader,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@vtsuru/ui'
import { ExternalLink, MessageSquare, Sparkles } from 'lucide-react'

import { useAccount } from '../../auth/useAccount'
import { DynamicLotteryPanel } from './lottery/DynamicLotteryPanel'
import { LiveLotteryPanel } from './lottery/LiveLotteryPanel'
import { buildLiveLotteryObsUrl } from './lottery/types'

function LotteryConsoleShell({ activeMode }: { activeMode: 'live' | 'dynamic' }) {
  const navigate = useNavigate()
  const { account } = useAccount()

  const obsUrl = buildLiveLotteryObsUrl({
    userId: account?.id || 10001,
    code: account?.biliAuthCode,
  })

  const handleModeChange = (value: string) => {
    if (value === activeMode) return
    void navigate({
      to: value === 'live' ? '/manage/live-lottery' : '/manage/lottery',
    })
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="抽奖管理控制台"
        description="集成直播间实时弹幕/礼物抽奖（支持 OBS 实时同步大屏）与 B 站动态评论/转发抽选。"
        actions={
          obsUrl ? (
            <>
              <CopyButton
                text={obsUrl}
                label="复制 OBS 地址"
                toastMessage="OBS 抽奖地址已复制"
              />
              <Button
                variant="outline"
                onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
              >
                <ExternalLink className="size-3.5" />
                预览 OBS
              </Button>
            </>
          ) : null
        }
      />

      <Tabs
        value={activeMode}
        onValueChange={(v) => handleModeChange(String(v))}
      >
        <TabsList>
          <TabsTrigger
            value="live"
            className="gap-1.5"
          >
            <Sparkles className="size-3.5" />
            直播间实时弹幕抽奖
          </TabsTrigger>
          <TabsTrigger
            value="dynamic"
            className="gap-1.5"
          >
            <MessageSquare className="size-3.5" />
            B 站动态 / 评论智能抽奖
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="live"
          className="pt-2"
        >
          <LiveLotteryPanel />
        </TabsContent>

        <TabsContent
          value="dynamic"
          className="pt-2"
        >
          <DynamicLotteryPanel />
        </TabsContent>
      </Tabs>
    </div>
  )
}

export function DynamicLotteryPage() {
  return <LotteryConsoleShell activeMode="dynamic" />
}

export function LiveLotteryPage() {
  return <LotteryConsoleShell activeMode="live" />
}
