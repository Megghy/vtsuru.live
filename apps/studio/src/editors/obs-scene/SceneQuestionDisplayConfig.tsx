import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSettingDraft } from '@vtsuru/api'
import type { ResponseCurrentQuestionAndSettingModel } from '@vtsuru/api/generated'
import { buildMaskClipPath, type ObsModuleLayer } from '@vtsuru/scene-core/obs-scene'
import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Spin,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import { Save, Settings2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { saveAccountSetting, studioGet } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { QuestionDisplayStyleFields } from '../../pages/manage/question-box/QuestionDisplayStyleFields'
import {
  normalizeQuestionDisplaySetting,
  type FullQuestionDisplaySetting,
} from '../../pages/manage/question-box/types'

const SHORT_QUESTION = {
  id: -1,
  sender: { name: '星月旅人' },
  question: { message: '晚上好！这周会有点歌专场吗？' },
}
const LONG_QUESTION = {
  id: -2,
  sender: { name: '匿名棉花糖' },
  question: {
    message:
      '最近一直在看每场杂谈和歌回，想请问你通常怎么安排直播前的练习？\n\n这周如果有点歌专场或者观众互动小游戏，我想提前点一首轻快的曲子。最后想问，最近有没有什么特别想和大家分享的新歌？祝今天直播顺利！',
  },
}

type PreviewQuestion =
  | typeof SHORT_QUESTION
  | NonNullable<ResponseCurrentQuestionAndSettingModel['question']>
interface SceneQuestionDisplayConfigProps {
  layer: ObsModuleLayer
  onSaveRadius: (radius: number) => void
}

function QuestionPreview({
  layer,
  question,
  setting,
}: {
  layer: ObsModuleLayer
  question: PreviewQuestion | null
  setting: FullQuestionDisplaySetting
}) {
  const stageRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [scale, setScale] = useState(1)
  const hasCustomMask = Boolean(layer.maskShape && layer.maskShape !== 'none')
  const clipPath = hasCustomMask
    ? buildMaskClipPath(layer.maskShape, layer.width, layer.height, layer.borderRadius)
    : undefined

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setScale(Math.min(1, entry.contentRect.width / layer.width, 360 / layer.height))
    })
    observer.observe(stage)
    return () => observer.disconnect()
  }, [layer.width, layer.height])

  useEffect(() => {
    const target = frameRef.current?.contentWindow
    if (!target) return
    const origin = window.location.origin
    const send = () =>
      target.postMessage(
        {
          type: 'vtsuru:scene:question-preview',
          question,
          setting: hasCustomMask ? { ...setting, borderRadius: 0 } : setting,
        },
        origin,
      )
    const onMessage = (event: MessageEvent) => {
      if (
        event.origin === origin &&
        event.source === target &&
        event.data?.type === 'vtsuru:scene:question-preview-ready'
      )
        send()
    }
    window.addEventListener('message', onMessage)
    send()
    return () => window.removeEventListener('message', onMessage)
  }, [question, setting, hasCustomMask])

  return (
    <div
      ref={stageRef}
      className="flex justify-center overflow-hidden rounded-lg bg-muted p-3"
    >
      <div
        className="relative shrink-0"
        style={{ width: layer.width * scale, height: layer.height * scale }}
      >
        <iframe
          ref={frameRef}
          src="/obs/question-display?preview=scene"
          aria-label="提问箱投屏预览"
          className="absolute left-0 top-0 origin-top-left border-0 bg-transparent"
          style={{
            width: layer.width,
            height: layer.height,
            transform: `scale(${scale})`,
            clipPath,
          }}
          sandbox="allow-scripts allow-same-origin"
        />
      </div>
    </div>
  )
}

function QuestionDisplayDraft({
  layer,
  onSaveRadius,
  onClose,
}: SceneQuestionDisplayConfigProps & { onClose: () => void }) {
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const accountId = account?.id
  const queryClient = useQueryClient()
  const queryKey = ['qa', 'current-and-settings', accountId, isDemoMode]
  const current = useQuery({
    queryKey,
    queryFn: () =>
      studioGet<ResponseCurrentQuestionAndSettingModel>('/api/qa/get-current-and-settings', {
        params: { id: accountId },
      }),
    enabled: Boolean(accountId && !isDemoMode),
    staleTime: 10_000,
  })
  const { draft, isDirty, isSaving, updateDraft, saveDraft } =
    useSettingDraft<FullQuestionDisplaySetting>({
      source: normalizeQuestionDisplaySetting(
        current.data?.setting ?? account?.settings.questionDisplay,
      ),
      normalize: normalizeQuestionDisplaySetting,
      canEdit: Boolean(account),
      onSave: async (setting) => {
        try {
          await saveAccountSetting('QuestionDisplay', setting, isDemoMode)
          patchLocalSettings('questionDisplay', setting)
          queryClient.setQueryData<ResponseCurrentQuestionAndSettingModel>(
            queryKey,
            (previous) => ({ ...previous, setting }),
          )
          if (!layer.maskShape || layer.maskShape === 'none') onSaveRadius(setting.borderRadius)
          toast.success('提问箱投屏样式已保存')
          return true
        } catch (error) {
          toast.error(error instanceof Error ? error.message : '保存提问箱投屏样式失败')
          return false
        }
      },
    })
  const [selected, setSelected] = useState<string>()
  const mode = selected ?? (current.data?.question ? 'live' : 'short')
  const samples = {
    live: current.data?.question ?? null,
    short: SHORT_QUESTION,
    long: LONG_QUESTION,
    empty: null,
  }
  const activeQuestion = samples[mode as keyof typeof samples] ?? null

  return (
    <>
      <div className="grid min-h-0 gap-4 overflow-auto lg:grid-cols-2 lg:items-start">
        <section className="space-y-3 lg:sticky lg:top-0">
          <Tabs
            value={mode}
            onValueChange={setSelected}
          >
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger
                value="live"
                disabled={!current.data?.question}
              >
                当前提问
              </TabsTrigger>
              <TabsTrigger value="short">短示例</TabsTrigger>
              <TabsTrigger value="long">长示例</TabsTrigger>
              <TabsTrigger value="empty">空白</TabsTrigger>
            </TabsList>
          </Tabs>
          <QuestionPreview
            layer={layer}
            question={activeQuestion}
            setting={draft}
          />
          {current.isError && (
            <Alert>
              <AlertDescription>当前提问加载失败，可继续预览样例。</AlertDescription>
            </Alert>
          )}
        </section>
        {current.isLoading ? (
          <Spin label="正在加载投屏样式" />
        ) : (
          <QuestionDisplayStyleFields
            draft={draft}
            onUpdateDraft={updateDraft}
          />
        )}
      </div>
      <DialogFooter showCloseButton>
        <Button
          variant="brand"
          disabled={!account || !isDirty || isSaving}
          onClick={async () => {
            if (await saveDraft()) onClose()
          }}
        >
          <Save />
          {isSaving ? '保存中…' : '保存并同步'}
        </Button>
      </DialogFooter>
    </>
  )
}

export function SceneQuestionDisplayConfig(props: SceneQuestionDisplayConfigProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant="secondary"
        className="w-full"
        onClick={() => setOpen(true)}
      >
        <Settings2 />
        提问箱投屏配置与预览
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
      >
        <DialogContent className="flex max-h-[92dvh] flex-col sm:max-w-6xl">
          <DialogHeader>
            <DialogTitle>提问箱投屏配置与预览</DialogTitle>
            <DialogDescription>保存会更新账号的提问箱投屏样式。</DialogDescription>
          </DialogHeader>
          {open && (
            <QuestionDisplayDraft
              {...props}
              onClose={() => setOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
